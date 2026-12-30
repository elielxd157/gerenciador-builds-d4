//go:build !windows

package main

import (
	"encoding/base64"
	"encoding/json"
	"image"
	"os"
	"testing"
)

func TestEnchant(t *testing.T) {
	b, err := os.ReadFile("test/amostras/encantos.json")
	if err != nil {
		t.Fatal(err)
	}
	var raw struct{ Par, Outro string }
	if err := json.Unmarshal(b, &raw); err != nil {
		t.Fatal(err)
	}
	crop := func(s string) *image.RGBA {
		p, _ := base64.StdEncoding.DecodeString(s)
		m := image.NewRGBA(image.Rect(0, 0, 157, 71))
		for i := 0; i < 157*71; i++ {
			copy(m.Pix[i*4:], p[i*3:i*3+3])
			m.Pix[i*4+3] = 255
		}
		return m
	}
	if !enchantRings(crop(raw.Par)) {
		t.Error("não viu os círculos de encantamento")
	}
	if enchantRings(crop(raw.Outro)) || enchantRings(image.NewRGBA(image.Rect(0, 0, 157, 71))) {
		t.Error("viu círculos onde não há")
	}
	for _, c := range []struct {
		win  image.Rectangle
		want image.Rectangle
	}{{image.Rect(0, 0, 1920, 1080), image.Rect(882, 832, 1039, 903)}, {image.Rect(100, 50, 2660, 1130), image.Rect(1302, 882, 1459, 953)}} {
		if got := enchantBox(c.win); got != c.want {
			t.Errorf("recorte %v, quero %v", got, c.want)
		}
	}
}
