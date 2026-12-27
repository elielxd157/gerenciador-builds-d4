package main

import (
	"context"
	"crypto/ed25519"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

// Versões novas pela internet: o programa olha a última versão publicada no GitHub, baixa o zip e se troca.
// As versões ficam no ramo "versoes" do repositório: versao.json, o aviso, e uma pasta com o carimbo de cada uma.
// Quem abre o programa com uma versão nova publicada precisa atualizar antes de usar (web/trocar.js).
// Sem internet, ou se a troca falhar, a pessoa continua usando a versão que tem.

// repo é "dono/repositório" no GitHub. Vazio, a procura pela internet fica desligada.
var repo = "elielxd157/gerenciador-builds-d4"

var (
	filesURL = "https://raw.githubusercontent.com/"
	lookWait = 8 * time.Second // a abertura do programa não espera mais que isso
	errNet   = errors.New("Não consegui baixar a versão nova. Veja se a internet está funcionando e tente de novo.")
)

const (
	lookEach  = 20 * time.Minute // de quanto em quanto tempo vale perguntar de novo
	lookAgain = time.Minute      // depois de uma falha
)

// news é o que o arquivo versao.json da última versão diz.
type news struct {
	Versao    string   `json:"versao"`
	Tamanho   int64    `json:"tamanho"` // do zip
	Novidades []string `json:"novidades"`
}

type online struct {
	look  sync.Mutex // uma procura de cada vez
	mu    sync.Mutex
	last  *news
	at    time.Time // última procura
	fine  bool      // e se deu certo
	busy  bool
	step  string // baixando ou trocando
	done  int64
	total int64
	err   string
}

func published(file string) string { return filesURL + repo + "/versoes/" + file }

// readNews só aceita um aviso de versão assinado com a chave deste programa.
func readNews(b []byte) (*news, error) {
	var seal struct{ Dados, Assinatura string }
	if err := json.Unmarshal(b, &seal); err != nil {
		return nil, errSeal
	}
	key, e1 := base64.StdEncoding.DecodeString(versionKey)
	sig, e2 := base64.StdEncoding.DecodeString(seal.Assinatura)
	if e1 != nil || e2 != nil || len(key) != ed25519.PublicKeySize || !ed25519.Verify(key, []byte("d4builds-aviso|"+seal.Dados), sig) {
		return nil, errSeal
	}
	n := &news{}
	if json.Unmarshal([]byte(seal.Dados), n) != nil || !stampRe.MatchString(n.Versao) || n.Tamanho <= 0 || n.Tamanho > maxExe {
		return nil, errSeal
	}
	return n, nil
}

func askNews() (*news, error) {
	ctx, stop := context.WithTimeout(context.Background(), lookWait)
	defer stop()
	req, err := http.NewRequestWithContext(ctx, "GET", published("versao.json"), nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "GerenciadorBuildsD4")
	res, err := packClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return nil, errors.New("sem versão publicada: " + res.Status)
	}
	b, err := io.ReadAll(io.LimitReader(res.Body, 64<<10))
	if err != nil {
		return nil, err
	}
	return readNews(b)
}

func (o *online) on() bool { return repo != "" && stampRe.MatchString(stamp) }

// check pergunta ao GitHub qual é a última versão, no máximo de tempos em tempos. Devolve só se for mais nova que esta.
func (o *online) check() *news {
	if !o.on() {
		return nil
	}
	o.look.Lock()
	defer o.look.Unlock()
	o.mu.Lock()
	fresh := !o.at.IsZero() && (time.Since(o.at) < lookAgain || o.fine && time.Since(o.at) < lookEach)
	o.mu.Unlock()
	if !fresh {
		n, err := askNews()
		if err != nil {
			log.Print("procura de versão nova: ", err)
		}
		o.mu.Lock()
		o.at, o.fine = time.Now(), err == nil
		if err == nil {
			o.last = n
		}
		o.mu.Unlock()
	}
	return o.newer()
}

// newer é a última versão vista na internet, se for mais nova que esta.
func (o *online) newer() *news {
	o.mu.Lock()
	defer o.mu.Unlock()
	if !o.on() || o.last == nil || o.last.Versao <= stamp {
		return nil
	}
	return o.last
}

// upgrade responde como vai a atualização e começa uma.
func (s *server) upgrade(w http.ResponseWriter, r *http.Request) {
	o := &s.net
	if r.Method == http.MethodGet {
		o.mu.Lock()
		out := map[string]any{"busy": o.busy, "step": o.step, "done": o.done, "total": o.total, "err": o.err}
		o.mu.Unlock()
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		json.NewEncoder(w).Encode(out)
		return
	}
	n := o.newer()
	if n == nil {
		fail(w, 409, "Você já está na versão mais nova.")
		return
	}
	o.mu.Lock()
	start := !o.busy
	if start {
		o.busy, o.err, o.step, o.done, o.total = true, "", "baixando", 0, n.Tamanho
	}
	o.mu.Unlock()
	if start {
		go func() {
			err := s.fetchVersion(n)
			o.mu.Lock()
			if o.busy = false; err != nil {
				o.err = err.Error()
			}
			o.mu.Unlock()
		}()
	}
	w.WriteHeader(204)
}

// fetchVersion pega o zip, da pasta Downloads se ele já estiver lá, e troca o programa.
func (s *server) fetchVersion(n *news) error {
	o := &s.net
	if got := s.up.newest(downloads()); got != nil && got.stamp >= n.Versao {
		o.mark("trocando", n.Tamanho)
		return s.install(got.path, got.stamp)
	}
	path := filepath.Join(s.cache, "versao-"+n.Versao+".zip")
	old, _ := filepath.Glob(filepath.Join(s.cache, "versao-*.zip"))
	for _, f := range old {
		if f != path {
			os.Remove(f)
		}
	}
	// Uma pasta por versão: o GitHub guarda cópias por alguns minutos, e o aviso novo não pode trazer o zip antigo
	p := pack{URL: published(n.Versao + "/GerenciadorBuildsD4.zip"), Size: n.Tamanho}
	var err error
	for i := 0; i < 4; i++ {
		if i > 0 {
			time.Sleep(retryWait)
		}
		if err = fetchPart(context.Background(), p, path, func(at int64) { o.mark("baixando", at) }); err == nil || errors.Is(err, errChanged) {
			break
		}
		log.Print("baixar a versão nova: ", err)
	}
	if errors.Is(err, errChanged) { // publicaram outra no meio do caminho
		os.Remove(path)
		o.forget()
		return errNet
	}
	if err != nil {
		if strings.Contains(err.Error(), "gravar no disco") {
			return errors.New("Não consegui gravar a versão nova. Veja se há espaço livre no disco e tente de novo.")
		}
		return errNet
	}
	o.mark("trocando", n.Tamanho)
	err = s.install(path, n.Versao)
	os.Remove(path)
	if errors.Is(err, errSeal) {
		o.forget()
	}
	return err
}

func (o *online) mark(step string, at int64) {
	o.mu.Lock()
	o.step, o.done = step, at
	o.mu.Unlock()
}

// forget faz a próxima procura perguntar de novo.
func (o *online) forget() {
	o.mu.Lock()
	o.at = time.Time{}
	o.mu.Unlock()
}

// releasePage abre no navegador a página para baixar à mão, quando a troca não deu certo.
func releasePage(w http.ResponseWriter, _ *http.Request) {
	if repo == "" {
		fail(w, 404, "Esta cópia do programa não tem página de download.")
		return
	}
	openURL("https://github.com/" + repo + "#baixar-e-usar")
	w.WriteHeader(204)
}
