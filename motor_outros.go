//go:build !windows

package main

import (
	"os"
	"os/exec"
	"strings"
	"sync"
	"time"
)

const vcLink = "https://aka.ms/vs/17/release/vc_redist.x64.exe"

// Fora do Windows o motor só roda nos testes, com D4BUILDS_MOTOR.
var engineWorks = func() bool { return os.Getenv("D4BUILDS_MOTOR") != "" }

func quietly(*exec.Cmd)        {}
func tie(*exec.Cmd)            {}
func noRuntime(*exec.Cmd) bool { return false }
func memoryGB() int            { return 16 }
func freeSpace(string) int64   { return 0 }

var askFile sync.Once

// Nos testes, a pergunta feita por cima do jogo vem de um arquivo.
func setAskKey(_ string, asked chan<- string) error {
	askFile.Do(func() {
		go func() {
			p := os.Getenv("D4BUILDS_TELA") + ".pergunta"
			for ; ; time.Sleep(100 * time.Millisecond) {
				if b, err := os.ReadFile(p); err == nil && os.Remove(p) == nil {
					asked <- strings.TrimSpace(string(b))
				}
			}
		}()
	})
	return nil
}
