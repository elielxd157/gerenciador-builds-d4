//go:build !windows

package main

import (
	"image"
	"image/png"
	"math/rand"
	"os"
	"path/filepath"
	"testing"
)

func noise(w, h int, seed int64) *image.RGBA {
	m, r := image.NewRGBA(image.Rect(0, 0, w, h)), rand.New(rand.NewSource(seed))
	r.Read(m.Pix)
	for i := 3; i < len(m.Pix); i += 4 {
		m.Pix[i] = 255
	}
	return m
}

func same(a, b *image.RGBA) bool {
	if a == nil || b == nil || a.Rect != b.Rect {
		return false
	}
	for y := 0; y < a.Rect.Dy(); y++ {
		for x := 0; x < a.Rect.Dx(); x++ {
			if a.RGBAAt(x, y) != b.RGBAAt(x, y) {
				return false
			}
		}
	}
	return true
}

// O recorte sem cópia mostra os mesmos pontos que uma captura só daquele pedaço, e o que sai da imagem não é inventado.
func TestRecorte(t *testing.T) {
	m, at := noise(200, 120, 1), image.Rect(50, 30, 250, 150)
	for _, box := range []image.Rectangle{at, image.Rect(50, 30, 51, 31), image.Rect(249, 149, 250, 150), image.Rect(97, 60, 180, 101)} {
		want := image.NewRGBA(image.Rect(0, 0, box.Dx(), box.Dy()))
		for y := 0; y < box.Dy(); y++ {
			for x := 0; x < box.Dx(); x++ {
				want.SetRGBA(x, y, m.RGBAAt(box.Min.X-50+x, box.Min.Y-30+y))
			}
		}
		got := crop(m, at, box)
		if !same(got, want) {
			t.Error("recorte diferente", box)
			continue
		}
		if a, b := fine(got), fine(want); change(a, b) != 0 || len(a.l) != len(b.l) {
			t.Error("brilho diferente", box)
		}
	}
	for _, box := range []image.Rectangle{image.Rect(49, 30, 60, 40), image.Rect(240, 140, 251, 150), image.Rect(60, 60, 60, 90), image.Rect(0, 0, 10, 10)} {
		if crop(m, at, box) != nil {
			t.Error("recortou fora da imagem", box)
		}
	}
	if crop(nil, at, at) != nil {
		t.Error("recortou o que não existe")
	}
}

func TestBrilhoReduzido(t *testing.T) {
	a, b := noise(2560, 1440, 2), noise(2560, 1440, 2)
	if p := fine(a); p.step != 2 || p.gw != 1280 || len(p.l) != 1280*720 {
		t.Error("tamanho", p.step, p.gw, len(p.l))
	}
	if p := rough(a); p.step != 6 || p.gw != 427 || len(p.l) != 427*240 {
		t.Error("tamanho", p.step, p.gw, len(p.l))
	}
	for y := 0; y < 144; y++ { // um décimo da tela
		for x := 0; x < 2560*4; x++ {
			b.Pix[y*b.Stride+x] = ^b.Pix[y*b.Stride+x]
		}
	}
	if c := change(fine(a), fine(b)); c < 0.06 || c > 0.1 {
		t.Error("mudou um décimo da tela, e a conta deu", c)
	}
	if change(fine(a), fine(noise(1280, 720, 2))) != 1 {
		t.Error("tamanhos diferentes têm que contar como tudo mudado")
	}
}

// A memória das capturas é a mesma de uma olhada para a outra, e volta para o computador quando ninguém olha.
func TestCameraReaproveita(t *testing.T) {
	if os.PathSeparator != '/' {
		t.Skip("no Windows, TestCaptura confere")
	}
	file := filepath.Join(t.TempDir(), "tela.png")
	t.Setenv("D4BUILDS_TELA", file)
	put := func(m *image.RGBA) {
		f, _ := os.Create(file)
		png.Encode(f, m)
		f.Close()
	}
	one, two := noise(300, 200, 3), noise(300, 200, 4)
	s := &server{}
	put(one)
	a := s.cam.full.grab(one.Rect)
	if !same(a, one) {
		t.Fatal("captura diferente da tela")
	}
	put(two)
	b := s.cam.full.grab(two.Rect)
	if !same(b, two) || &a.Pix[0] != &b.Pix[0] {
		t.Error("a segunda captura tinha que usar a mesma memória e mostrar a tela nova")
	}
	s.seen = fine(b)
	s.eye.Lock()
	s.release()
	if s.cam.full.m == nil {
		t.Error("soltou a imagem com alguém olhando")
	}
	s.eye.Unlock()
	s.release()
	if s.cam.full.m != nil || s.seen == nil {
		t.Error("parado, solta a imagem e continua lembrando o que já leu")
	}
}
