package main

import (
	"archive/zip"
	"bytes"
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"testing"
)

func sealData(key ed25519.PrivateKey, v string, format int, files map[string]string) (news, z []byte) {
	var b bytes.Buffer
	w := zip.NewWriter(&b)
	for n, c := range files {
		f, _ := w.Create(n)
		f.Write([]byte(c))
	}
	w.Close()
	sum := sha256.Sum256(b.Bytes())
	d, _ := json.Marshal(dataNews{v, format, int64(b.Len()), hex.EncodeToString(sum[:])})
	news, _ = json.Marshal(map[string]string{"dados": string(d), "assinatura": base64.StdEncoding.EncodeToString(ed25519.Sign(key, append([]byte("d4builds-dados|"), d...)))})
	return news, b.Bytes()
}

func season(v string) map[string]string {
	return map[string]string{"temporada.js": `const TEMPORADA = { v: "` + v + `", n: 17 };`, "unicos-dados.js": "novo " + v, "main.js": "alert(1)", "../fora.js": "x"}
}

func TestDadosDaTemporada(t *testing.T) {
	f := startSite(t)
	pub, key, _ := ed25519.GenerateKey(nil)
	oldK, oldS := versionKey, stamp
	versionKey, stamp = base64.StdEncoding.EncodeToString(pub), "202612010000"
	defer func() { versionKey, stamp = oldK, oldS }()
	root := t.TempDir()
	open := func() (*server, http.Handler) {
		s, err := newServer(root)
		if err != nil {
			t.Fatal(err)
		}
		return s, s.handler("127.0.0.1:47114")
	}
	get := func(h http.Handler, path string) string {
		r := httptest.NewRequest("GET", "http://127.0.0.1:47114"+path, nil)
		r.Header.Set(appHeader, "1")
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w.Body.String()
	}
	f.more = map[string][]byte{}
	put := func(v string, format int, key ed25519.PrivateKey) {
		n, z := sealData(key, v, format, season(v))
		f.more["/dono/prog/versoes/dados/dados.json"], f.more["/dono/prog/versoes/dados/"+v+".zip"] = n, z
	}
	s, h := open()
	base := s.game.v
	if !stampRe.MatchString(base) || !strings.Contains(get(h, "/temporada.js"), base) {
		t.Fatal("os dados do programa não dizem a versão", base)
	}
	if got := get(h, "/api/dados?v="+base); !strings.Contains(got, `"v":"`+base+`"`) { // nada publicado
		t.Error(got)
	}
	// Assinatura de outra chave, formato que este programa não conhece e versão mais antiga ficam de fora
	_, other, _ := ed25519.GenerateKey(nil)
	for name, p := range map[string]func(){"outra chave": func() { put("203001010000", 1, other) }, "outro formato": func() { put("203001010000", 2, key) }, "mais antiga": func() { put("202001010000", 1, key) },
		"zip trocado": func() { put("203001010000", 1, key); f.more["/dono/prog/versoes/dados/203001010000.zip"][40] ^= 1 }} {
		p()
		s, h = open()
		if got := get(h, "/api/dados?v="+base); !strings.Contains(got, `"v":"`+base+`"`) || strings.Contains(get(h, "/temporada.js"), "n: 17") {
			t.Error(name, got)
		}
	}
	// Dados bons: entram na hora para a próxima abertura da tela e continuam depois de fechar o programa
	put("203001010000", 1, key)
	s, h = open()
	if got := get(h, "/api/dados?v="+base); !strings.Contains(got, `"v":"203001010000"`) {
		t.Fatal(got)
	}
	if got := get(h, "/unicos-dados.js"); got != "novo 203001010000" {
		t.Error("não usou os dados novos", got)
	}
	if got := get(h, "/main.js"); strings.Contains(got, "alert") {
		t.Error("arquivo fora da lista entrou")
	}
	if !strings.Contains(get(h, "/app.js"), "use strict") {
		t.Error("o resto da tela sumiu")
	}
	get(h, "/api/dados?v=203001010000") // a tela abriu bem com eles
	f.down = true
	for i := 0; i < 4; i++ {
		_, h = open()
		if get(h, "/unicos-dados.js") != "novo 203001010000" {
			t.Fatal("esqueceu os dados novos", i)
		}
		get(h, "/api/dados?v=203001010000")
	}
	// Um pacote que quebra a tela: ela não conta que abriu, e na terceira vez valem os dados do programa
	for i := 0; i < 3; i++ {
		s, h = open()
	}
	if s.game.v != base || strings.Contains(get(h, "/temporada.js"), "n: 17") {
		t.Error("ficou preso em dados que não abrem", s.game.v)
	}
	f.down = false
	if got := get(h, "/api/dados?v="+base); !strings.Contains(got, `"v":"`+base+`"`) {
		t.Error("baixou de novo os dados que não abrem", got)
	}
	put("203001020000", 1, key) // conserto publicado
	s, h = open()
	if got := get(h, "/api/dados?v="+base); !strings.Contains(got, "203001020000") {
		t.Error("não pegou o conserto", got)
	}
}

// A ferramenta que assina e o programa precisam concordar no formato e na lista de arquivos.
func TestListaDosDados(t *testing.T) {
	b, err := os.ReadFile(filepath.Join("tools", "assinar", "main.go"))
	if err != nil {
		t.Fatal(err)
	}
	line := regexp.MustCompile(`var dataFiles = .*`).Find(b)
	var got, want []string
	for _, m := range regexp.MustCompile(`"([\w.-]+)"`).FindAllSubmatch(line, -1) {
		got = append(got, string(m[1]))
	}
	for n := range dataFiles {
		want = append(want, n)
		if _, err := webFS.ReadFile("web/" + n); err != nil {
			t.Error("não existe", n)
		}
	}
	sort.Strings(got)
	sort.Strings(want)
	if strings.Join(got, " ") != strings.Join(want, " ") {
		t.Error(got, want)
	}
	if m := regexp.MustCompile(`const dataFormat = (\d+)`).FindSubmatch(b); m == nil || string(m[1]) != "1" || dataFormat != 1 {
		t.Error("formatos diferentes")
	}
}
