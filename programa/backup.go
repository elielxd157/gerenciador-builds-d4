package main

import (
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"time"
)

// Backup: um arquivo só, com todos os personagens e builds e as marcas do mapa.
type bundle struct {
	Kind   string            `json:"tipo"`
	When   time.Time         `json:"quando"`
	Chars  []json.RawMessage `json:"personagens"`
	Builds []json.RawMessage `json:"builds"`
	Marks  []json.RawMessage `json:"mapa,omitempty"`
}

const bundleKind = "d4builds-backup"

// Nomes criados pelo programa: por dia, antes de restaurar e os que a pessoa pediu
var (
	dailyRe  = regexp.MustCompile(`^dia-\d{4}-\d\d-\d\d\.json$`)
	beforeRe = regexp.MustCompile(`^antes-\d{4}-\d\d-\d\d-\d{6}\.json$`)
	askedRe  = regexp.MustCompile(`^Backup Diablo 4 \d{4}-\d\d-\d\d \d\dh\d\dm\d\d\.json$`)
)

func readAll(dir string) []json.RawMessage {
	files, _ := filepath.Glob(filepath.Join(dir, "*.json"))
	out := []json.RawMessage{}
	for _, f := range files {
		if b, err := os.ReadFile(f); err == nil && json.Valid(b) {
			out = append(out, b)
		}
	}
	return out
}

func (s *server) writeBackup(dir, name string, now time.Time) (bundle, error) {
	b := bundle{bundleKind, now, readAll(s.chars), readAll(s.dir), readAll(s.marks)}
	if len(b.Chars)+len(b.Builds) == 0 {
		return b, errors.New("ainda não há personagem nem build para guardar")
	}
	data, err := json.Marshal(b)
	if err == nil {
		err = os.MkdirAll(dir, 0o755)
	}
	if err == nil {
		err = writeAtomic(filepath.Join(dir, name), data)
	}
	return b, err
}

// trim deixa só os n mais novos entre os que o próprio programa criou com esse nome.
func trim(dir string, re *regexp.Regexp, n int) {
	list, _ := os.ReadDir(dir)
	var names []string
	for _, f := range list {
		if re.MatchString(f.Name()) {
			names = append(names, f.Name())
		}
	}
	sort.Strings(names)
	for len(names) > n {
		os.Remove(filepath.Join(dir, names[0]))
		names = names[1:]
	}
}

// dailyBackup guarda uma cópia por dia, ao abrir o programa, e fica com as 10 últimas.
func (s *server) dailyBackup(now time.Time) {
	name := "dia-" + now.Format("2006-01-02") + ".json"
	if _, err := os.Stat(filepath.Join(s.copies, name)); err == nil {
		return
	}
	if _, err := os.ReadDir(s.dir); err != nil {
		return
	}
	if len(readAll(s.chars))+len(readAll(s.dir)) == 0 {
		return
	}
	if _, err := s.writeBackup(s.copies, name, now); err != nil {
		log.Print("cópia do dia: ", err)
		return
	}
	trim(s.copies, dailyRe, 10)
}

func (s *server) backup(w http.ResponseWriter, r *http.Request) {
	now := time.Now()
	dir, name := s.asked(), "Backup Diablo 4 "+now.Format("2006-01-02 15h04m05")+".json"
	if r.URL.Query().Get("para") == "antes" {
		dir, name = s.copies, "antes-"+now.Format("2006-01-02-150405")+".json"
	}
	b, err := s.writeBackup(dir, name, now)
	if err != nil {
		fail(w, 500, "Não consegui salvar o backup: "+err.Error())
		return
	}
	if dir == s.copies {
		trim(dir, beforeRe, 5)
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	json.NewEncoder(w).Encode(map[string]any{"pasta": dir, "nome": name, "personagens": len(b.Chars), "builds": len(b.Builds)})
}

// asked é a pasta dos backups pedidos pela pessoa, dentro de Documentos.
func (s *server) asked() string {
	return filepath.Join(documents(filepath.Dir(s.dir)), "Backups Diablo 4")
}

func (s *server) backups(w http.ResponseWriter, _ *http.Request) {
	type entry struct {
		Name   string    `json:"nome"`
		When   time.Time `json:"quando"`
		Kind   string    `json:"origem"`
		Chars  int       `json:"personagens"`
		Builds int       `json:"builds"`
	}
	out := []entry{}
	for _, d := range []string{s.copies, s.asked()} {
		list, _ := os.ReadDir(d)
		for _, f := range list {
			kind := map[bool]string{true: "dia"}[dailyRe.MatchString(f.Name())]
			if beforeRe.MatchString(f.Name()) {
				kind = "antes"
			} else if askedRe.MatchString(f.Name()) {
				kind = "pedido"
			}
			if kind == "" {
				continue
			}
			var b bundle
			if data, err := os.ReadFile(filepath.Join(d, f.Name())); err != nil || json.Unmarshal(data, &b) != nil || b.Kind != bundleKind {
				continue
			}
			out = append(out, entry{f.Name(), b.When, kind, len(b.Chars), len(b.Builds)})
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].When.After(out[j].When) })
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	json.NewEncoder(w).Encode(out[:min(len(out), 25)])
}

func (s *server) backupFile(w http.ResponseWriter, r *http.Request) {
	name := r.PathValue("name")
	dir := s.copies
	if askedRe.MatchString(name) {
		dir = s.asked()
	} else if !dailyRe.MatchString(name) && !beforeRe.MatchString(name) {
		fail(w, 400, "backup inválido")
		return
	}
	b, err := os.ReadFile(filepath.Join(dir, name))
	if err != nil {
		fail(w, 404, "Não achei esse backup.")
		return
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Write(b)
}

func (s *server) openBackups(w http.ResponseWriter, _ *http.Request) {
	if err := os.MkdirAll(s.asked(), 0o755); err != nil {
		fail(w, 500, "Não consegui abrir a pasta: "+err.Error())
		return
	}
	openURL(s.asked())
	w.WriteHeader(204)
}
