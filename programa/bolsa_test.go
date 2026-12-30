//go:build !windows

package main

import (
	"encoding/base64"
	"encoding/json"
	"image"
	"os"
	"testing"
	"time"
)

func TestBagTab(t *testing.T) {
	b, err := os.ReadFile("test/amostras/bolsa.json")
	if err != nil {
		t.Fatal(err)
	}
	var raw map[string]string
	if err := json.Unmarshal(b, &raw); err != nil {
		t.Fatal(err)
	}
	strip := func(k string) *image.RGBA {
		p, _ := base64.StdEncoding.DecodeString(raw[k])
		m := image.NewRGBA(image.Rect(0, 0, 250, 34))
		for i := 0; i < 250*34; i++ {
			copy(m.Pix[i*4:], p[i*3:i*3+3])
			m.Pix[i*4+3] = 255
		}
		return m
	}
	for _, k := range []string{"abas", "talisma"} {
		if !bagTab(strip(k)) {
			t.Errorf("não viu a aba acesa em %s", k)
		}
	}
	red := image.NewRGBA(image.Rect(0, 0, 250, 34))
	for i := 0; i < len(red.Pix); i += 4 {
		red.Pix[i] = 200
	}
	if bagTab(red) || bagTab(image.NewRGBA(image.Rect(0, 0, 250, 34))) || bagTab(nil) {
		t.Error("viu o inventário onde não há")
	}
	if got := bagTabs(image.Rect(0, 0, 1920, 1080)); got != image.Rect(1630, 676, 1880, 710) {
		t.Errorf("faixa das abas em %v", got)
	}
}

// Manda quando muda e fica parado, e só mais uma vez para confirmar.
func TestBagWhen(t *testing.T) {
	s, a, b := &server{}, noise(300, 200, 3), noise(300, 200, 4)
	late := func() { s.sackT = time.Now().Add(-time.Second) }
	if s.bag(a) || s.bag(a) {
		t.Error("mandou antes de a imagem ficar parada")
	}
	for i, want := range []bool{true, true, false, false} {
		if late(); s.bag(a) != want {
			t.Errorf("vez %d: esperava %v", i, want)
		}
	}
	// Com o mouse em uma peça não manda nada, e ao sair dela manda uma vez só
	over := noise(300, 200, 3)
	for x := 40; x < 70; x++ {
		copy(over.Pix[60*over.Stride+x*4:], []uint8{240, 240, 240, 255})
	}
	for i, m := range []*image.RGBA{over, over, a, a} {
		if late(); s.bag(m) != (i == 2) {
			t.Errorf("mouse em uma peça, vez %d", i)
		}
	}
	if late(); s.bag(b) {
		t.Error("mandou no meio da mudança")
	}
	if late(); !s.bag(b) {
		t.Error("mudou e não mandou")
	}
}
