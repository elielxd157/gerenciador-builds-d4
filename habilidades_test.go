//go:build !windows

package main

import (
	"image"
	"image/draw"
	_ "image/png"
	"os"
	"testing"
)

// treeShot põe a amostra, que é só o painel da direita, em uma janela inteira.
func treeShot(t *testing.T, name string) *image.RGBA {
	f, err := os.Open("test/amostras/" + name)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	src, _, err := image.Decode(f)
	if err != nil {
		t.Fatal(err)
	}
	h := src.Bounds().Dy()
	m := image.NewRGBA(image.Rect(0, 0, 1900, h))
	draw.Draw(m, image.Rect(1900-src.Bounds().Dx(), 0, 1900, h), src, src.Bounds().Min, draw.Src)
	return m
}

func part(m *image.RGBA, r image.Rectangle) *image.RGBA {
	o := image.NewRGBA(image.Rect(0, 0, r.Dx(), r.Dy()))
	draw.Draw(o, o.Rect, m, r.Min, draw.Src)
	return o
}

func TestArvoreAberta(t *testing.T) {
	a, b := treeShot(t, "arvore_comprado.png"), treeShot(t, "arvore_devolvido.png")
	for _, m := range []*image.RGBA{a, b} {
		if !treeTab(part(m, treeStrip(m.Rect))) {
			t.Error("não viu a aba da árvore acesa")
		}
	}
	// A aba vizinha acesa é a excelência, não a árvore
	strip := part(a, treeStrip(a.Rect))
	flip := image.NewRGBA(strip.Rect)
	for y := 0; y < strip.Rect.Dy(); y++ {
		for x := 0; x < strip.Rect.Dx(); x++ {
			flip.Set(strip.Rect.Dx()-1-x, y, strip.At(x, y))
		}
	}
	if treeTab(flip) || treeTab(nil) || treeTab(image.NewRGBA(image.Rect(0, 0, 370, 90))) {
		t.Error("viu a aba da árvore onde ela não está acesa")
	}
}

func TestArvoreMudou(t *testing.T) {
	b := treeShot(t, "arvore_devolvido.png")
	was := treeRed(b, b.Rect)
	if n := treeMoved(was, treeRed(b, b.Rect)); n != 0 {
		t.Errorf("a mesma imagem mudou %d", n)
	}
	// Comprar um aprimoramento pinta de vermelho uma ligação fina
	c := part(b, b.Rect)
	for y := 600; y < 650; y++ {
		for x := 1256; x < 1261; x++ {
			copy(c.Pix[y*c.Stride+x*4:], []uint8{190, 8, 8, 255})
		}
	}
	if n := treeMoved(was, treeRed(c, c.Rect)); n < 12 {
		t.Errorf("não notou a ligação nova: %d", n)
	}
	// Brasa: mancha larga não conta
	d := part(b, b.Rect)
	for y := 780; y < 960; y++ {
		for x := 1560; x < 1800; x++ {
			copy(d.Pix[y*d.Stride+x*4:], []uint8{180, 20, 10, 255})
		}
	}
	if n, all := treeMoved(was, treeRed(d, d.Rect)), 180*240/16; n > all/6 {
		t.Errorf("a mancha contou como ligação: %d de %d", n, all)
	}
}
