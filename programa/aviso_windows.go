package main

import (
	"errors"
	"fmt"
	"image"
	"runtime"
	"sync"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
)

var (
	regClass   = user32.NewProc("RegisterClassExW")
	createWin  = user32.NewProc("CreateWindowExW")
	defProc    = user32.NewProc("DefWindowProcW")
	getMsg     = user32.NewProc("GetMessageW")
	dispatch   = user32.NewProc("DispatchMessageW")
	postMsg    = user32.NewProc("PostMessageW")
	setPos     = user32.NewProc("SetWindowPos")
	setLayered = user32.NewProc("SetLayeredWindowAttributes")
	affinity   = user32.NewProc("SetWindowDisplayAffinity")
	beginPaint = user32.NewProc("BeginPaint")
	endPaint   = user32.NewProc("EndPaint")
	fillRect   = user32.NewProc("FillRect")
	drawText   = user32.NewProc("DrawTextW")
	invalidate = user32.NewProc("InvalidateRect")
	setTimer   = user32.NewProc("SetTimer")
	beep       = user32.NewProc("MessageBeep")
	newFont    = gdi32.NewProc("CreateFontW")
	newBrush   = gdi32.NewProc("CreateSolidBrush")
	setBkMode  = gdi32.NewProc("SetBkMode")
	setColor   = gdi32.NewProc("SetTextColor")
)

const (
	noticeClass = "D4BuildsAviso"
	wmRefresh   = 0x8001 // WM_APP+1
	keyColor    = 0x030201
)

type wndClass struct {
	size, style               uint32
	proc                      uintptr
	clsExtra, wndExtra        int32
	inst, icon, cursor, brush uintptr
	menu, name                *uint16
	iconSm                    uintptr
}
type winMsg struct {
	hwnd uintptr
	msg  uint32
	w, l uintptr
	time uint32
	pt   point
	_    uint32
}
type paintStruct struct {
	dc      uintptr
	erase   int32
	r       rect
	restore int32
	inc     int32
	_       [32]byte
}

// Cores em BGR, como o Windows pede
var tones = map[string]uint32{"good": 0x74C75F, "warn": 0x3A91F0, "bad": 0x9CA6B0, "hell": 0x5560E8, "boss": 0x71B8D9, "legion": 0xF58BC0, "ia": 0xE6C27A}

type card struct {
	n           notice
	box         rect
	title, text rect
	rows        []cardRow
}
type cardRow struct{ label, text rect }

var overlay struct {
	once  sync.Once
	hwnd  uintptr
	err   error
	k     float64 // tamanho em relação a uma tela de 1080 linhas
	cards []card  // só a linha da janela mexe
	shown bool
	last  string
}

// gameRect devolve a área do jogo, se ele for a janela da frente.
func gameRect() (image.Rectangle, bool) {
	h, _, _ := getFront.Call()
	if h == 0 {
		return image.Rectangle{}, false
	}
	var t [64]uint16
	getText.Call(h, uintptr(unsafe.Pointer(&t[0])), uintptr(len(t)))
	if !isGame(windows.UTF16ToString(t[:])) {
		return image.Rectangle{}, false
	}
	var c rect
	var o point
	clientRect.Call(h, uintptr(unsafe.Pointer(&c)))
	toScreen.Call(h, uintptr(unsafe.Pointer(&o)))
	r := image.Rect(int(o.x), int(o.y), int(o.x+c.r), int(o.y+c.b))
	return r, r.Dy() >= 300
}

func noticeFont(px float64, bold bool) uintptr {
	weight := uintptr(400)
	if bold {
		weight = 600
	}
	name, _ := windows.UTF16PtrFromString("Segoe UI")
	f, _, _ := newFont.Call(uintptr(int32(-px)), 0, 0, 0, weight, 0, 0, 0, 1, 0, 0, 5, 0, uintptr(unsafe.Pointer(name)))
	return f
}

// textOut escreve com quebra de linha; com só medir, devolve a altura.
func textOut(dc uintptr, s string, r *rect, measure bool) {
	if s == "" {
		r.b = r.t
		return
	}
	u, err := windows.UTF16FromString(s)
	if err != nil {
		r.b = r.t
		return
	}
	flags := uintptr(0x10 | 0x800) // quebra de linha, sem tratar "&" como atalho
	if measure {
		flags |= 0x400
	}
	drawText.Call(dc, uintptr(unsafe.Pointer(&u[0])), uintptr(len(u)-1), uintptr(unsafe.Pointer(r)), flags)
}

