package main

import (
	"image"
	"math"
)

// enchantBox é o recorte com os dois círculos de encantamento do Mago, na tela de habilidades.
// Ficam sempre no mesmo lugar, contado do meio e do fundo da janela do jogo.
func enchantBox(win image.Rectangle) image.Rectangle {
	u := float64(win.Dy()) / 1080
	cx, cy, w, h := (win.Min.X+win.Max.X)/2, win.Max.Y-int(213*u+0.5), int(78*u+0.5), int(35*u+0.5)
	return image.Rect(cx-w, cy-h, cx+w+1, cy+h+1).Intersect(win)
}

// enchantRings diz se os dois círculos estão ali: fundo preto da tela de habilidades e um aro claro em cada um.
func enchantRings(m *image.RGBA) bool {
	w, h := m.Rect.Dx(), m.Rect.Dy()
	if h < 40 || w < h*2 {
		return false
	}
	u, cx, cy := float64(h)/71, float64(w-1)/2, float64(h-1)/2
	at := func(x, y float64) int {
		X, Y := int(math.Round(cx+x*u)), int(math.Round(cy+y*u))
		if X < 0 || Y < 0 || X >= w || Y >= h {
			return 0
		}
		return luma(m.Pix[Y*m.Stride+X*4:])
	}
	// Entre os círculos, no alto, não há nada
	dark, all := 0, 0
	for y := -34.0; y <= -26; y += 2 {
		for x := -16.0; x <= 16; x += 2 {
			all++
			if at(x, y) < 24 {
				dark++
			}
		}
	}
	if dark*100 < all*95 {
		return false
	}
	for _, c := range []float64{-43, 43} {
		lit := 0
		for k := 0; k < 48; k++ {
			s, t := math.Sincos(float64(k) / 48 * 2 * math.Pi)
			best := 0
			for r := 29.0; r <= 33; r++ {
				best = max(best, at(c+r*t, r*s))
			}
			if best > 48 {
				lit++
			}
		}
		if lit < 34 {
			return false
		}
	}
	return true
}
