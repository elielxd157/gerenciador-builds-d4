package main

import (
	"image"
	"time"
)

// O inventário aberto no jogo. Quem lê os espaços é web/bolsa.js; aqui só se vê, com pouco trabalho,
// se ele está na tela e se mudou. O painel fica sempre encostado à direita e acompanha a altura da tela.

// bagBox é um pedaço do painel, em pontos de uma tela de 1080 linhas contados da borda direita e do alto.
func bagBox(win image.Rectangle, left, top, right, bottom float64) image.Rectangle {
	u := float64(win.Dy()) / 1080
	return image.Rect(win.Max.X-int(left*u), win.Min.Y+int(top*u), win.Max.X-int(right*u), win.Min.Y+int(bottom*u)).Intersect(win)
}
func bagTabs(win image.Rectangle) image.Rectangle  { return bagBox(win, 290, 676, 40, 710) }
func bagGrid(win image.Rectangle) image.Rectangle  { return bagBox(win, 658, 720, 42, 968) }
func bagPanel(win image.Rectangle) image.Rectangle { return bagBox(win, 690, 0, 0, 1080) }

// bagTab diz se a aba acesa do inventário é a do Equipamento ou a do Talismã, as duas que guardam peças.
func bagTab(m *image.RGBA) bool {
	if m == nil || m.Rect.Dx() < 120 || m.Rect.Dy() < 12 {
		return false
	}
	w, h := m.Rect.Dx(), m.Rect.Dy()
	red := func(a, b float64) float64 {
		n, r := 0, 0
		for y := 0; y < h; y += 2 {
			for x := int(a * float64(w)); x < int(b*float64(w)); x += 2 {
				p := m.Pix[y*m.Stride+x*4:]
				if p[0] > 90 && 10*int(p[0]) > 24*int(max(p[1], p[2])) {
					r++
				}
				n++
			}
		}
		return float64(r) / float64(max(1, n))
	}
	gear, charm := red(0.03, 0.21), red(0.23, 0.41)
	return max(gear, charm) > 0.3 && min(gear, charm) < 0.08 && red(0.45, 1) < 0.05
}

// bagHover diz se há um espaço apontado: o jogo desenha uma moldura branca em volta dele, e a descrição tapa o resto.
func bagHover(m *image.RGBA) bool {
	side := m.Rect.Dx() * 44 / 616 // o espaço tem 55 pontos; a grade recortada, 616
	for y := 0; y < m.Rect.Dy(); y++ {
		run, row := 0, m.Pix[y*m.Stride:]
		for x := 0; x < m.Rect.Dx(); x++ {
			if p := row[x*4:]; min(p[0], p[1], p[2]) > 150 {
				if run++; run >= side {
					return true
				}
			} else {
				run = 0
			}
		}
	}
	return false
}

// bag diz se é hora de mandar o inventário: quando ele muda e fica parado, e mais uma vez para confirmar.
func (s *server) bag(grid *image.RGBA) bool {
	if grid == nil {
		return false
	}
	if bagHover(grid) {
		s.sackN = min(s.sackN, 1) // a lista pode ganhar esta peça: quando o mouse sair, olha mais uma vez
		return false
	}
	is := fine(grid)
	if change(s.sack, is) > 0.002 {
		s.sack, s.sackN, s.sackT = is, 0, time.Now()
		return false
	}
	if s.sackN > 1 || time.Since(s.sackT) < 500*time.Millisecond {
		return false
	}
	s.sackN, s.sackT = s.sackN+1, time.Now()
	return true
}
