package main

import (
	"errors"
	"runtime"
	"strings"
	"sync"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
)

// Caixa de pergunta por cima do jogo: uma tecla abre, Enter manda, Esc fecha.
// A tecla só é usada com o jogo na frente, e nada é enviado ao jogo.
var (
	regKey    = user32.NewProc("RegisterHotKey")
	unregKey  = user32.NewProc("UnregisterHotKey")
	translate = user32.NewProc("TranslateMessage")
	sendMsg   = user32.NewProc("SendMessageW")
	setFocus  = user32.NewProc("SetFocus")
	winText   = user32.NewProc("GetWindowTextW")
	setText   = user32.NewProc("SetWindowTextW")
	setBkCol  = gdi32.NewProc("SetBkColor")
)

const (
	askClass = "D4BuildsPergunta"
	askMax   = 300
)

var askKeys = map[string]uintptr{"F6": 0x75, "F7": 0x76, "F8": 0x77, "F9": 0x78, "F10": 0x79}

var askBox struct {
	once  sync.Once
	mu    sync.Mutex
	key   uintptr // a escolhida; 0: nenhuma
	bad   bool    // outro programa já usa essa tecla
	err   error
	asked chan<- string
	// Daqui para baixo, só a linha da janela mexe
	hwnd, edit, game uintptr
	held             uintptr // a que está registrada agora
	open             bool
	font, brush      uintptr
	k                float64
}

func setAskKey(name string, asked chan<- string) error {
	key := askKeys[name]
	if key == 0 && name != "" {
		return errors.New("Essa tecla não está na lista.")
	}
	askBox.mu.Lock()
	askBox.key, askBox.asked, askBox.bad = key, asked, false
	askBox.mu.Unlock()
	if key == 0 && askBox.hwnd == 0 {
		return nil
	}
	askBox.once.Do(func() {
		ready := make(chan error, 1)
		go askWindow(ready)
		select {
		case askBox.err = <-ready:
		case <-time.After(3 * time.Second):
			askBox.err = errors.New("O Windows não respondeu.")
		}
	})
	return askBox.err
}

// holdKey pega a tecla quando o jogo vem para a frente e solta quando ele sai.
func holdKey() {
	_, front := gameRect()
	askBox.mu.Lock()
	want := askBox.key
	if askBox.bad {
		want = 0
	}
	askBox.mu.Unlock()
	if !front {
		want = 0
	}
	if want == askBox.held {
		return
	}
	if askBox.held != 0 {
		unregKey.Call(askBox.hwnd, 1)
		askBox.held = 0
	}
	if want == 0 {
		return
	}
	if ok, _, _ := regKey.Call(askBox.hwnd, 1, 0x4000, want); ok == 0 { // sem repetir enquanto segura
		askBox.mu.Lock()
		askBox.bad = true
		askBox.mu.Unlock()
		n := notice{ID: "ia", Title: "A tecla da IA está ocupada", Text: "Outro programa já usa essa tecla. Escolha outra em Conversar, Opções da IA.", Tone: "warn", Secs: 10, Corner: "tl"}
		notices.put(n, time.Now())
		go showNotices(n)
		return
	}
	askBox.held = want
}

func openAsk() {
	r, front := gameRect()
	if !front || askBox.open {
		return
	}
	askBox.game, _, _ = getFront.Call()
	k := min(3, max(0.8, float64(r.Dy())/1080))
	px := func(v float64) uintptr { return uintptr(int32(v*k + 0.5)) }
	if k != askBox.k {
		old := askBox.font
		askBox.k, askBox.font = k, noticeFont(19*k, false)
		sendMsg.Call(askBox.edit, 0x30, askBox.font, 0) // WM_SETFONT
		if old != 0 {
			deleteObj.Call(old)
		}
	}
	w, h := int(620*k), int(92*k)
	x, y := r.Min.X+(r.Dx()-w)/2, r.Min.Y+r.Dy()*62/100
	empty, _ := windows.UTF16PtrFromString("")
	setText.Call(askBox.edit, uintptr(unsafe.Pointer(empty)))
	setPos.Call(askBox.edit, 0, px(18), px(46), px(584), px(28), 0x14)
	askBox.open = true
	setPos.Call(askBox.hwnd, ^uintptr(0), uintptr(x), uintptr(y), uintptr(w), uintptr(h), 0x40)
	setFront.Call(askBox.hwnd)
	setFocus.Call(askBox.edit)
	invalidate.Call(askBox.hwnd, 0, 1)
}

