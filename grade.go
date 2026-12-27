package main

import (
	"image"
	"math"
	"sync"
)

type gridMem struct {
	sum []uint32
	d   []float64
}

var grids = sync.Pool{New: func() any { return new(gridMem) }}

// boardGrid diz se a imagem mostra a tela de excelência: pontos acesos alinhados
// em uma grade quadrada. Quem reconhece o tabuleiro é web/tabuleiro.js.
func boardGrid(m *image.RGBA) bool {
	w0, h0 := m.Rect.Dx(), m.Rect.Dy()
	if h0 < 480 || w0 < h0 {
		return false
	}
	const h = 720
	f := float64(h0) / h
	w := int(float64(w0) / f)
	k := max(1, int(math.Round(f)))
	// Uma olhada por cima já descarta o combate: a tela de excelência é quase toda escura
	dark, all := 0, 0
	for y := 0; y < h0; y += 6 * k {
		for x := 0; x < w0; x += 6 * k {
			if luma(m.Pix[y*m.Stride+x*4:]) < 60 {
				dark++
			}
			all++
		}
	}
	if dark*100 < all*60 {
		return false
	}
	// Brilho em 720 linhas, com soma acumulada
	W, kk := w+1, k*k
	mem := grids.Get().(*gridMem)
	defer grids.Put(mem)
	if len(mem.sum) != W*(h+1) {
		mem.sum, mem.d = make([]uint32, W*(h+1)), make([]float64, w*h)
	}
	sum, d := mem.sum, mem.d
	clear(sum[:W])
	dark = 0
	for y := 0; y < h; y++ {
		row, Y := uint32(0), int(float64(y)*f)
		sum[(y+1)*W] = 0
		for x := 0; x < w; x++ {
			X, v := int(float64(x)*f), 0
			for j := 0; j < k; j++ {
				for i := 0; i < k; i++ {
					v += luma(m.Pix[min(h0-1, Y+j)*m.Stride+min(w0-1, X+i)*4:])
				}
			}
			if v < 60*kk {
				dark++
			}
			row += uint32(v) // pode dar a volta: as diferenças continuam certas
			sum[(y+1)*W+x+1] = sum[y*W+x+1] + row
		}
	}
	if dark*100 < w*h*70 { // combate raramente chega a isso
		return false
	}
	box := func(x, y, r int) (float64, float64) {
		l, t, R, B := max(0, x-r), max(0, y-r), min(w, x+r+1), min(h, y+r+1)
		return float64(sum[B*W+R]-sum[t*W+R]-sum[B*W+l]+sum[t*W+l]) / float64(kk), float64((R - l) * (B - t))
	}
	for _, cell := range []float64{22.6, 18.5, 27.5, 15.2, 33.5} {
		a, b, c := int(math.Round(0.3*cell)), int(math.Round(0.42*cell)), int(math.Round(0.56*cell))
		clear(d)
		n, q, p := float64((2*a+1)*(2*a+1)*kk), float64((2*b+1)*(2*b+1)), float64((2*c+1)*(2*c+1))
		ring := float64(kk) * (p - q)
		for y := 59; y < 668; y++ {
			// Longe das bordas os três quadrados cabem inteiros, e as contas ficam curtas
			lines := func(r int) ([]uint32, []uint32) { return sum[(y+r+1)*W : (y+r+2)*W], sum[(y-r)*W : (y-r+1)*W] }
			a1, a0 := lines(a)
			b1, b0 := lines(b)
			c1, c0 := lines(c)
			for x := 262; x < w; x++ {
				if x+c+1 > w {
					i, n := box(x, y, a)
					u, p := box(x, y, c)
					v, q := box(x, y, b)
					d[y*w+x] = i/n - (u-v)/(p-q)
					continue
				}
				i := a1[x+a+1] - a0[x+a+1] - a1[x-a] + a0[x-a]
				v := b1[x+b+1] - b0[x+b+1] - b1[x-b] + b0[x-b]
				u := c1[x+c+1] - c0[x+c+1] - c1[x-c] + c0[x-c]
				d[y*w+x] = float64(i)/n - float64(u-v)/ring
			}
		}
		r := int(math.Round(0.4 * cell))
		// Os pontos são procurados uma vez só; primeiro contam os fortes, depois os fracos também
		var weak, pts []image.Point
		for y := 59; y < 668; y++ {
			for x := max(r, 262); x < w-r; x++ {
				if v := d[y*w+x]; v >= 15 && peak(d, w, x, y, r) {
					if weak = append(weak, image.Pt(x, y)); v >= 28 {
						pts = append(pts, image.Pt(x, y))
					}
				}
			}
		}
		for i, l := range [][]image.Point{pts, weak} {
			if len(l) < 12 || i == 1 && len(weak) == len(pts) {
				continue
			}
			for p := 0.9 * cell; p < 1.11*cell; p += 0.02 {
				if align(l, p, false) > 0.45 && align(l, p, true) > 0.45 {
					return true
				}
			}
		}
	}
	return false
}

func peak(d []float64, w, x, y, r int) bool {
	v := d[y*w+x]
	for j := -r; j <= r; j++ {
		for i := -r; i <= r; i++ {
			if u := d[(y+j)*w+x+i]; u > v || u == v && (j < 0 || j == 0 && i < 0) {
				return false
			}
		}
	}
	return true
}

// align mede de 0 a 1 o quanto os pontos caem em múltiplos de p.
func align(pts []image.Point, p float64, vertical bool) float64 {
	s, t := 0.0, 0.0
	for _, q := range pts {
		v := q.X
		if vertical {
			v = q.Y
		}
		a := 2 * math.Pi * float64(v) / p
		s += math.Cos(a)
		t += math.Sin(a)
	}
	return math.Hypot(s, t) / float64(len(pts))
}

// mapStrip é a faixa do menu do alto, em volta da aba MAPA. O menu fica centralizado e acompanha a altura da tela.
func mapStrip(win image.Rectangle) image.Rectangle {
	h, c := win.Dy(), (win.Min.X+win.Max.X)/2
	return image.Rect(c-h*36/100, win.Min.Y+h*14/1000, c+h*8/100, win.Min.Y+h*46/1000).Intersect(win)
}

// mapTab diz se a aba acesa do menu é a do mapa: vermelha no lugar dela e escura nas vizinhas.
func mapTab(m *image.RGBA) bool {
	w, h := m.Rect.Dx(), m.Rect.Dy()
	if w < 100 || h < 8 {
		return false
	}
	// Fração de vermelho entre duas posições da faixa, que tem 44% da altura da tela
	red := func(a, b float64) float64 {
		n, r := 0, 0
		for y := 0; y < h; y += 2 {
			for x := int(a / 0.44 * float64(w)); x < int(b/0.44*float64(w)); x += 2 {
				p := m.Pix[y*m.Stride+x*4:]
				if int(p[0])-int(p[1]) > 45 && int(p[0])-int(p[2]) > 45 {
					r++
				}
				n++
			}
		}
		return float64(r) / float64(max(1, n))
	}
	return red(0.175, 0.271) > 0.35 && red(0, 0.12) < 0.08 && red(0.32, 0.44) < 0.08
}
