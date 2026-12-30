package main

import (
	"image"
	"os"
	"os/exec"
	"runtime"
	"sync"
	"testing"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
)

func TestLugarDoPainel(t *testing.T) {
	game := image.Rect(100, 50, 100+1920, 50+1080)
	r := area{}.place(game, 1)
	if r.Dx() != 652 || r.Dy() != 972 || r.Max.X > game.Max.X || !r.In(game) {
		t.Error("primeira vez", r)
	}
	if r := (area{0.1, 0.2, 0.5, 0.5}).place(game, 1); r != image.Rect(292, 266, 292+960, 266+540) {
		t.Error("lugar escolhido", r)
	}
	if r := (area{0.1, 0.2, 0.1, 0.1}).place(game, 1.5); r.Dx() != 660 || r.Dy() != 720 {
		t.Error("menor que o mínimo", r)
	}
	for _, a := range []area{{2, 0, 0.3, 0.5}, {0, 3, 0.3, 0.5}, {0, 0, -1, 0.5}} { // fora da tela: volta ao começo
		if r := a.place(game, 1); !r.In(game) {
			t.Error("fora do jogo", a, r)
		}
	}
	if r := (area{}).place(image.Rect(0, 0, 1280, 720), 1); r.Dx() != 440 {
		t.Error("tela pequena", r)
	}
}

// testWindow abre uma janela em uma linha própria e devolve como rodar algo nela.
func testWindow(title string, x, y, w, h int) (uintptr, func(func())) {
	type made struct {
		h   uintptr
		tid uint32
	}
	ready, mu, q := make(chan made), sync.Mutex{}, []func(){}
	go func() {
		runtime.LockOSThread()
		static, _ := windows.UTF16PtrFromString("STATIC")
		name, _ := windows.UTF16PtrFromString(title)
		h, _, _ := createWin.Call(0, uintptr(unsafe.Pointer(static)), uintptr(unsafe.Pointer(name)), 0x10CF0000, uintptr(x), uintptr(y), uintptr(w), uintptr(h), 0, 0, 0, 0)
		setFront.Call(h)
		ready <- made{h, windows.GetCurrentThreadId()}
		var m winMsg
		for {
			getMsg.Call(uintptr(unsafe.Pointer(&m)), 0, 0, 0)
			if m.hwnd == 0 && m.msg == 0x8000 {
				mu.Lock()
				l := q
				q = nil
				mu.Unlock()
				for _, f := range l {
					f()
				}
				continue
			}
			dispatch.Call(uintptr(unsafe.Pointer(&m)))
		}
	}()
	x1 := <-ready
	return x1.h, func(f func()) {
		mu.Lock()
		q = append(q, f)
		mu.Unlock()
		user32.NewProc("PostThreadMessageW").Call(uintptr(x1.tid), 0x8000, 0, 0)
	}
}

// Um programa qualquer na frente, para o teste de baixo.
func TestOutroPrograma(t *testing.T) {
	if os.Getenv("D4BUILDS_OUTRO") == "" {
		t.Skip("só dentro do outro teste")
	}
	testWindow("Outro", 300, 300, 300, 200)
	time.Sleep(4 * time.Second)
}

