// Gerenciador de Builds D4: servidor local que guarda as builds em disco e
// baixa páginas de sites de builds. No Windows a tela abre em janela própria.
package main

import (
	"embed"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"runtime/debug"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

// version é preenchida ao gerar o programa: -ldflags "-X main.version=..."
var version = "teste"

//go:embed web
var webFS embed.FS

const (
	appHeader = "X-D4-Builds"
	maxBody   = 60 << 20
	userAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) GerenciadorBuildsD4/1.0"
)

var (
	idRe         = regexp.MustCompile(`^[a-z0-9]{6,40}$`)
	allowedHosts = map[string]bool{
		"maxroll.gg": true, "planners.maxroll.gg": true, "assets-ng.maxroll.gg": true,
		"mobalytics.gg": true, "www.mobalytics.gg": true,
	}
)

type server struct {
	eye    sync.Mutex // só uma janela acompanha o jogo por vez
	cam    camera     // as imagens grandes, reaproveitadas
	seen   *plane     // última descrição enviada
	board  *plane     // última tela de excelência enviada
	dull   *plane     // última imagem que não era a tela de excelência
	dullT  time.Time
	chart  *plane // último mapa enviado
	chartT time.Time
	level  []uint8 // último número do nível enviado
	levelT time.Time
	levelN int    // quantas vezes este número já foi: a segunda confirma a primeira
	spell  *plane // últimos encantamentos enviados
	spellT time.Time
	tree   []bool // a última árvore de habilidades enviada: onde havia vermelho
	treeT  time.Time
	treeN  int
	spellN int
	sack   *plane // último inventário visto
	sackT  time.Time
	sackN  int
	dir    string // pasta das builds
	chars  string // pasta dos personagens
	marks  string // pasta do que a pessoa marcou no mapa
	cache  string // dados de jogo do Maxroll, renovados a cada 24h
	copies string // cópias de segurança automáticas
	http   *http.Client
	show   func()        // traz a janela para a frente
	motor  *motor        // a IA do próprio programa
	flip   func()        // abre o programa por cima do jogo, ou volta para o jogo
	site   func(siteAsk) // o diablo.trade dentro da janela
	over   atomic.Bool
	keys   heard // o que foi apertado com o jogo na frente
	up     updates
	net    online   // versões novas pela internet
	game   gameData // dados da temporada
	newer  string   // versão mais nova já aberta neste computador, quando esta é antiga

	pics   chan struct{} // limite de imagens baixadas ao mesmo tempo
	missed sync.Map      // imagens que falharam há pouco
}

func checkURL(raw string) (*url.URL, error) {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || u.Scheme != "https" || u.Port() != "" || !allowedHosts[strings.ToLower(u.Hostname())] {
		return nil, errors.New("site não suportado")
	}
	return u, nil
}

func newServer(root string) (*server, error) {
	s := &server{keys: make(heard, 8), motor: newMotor(root), pics: make(chan struct{}, 4), dir: filepath.Join(root, "builds"), chars: filepath.Join(root, "personagens"), marks: filepath.Join(root, "mapa"), cache: filepath.Join(root, "cache"), copies: filepath.Join(root, "copias")}
	for _, d := range []string{s.dir, s.chars, s.marks, s.cache} {
		if err := os.MkdirAll(d, 0o755); err != nil {
			return nil, err
		}
	}
	s.http = &http.Client{Timeout: 90 * time.Second, CheckRedirect: func(r *http.Request, via []*http.Request) error {
		if len(via) > 5 {
			return errors.New("redirecionamentos demais")
		}
		_, err := checkURL(r.URL.String())
		return err
	}}
	s.game.start(root)
	return s, nil
}

func fail(w http.ResponseWriter, code int, msg string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(map[string]string{"error": msg})
}

func writeAtomic(path string, data []byte) error {
	f, err := os.CreateTemp(filepath.Dir(path), "tmp-*")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	_, err = f.Write(data)
	if e := f.Close(); err == nil {
		err = e
	}
	if err != nil {
		return err
	}
	return os.Rename(f.Name(), path)
}

// folder escolhe a pasta pelo endereço: /api/builds, /api/chars ou /api/marks.
func (s *server) folder(r *http.Request) string {
	if strings.HasPrefix(r.URL.Path, "/api/chars") {
		return s.chars
	}
	if strings.HasPrefix(r.URL.Path, "/api/marks") {
		return s.marks
	}
	return s.dir
}

