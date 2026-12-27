package main

import "image"

// treeStrip é a faixa das abas "Árvore de habilidades" e "Excelência", no painel da direita. O painel
// fica encostado na direita da janela e acompanha a altura dela.
func treeStrip(win image.Rectangle) image.Rectangle {
	h := win.Dy()
	return image.Rect(win.Max.X-h*495/1000, win.Min.Y+h*40/1000, win.Max.X-h*145/1000, win.Min.Y+h*125/1000).Intersect(win)
}

// treeTab diz se a aba da árvore de habilidades é a acesa: vermelha no lugar dela e apagada na vizinha.
func treeTab(m *image.RGBA) bool {
	if m == nil {
		return false
	}
	w, h := m.Rect.Dx(), m.Rect.Dy()
	if w < 150 || h < 30 {
		return false
	}
	// Fração de vermelho entre duas posições da faixa, na altura mais vermelha
	red := func(a, b float64, y, tall int) float64 {
		n, r := 0, 0
		for j := y; j < y+tall; j += 2 {
			for x := int(a * float64(w)); x < int(b*float64(w)); x += 2 {
				p := m.Pix[j*m.Stride+x*4:]
				if p[0] > 70 && int(p[0]) > 2*int(max(p[1], p[2])) {
					r++
				}
				n++
			}
		}
		return float64(r) / float64(max(1, n))
	}
	tall := h * 30 / 100 // a aba tem 42 pontos em 1080 linhas, e o texto dela é claro
	for y := 0; y+tall <= h; y += 2 {
		if red(0.04, 0.48, y, tall) > 0.62 {
			return red(0.56, 0.95, y, tall) < 0.08
		}
	}
	return false
}

// treePart é o painel com a árvore, sem as abas do alto e os botões de baixo.
func treePart(win image.Rectangle) image.Rectangle {
	h := win.Dy()
	return image.Rect(win.Max.X-h*62/100, win.Min.Y+h*17/100, win.Max.X, win.Min.Y+h*93/100).Intersect(win)
}

// treeRed marca o vermelho escuro das ligações compradas em um quadriculado de 4 pontos em 1080 linhas.
// Só o que é fino: as brasas da borda, que não param de mexer, são manchas largas e ficam de fora.
func treeRed(m *image.RGBA, win image.Rectangle) []bool {
	a := treePart(image.Rect(0, 0, win.Dx(), win.Dy())).Intersect(m.Rect)
	step := max(2, win.Dy()*4/1080)
	var on []bool
	w := 0
	for y := a.Min.Y; y+step <= a.Max.Y; y += step {
		for x := a.Min.X; x+step <= a.Max.X; x += step {
			n := 0
			for j := 0; j < step; j += 2 {
				for i := 0; i < step; i += 2 {
					p := m.Pix[(y+j)*m.Stride+(x+i)*4:]
					if p[0] > 95 && p[1] < 48 && p[2] < 48 {
						n++
					}
				}
			}
			on = append(on, n*2 >= (step/2)*(step/2))
		}
		if w == 0 {
			w = len(on)
		}
	}
	// Vermelho em volta, a três quadrados de distância, nas oito direções: mancha
	out := make([]bool, len(on))
	for i := range on {
		if !on[i] || i%w < 3 || i%w >= w-3 || i < 3*w || i >= len(on)-3*w {
			continue
		}
		n := 0
		for _, d := range []int{-3, 3, -3 * w, 3 * w, -3*w - 3, -3*w + 3, 3*w - 3, 3*w + 3} {
			if on[i+d] {
				n++
			}
		}
		out[i] = n < 4
	}
	return out
}

// treeMoved conta os quadrados que mudaram. Uma ligação comprada pinta pelo menos uma dezena deles.
func treeMoved(a, b []bool) int {
	if len(a) != len(b) {
		return len(b)
	}
	n := 0
	for i := range a {
		if a[i] != b[i] {
			n++
		}
	}
	return n
}
