package main

import (
	"os"
	"strings"
	"unsafe"

	"golang.org/x/sys/windows"
)

var setClass = windows.NewLazySystemDLL("kernel32.dll").NewProc("SetPriorityClass")

// giveWay põe o programa atrás do jogo na fila do processador: com folga nada muda, e sem folga o jogo passa na frente.
// Vale para este processo e para os da janela dele, onde a leitura dos textos acontece.
func giveWay(on bool) {
	class := uintptr(windows.NORMAL_PRIORITY_CLASS)
	if on {
		class = windows.BELOW_NORMAL_PRIORITY_CLASS
	}
	setClass.Call(uintptr(windows.CurrentProcess()), class)
	for _, pid := range windowPids() {
		if h, err := windows.OpenProcess(windows.PROCESS_SET_INFORMATION, false, pid); err == nil {
			setClass.Call(uintptr(h), class)
			windows.CloseHandle(h)
		}
	}
}

// windowPids são os processos do WebView2 abertos por este programa.
func windowPids() []uint32 {
	snap, err := windows.CreateToolhelp32Snapshot(windows.TH32CS_SNAPPROCESS, 0)
	if err != nil {
		return nil
	}
	defer windows.CloseHandle(snap)
	parent, view := map[uint32]uint32{}, []uint32{}
	e := windows.ProcessEntry32{}
	e.Size = uint32(unsafe.Sizeof(e))
	for err = windows.Process32First(snap, &e); err == nil; err = windows.Process32Next(snap, &e) {
		parent[e.ProcessID] = e.ParentProcessID
		if strings.EqualFold(windows.UTF16ToString(e.ExeFile[:]), "msedgewebview2.exe") {
			view = append(view, e.ProcessID)
		}
	}
	me, out := uint32(os.Getpid()), []uint32{}
	for _, p := range view {
		for q, n := parent[p], 0; q != 0 && n < 8; q, n = parent[q], n+1 {
			if q == me {
				out = append(out, p)
				break
			}
		}
	}
	return out
}