func (s *server) list(w http.ResponseWriter, r *http.Request) {
	files, _ := filepath.Glob(filepath.Join(s.folder(r), "*.json"))
	out := []json.RawMessage{}
	for _, f := range files {
		b, err := os.ReadFile(f)
		if err != nil || !json.Valid(b) {
			log.Printf("arquivo ignorado (ilegível): %s", f)
			continue
		}
		out = append(out, b)
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	json.NewEncoder(w).Encode(out)
}

func (s *server) save(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	b, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxBody))
	var head struct {
		ID string `json:"id"`
	}
	if err != nil || !idRe.MatchString(id) || json.Unmarshal(b, &head) != nil || head.ID != id {
		fail(w, 400, "build inválida")
		return
	}
	if err := writeAtomic(filepath.Join(s.folder(r), id+".json"), b); err != nil {
		fail(w, 500, "não consegui salvar: "+err.Error())
		return
	}
	w.WriteHeader(204)
}

func (s *server) remove(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !idRe.MatchString(id) {
		fail(w, 400, "build inválida")
		return
	}
	if err := os.Remove(filepath.Join(s.folder(r), id+".json")); err != nil && !os.IsNotExist(err) {
		fail(w, 500, "não consegui excluir: "+err.Error())
		return
	}
	w.WriteHeader(204)
}

func (s *server) get(u string) ([]byte, int, error) {
	req, err := http.NewRequest("GET", u, nil)
	if err != nil {
		return nil, 0, err
	}
	req.Header.Set("User-Agent", userAgent)
	req.Header.Set("Accept", "text/html,application/json;q=0.9,*/*;q=0.8")
	res, err := s.http.Do(req)
	if err != nil {
		return nil, 0, err
	}
	defer res.Body.Close()
	b, err := io.ReadAll(io.LimitReader(res.Body, maxBody))
	return b, res.StatusCode, err
}

// fetch baixa uma página de um dos sites permitidos e devolve o texto cru.
func (s *server) fetch(w http.ResponseWriter, r *http.Request) {
	u, err := checkURL(r.URL.Query().Get("url"))
	if err != nil {
		fail(w, 400, "Só consigo baixar links https do maxroll.gg e do mobalytics.gg.")
		return
	}
	cacheFile := ""
	if u.Hostname() == "assets-ng.maxroll.gg" {
		cacheFile = filepath.Join(s.cache, regexp.MustCompile(`[^a-zA-Z0-9.]+`).ReplaceAllString(u.Path, "_"))
		if st, err := os.Stat(cacheFile); err == nil && time.Since(st.ModTime()) < 24*time.Hour {
			if b, err := os.ReadFile(cacheFile); err == nil {
				w.Header().Set("Content-Type", "text/plain; charset=utf-8")
				w.Write(b)
				return
			}
		}
	}
	b, code, err := s.get(u.String())
	if err != nil {
		fail(w, 502, "Não consegui acessar "+u.Hostname()+". Confira sua internet.")
		return
	}
	if code != 200 {
		fail(w, 502, fmt.Sprintf("%s respondeu com erro %d.", u.Hostname(), code))
		return
	}
	if cacheFile != "" {
		if err := writeAtomic(cacheFile, b); err != nil {
			log.Print("cache: ", err)
		}
	}
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	w.Write(b)
}

// guard impede que outros sites abertos no navegador usem a API local.
func guard(addr string, next http.Handler) http.Handler {
	_, port, _ := net.SplitHostPort(addr)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != "127.0.0.1:"+port && r.Host != "localhost:"+port {
			fail(w, 403, "host inválido")
			return
		}
		if strings.HasPrefix(r.URL.Path, "/api/") && r.Header.Get(appHeader) == "" {
			fail(w, 403, "acesso negado")
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *server) handler(addr string) http.Handler {
	sub, _ := fs.Sub(webFS, "web")
	m := http.NewServeMux()
	files := http.FileServer(http.FS(sub))
	m.HandleFunc("GET /", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store") // versão nova do programa, tela nova
		name := strings.TrimPrefix(r.URL.Path, "/")
		if b := s.game.file(name); b != nil {
			w.Header().Set("Content-Type", dataFiles[name]+"; charset=utf-8")
			w.Write(b)
			return
		}
		files.ServeHTTP(w, r)
	})
	m.HandleFunc("GET /api/version", func(w http.ResponseWriter, _ *http.Request) { w.Write([]byte(version)) })
	m.HandleFunc("GET /api/update", s.update)
	m.HandleFunc("POST /api/update", s.applyUpdate)
	m.HandleFunc("GET /api/update/rede", s.upgrade)
	m.HandleFunc("POST /api/update/rede", s.upgrade)
	m.HandleFunc("POST /api/update/pagina", releasePage)
	m.HandleFunc("GET /api/dados", s.data)
	m.HandleFunc("GET /api/report", s.report)
	m.HandleFunc("POST /api/report", s.report)
	m.HandleFunc("GET /api/ping", func(w http.ResponseWriter, _ *http.Request) { w.Write([]byte("d4builds")) })
	for _, k := range []string{"builds", "chars", "marks"} {
		m.HandleFunc("GET /api/"+k, s.list)
		m.HandleFunc("PUT /api/"+k+"/{id}", s.save)
		m.HandleFunc("DELETE /api/"+k+"/{id}", s.remove)
	}
	m.HandleFunc("GET /api/nvda", s.nvda)
	m.HandleFunc("GET /api/screen", s.screen)
	m.HandleFunc("GET /api/ai/{what}", s.ai)
	m.HandleFunc("POST /api/ai/{what}", s.ai)
	m.HandleFunc("GET /api/ia/{what}", s.ia)
	m.HandleFunc("POST /api/ia/{what}", s.ia)
	m.HandleFunc("GET /api/fetch", s.fetch)
	m.HandleFunc("GET /img/{path...}", s.picture)
	m.HandleFunc("POST /api/open", s.openLink)
	m.HandleFunc("POST /api/show", s.focus)
	m.HandleFunc("GET /api/site", s.trade)
	m.HandleFunc("POST /api/site", s.trade)
	m.HandleFunc("POST /api/notice", s.notify)
	m.HandleFunc("GET /api/tecla/{what}", s.key)
	m.HandleFunc("GET /api/jogo", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		json.NewEncoder(w).Encode(map[string]bool{"open": gameOpen()})
	})
	m.HandleFunc("POST /api/tecla/{what}", s.key)
	m.HandleFunc("POST /api/backup", s.backup)
	m.HandleFunc("GET /api/backups", s.backups)
	m.HandleFunc("GET /api/backups/{name}", s.backupFile)
	m.HandleFunc("POST /api/backups/open", s.openBackups)
	return guard(addr, m)
}