func layout() {
	game, front := gameRect()
	list := notices.live(time.Now(), front)
	if len(list) == 0 {
		if overlay.shown {
			showWin.Call(overlay.hwnd, 0)
			overlay.shown = false
		}
		overlay.last = ""
		return
	}
	if !front {
		sw, _, _ := metrics.Call(0)
		sh, _, _ := metrics.Call(1)
		game = image.Rect(0, 0, int(sw), int(sh))
	}
	k := min(3, max(0.8, float64(game.Dy())/1080))
	key, size := game.String(), 1.0
	for _, n := range list {
		key += fmt.Sprint("|", n.ID, n.Title, n.Text, n.Tone, n.Corner, n.Size, n.Rows)
		size = max(size, n.Size)
	}
	k *= size
	if key == overlay.last && overlay.shown {
		setPos.Call(overlay.hwnd, ^uintptr(0), 0, 0, 0, 0, 0x13) // continua por cima
		return
	}
	overlay.last, overlay.k = key, k
	px := func(v float64) int32 { return int32(v*k + 0.5) }
	w := px(390)
	dc, _, _ := getDC.Call(overlay.hwnd)
	bold, plain, small := noticeFont(17*k, true), noticeFont(15.5*k, false), noticeFont(14*k, true)
	overlay.cards = overlay.cards[:0]
	y := int32(0)
	for _, n := range list {
		c := card{n: n}
		if len(n.Rows) > 0 {
			at := y + px(8)
			for _, r := range n.Rows {
				row := cardRow{rect{px(14), at + px(1), px(100), 0}, rect{px(102), at, w - px(12), 0}}
				old, _, _ := selectObj.Call(dc, small)
				textOut(dc, r.Label, &row.label, true)
				selectObj.Call(dc, plain)
				textOut(dc, r.Text, &row.text, true)
				selectObj.Call(dc, old)
				row.label.r, row.text.r = px(100), w-px(12)
				at = max(row.label.b, row.text.b) + px(5)
				c.rows = append(c.rows, row)
			}
			c.box = rect{0, y, w, at + px(4)}
			y = c.box.b + px(8)
			overlay.cards = append(overlay.cards, c)
			continue
		}
		c.title = rect{px(16), y + px(9), w - px(12), 0}
		old, _, _ := selectObj.Call(dc, bold)
		textOut(dc, n.Title, &c.title, true)
		c.text = rect{px(16), c.title.b + px(2), w - px(12), 0}
		selectObj.Call(dc, plain)
		textOut(dc, n.Text, &c.text, true)
		selectObj.Call(dc, old)
		c.title.r, c.text.r = w-px(12), w-px(12)
		c.box = rect{0, y, w, c.text.b + px(10)}
		y = c.box.b + px(8)
		overlay.cards = append(overlay.cards, c)
	}
	deleteObj.Call(bold)
	deleteObj.Call(plain)
	deleteObj.Call(small)
	releaseDC.Call(overlay.hwnd, dc)
	box := image.Pt(int(w), int(y-px(8)))
	at := cornerAt(list[len(list)-1].Corner, game, box, int(18*k/size+0.5))
	setPos.Call(overlay.hwnd, ^uintptr(0), uintptr(at.X), uintptr(at.Y), uintptr(box.X), uintptr(box.Y), 0x50) // sem ativar, mostrar
	overlay.shown = true
	invalidate.Call(overlay.hwnd, 0, 1)
}

