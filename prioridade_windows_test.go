package main

import (
	"image"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
)

// Um processo com o nome do WebView2, aberto por este programa, acompanha a mudança; o de outro nome, não.
func TestPrioridade(t *testing.T) {
	if os.Getenv("D4BUILDS_FILHO") != "" {
		time.Sleep(20 * time.Second)
		return
	}
	self, _ := os.Executable()
	exe, err := os.ReadFile(self)
	if err != nil {
		t.Fatal(err)
	}
	getClass := windows.NewLazySystemDLL("kernel32.dll").NewProc("GetPriorityClass")
	class := func(pid int) uintptr {
		h, err := windows.OpenProcess(windows.PROCESS_QUERY_INFORMATION, false, uint32(pid))
		if err != nil {
			t.Fatal(err)
		}
		defer windows.CloseHandle(h)
		c, _, _ := getClass.Call(uintptr(h))
		return c
	}
	pids := []int{}
	for _, n := range []string{"msedgewebview2.exe", "outro.exe"} {
		p := filepath.Join(t.TempDir(), n)
		os.WriteFile(p, exe, 0o755)
		c := exec.Command(p, "-test.run", "TestPrioridade")
		c.Env = append(os.Environ(), "D4BUILDS_FILHO=1")
		if err := c.Start(); err != nil {
			t.Fatal(err)
		}
		defer func() { c.Process.Kill(); c.Wait() }()
		pids = append(pids, c.Process.Pid)
	}
	time.Sleep(time.Second)
	giveWay(true)
	if a, b, me := class(pids[0]), class(pids[1]), class(os.Getpid()); a != windows.BELOW_NORMAL_PRIORITY_CLASS || b != windows.NORMAL_PRIORITY_CLASS || me != windows.BELOW_NORMAL_PRIORITY_CLASS {
		t.Errorf("com o jogo: %x %x %x", a, b, me)
	}
	giveWay(false)
	if a, me := class(pids[0]), class(os.Getpid()); a != windows.NORMAL_PRIORITY_CLASS || me != windows.NORMAL_PRIORITY_CLASS {
		t.Errorf("sem o jogo: %x %x", a, me)
	}
}

// oldGrab é a captura de antes, para conferir que a de agora dá a mesma imagem.
func oldGrab(a image.Rectangle) *image.RGBA {
	defer realPixels()()
	w, h := a.Dx(), a.Dy()
	scr, _, _ := getDC.Call(0)
	defer releaseDC.Call(0, scr)
	mem, _, _ := compatDC.Call(scr)
	defer deleteDC.Call(mem)
	bmp, _, _ := gdi32.NewProc("CreateCompatibleBitmap").Call(scr, uintptr(w), uintptr(h))
	defer deleteObj.Call(bmp)
	old, _, _ := selectObj.Call(mem, bmp)
	bitBlt.Call(mem, 0, 0, uintptr(w), uintptr(h), scr, uintptr(a.Min.X), uintptr(a.Min.Y), 0x00CC0020)
	selectObj.Call(mem, old)
	m := image.NewRGBA(image.Rect(0, 0, w, h))
	hd := bmpHeader{size: 40, w: int32(w), h: -int32(h), planes: 1, bits: 32}
	gdi32.NewProc("GetDIBits").Call(scr, bmp, 0, uintptr(h), uintptr(unsafe.Pointer(&m.Pix[0])), uintptr(unsafe.Pointer(&hd)), 0)
	for i := 0; i < len(m.Pix); i += 4 {
		m.Pix[i], m.Pix[i+2], m.Pix[i+3] = m.Pix[i+2], m.Pix[i], 255
	}
	return m
}

func TestCaptura(t *testing.T) {
	if os.Getenv("D4BUILDS_CAPTURA") == "" {
		t.Skip("sem tela")
	}
	// Desenha faixas coloridas na tela, para não comparar preto com preto
	scr, _, _ := getDC.Call(0)
	for i := int32(0); i < 60; i++ {
		r := rect{i * 30, i * 7, i*30 + 25, i*7 + 400}
		b, _, _ := gdi32.NewProc("CreateSolidBrush").Call(uintptr(i*4) | uintptr(255-i*3)<<8 | uintptr(i*2+40)<<16)
		user32.NewProc("FillRect").Call(scr, uintptr(unsafe.Pointer(&r)), b)
		deleteObj.Call(b)
	}
	releaseDC.Call(0, scr)
	var s shot
	defer s.drop()
	for _, a := range []image.Rectangle{image.Rect(0, 0, 1920, 1080), image.Rect(100, 50, 1101, 700), image.Rect(0, 0, 1920, 1080), image.Rect(7, 9, 68, 70)} {
		was, now, small := oldGrab(a), s.grab(a), grab(a)
		if now == nil || small == nil || now.Rect != was.Rect {
			t.Fatal("sem imagem", a)
		}
		colors := map[uint32]bool{}
		for i := 0; i < len(was.Pix); i++ {
			if was.Pix[i] != now.Pix[i] || was.Pix[i] != small.Pix[i] {
				t.Fatal("imagem diferente", a, i, was.Pix[i], now.Pix[i], small.Pix[i])
			}
			if i%4 == 0 {
				colors[*(*uint32)(unsafe.Pointer(&was.Pix[i]))] = true
			}
		}
		if len(colors) < 3 {
			t.Error("a tela estava vazia", a, len(colors))
		}
	}
	full := image.Rect(0, 0, 1920, 1080)
	spent := func(f func()) time.Duration {
		t0 := time.Now()
		for i := 0; i < 40; i++ {
			f()
		}
		return time.Since(t0) / 40
	}
	t.Log("antes", spent(func() { oldGrab(full) }), "agora", spent(func() { s.grab(full) }), "sem mexer há", handsIdle())
}
