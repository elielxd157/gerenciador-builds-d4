package main

import (
	"archive/zip"
	"bytes"
	"crypto/ed25519"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"
)

// Trocar de versão sem mexer em arquivos: o programa acha o zip novo na pasta Downloads, confere que ele é
// mesmo deste programa e troca o próprio exe. Builds e personagem ficam em outra pasta e não são tocados.
// As versões que vêm pela internet estão em rede.go.

// stamp é a data desta versão, AAAAMMDDhhmm: -ldflags "-X main.stamp=...". Vazia, a troca fica desligada.
var stamp = ""

// versionKey confere a assinatura do zip. Sem isso, qualquer site que baixasse um arquivo com o nome certo viraria "versão nova".
var versionKey = "iYQ1MP9pNIVCJ8aZg048NpZP93q1ZcDRzQ6CTLVT3bo="

const (
	maxExe   = 80 << 20
	oldExe   = ".antigo"
	swapFlag = "--trocado" // o programa novo espera o antigo fechar
)

var (
	zipName = regexp.MustCompile(`(?i)^gerenciadorbuildsd4.*\.zip$`)
	stampRe = regexp.MustCompile(`^20\d{10}$`)
	errSeal = errors.New("Esse zip não é uma versão deste programa, ou veio incompleto. Baixe de novo.")
	errPast = errors.New("Esse zip é da mesma versão ou de uma mais antiga.")
)

type release struct{ path, stamp string }

type updates struct {
	mu   sync.Mutex
	seen map[string]string // zip já conferido -> versão dele, ou "" se não serve
	next string            // exe para abrir depois de fechar
	quit func()
}

// label: "202612251020" -> "25/12 10:20"
func label(s string) string {
	if !stampRe.MatchString(s) {
		return ""
	}
	return s[6:8] + "/" + s[4:6] + " " + s[8:10] + ":" + s[10:12]
}

// readRelease abre o zip e só devolve o exe se a assinatura for deste programa.
func readRelease(path string) (string, []byte, error) {
	z, err := zip.OpenReader(path)
	if err != nil {
		return "", nil, errSeal
	}
	defer z.Close()
	part := func(name string, max int64) []byte {
		for _, f := range z.File {
			if f.Name != name || f.UncompressedSize64 > uint64(max) {
				continue
			}
			r, err := f.Open()
			if err != nil {
				return nil
			}
			defer r.Close()
			b, err := io.ReadAll(io.LimitReader(r, max+1))
			if err != nil || int64(len(b)) > max {
				return nil
			}
			return b
		}
		return nil
	}
	var seal struct{ Versao, Assinatura string }
	if json.Unmarshal(part("versao.json", 4096), &seal) != nil || !stampRe.MatchString(seal.Versao) {
		return "", nil, errSeal
	}
	exe := part("GerenciadorBuildsD4.exe", maxExe)
	key, e1 := base64.StdEncoding.DecodeString(versionKey)
	sig, e2 := base64.StdEncoding.DecodeString(seal.Assinatura)
	if exe == nil || e1 != nil || e2 != nil || len(key) != ed25519.PublicKeySize || !ed25519.Verify(key, append([]byte("d4builds|"+seal.Versao+"|"), exe...), sig) {
		return "", nil, errSeal
	}
	return seal.Versao, exe, nil
}

// newest procura na pasta o zip mais novo que esta versão. Um zip já conferido não é aberto de novo.
func (u *updates) newest(dir string) *release {
	type file struct {
		path, key string
		at        time.Time
	}
	var l []file
	entries, _ := os.ReadDir(dir)
	for _, e := range entries {
		if e.IsDir() || !zipName.MatchString(e.Name()) {
			continue
		}
		if i, err := e.Info(); err == nil && i.Size() < maxExe {
			p := filepath.Join(dir, e.Name())
			l = append(l, file{p, fmt.Sprint(p, "|", i.ModTime().UnixNano(), "|", i.Size()), i.ModTime()})
		}
	}
	sort.Slice(l, func(a, b int) bool { return l[a].at.After(l[b].at) })
	if len(l) > 6 {
		l = l[:6]
	}
	u.mu.Lock()
	defer u.mu.Unlock()
	if u.seen == nil {
		u.seen = map[string]string{}
	}
	var best *release
	for _, f := range l {
		v, ok := u.seen[f.key]
		if !ok {
			var err error
			// Baixando ainda: não guarda o erro, para olhar de novo depois
			if v, _, err = readRelease(f.path); err != nil && time.Since(f.at) < 10*time.Minute {
				continue
			}
			u.seen[f.key] = v
		}
		if v > stamp && (best == nil || v > best.stamp) {
			best = &release{f.path, v}
		}
	}
	return best
}

