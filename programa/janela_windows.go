package main

import (
	"fmt"
	"log"
	"math"
	"os"
	"path/filepath"
	"runtime"
	"time"
	"unsafe"

	webview2 "github.com/jchv/go-webview2"
	"github.com/jchv/go-webview2/webviewloader"
	"golang.org/x/sys/windows"
)

const appTitle = "Gerenciador de Builds D4"

var (
	user32    = windows.NewLazySystemDLL("user32.dll")
	dwmapi    = windows.NewLazySystemDLL("dwmapi.dll")
	isIconic  = user32.NewProc("IsIconic")
	showWin   = user32.NewProc("ShowWindow")
	setFront  = user32.NewProc("SetForegroundWindow")
	letFront  = user32.NewProc("AllowSetForegroundWindow")
	systemDPI = user32.NewProc("GetDpiForSystem")
	metrics   = user32.NewProc("GetSystemMetrics")
	dwmAttr   = dwmapi.NewProc("DwmSetWindowAttribute")
)

func message(text string) {
	t, _ := windows.UTF16PtrFromString(text)
	c, _ := windows.UTF16PtrFromString(appTitle)
	windows.MessageBox(0, t, c, windows.MB_OK|windows.MB_ICONWARNING)
}

func fatal(text string) {
	message(text)
	os.Exit(1)
}

func openURL(u string) {
	verb, _ := windows.UTF16PtrFromString("open")
	file, _ := windows.UTF16PtrFromString(u)
	_ = windows.ShellExecute(0, verb, file, nil, nil, windows.SW_SHOWNORMAL)
}

// documents devolve a pasta Documentos, mesmo quando ela fica no OneDrive.
func documents(other string) string {
	if d, err := windows.KnownFolderPath(windows.FOLDERID_Documents, 0); err == nil && d != "" {
		return d
	}
	return other
}

// downloads devolve a pasta Downloads, mesmo quando a pessoa mudou o lugar dela.
func downloads() string {
	if d, err := windows.KnownFolderPath(windows.FOLDERID_Downloads, 0); err == nil && d != "" {
		return d
	}
	return filepath.Join(os.Getenv("USERPROFILE"), "Downloads")
}

// allowFocus deixa a cópia já aberta passar para a frente.
func allowFocus() {
	if letFront.Find() == nil {
		letFront.Call(uintptr(math.MaxUint32))
	}
}

func run(s *server, url, root string) {
	runtime.LockOSThread()
	logPath := filepath.Join(root, "erros.log")
	if f, err := os.OpenFile(logPath, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644); err == nil {
		log.SetOutput(f) // sem janela de texto, os erros vão para este arquivo
	}
	v, err := webviewloader.GetInstalledVersion()
	if err != nil {
		log.Print("versão do WebView2: ", err) // tenta abrir mesmo assim
	} else if v == "" {
		message("Falta o WebView2, um componente gratuito da Microsoft que desenha a janela do programa.\n\nVou abrir a página de download. Instale o \"Evergreen Bootstrapper\" e abra o programa de novo.")
		openURL("https://developer.microsoft.com/microsoft-edge/webview2/")
		os.Exit(1)
	}
	scale := 1.0
	if systemDPI.Find() == nil {
		if d, _, _ := systemDPI.Call(); d > 0 {
			scale = float64(d) / 96
		}
	}
	sw, _, _ := metrics.Call(0)
	sh, _, _ := metrics.Call(1)
	size := func(want float64, screen uintptr) uint { return uint(math.Min(want*scale, float64(screen)*0.92)) }
	// Atrás do jogo a janela continua acompanhando, em vez de dormir, e o som dos alarmes toca sem precisar de um clique
	os.Setenv("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", "--disable-background-timer-throttling --disable-backgrounding-occluded-windows --disable-renderer-backgrounding --autoplay-policy=no-user-gesture-required")
	w := webview2.NewWithOptions(webview2.WebViewOptions{
		DataPath:  filepath.Join(root, "janela"),
		AutoFocus: true,
		WindowOptions: webview2.WindowOptions{
			Title: appTitle, Width: size(1360, sw), Height: size(880, sh), IconId: 1, Center: true,
		},
	})
	if w == nil {
		fatal("Não consegui criar a janela do programa.\n\nOs detalhes estão em:\n" + logPath)
	}
	hwnd := uintptr(w.Window())
	if dwmAttr.Find() == nil {
		dark := int32(1)
		dwmAttr.Call(hwnd, 20, uintptr(unsafe.Pointer(&dark)), 4) // barra de título escura
	}
	w.SetSize(int(420*scale), int(480*scale), webview2.HintMin)
	s.show = func() {
		if min, _, _ := isIconic.Call(hwnd); min != 0 {
			showWin.Call(hwnd, 9) // SW_RESTORE
		}
		setFront.Call(hwnd)
	}
	page := &sitePage{parent: hwnd, root: root, do: w.Dispatch, say: w.Eval, make: newEdge}
	s.up.quit = func() { w.Dispatch(func() { page.over = true; w.Terminate() }) }
	panel.start(hwnd, scale, root, w.Dispatch, s.isOver)
	s.flip = panel.flip
	if !siteFell(root) {
		s.site = func(a siteAsk) { w.Dispatch(func() { page.ask(a) }) }
	}
	w.Navigate(url)
	w.Run()
	time.Sleep(300 * time.Millisecond) // deixa terminar uma gravação em andamento
}

// systemName diz a versão do Windows, para os relatos de problema.
func systemName() string {
	v := windows.RtlGetVersion()
	n := "10"
	if v.BuildNumber >= 22000 {
		n = "11"
	}
	return fmt.Sprintf("Windows %s (%d.%d.%d)", n, v.MajorVersion, v.MinorVersion, v.BuildNumber)
}
