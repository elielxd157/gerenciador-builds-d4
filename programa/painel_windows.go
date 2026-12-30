package main

import (
	"encoding/json"
	"image"
	"os"
	"path/filepath"
	"sync/atomic"
	"unsafe"

	"golang.org/x/sys/windows"
)

// O programa por cima do jogo: a própria janela vira um painel do lado da tela, e a mesma tecla a devolve ao lugar de antes.
var (
	getPlace   = user32.NewProc("GetWindowPlacement")
	setPlace   = user32.NewProc("SetWindowPlacement")
	windowRect = user32.NewProc("GetWindowRect")
	setLong    = user32.NewProc("SetWindowLongPtrW")
	callProc   = user32.NewProc("CallWindowProcW")
)

type winPlace struct {
	size, flags, show uint32
	min, max          point
	normal            rect
}

// area é onde o painel fica, em partes da tela do jogo.
type area struct{ X, Y, W, H float64 }

type overGame struct {
	hwnd  uintptr
	scale float64
	file  string // guarda o lugar que a pessoa escolheu
	do    func(func())
	tell  func(on bool)
	open  atomic.Bool
	away  int // só a linha das teclas mexe
	// Daqui para baixo, só a linha da janela mexe
	was  winPlace
	game uintptr
	at   area
	old  uintptr // o que tratava as mensagens da janela
}

var panel overGame

// on: o painel está aberto e é a janela da frente.
func (p *overGame) on(front uintptr) bool { return p.open.Load() && front == p.hwnd }

func (p *overGame) start(hwnd uintptr, scale float64, root string, do func(func()), tell func(bool)) {
	p.hwnd, p.scale, p.file, p.do, p.tell = hwnd, scale, filepath.Join(root, "sobre-o-jogo.json"), do, tell
	if b, err := os.ReadFile(p.file); err == nil {
		_ = json.Unmarshal(b, &p.at)
	}
	// Fechar ou minimizar o painel volta para o jogo, em vez de fechar o programa no meio da partida
	p.old, _, _ = setLong.Call(hwnd, ^uintptr(3), windows.NewCallback(func(h, msg, w, l uintptr) uintptr {
		if p.open.Load() && (msg == 0x10 || msg == 0x112 && w&0xFFF0 == 0xF020) { // WM_CLOSE, SC_MINIMIZE
			p.shut(true)
			return 0
		}
		r, _, _ := callProc.Call(p.old, h, msg, w, l)
		return r
	}))
}

func (p *overGame) flip() {
	p.do(func() {
		if p.open.Load() {
			p.shut(true)
		} else {
			p.show()
		}
	})
}

// place diz onde o painel fica dentro do jogo: no lugar que a pessoa deixou ou, da primeira vez, encostado à direita.
func (a area) place(game image.Rectangle, scale float64) image.Rectangle {
	w, h := float64(game.Dx()), float64(game.Dy())
	least := min(440*scale, w)
	if a.W <= 0 || a.H <= 0 || a.X < -0.5 || a.X > 0.95 || a.Y < -0.05 || a.Y > 0.9 {
		wide := max(least, w*0.34)
		a = area{1 - wide/w - 0.01, 0.04, wide / w, 0.9}
	}
	x, y := game.Min.X+int(a.X*w), game.Min.Y+int(a.Y*h)
	return image.Rect(x, y, x+int(max(least, a.W*w)), y+int(max(min(480*scale, h), a.H*h)))
}

func (p *overGame) show() {
	r, front := gameRect()
	if !front {
		return
	}
	p.game, _, _ = getFront.Call()
	p.was = winPlace{size: uint32(unsafe.Sizeof(p.was))}
	if ok, _, _ := getPlace.Call(p.hwnd, uintptr(unsafe.Pointer(&p.was))); ok == 0 {
		return
	}
	p.open.Store(true)
	showWin.Call(p.hwnd, 1) // sai de minimizada ou de tela cheia
	to := p.at.place(r, p.scale)
	setPos.Call(p.hwnd, ^uintptr(0), uintptr(to.Min.X), uintptr(to.Min.Y), uintptr(to.Dx()), uintptr(to.Dy()), 0x40)
	if affinity.Find() == nil {
		affinity.Call(p.hwnd, 0x11) // a leitura da tela enxerga o jogo por baixo
	}
	setFront.Call(p.hwnd)
	p.tell(true)
}

// shut devolve a janela ao lugar de antes. back: a vez volta para o jogo; sem isso, a pessoa já foi para outro programa.
func (p *overGame) shut(back bool) {
	if !p.open.Load() {
		return
	}
	p.keep()
	p.open.Store(false)
	if affinity.Find() == nil {
		affinity.Call(p.hwnd, 0)
	}
	const still = 0x13                                  // sem mover, sem mudar de tamanho, sem ativar
	setPos.Call(p.hwnd, ^uintptr(1), 0, 0, 0, 0, still) // deixa de ficar por cima de tudo
	switch p.was.show {
	case 2:
		p.was.show = 7 // minimizada, sem ativar
	case 1:
		p.was.show = 4
	}
	setPlace.Call(p.hwnd, uintptr(unsafe.Pointer(&p.was)))
	behind := p.game
	if back {
		setFront.Call(p.game)
	} else {
		behind, _, _ = getFront.Call()
	}
	if behind != 0 && behind != p.hwnd {
		setPos.Call(p.hwnd, behind, 0, 0, 0, 0, still)
	}
	p.tell(false)
}

// keep guarda o lugar do painel, se a pessoa mexeu nele.
func (p *overGame) keep() {
	var c, w rect
	var o point
	if ok, _, _ := clientRect.Call(p.game, uintptr(unsafe.Pointer(&c))); ok == 0 || c.r < 300 || c.b < 300 {
		return
	}
	toScreen.Call(p.game, uintptr(unsafe.Pointer(&o)))
	if z, _, _ := isIconic.Call(p.hwnd); z != 0 {
		return
	}
	windowRect.Call(p.hwnd, uintptr(unsafe.Pointer(&w)))
	gw, gh := float64(c.r), float64(c.b)
	p.at = area{float64(w.l-o.x) / gw, float64(w.t-o.y) / gh, float64(w.r-w.l) / gw, float64(w.b-w.t) / gh}
	if b, err := json.Marshal(p.at); err == nil {
		_ = writeAtomic(p.file, b)
	}
}

// watch roda no relógio das teclas: se a pessoa foi para outro programa, o painel sai de cima.
func (p *overGame) watch() {
	if !p.open.Load() {
		p.away = 0
		return
	}
	front, _, _ := getFront.Call()
	_, game := gameRect()
	if front == 0 || front == p.hwnd || game || front == askBox.hwnd || ownWindow(front) {
		p.away = 0
		return
	}
	if p.away++; p.away == 4 { // perto de um segundo: janelas que só piscam não contam
		p.do(func() { p.shut(false) })
	}
}

// ownWindow: as caixas de mensagem e de escolher arquivo são deste programa.
func ownWindow(h uintptr) bool {
	var pid uint32
	windows.GetWindowThreadProcessId(windows.HWND(h), &pid)
	return pid == windows.GetCurrentProcessId()
}
