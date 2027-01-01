package main

import (
	"encoding/json"
	"log"
	"os"
	"path/filepath"
	"syscall"
	"time"
	"unsafe"

	"github.com/jchv/go-webview2/pkg/edge"
	"golang.org/x/sys/windows"
)

var (
	destroyWin = user32.NewProc("DestroyWindow")
	postQuit   = user32.NewProc("PostQuitMessage")
	isWindow   = user32.NewProc("IsWindow")
)

// siteRest: quanto tempo a página fica guardada depois de escondida. Passou disso, ela sai da memória.
const siteRest = 3 * time.Minute

// siteWeb é o motor que desenha a página. No programa é o WebView2; nos testes, um de mentira.
type siteWeb interface {
	Embed(hwnd uintptr) bool
	Init(js string)
	Eval(js string)
	Navigate(url string)
	Resize()
	Show() error
	Hide() error
	Close()
}

type edgeWeb struct{ *edge.Chromium }

func newEdge(data string, heard func(string)) siteWeb {
	web := edge.NewChromium()
	web.DataPath = data // o mesmo navegador da tela: uma cópia só na memória, e o login fica guardado
	web.MessageCallback = heard
	return edgeWeb{web}
}

func (e edgeWeb) Embed(hwnd uintptr) bool {
	if !e.Chromium.Embed(hwnd) {
		return false
	}
	if s, err := e.GetSettings(); err == nil {
		_ = s.PutAreDevToolsEnabled(false)
		_ = s.PutIsStatusBarEnabled(false)
	}
	return true
}

func (e edgeWeb) Close() {
	if c := e.GetController(); c != nil {
		const closeAt = 24 // ICoreWebView2Controller::Close
		vt := *(**[closeAt + 1]uintptr)(unsafe.Pointer(c))
		syscall.SyscallN(vt[closeAt], uintptr(unsafe.Pointer(c)))
	}
}

// siteMark: existe enquanto a página está nascendo ou saindo. Se o programa cair nessa hora, ela fica,
// e na próxima vez esta versão abre o site no navegador em vez de cair de novo.
func siteMark(root string) string { return filepath.Join(root, "site-abrindo.txt") }

func siteFell(root string) bool {
	b, err := os.ReadFile(siteMark(root))
	return err == nil && string(b) == version
}

func (p *sitePage) careful(f func()) {
	_ = os.WriteFile(siteMark(p.root), []byte(version), 0o644)
	defer os.Remove(siteMark(p.root))
	f()
}

// sitePage é a página do site, uma janela filha por cima da do programa. Só a linha da janela mexe aqui.
type sitePage struct {
	parent uintptr
	root   string
	do     func(func())
	say    func(js string) // roda na tela do programa
	hwnd   uintptr
	make   func(data string, heard func(string)) siteWeb
	web    siteWeb
	last   string // onde a pessoa estava
	rest   *time.Timer
	born   bool // criando agora
	over   bool // o programa está fechando
}

func (p *sitePage) ask(a siteAsk) {
	switch a.Do {
	case "show":
		if p.rest != nil {
			p.rest.Stop()
			p.rest = nil
		}
		if p.web == nil {
			if a.URL != "" {
				p.last = a.URL
			}
			if !p.open(a) {
				return
			}
		} else if a.URL != "" {
			p.web.Navigate(a.URL)
		}
		setPos.Call(p.hwnd, 0, uintptr(a.X), uintptr(a.Y), uintptr(max(1, a.W)), uintptr(max(1, a.H)), 0x50) // por cima, sem ativar
		p.web.Resize()
		_ = p.web.Show()
	case "hide":
		if p.web == nil || p.rest != nil {
			return
		}
		_ = p.web.Hide()
		showWin.Call(p.hwnd, 0)
		p.rest = time.AfterFunc(siteRest, func() { p.do(p.close) })
	case "go":
		if p.web != nil {
			p.web.Navigate(a.URL)
		}
	case "back":
		p.eval("history.back()")
	case "reload":
		p.eval("location.reload()")
	case "mark":
		if json.Valid(a.List) {
			p.eval("window.d4bMark && d4bMark(" + string(a.List) + ")")
		}
	}
}

func (p *sitePage) eval(js string) {
	if p.web != nil {
		p.web.Eval(js)
	}
}

func (p *sitePage) open(a siteAsk) (ok bool) {
	if p.born {
		return false
	}
	p.born = true
	defer func() {
		p.born = false
		if e := recover(); e != nil {
			log.Print("diablo.trade: ", e)
			ok = false
			if alive, _, _ := isWindow.Call(p.parent); p.over || alive == 0 { // fecharam o programa no meio: o pedido de sair continua valendo
				postQuit.Call(0)
			} else {
				p.failed()
			}
		}
		p.do(func() {}) // o que chegou enquanto a página nascia ficou na fila
	}()
	static, _ := windows.UTF16PtrFromString("STATIC")
	p.hwnd, _, _ = createWin.Call(0, uintptr(unsafe.Pointer(static)), 0, 0x56000104, // filha, visível, fundo preto
		uintptr(a.X), uintptr(a.Y), uintptr(max(1, a.W)), uintptr(max(1, a.H)), p.parent, 0, 0, 0)
	if p.hwnd == 0 {
		return false
	}
	p.careful(func() {
		web := p.make(filepath.Join(p.root, "janela"), p.heard)
		if !web.Embed(p.hwnd) {
			p.failed()
			return
		}
		p.web = web
		if js, err := webFS.ReadFile("web/site-trade.js"); err == nil {
			web.Init(string(js))
		}
		if p.last == "" {
			p.last = tradeHome
		}
		web.Resize()
		web.Navigate(p.last)
	})
	return p.web != nil
}

// failed: sem a página aqui dentro, a tela passa a abrir o site no navegador.
func (p *sitePage) failed() {
	destroyWin.Call(p.hwnd)
	p.web, p.hwnd = nil, 0
	p.say(`siteSays('{"k":"fail"}')`)
}

// heard: o que a página contou. É texto de fora, e a tela trata tudo como texto.
func (p *sitePage) heard(msg string) {
	if len(msg) > 400<<10 {
		return
	}
	var m struct{ K, U string }
	if json.Unmarshal([]byte(msg), &m) != nil {
		return
	}
	if m.K == "at" && tradeURL(m.U) {
		p.last = m.U
	}
	b, _ := json.Marshal(msg)
	p.say("siteSays(" + string(b) + ")")
}

func (p *sitePage) close() {
	if p.web == nil || p.rest == nil { // voltou a aparecer nesse meio tempo
		return
	}
	p.rest = nil
	p.careful(p.web.Close)
	destroyWin.Call(p.hwnd)
	p.web, p.hwnd = nil, 0
}
