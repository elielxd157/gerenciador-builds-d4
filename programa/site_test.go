package main

import (
	"net/http/httptest"
	"strings"
	"testing"
)

func TestSiteDentroDoPrograma(t *testing.T) {
	for u, ok := range map[string]bool{tradeHome: true, tradeHome + "?uniqueItem=yens-blessing": true, "http://diablo.trade/": false, "https://diablo.trade.evil.com/": false, "https://evil.com/?https://diablo.trade": false,
		"https://diablo.trade@evil.com/": false, "https://a@diablo.trade/": false, "https://diablo.trade:444/": false, "javascript:alert(1)": false, "//diablo.trade/": false, "": false} {
		if tradeURL(u) != ok {
			t.Error(u, !ok)
		}
	}
	s, _ := newServer(t.TempDir())
	do := func(method, body string) (int, string) {
		w := httptest.NewRecorder()
		s.trade(w, httptest.NewRequest(method, "/api/site", strings.NewReader(body)))
		return w.Code, strings.TrimSpace(w.Body.String())
	}
	if _, b := do("GET", ""); b != `{"ok":false}` {
		t.Error("sem janela", b)
	}
	if c, _ := do("POST", `{"do":"show"}`); c != 501 {
		t.Error("sem janela", c)
	}
	var got []siteAsk
	s.site = func(a siteAsk) { got = append(got, a) }
	if _, b := do("GET", ""); b != `{"ok":true}` {
		t.Error("com janela", b)
	}
	if c, _ := do("POST", `{"do":"show","x":10,"y":20,"w":300,"h":400,"url":"https://diablo.trade/listings/items"}`); c != 204 || len(got) != 1 || got[0].X != 10 || got[0].H != 400 || got[0].URL != tradeHome {
		t.Error("mostrar", c, got)
	}
	for _, b := range []string{"", "x", `{"do":"apagar"}`, `{"do":"go","url":"https://evil.com/"}`, `{"do":"show","url":"file:///c:/"}`, `{"do":"mark","list":"` + strings.Repeat("a", 70<<10) + `"}`} {
		if c, _ := do("POST", b); c != 400 {
			t.Error("deveria recusar", b[:min(40, len(b))], c)
		}
	}
	if len(got) != 1 {
		t.Error("passou pedido ruim", got)
	}
}
