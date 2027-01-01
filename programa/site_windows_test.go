package main

import (
	"errors"
	"os"
	"strings"
	"testing"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
)

// fakeWeb anota o que o programa pediu, no lugar do motor de verdade.
type fakeWeb struct {
	log   *[]string
	heard func(string)
	embed func() bool
}

func (f fakeWeb) add(s string)         { *f.log = append(*f.log, s) }
func (f fakeWeb) Embed(h uintptr) bool { f.add("nasce"); return f.embed() }
func (f fakeWeb) Init(js string)       { f.add("roteiro") }
func (f fakeWeb) Eval(js string)       { f.add(js) }
func (f fakeWeb) Navigate(u string)    { f.add("vai " + u) }
func (f fakeWeb) Resize()              { f.add("cabe") }
func (f fakeWeb) Show() error          { f.add("mostra"); return nil }
func (f fakeWeb) Hide() error          { f.add("esconde"); return nil }
func (f fakeWeb) Close()               { f.add("fecha") }

func TestPaginaDoSite(t *testing.T) {
	visible, parentOf := user32.NewProc("IsWindowVisible"), user32.NewProc("GetParent")
	hwnd, post := testWindow("Programa", 60, 40, 900, 600)
	on := func(f func()) { // roda na janela e espera
		done := make(chan bool)
		post(func() { defer close(done); f() })
		select {
		case <-done:
		case <-time.After(5 * time.Second):
			t.Fatal("a janela parou de responder")
		}
	}
	var log, said []string
	embed, heard := func() bool { return true }, func(string) {}
	p := &sitePage{parent: hwnd, root: t.TempDir(), say: func(js string) { said = append(said, js) }}
	p.do = post
	p.make = func(data string, h func(string)) siteWeb {
		if !strings.HasSuffix(data, "janela") {
			t.Error("login em outro lugar", data)
		}
		heard = h
		return fakeWeb{&log, h, func() bool {
			if _, err := os.Stat(siteMark(p.root)); err != nil {
				t.Error("nasce sem a marca", err)
			}
			return embed()
		}}
	}
	is := func(h uintptr, f *windows.LazyProc) bool { r, _, _ := f.Call(h); return r != 0 }
	show := siteAsk{Do: "show", X: 300, Y: 50, W: 500, H: 400}
	ask := func(a siteAsk) { on(func() { p.ask(a) }) }

	// mostrar: janela filha, no lugar pedido
	ask(show)
	h := p.hwnd
	if up, _, _ := parentOf.Call(h); h == 0 || up != hwnd || !is(h, visible) {
		t.Fatal("a página não apareceu dentro da janela", h)
	}
	if r := strings.Join(log, "|"); r != "nasce|roteiro|cabe|vai "+tradeHome+"|cabe|mostra" {
		t.Error("ordem", r)
	}
	if siteFell(p.root) {
		t.Error("a marca ficou")
	}
	siteShot(t, h, hwnd)
	// o que a página conta chega na tela como texto, e o lugar fica anotado
	on(func() {
		heard(`{"k":"at","u":"https://diablo.trade/listings/items?equipment=ring"}`)
		heard(`{"k":"at","u":"https://outro.com/"}`)
		heard("lixo")
		heard(`{"k":"x","u":"` + strings.Repeat("a", 400<<10) + `"}`)
	})
	if len(said) != 2 || p.last != "https://diablo.trade/listings/items?equipment=ring" || !strings.HasPrefix(said[0], `siteSays("{\"k\"`) {
		t.Error("recados", len(said), p.last)
	}
	// etiquetas: só lista de verdade
	log = nil
	ask(siteAsk{Do: "mark", List: []byte(`[{"i":1}]`)})
	ask(siteAsk{Do: "mark", List: []byte(`[];alert(1)`)})
	if len(log) != 1 || log[0] != `window.d4bMark && d4bMark([{"i":1}])` {
		t.Error("etiquetas", log)
	}
	// esconder e voltar antes do descanso: a mesma página
	ask(siteAsk{Do: "hide"})
	if is(h, visible) || p.rest == nil {
		t.Error("não escondeu")
	}
	ask(show)
	if p.hwnd != h || !is(h, visible) || p.rest != nil {
		t.Error("não voltou a mesma")
	}
	on(p.close) // um descanso atrasado não fecha a página que voltou
	if p.web == nil {
		t.Error("fechou com a pessoa olhando")
	}
	// descanso: sai da memória e depois reabre onde estava
	ask(siteAsk{Do: "hide"})
	log = nil
	on(p.close)
	if p.web != nil || is(h, isWindow) || len(log) != 1 || log[0] != "fecha" {
		t.Error("não saiu da memória", log)
	}
	log = nil
	ask(show)
	if !strings.Contains(strings.Join(log, "|"), "|vai https://diablo.trade/listings/items?equipment=ring|") {
		t.Error("reabriu em outro lugar", log)
	}
	// falhas: o programa continua, e a tela fica sabendo
	for name, f := range map[string]func() bool{"recusou": func() bool { return false }, "quebrou": func() bool { panic(errors.New("sem motor")) }} {
		ask(siteAsk{Do: "hide"})
		on(p.close)
		said, embed = nil, f
		ask(show)
		if p.web != nil || p.hwnd != 0 || len(said) != 1 || !strings.Contains(said[0], "fail") || siteFell(p.root) || !is(hwnd, isWindow) {
			t.Error(name, said, p.hwnd)
		}
	}
	on(func() {}) // a fila da janela continua andando
	// o programa caiu enquanto a página nascia: esta versão não tenta de novo, a próxima sim
	os.WriteFile(siteMark(p.root), []byte(version), 0o644)
	if !siteFell(p.root) {
		t.Error("esqueceu a queda")
	}
	os.WriteFile(siteMark(p.root), []byte("outra"), 0o644)
	if siteFell(p.root) {
		t.Error("a versão nova deveria tentar")
	}
}

// siteShot espera a foto quando o roteiro do Wine pede.
func siteShot(t *testing.T, h, parent uintptr) {
	dir := os.Getenv("D4BUILDS_PAINEL")
	if dir == "" {
		return
	}
	var r, c [4]int32
	windowRect.Call(h, uintptr(unsafe.Pointer(&r)))
	windowRect.Call(parent, uintptr(unsafe.Pointer(&c)))
	t.Log("lugar da página", r, "da janela", c)
	if r[2]-r[0] != 500 || r[3]-r[1] != 400 || r[0]-c[0] < 300 || r[0]-c[0] > 315 {
		t.Error("lugar errado")
	}
	os.WriteFile(dir+`\foto-site`, nil, 0o644)
	time.Sleep(900 * time.Millisecond)
}