// Precisa de uma tela e de alguém apertando F8: D4BUILDS_PAINEL=pasta.
func TestPainel(t *testing.T) {
	dir := os.Getenv("D4BUILDS_PAINEL")
	if dir == "" {
		t.Skip("sem tela")
	}
	until := func(ok func() bool) bool {
		for end := time.Now().Add(6 * time.Second); time.Now().Before(end); time.Sleep(50 * time.Millisecond) {
			if ok() {
				return true
			}
		}
		return false
	}
	at := func(h uintptr) (r rect) { windowRect.Call(h, uintptr(unsafe.Pointer(&r))); return }
	front := func() uintptr { h, _, _ := getFront.Call(); return h }
	getLong := user32.NewProc("GetWindowLongPtrW")
	top := func(h uintptr) bool { x, _, _ := getLong.Call(h, ^uintptr(19)); return x&8 != 0 }

	if gameOpen() {
		t.Error("ainda não há jogo")
	}
	app, do := testWindow("Programa", 40, 60, 700, 500)
	home := at(app)
	game, _ := testWindow("Diablo IV", 0, 0, 1270, 700)
	told := make(chan bool, 9)
	if !gameOpen() {
		t.Error("não viu o jogo aberto")
	}
	panel.start(app, 1, dir, do, func(on bool) { told <- on })
	if err := setKey(keyWindow, "F8", panel.flip); err != nil {
		t.Fatal(err)
	}
	if err := setKey(keyDone, "F7", func() {}); err != nil {
		t.Fatal(err)
	}
	if !until(func() bool { return keyRing.l[keyWindow].held != 0 && keyRing.l[keyDone].held != 0 }) {
		t.Fatal("não reservou as teclas")
	}
	os.WriteFile(dir+"/abre", nil, 0o644) // F8
	if !until(func() bool { return panel.open.Load() && front() == app && top(app) }) || !<-told {
		t.Fatal("a tecla não abriu o painel")
	}
	was := at(app)
	if was == home || was.r-was.l < 440 || was.l < 600 {
		t.Error("lugar do painel", was)
	}
	if !until(func() bool { return keyRing.l[keyWindow].held != 0 && keyRing.l[keyDone].held == 0 }) {
		t.Error("com o painel na frente, só a tecla dele vale")
	}
	do(func() { setPos.Call(app, 0, 200, 100, 500, 520, 0x14) }) // a pessoa arrasta
	until(func() bool { return at(app).l == 200 })
	os.WriteFile(dir+"/fecha", nil, 0o644) // F8
	if !until(func() bool { return !panel.open.Load() && front() == game && !top(app) }) || <-told {
		t.Fatal("a tecla não voltou para o jogo", front(), game)
	}
	if at(app) != home {
		t.Error("não voltou ao lugar de antes", at(app), home)
	}
	panel.flip()
	if !until(func() bool { return front() == app }) || at(app).l != 200 || at(app).r != 700 {
		t.Error("esqueceu o lugar que a pessoa escolheu", at(app))
	}
	sendMsg.Call(app, 0x10, 0, 0) // o X da janela
	if v, _, _ := user32.NewProc("IsWindow").Call(app); v == 0 || !until(func() bool { return front() == game && !panel.open.Load() }) {
		t.Fatal("fechar o painel fechou o programa")
	}
	do(func() { showWin.Call(app, 6) }) // minimizada antes de abrir
	small := func() bool { z, _, _ := isIconic.Call(app); return z != 0 }
	until(small)
	setFront.Call(game)
	until(func() bool { return front() == game })
	panel.flip()
	if !until(func() bool { return front() == app && !small() }) {
		t.Error("não abriu a partir de minimizada")
	}
	panel.flip()
	if !until(func() bool { return front() == game && small() }) {
		t.Error("não voltou a ficar minimizada")
	}
	do(func() { showWin.Call(app, 4) })
	setFront.Call(game)
	until(func() bool { return front() == game && !small() })
	panel.flip()
	until(func() bool { return front() == app })
	c := exec.Command(os.Args[0], "-test.run", "TestOutroPrograma")
	c.Env = append(os.Environ(), "D4BUILDS_OUTRO=1")
	if err := c.Start(); err != nil {
		t.Fatal(err)
	}
	name := func(h uintptr) string {
		var b [64]uint16
		getText.Call(h, uintptr(unsafe.Pointer(&b[0])), 64)
		return windows.UTF16ToString(b[:])
	}
	left := until(func() bool { return !panel.open.Load() && !top(app) })
	time.Sleep(200 * time.Millisecond)
	if !left || at(app) != home || name(front()) != "Outro" {
		t.Error("não saiu de cima quando a pessoa foi para outro programa", left, at(app), name(front()))
	}
	c.Wait()
}
