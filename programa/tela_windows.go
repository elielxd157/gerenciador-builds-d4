package main

import (
	"image"
	"runtime"
	"strings"
	"sync"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
)

var (
	gdi32       = windows.NewLazySystemDLL("gdi32.dll")
	getFront    = user32.NewProc("GetForegroundWindow")
	getText     = user32.NewProc("GetWindowTextW")
	clientRect  = user32.NewProc("GetClientRect")
	toScreen    = user32.NewProc("ClientToScreen")
	getCursor   = user32.NewProc("GetCursorPos")
	threadDPI   = user32.NewProc("SetThreadDpiAwarenessContext")
	getDC       = user32.NewProc("GetDC")
	releaseDC   = user32.NewProc("ReleaseDC")
	compatDC    = gdi32.NewProc("CreateCompatibleDC")
	dibSection  = gdi32.NewProc("CreateDIBSection")
	selectObj   = gdi32.NewProc("SelectObject")
	deleteObj   = gdi32.NewProc("DeleteObject")
	deleteDC    = gdi32.NewProc("DeleteDC")
	bitBlt      = gdi32.NewProc("BitBlt")
	gdiFlush    = gdi32.NewProc("GdiFlush")
	lastInput   = user32.NewProc("GetLastInputInfo")
	enumWins    = user32.NewProc("EnumWindows")
	tickCount   = windows.NewLazySystemDLL("kernel32.dll").NewProc("GetTickCount")
	perMonitor2 = ^uintptr(3) // DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 (-4)
)

type point struct{ x, y int32 }
type rect struct{ l, t, r, b int32 }

// realPixels faz o Windows informar pixels de verdade, mesmo com a tela em 125% ou 150%.
func realPixels() func() {
	runtime.LockOSThread()
	if threadDPI.Find() != nil {
		return runtime.UnlockOSThread
	}
	old, _, _ := threadDPI.Call(perMonitor2)
	return func() {
		if old != 0 {
			threadDPI.Call(old)
		}
		runtime.UnlockOSThread()
	}
}

func isGame(title string) bool {
	return strings.EqualFold(strings.TrimSpace(strings.NewReplacer("®", "", "™", "").Replace(title)), "Diablo IV")
}

var seekGame struct {
	sync.Mutex
	each  uintptr
	found bool
}

// gameOpen diz se há uma janela do jogo aberta, na frente ou não.
func gameOpen() bool {
	g := &seekGame
	g.Lock()
	defer g.Unlock()
	if g.each == 0 {
		g.each = windows.NewCallback(func(h, _ uintptr) uintptr {
			var t [64]uint16
			getText.Call(h, uintptr(unsafe.Pointer(&t[0])), uintptr(len(t)))
			if !isGame(windows.UTF16ToString(t[:])) {
				return 1
			}
			g.found = true
			return 0 // achou: não precisa ver as outras
		})
	}
	g.found = false
	enumWins.Call(g.each, 0)
	return g.found
}

func gameView() (view, string) {
	defer realPixels()()
	h, _, _ := getFront.Call()
	if h == 0 {
		return view{}, stAway
	}
	var t [64]uint16
	getText.Call(h, uintptr(unsafe.Pointer(&t[0])), uintptr(len(t)))
	if !isGame(windows.UTF16ToString(t[:])) {
		return view{}, stAway
	}
	var c rect
	var o, m point
	clientRect.Call(h, uintptr(unsafe.Pointer(&c)))
	toScreen.Call(h, uintptr(unsafe.Pointer(&o)))
	getCursor.Call(uintptr(unsafe.Pointer(&m)))
	v := view{image.Rect(int(o.x), int(o.y), int(o.x+c.r), int(o.y+c.b)), image.Pt(int(m.x), int(m.y))}
	if v.win.Dy() < 300 || !v.cursor.In(v.win) {
		return view{}, stAway
	}
	return v, ""
}

type bmpHeader struct {
	size                   uint32
	w, h                   int32
	planes, bits           uint16
	compression, sizeImage uint32
	xppm, yppm             int32
	used, important        uint32
	_                      [4]uint32
}

// shot é uma área de memória do Windows que recebe a imagem da tela e serve para muitas olhadas.
// A imagem devolvida por grab vale até o próximo grab ou drop.
type shot struct {
	bmp  uintptr
	bits unsafe.Pointer
	w, h int
}

func (s *shot) drop() {
	if s.bmp != 0 {
		deleteObj.Call(s.bmp)
	}
	*s = shot{}
}

func (s *shot) grab(a image.Rectangle) *image.RGBA {
	defer realPixels()()
	w, h := a.Dx(), a.Dy()
	if w <= 0 || h <= 0 {
		return nil
	}
	scr, _, _ := getDC.Call(0)
	if scr == 0 {
		return nil
	}
	defer releaseDC.Call(0, scr)
	if s.bmp == 0 || s.w != w || s.h != h {
		s.drop()
		hd := bmpHeader{size: 40, w: int32(w), h: -int32(h), planes: 1, bits: 32}
		s.bmp, _, _ = dibSection.Call(scr, uintptr(unsafe.Pointer(&hd)), 0, uintptr(unsafe.Pointer(&s.bits)), 0, 0)
		if s.bmp == 0 || s.bits == nil {
			s.drop()
			return nil
		}
		s.w, s.h = w, h
	}
	mem, _, _ := compatDC.Call(scr)
	if mem == 0 {
		return nil
	}
	old, _, _ := selectObj.Call(mem, s.bmp)
	ok, _, _ := bitBlt.Call(mem, 0, 0, uintptr(w), uintptr(h), scr, uintptr(a.Min.X), uintptr(a.Min.Y), 0x00CC0020) // SRCCOPY
	gdiFlush.Call()
	selectObj.Call(mem, old)
	deleteDC.Call(mem)
	if ok == 0 {
		return nil
	}
	px := unsafe.Slice((*uint32)(s.bits), w*h)
	for i, p := range px { // BGRX para RGBA
		px[i] = p&0xFF00 | p>>16&0xFF | p&0xFF<<16 | 0xFF000000
	}
	return &image.RGBA{Pix: unsafe.Slice((*uint8)(s.bits), w*h*4), Stride: w * 4, Rect: image.Rect(0, 0, w, h)}
}

// grab captura uma área pequena, em memória própria.
func grab(a image.Rectangle) *image.RGBA {
	var s shot
	defer s.drop()
	m := s.grab(a)
	if m == nil {
		return nil
	}
	return &image.RGBA{Pix: append([]uint8(nil), m.Pix...), Stride: m.Stride, Rect: m.Rect}
}

// handsIdle diz há quanto tempo ninguém mexe no teclado nem no mouse. O Windows informa só a hora, não o que foi apertado.
func handsIdle() time.Duration {
	in := struct{ size, at uint32 }{size: 8}
	if r, _, _ := lastInput.Call(uintptr(unsafe.Pointer(&in))); r == 0 {
		return 0
	}
	now, _, _ := tickCount.Call()
	return time.Duration(uint32(now)-in.at) * time.Millisecond
}