// openLink abre um guia no navegador padrão da pessoa.
func (s *server) openLink(w http.ResponseWriter, r *http.Request) {
	raw := r.URL.Query().Get("url")
	u, err := checkURL(raw)
	// Estes só abrem no navegador da pessoa; o programa nunca baixa nada deles.
	if err != nil && (tradeURL(raw) || raw == vcLink) {
		u, err = url.Parse(raw)
	}
	if err != nil {
		fail(w, 400, "Não abro esse endereço.")
		return
	}
	openURL(u.String())
	w.WriteHeader(204)
}

func (s *server) focus(w http.ResponseWriter, _ *http.Request) {
	if s.show != nil {
		s.show()
	}
	w.WriteHeader(204)
}

// ask fala com uma cópia do programa que já esteja aberta.
func ask(method, addr, path string) (int, string) {
	req, _ := http.NewRequest(method, "http://"+addr+path, nil)
	req.Header.Set(appHeader, "1")
	res, err := (&http.Client{Timeout: 2 * time.Second}).Do(req)
	if err != nil {
		return 0, ""
	}
	defer res.Body.Close()
	b, _ := io.ReadAll(io.LimitReader(res.Body, 64))
	return res.StatusCode, string(b)
}

func main() {
	root := os.Getenv("D4BUILDS_DIR")
	if root == "" {
		cfg, err := os.UserConfigDir()
		if err != nil {
			fatal("Não achei a pasta de configurações: " + err.Error())
		}
		root = filepath.Join(cfg, "GerenciadorBuildsD4")
	}
	s, err := newServer(root)
	if err != nil {
		fatal("Não consegui criar a pasta das builds: " + err.Error())
	}
	addr := "127.0.0.1:47114"
	ln, err := net.Listen("tcp", addr)
	if len(os.Args) > 1 && os.Args[1] == swapFlag { // acabou de ser trocado: a versão antiga ainda pode estar fechando
		for i := 0; err != nil && i < 40; i++ {
			time.Sleep(250 * time.Millisecond)
			ln, err = net.Listen("tcp", addr)
		}
	}
	if err != nil {
		if _, body := ask("GET", addr, "/api/ping"); body == "d4builds" {
			allowFocus()
			ask("POST", addr, "/api/show")
			// Versões anteriores não respondem a /api/version
			if code, v := ask("GET", addr, "/api/version"); code != 200 || v != version {
				fatal("Outra versão do programa já está aberta.\n\nFeche a janela dela e abra este arquivo de novo para usar a versão " + version + ".")
			}
			return
		}
		if ln, err = net.Listen("tcp", "127.0.0.1:0"); err != nil {
			fatal("Não consegui iniciar: " + err.Error())
		}
		addr = ln.Addr().String()
	}
	s.newer = lastUsed(root)
	if self, err := os.Executable(); err == nil {
		go dropOld(self)
	}
	s.dailyBackup(time.Now()) // antes de a tela mexer em qualquer coisa
	debug.SetGCPercent(50)    // junta menos memória usada antes de limpar
	go s.net.check()          // já deixa a resposta pronta para a tela
	go http.Serve(ln, s.handler(addr))
	run(s, "http://"+addr, root)
	s.motor.stop()
	ln.Close()
	s.reopen()
}