func paint(hwnd uintptr) {
	var ps paintStruct
	dc, _, _ := beginPaint.Call(hwnd, uintptr(unsafe.Pointer(&ps)))
	defer endPaint.Call(hwnd, uintptr(unsafe.Pointer(&ps)))
	fill := func(r rect, color uint32) {
		b, _, _ := newBrush.Call(uintptr(color))
		fillRect.Call(dc, uintptr(unsafe.Pointer(&r)), b)
		deleteObj.Call(b)
	}
	var all rect
	clientRect.Call(hwnd, uintptr(unsafe.Pointer(&all)))
	fill(all, keyColor)
	setBkMode.Call(dc, 1)
	k := overlay.k
	px := func(v float64) int32 { return int32(v*k + 0.5) }
	bold, plain, small := noticeFont(17*k, true), noticeFont(15.5*k, false), noticeFont(14*k, true)
	for _, c := range overlay.cards {
		tone, ok := tones[c.n.Tone]
		if !ok {
			tone = 0xDAE5EC
		}
		in := c.box
		fill(in, 0x30383B)
		in = rect{in.l + 1, in.t + 1, in.r - 1, in.b - 1}
		fill(in, 0x101214)
		fill(rect{c.box.l, c.box.t, c.box.l + px(4), c.box.b}, tone)
		for i, r := range c.rows {
			label, ok := tones[c.n.Rows[i].Tone]
			if !ok {
				label = 0x9CA6B0
			}
			old, _, _ := selectObj.Call(dc, small)
			setColor.Call(dc, uintptr(label))
			textOut(dc, c.n.Rows[i].Label, &r.label, false)
			selectObj.Call(dc, plain)
			setColor.Call(dc, 0xDAE5EC)
			textOut(dc, c.n.Rows[i].Text, &r.text, false)
			selectObj.Call(dc, old)
		}
		if len(c.rows) > 0 {
			continue
		}
		old, _, _ := selectObj.Call(dc, bold)
		setColor.Call(dc, uintptr(tone))
		textOut(dc, c.n.Title, &c.title, false)
		selectObj.Call(dc, plain)
		setColor.Call(dc, 0xDAE5EC)
		textOut(dc, c.n.Text, &c.text, false)
		selectObj.Call(dc, old)
	}
	deleteObj.Call(bold)
	deleteObj.Call(plain)
	deleteObj.Call(small)
}

func noticeProc(hwnd, msg, w, l uintptr) uintptr {
	switch uint32(msg) {
	case wmRefresh, 0x113: // pedido novo ou relógio
		layout()
		return 0
	case 0x0F: // WM_PAINT
		paint(hwnd)
		return 0
	case 0x14: // WM_ERASEBKGND
		return 1
	case 0x21: // WM_MOUSEACTIVATE: nunca vira a janela ativa
		return 3
	}
	r, _, _ := defProc.Call(hwnd, msg, w, l)
	return r
}

func noticeWindow(ready chan<- error) {
	runtime.LockOSThread()
	if threadDPI.Find() == nil {
		threadDPI.Call(perMonitor2)
	}
	name, _ := windows.UTF16PtrFromString(noticeClass)
	cl := wndClass{proc: windows.NewCallback(noticeProc), name: name}
	cl.size = uint32(unsafe.Sizeof(cl))
	regClass.Call(uintptr(unsafe.Pointer(&cl)))
	// Por cima de tudo, atravessada pelo mouse, sem foco e fora da barra de tarefas
	const ex = 0x8 | 0x20 | 0x80 | 0x80000 | 0x8000000
	h, _, err := createWin.Call(ex, uintptr(unsafe.Pointer(name)), uintptr(unsafe.Pointer(name)), 0x80000000, 0, 0, 10, 10, 0, 0, 0, 0)
	if h == 0 {
		ready <- err
		return
	}
	overlay.hwnd = h
	setLayered.Call(h, keyColor, 238, 3) // cor vazada e leve transparência
	if affinity.Find() == nil {
		affinity.Call(h, 0x11) // não aparece na imagem que o programa lê da tela
	}
	setTimer.Call(h, 1, 500, 0)
	ready <- nil
	var m winMsg
	for {
		if r, _, _ := getMsg.Call(uintptr(unsafe.Pointer(&m)), 0, 0, 0); int32(r) <= 0 {
			return
		}
		dispatch.Call(uintptr(unsafe.Pointer(&m)))
	}
}

func showNotices(n notice) error {
	overlay.once.Do(func() {
		ready := make(chan error, 1)
		go noticeWindow(ready)
		select {
		case overlay.err = <-ready:
		case <-time.After(3 * time.Second):
			overlay.err = errors.New("o Windows não respondeu")
		}
	})
	if overlay.err != nil {
		return overlay.err
	}
	postMsg.Call(overlay.hwnd, wmRefresh, 0, 0)
	if n.Sound {
		beep.Call(0x40)
	}
	return nil
}