// closeAsk esconde a caixa. back: devolve a vez ao jogo.
func closeAsk(back bool) {
	if !askBox.open {
		return
	}
	askBox.open = false
	if back {
		setFront.Call(askBox.game)
	}
	showWin.Call(askBox.hwnd, 0)
}

func sendAsk() {
	var t [askMax + 1]uint16
	winText.Call(askBox.edit, uintptr(unsafe.Pointer(&t[0])), uintptr(len(t)))
	text := strings.TrimSpace(windows.UTF16ToString(t[:]))
	closeAsk(true)
	askBox.mu.Lock()
	asked := askBox.asked
	askBox.mu.Unlock()
	if text == "" || asked == nil {
		return
	}
	select {
	case asked <- text:
	default: // a tela não está ouvindo
	}
}

func askProc(hwnd, msg, w, l uintptr) uintptr {
	switch uint32(msg) {
	case 0x312: // WM_HOTKEY
		if askBox.open {
			closeAsk(true)
		} else {
			openAsk()
		}
		return 0
	case 0x113: // relógio
		holdKey()
		return 0
	case 0x06: // WM_ACTIVATE: clicou fora
		if w&0xFFFF == 0 {
			closeAsk(false)
		} else {
			setFocus.Call(askBox.edit)
		}
		return 0
	case 0x133: // WM_CTLCOLOREDIT
		setColor.Call(w, 0xDAE5EC)
		setBkCol.Call(w, 0x1E2225)
		return askBox.brush
	case 0x14:
		return 1
	case 0x0F:
		paintAsk(hwnd)
		return 0
	}
	r, _, _ := defProc.Call(hwnd, msg, w, l)
	return r
}

func paintAsk(hwnd uintptr) {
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
	k := askBox.k
	px := func(v float64) int32 { return int32(v*k + 0.5) }
	fill(all, 0x71B8D9)
	fill(rect{1, 1, all.r - 1, all.b - 1}, 0x101214)
	fill(rect{px(10), px(38), all.r - px(10), all.b - px(10)}, 0x1E2225)
	setBkMode.Call(dc, 1)
	setColor.Call(dc, 0x71B8D9)
	f := noticeFont(15.5*k, true)
	old, _, _ := selectObj.Call(dc, f)
	line := rect{px(12), px(10), all.r - px(12), px(34)}
	textOut(dc, "Pergunte à IA. Enter envia, Esc fecha. Para falar, Windows + H.", &line, false)
	selectObj.Call(dc, old)
	deleteObj.Call(f)
}

func askWindow(ready chan<- error) {
	runtime.LockOSThread()
	if threadDPI.Find() == nil {
		threadDPI.Call(perMonitor2)
	}
	name, _ := windows.UTF16PtrFromString(askClass)
	edit, _ := windows.UTF16PtrFromString("EDIT")
	cl := wndClass{proc: windows.NewCallback(askProc), name: name}
	cl.size = uint32(unsafe.Sizeof(cl))
	regClass.Call(uintptr(unsafe.Pointer(&cl)))
	// Por cima de tudo e fora da barra de tarefas
	h, _, err := createWin.Call(0x8|0x80, uintptr(unsafe.Pointer(name)), uintptr(unsafe.Pointer(name)), 0x80000000|0x2000000, 0, 0, 10, 10, 0, 0, 0, 0)
	if h == 0 {
		ready <- err
		return
	}
	askBox.brush, _, _ = newBrush.Call(0x1E2225)
	e, _, err := createWin.Call(0, uintptr(unsafe.Pointer(edit)), 0, 0x40000000|0x10000000|0x80, 0, 0, 10, 10, h, 0, 0, 0) // rola para o lado
	if e == 0 {
		ready <- err
		return
	}
	askBox.hwnd, askBox.edit = h, e
	sendMsg.Call(e, 0xC5, askMax, 0) // tamanho máximo
	if affinity.Find() == nil {
		affinity.Call(h, 0x11) // não aparece na imagem que o programa lê da tela
	}
	setTimer.Call(h, 1, 300, 0)
	ready <- nil
	var m winMsg
	for {
		if r, _, _ := getMsg.Call(uintptr(unsafe.Pointer(&m)), 0, 0, 0); int32(r) <= 0 {
			return
		}
		if m.hwnd == e && m.msg == 0x100 && (m.w == 0x0D || m.w == 0x1B) { // Enter e Esc
			if m.w == 0x0D {
				sendAsk()
			} else {
				closeAsk(true)
			}
			continue
		}
		translate.Call(uintptr(unsafe.Pointer(&m)))
		dispatch.Call(uintptr(unsafe.Pointer(&m)))
	}
}
