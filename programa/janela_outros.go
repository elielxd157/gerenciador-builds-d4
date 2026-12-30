//go:build !windows

package main

import (
	"encoding/json"
	"fmt"
	"image"
	"image/draw"
	_ "image/jpeg"
	_ "image/png"
	"os"
	"os/exec"
	"runtime"
	"strings"
	"sync"
	"time"
)

// Fora do Windows (desenvolvimento) a tela abre no navegador.
func fatal(text string) {
	fmt.Fprintln(os.Stderr, text)
	os.Exit(1)
}

func message(text string) { fmt.Fprintln(os.Stderr, text) }

// Nos testes, a pasta Downloads é a que a variável disser.
func downloads() string { return os.Getenv("D4BUILDS_DOWNLOADS") }

func openURL(u string) {
	if os.Getenv("D4BUILDS_NO_BROWSER") == "" {
		_ = exec.Command("xdg-open", u).Start()
	}
}

func allowFocus() {}

func giveWay(bool) {}

func documents(other string) string { return other }

// Fora do Windows os avisos vão para um arquivo, para os testes.
func showNotices(n notice) error {
	f, err := os.OpenFile(os.Getenv("D4BUILDS_TELA")+".avisos", os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644)
	if err != nil {
		return err
	}
	defer f.Close()
	return json.NewEncoder(f).Encode(n)
}

// Nos testes, a tecla apertada vem de um arquivo com o nome do que ela faz.
var fakeKeys struct {
	sync.Mutex
	once sync.Once
	hit  map[string]func()
}

func setKey(id int, name string, hit func()) error {
	if keyCodes[name] == 0 && name != "" {
		return errKey
	}
	fakeKeys.Lock()
	defer fakeKeys.Unlock()
	if fakeKeys.hit == nil {
		fakeKeys.hit = map[string]func(){}
	}
	what := [...]string{"", "ia", "janela", "feito", "pular"}[id]
	if delete(fakeKeys.hit, what); name != "" {
		fakeKeys.hit[what] = hit
	}
	fakeKeys.once.Do(func() {
		go func() {
			p := os.Getenv("D4BUILDS_TELA") + ".tecla"
			for ; ; time.Sleep(50 * time.Millisecond) {
				b, err := os.ReadFile(p)
				if err != nil || os.Remove(p) != nil {
					continue
				}
				fakeKeys.Lock()
				f := fakeKeys.hit[strings.TrimSpace(string(b))]
				fakeKeys.Unlock()
				if f != nil {
					f()
				}
			}
		}()
	})
	return nil
}

func run(s *server, url, _ string) {
	done := make(chan struct{})
	s.up.quit = func() { close(done) }
	s.flip = func() { s.isOver(!s.over.Load()) }
	fmt.Println("Aberto em " + url)
	openURL(url)
	<-done
}

// Fora do Windows a "tela do jogo" é uma imagem, para testar o resto do caminho.
// Um arquivo com o mesmo nome e final ".mouse" ("x y") diz onde está o mouse.
var fake struct {
	sync.Mutex
	at time.Time
	m  *image.RGBA
}

func fakeScreen() *image.RGBA {
	fake.Lock()
	defer fake.Unlock()
	path := os.Getenv("D4BUILDS_TELA")
	st, err := os.Stat(path)
	if err != nil {
		return nil
	}
	if fake.m != nil && st.ModTime().Equal(fake.at) {
		return fake.m
	}
	f, err := os.Open(path)
	if err != nil {
		return nil
	}
	defer f.Close()
	src, _, err := image.Decode(f)
	if err != nil {
		return nil
	}
	m := image.NewRGBA(image.Rect(0, 0, src.Bounds().Dx(), src.Bounds().Dy()))
	draw.Draw(m, m.Rect, src, src.Bounds().Min, draw.Src)
	fake.m, fake.at = m, st.ModTime()
	return m
}

func gameView() (view, string) {
	m := fakeScreen()
	if m == nil {
		return view{}, stAway
	}
	at := image.Pt(m.Rect.Dx()*3/4, m.Rect.Dy()/2)
	if b, err := os.ReadFile(os.Getenv("D4BUILDS_TELA") + ".mouse"); err == nil {
		fmt.Sscan(string(b), &at.X, &at.Y)
	}
	return view{m.Rect, at}, ""
}

// shot reaproveita a mesma memória, como no Windows: a imagem vale até o próximo grab.
type shot struct{ m *image.RGBA }

func (s *shot) drop() { s.m = nil }

func (s *shot) grab(a image.Rectangle) *image.RGBA {
	src := fakeScreen()
	if src == nil {
		return nil
	}
	if r := image.Rect(0, 0, a.Dx(), a.Dy()); s.m == nil || s.m.Rect != r {
		s.m = image.NewRGBA(r)
	}
	draw.Draw(s.m, s.m.Rect, src, a.Min, draw.Src)
	return s.m
}

func grab(a image.Rectangle) *image.RGBA { return new(shot).grab(a) }

// Nos testes, um arquivo com o final ".quieto" diz que ninguém mexe no computador.
func handsIdle() time.Duration {
	if _, err := os.Stat(os.Getenv("D4BUILDS_TELA") + ".quieto"); err == nil {
		return time.Minute
	}
	return 0
}

func gameOpen() bool { return fakeScreen() != nil }

func systemName() string { return runtime.GOOS }