// swapExe põe o exe novo no lugar do que está aberto. O Windows deixa renomear um programa em uso, mas não apagar.
func swapExe(self string, exe []byte) error {
	low := strings.ToLower(self)
	if t := strings.ToLower(filepath.Clean(os.TempDir())); strings.HasPrefix(low, t+string(filepath.Separator)) {
		return errors.New("Você abriu o programa de dentro do zip, em uma pasta que o Windows apaga. Extraia o zip para uma pasta sua e abra o programa de lá.")
	}
	fresh := self + ".novo"
	defer os.Remove(fresh)
	if err := os.WriteFile(fresh, exe, 0o755); err != nil {
		log.Print("troca de versão: ", err)
		return errors.New("Não consegui gravar na pasta do programa. Extraia o zip à mão, no lugar do programa antigo.")
	}
	if b, err := os.ReadFile(fresh); err != nil || !bytes.Equal(b, exe) { // um antivírus pode segurar o arquivo
		return errors.New("O Windows ou o antivírus não deixou gravar a versão nova. Extraia o zip à mão, no lugar do programa antigo.")
	}
	os.Remove(self + oldExe)
	if err := os.Rename(self, self+oldExe); err != nil {
		log.Print("troca de versão: ", err)
		return errors.New("Não consegui trocar o programa. Extraia o zip à mão, no lugar do antigo.")
	}
	if err := os.Rename(fresh, self); err != nil {
		log.Print("troca de versão: ", err)
		if back := os.Rename(self+oldExe, self); back != nil {
			log.Print("volta da versão antiga: ", back)
		}
		return errors.New("Não consegui trocar o programa. Nada mudou. Extraia o zip à mão, no lugar do antigo.")
	}
	return nil
}

// dropOld apaga o exe antigo, que pode demorar a ser solto pelo Windows.
func dropOld(self string) {
	for i := 0; i < 20; i++ {
		if err := os.Remove(self + oldExe); err == nil || os.IsNotExist(err) {
			return
		}
		time.Sleep(time.Second)
	}
}

// lastUsed guarda a versão mais nova já aberta neste computador, e devolve essa versão se a de agora for mais antiga.
func lastUsed(root string) string {
	if !stampRe.MatchString(stamp) {
		return ""
	}
	path := filepath.Join(root, "versao.txt")
	b, _ := os.ReadFile(path)
	was := strings.TrimSpace(string(b))
	if stampRe.MatchString(was) && was > stamp {
		return was
	}
	if was != stamp {
		if err := writeAtomic(path, []byte(stamp)); err != nil {
			log.Print("versao.txt: ", err)
		}
	}
	return ""
}

// update diz a versão de agora e as mais novas: o zip na pasta Downloads e, com ?rede=1, a publicada no GitHub.
func (s *server) update(w http.ResponseWriter, r *http.Request) {
	out := map[string]any{"version": version, "on": stampRe.MatchString(stamp), "net": s.net.on()}
	if v := label(s.newer); v != "" {
		out["newer"] = v
	}
	if stampRe.MatchString(stamp) {
		if r := s.up.newest(downloads()); r != nil {
			out["found"] = map[string]string{"version": label(r.stamp), "file": filepath.Base(r.path)}
		}
	}
	n := s.net.newer()
	if r != nil && r.URL.Query().Get("rede") != "" {
		n = s.net.check()
	}
	if n != nil {
		out["online"] = map[string]any{"version": label(n.Versao), "size": n.Tamanho, "notes": n.Novidades}
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	json.NewEncoder(w).Encode(out)
}

// applyUpdate troca o programa pelo zip da pasta Downloads ou, se veio um arquivo, por ele. Depois fecha, e a versão nova abre.
func (s *server) applyUpdate(w http.ResponseWriter, r *http.Request) {
	if !stampRe.MatchString(stamp) {
		fail(w, 409, "Esta cópia do programa não sabe a própria versão.")
		return
	}
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxExe))
	if err != nil {
		fail(w, 400, "Esse arquivo é grande demais para ser o programa.")
		return
	}
	path := ""
	if len(body) > 0 {
		f, err := os.CreateTemp("", "d4builds-*.zip")
		if err != nil {
			fail(w, 500, "Não consegui abrir esse arquivo.")
			return
		}
		path = f.Name()
		defer os.Remove(path)
		_, err = f.Write(body)
		if e := f.Close(); err != nil || e != nil {
			fail(w, 500, "Não consegui abrir esse arquivo.")
			return
		}
	} else if found := s.up.newest(downloads()); found != nil {
		path = found.path
	} else {
		fail(w, 404, "O zip novo não está mais na pasta Downloads.")
		return
	}
	if err := s.install(path, ""); err != nil {
		fail(w, 409, err.Error())
		return
	}
	w.WriteHeader(204)
}

// install confere o zip, troca o exe e manda o programa fechar para a versão nova abrir. want, se vier, é a versão que o zip precisa ter.
func (s *server) install(path, want string) error {
	v, exe, err := readRelease(path)
	if err != nil {
		return err
	}
	if v <= stamp {
		return errPast
	}
	if want != "" && v != want {
		return errSeal
	}
	self, err := os.Executable()
	if err != nil {
		return err
	}
	s.up.mu.Lock()
	defer s.up.mu.Unlock()
	if s.up.next != "" { // clicou duas vezes
		return nil
	}
	if err := swapExe(self, exe); err != nil {
		return err
	}
	s.up.next = self
	time.AfterFunc(700*time.Millisecond, s.leave) // deixa a resposta chegar na tela
	return nil
}

// leave fecha a janela do jeito normal. Se ela não fechar em alguns segundos, sai assim mesmo: o exe já foi trocado.
func (s *server) leave() {
	if s.up.quit != nil {
		s.up.quit()
		time.Sleep(5 * time.Second)
	}
	s.motor.stop()
	s.reopen()
	os.Exit(0)
}

// reopen abre a versão nova depois que esta fechou.
func (s *server) reopen() {
	s.up.mu.Lock()
	next := s.up.next
	s.up.next = "" // uma vez só
	s.up.mu.Unlock()
	if next == "" {
		return
	}
	if err := exec.Command(next, swapFlag).Start(); err != nil {
		log.Print("abrir a versão nova: ", err)
		message("A versão nova já está no lugar, mas não consegui abrir. Abra o programa de novo.")
	}
}
