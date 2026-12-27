package main

import "image"

// levelBox é o recorte em volta do losango com o nível, à esquerda da barra de experiência.
// Ele fica sempre no mesmo lugar, contado do meio e do fundo da janela do jogo.
func levelBox(win image.Rectangle) image.Rectangle {
	u := float64(win.Dy()) / 1080
	cx, cy, r := (win.Min.X+win.Max.X)/2-int(191*u+0.5), win.Max.Y-int(128*u+0.5), int(30*u+0.5)
	return image.Rect(cx-r, cy-r, cx+r+1, cy+r+1).Intersect(win)
}

// levelInk olha só o miolo do losango. Devolve o brilho de cada ponto, ou nil se não há losango ali:
// o fundo é de bronze e o número é quase branco.
func levelInk(m *image.RGBA) []uint8 {
	w, h := m.Rect.Dx(), m.Rect.Dy()
	if w != h || w < 30 {
		return nil
	}
	c, r := w/2, w*14/61
	good, white, all := 0, 0, 0
	var ink []uint8
	for y := c - r; y <= c+r; y++ {
		for x := c - r; x <= c+r; x++ {
			if abs(x-c)+abs(y-c) > r {
				continue
			}
			p := m.Pix[y*m.Stride+x*4:]
			R, G, B := int(p[0]), int(p[1]), int(p[2])
			all++
			if min(R, G, B) > 130 {
				white++
			} else if R >= G-2 && G >= B && R-B > 8 && R < 215 {
				good++
			}
			ink = append(ink, uint8(luma(p)))
		}
	}
	if (good+white)*100 < all*85 || white*200 < all || white*100 > all*45 {
		return nil
	}
	return ink
}

func abs(x int) int {
	if x < 0 {
		return -x
	}
	return x
}

// sameLevel diz se o número é o mesmo nos dois recortes.
func sameLevel(a, b []uint8) bool {
	if a == nil || len(a) != len(b) {
		return false
	}
	diff := 0
	for i := range a {
		if d := int(a[i]) - int(b[i]); d > 40 || d < -40 {
			diff++
		}
	}
	return diff*50 < len(a)
}
