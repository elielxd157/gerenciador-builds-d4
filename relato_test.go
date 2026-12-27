package main

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestScrub(t *testing.T) {
	for in, want := range map[string]string{
		`open C:\Users\Fulano\AppData\Roaming\x.json: Acesso negado`: `open C:\Users\…\AppData\Roaming\x.json: Acesso negado`,
		`{"p":"c:\\Users\\Maria\\x"}`:                                `{"p":"c:\\Users\\…\\x"}`,
		"/home/ze/builds e fulano.silva@exemplo.com.br":              "/home/…/builds e …",
		"procura de versão nova: sem rede":                           "procura de versão nova: sem rede",
	} {
		if got := scrub(in); got != want {
			t.Errorf("%s: %s", in, got)
		}
	}
}

func TestReport(t *testing.T) {
	t.Setenv("D4BUILDS_NO_BROWSER", "1")
	root := t.TempDir()
	s := &server{dir: filepath.Join(root, "builds")}
	do := func(m, body string) *httptest.ResponseRecorder {
		w := httptest.NewRecorder()
		s.report(w, httptest.NewRequest(m, "/api/report", strings.NewReader(body)))
		return w
	}
	if w := do(http.MethodGet, ""); w.Code != 200 || !strings.Contains(w.Body.String(), `"erros":[]`) {
		t.Fatal(w.Code, w.Body.String())
	}
	os.WriteFile(filepath.Join(root, "erros.log"), []byte(strings.Repeat("velho\n", 5000)+"2026/12/27 cópia do dia: C:\\Users\\Fulano\\x\n"+strings.Repeat("ã", 400)+"\n"), 0o644)
	b := do(http.MethodGet, "").Body.String()
	if strings.Contains(b, "Fulano") || !strings.Contains(b, "cópia do dia") || strings.Count(b, "ã") != 220 || strings.Count(b, "velho") != 4 {
		t.Fatal(b)
	}
	if w := do(http.MethodPost, `{"titulo":" ","texto":"x"}`); w.Code != 400 {
		t.Fatal(w.Code)
	}
	if w := do(http.MethodPost, `{"titulo":"Mapa não abre","texto":"curto"}`); !strings.Contains(w.Body.String(), `"colar":false`) {
		t.Fatal(w.Body.String())
	}
	if w := do(http.MethodPost, `{"titulo":"Mapa","texto":"`+strings.Repeat("ação ", 200)+`"}`); !strings.Contains(w.Body.String(), `"colar":true`) {
		t.Fatal(w.Body.String())
	}
	if u := issueLink("Olá & tchau", "a\nb#c"); !strings.HasPrefix(u, "https://github.com/"+repo+"/issues/new?body=a%0Ab%23c&title=Ol%C3%A1+%26+tchau") {
		t.Fatal(u)
	}
}
