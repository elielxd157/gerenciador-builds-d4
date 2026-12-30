package main

import (
	"crypto/ed25519"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func sealNews(key ed25519.PrivateKey, v string, size int64) []byte {
	d, _ := json.Marshal(news{Versao: v, Tamanho: size, Novidades: []string{"Coisa nova"}})
	b, _ := json.Marshal(map[string]string{"dados": string(d), "assinatura": base64.StdEncoding.EncodeToString(ed25519.Sign(key, append([]byte("d4builds-aviso|"), d...)))})
	return b
}

// fakeSite faz o papel do GitHub, com um desvio no caminho para o arquivo.
type fakeSite struct {
	news, zip []byte
	stamp     string
	asked     int
	cuts      int
	down      bool
	more      map[string][]byte // outros arquivos
}

func startSite(t *testing.T) *fakeSite {
	t.Helper()
	f := &fakeSite{}
	srv := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if f.down {
			http.Error(w, "fora do ar", 503)
			return
		}
		if b := f.more[r.URL.Path]; b != nil {
			w.Write(b)
			return
		}
		switch r.URL.Path {
		case "/dono/prog/versoes/versao.json":
			f.asked++
			http.Redirect(w, r, "/arquivos/versao.json", 302)
		case "/dono/prog/versoes/" + f.stamp + "/GerenciadorBuildsD4.zip":
			http.Redirect(w, r, "/arquivos/prog.zip", 302)
		case "/arquivos/versao.json":
			w.Write(f.news)
		case "/arquivos/prog.zip":
			if f.cuts > 0 {
				f.cuts--
				w.Header().Set("Content-Length", fmt.Sprint(len(f.zip)))
				w.Write(f.zip[:len(f.zip)/2])
				w.(http.Flusher).Flush()
				panic(http.ErrAbortHandler)
			}
			http.ServeContent(w, r, "", time.Time{}, strings.NewReader(string(f.zip)))
		default:
			http.NotFound(w, r)
		}
	}))
	oldS, oldR, oldH, oldT, oldW := filesURL, repo, packHost, packClient.Transport, retryWait
	filesURL, repo, retryWait = srv.URL+"/", "dono/prog", 5*time.Millisecond
	packHost = func(u *url.URL) bool { return strings.HasPrefix(u.String(), srv.URL) }
	packClient.Transport = srv.Client().Transport
	t.Cleanup(func() {
		srv.Close()
		filesURL, repo, packHost, packClient.Transport, retryWait = oldS, oldR, oldH, oldT, oldW
	})
	return f
}

func (f *fakeSite) publish(t *testing.T, key ed25519.PrivateKey, said, real string) {
	t.Helper()
	p := filepath.Join(t.TempDir(), "x.zip")
	makeZip(t, p, real, []byte("exe "+strings.Repeat(real, 3000)), key, time.Hour)
	f.zip, _ = os.ReadFile(p)
	f.stamp, f.news = said, sealNews(key, said, int64(len(f.zip)))
}

func TestNewsFromGitHub(t *testing.T) {
	key, f := withKey(t, "202612250900"), startSite(t)
	see := func() *news { o := &online{}; return o.check() }
	if f.news = []byte("Not Found"); see() != nil {
		t.Error("resposta que não é aviso")
	}
	f.publish(t, key, "202612250900", "202612250900")
	if see() != nil {
		t.Error("a mesma versão")
	}
	f.publish(t, key, "202612240900", "202612240900")
	if see() != nil {
		t.Error("versão mais antiga")
	}
	_, thief, _ := ed25519.GenerateKey(nil)
	f.publish(t, thief, "202912310000", "202912310000")
	if see() != nil {
		t.Error("aviso assinado por outra pessoa")
	}
	f.publish(t, key, "202612270900", "202612270900")
	if n := see(); n == nil || n.Versao != "202612270900" || n.Novidades[0] != "Coisa nova" {
		t.Error("não achou", n)
	}
	if f.down = true; see() != nil {
		t.Error("site fora do ar")
	}
	// Não pergunta de novo a cada clique, e uma falha não apaga o que já sabia
	f.down, f.asked = false, 0
	o := &online{}
	o.check()
	o.check()
	if f.asked != 1 {
		t.Error("perguntou", f.asked)
	}
	f.down, o.at = true, time.Now().Add(-time.Hour)
	if o.check() == nil {
		t.Error("esqueceu a versão nova")
	}
	repo = ""
	if o.check() != nil || o.on() {
		t.Error("sem repositório não procura")
	}
}

func upgradeState(s *server) map[string]any {
	w := httptest.NewRecorder()
	s.upgrade(w, httptest.NewRequest("GET", "/api/update/rede", nil))
	m := map[string]any{}
	json.Unmarshal(w.Body.Bytes(), &m)
	return m
}

// A troca de verdade recusa a pasta temporária, que é onde os testes rodam: chegar nesse erro prova que baixou e conferiu tudo.
func TestUpgrade(t *testing.T) {
	key, f := withKey(t, "202612250900"), startSite(t)
	t.Setenv("D4BUILDS_DOWNLOADS", t.TempDir())
	s, _ := newServer(t.TempDir())
	start := func() int {
		w := httptest.NewRecorder()
		s.upgrade(w, httptest.NewRequest("POST", "/api/update/rede", nil))
		return w.Code
	}
	wait := func() string {
		for i := 0; i < 400 && upgradeState(s)["busy"] != false; i++ {
			time.Sleep(10 * time.Millisecond)
		}
		return upgradeState(s)["err"].(string)
	}
	if start() != 409 {
		t.Error("não há versão nova")
	}
	f.publish(t, key, "202612270900", "202612270900")
	f.cuts = 2
	s.net.check()
	w := httptest.NewRecorder()
	s.update(w, httptest.NewRequest("GET", "/api/update", nil))
	if !strings.Contains(w.Body.String(), `"27/12 09:00"`) || !strings.Contains(w.Body.String(), "Coisa nova") {
		t.Error(w.Body.String())
	}
	if c := start(); c != 204 {
		t.Fatal(c)
	}
	if e := wait(); !strings.Contains(e, "Extraia") {
		t.Fatal("devia baixar e chegar na troca: ", e)
	}
	if n, _ := filepath.Glob(filepath.Join(s.cache, "versao-*")); len(n) > 0 {
		t.Error("sobrou", n)
	}
	// O aviso diz uma versão e o zip é outra: trocar assim faria o programa pedir atualização para sempre
	f.publish(t, key, "202612280900", "202612260900")
	s.net.forget()
	s.net.check()
	start()
	if e := wait(); e != errSeal.Error() {
		t.Error(e)
	}
	// Sem internet no meio
	f.publish(t, key, "202612290900", "202612290900")
	s.net.forget()
	s.net.check()
	f.down = true
	start()
	if e := wait(); e != errNet.Error() {
		t.Error(e)
	}
	if s.up.next != "" {
		t.Error("não devia ter trocado")
	}
	// O zip já baixado à mão serve, sem usar a internet
	makeZip(t, filepath.Join(downloads(), "GerenciadorBuildsD4.zip"), "202612290900", []byte("x"), key, time.Hour)
	start()
	if e := wait(); !strings.Contains(e, "Extraia") {
		t.Error("devia usar o zip da pasta Downloads: ", e)
	}
}
