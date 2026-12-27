//go:build !windows

package main

import (
	"encoding/base64"
	"encoding/json"
	"image"
	"os"
	"testing"
)

func TestLevel(t *testing.T) {
	b, err := os.ReadFile("test/amostras/nivel.json")
	if err != nil {
		t.Fatal(err)
	}
	var raw map[string]string
	if err := json.Unmarshal(b, &raw); err != nil {
		t.Fatal(err)
	}
	crop := func(k string) *image.RGBA {
		p, _ := base64.StdEncoding.DecodeString(raw[k])
		m := image.NewRGBA(image.Rect(0, 0, 61, 61))
		for i := 0; i < 61*61; i++ {
			copy(m.Pix[i*4:], p[i*3:i*3+3])
			m.Pix[i*4+3] = 255
		}
		return m
	}
	ink := map[string][]uint8{}
	for _, k := range []string{"1", "7", "11", "20", "29"} {
		if ink[k] = levelInk(crop(k)); ink[k] == nil {
			t.Errorf("não viu o losango do nível %s", k)
		}
		if !sameLevel(ink[k], levelInk(crop(k))) {
			t.Errorf("nível %s diferente dele mesmo", k)
		}
	}
	for _, p := range [][2]string{{"1", "7"}, {"1", "11"}, {"7", "11"}, {"11", "20"}, {"7", "20"}} {
		if sameLevel(ink[p[0]], ink[p[1]]) {
			t.Errorf("%s e %s parecem iguais", p[0], p[1])
		}
	}
	if levelInk(crop("mapa")) != nil || levelInk(image.NewRGBA(image.Rect(0, 0, 61, 61))) != nil {
		t.Error("viu losango onde não há")
	}
	// O recorte tem sempre 61 pontos em 1080 linhas, e acompanha o meio da tela
	for _, c := range []struct {
		win  image.Rectangle
		want image.Rectangle
	}{{image.Rect(0, 0, 1920, 1080), image.Rect(739, 922, 800, 983)}, {image.Rect(100, 50, 2660, 1130), image.Rect(1159, 972, 1220, 1033)}} {
		if got := levelBox(c.win); got != c.want {
			t.Errorf("recorte %v, quero %v", got, c.want)
		}
	}
}
