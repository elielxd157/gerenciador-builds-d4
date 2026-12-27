package main

import (
	"log"
	"os/exec"
	"path/filepath"
	"runtime"
	"sync"
	"syscall"
	"unsafe"

	"golang.org/x/sys/windows"
)

var (
	kernel32  = windows.NewLazySystemDLL("kernel32.dll")
	memStatus = kernel32.NewProc("GlobalMemoryStatusEx")
)

// Página de download da Microsoft para o componente que o motor usa.
const vcLink = "https://aka.ms/vs/17/release/vc_redist.x64.exe"

var engineWorks = func() bool { return runtime.GOARCH == "amd64" }

// quietly: sem janela preta e com prioridade abaixo do jogo.
func quietly(cmd *exec.Cmd) {
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: windows.CREATE_NO_WINDOW | windows.BELOW_NORMAL_PRIORITY_CLASS}
}

// O Windows fecha tudo que está neste grupo quando o programa fecha, mesmo se ele travar.
var group struct {
	sync.Once
	h windows.Handle
}

func tie(cmd *exec.Cmd) {
	group.Do(func() {
		h, err := windows.CreateJobObject(nil, nil)
		if err != nil {
			log.Print("grupo do motor: ", err)
			return
		}
		var x windows.JOBOBJECT_EXTENDED_LIMIT_INFORMATION
		x.BasicLimitInformation.LimitFlags = windows.JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
		if _, err := windows.SetInformationJobObject(h, windows.JobObjectExtendedLimitInformation, uintptr(unsafe.Pointer(&x)), uint32(unsafe.Sizeof(x))); err != nil {
			log.Print("grupo do motor: ", err)
			return
		}
		group.h = h
	})
	if group.h == 0 {
		return
	}
	p, err := windows.OpenProcess(windows.PROCESS_SET_QUOTA|windows.PROCESS_TERMINATE, false, uint32(cmd.Process.Pid))
	if err == nil {
		err = windows.AssignProcessToJobObject(group.h, p)
		windows.CloseHandle(p)
	}
	if err != nil {
		log.Print("grupo do motor: ", err)
	}
}

// noRuntime diz se o motor não abriu por falta de uma peça do Windows (0xC0000135).
func noRuntime(cmd *exec.Cmd) bool {
	return cmd.ProcessState != nil && uint32(cmd.ProcessState.ExitCode()) == 0xC0000135
}

func memoryGB() int {
	var m struct {
		size, load uint32
		n          [7]uint64
	}
	m.size = uint32(unsafe.Sizeof(m))
	if ok, _, _ := memStatus.Call(uintptr(unsafe.Pointer(&m))); ok == 0 {
		return 0
	}
	return int((m.n[0] + 1<<29) >> 30)
}

func freeSpace(dir string) int64 {
	d, err := windows.UTF16PtrFromString(filepath.Clean(dir))
	if err != nil {
		return 0
	}
	var free uint64
	if windows.GetDiskFreeSpaceEx(d, &free, nil, nil) != nil {
		return 0
	}
	return int64(free)
}
