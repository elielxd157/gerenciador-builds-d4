package main

import (
	"image"
	"runtime/debug"
	"time"
)

// O que faz a captura pesar pouco: as imagens inteiras são reaproveitadas de uma olhada para a outra,
// e o que precisa ser lembrado fica só como brilho, em tamanho reduzido.

// plane é o brilho de uma imagem, um ponto a cada step. w e h são as medidas da imagem original.
type plane struct {
	w, h, step, gw int
	l              []uint8
}

func shade(m *image.RGBA, step int) *plane {
	w, h := m.Rect.Dx(), m.Rect.Dy()
	p := &plane{w: w, h: h, step: step, gw: (w + step - 1) / step}
	p.l = make([]uint8, 0, p.gw*((h+step-1)/step))
	for y := 0; y < h; y += step {
		row := m.Pix[y*m.Stride : y*m.Stride+w*4]
		for o := 0; o < len(row); o += step * 4 {
			p.l = append(p.l, uint8(luma(row[o:o+4])))
		}
	}
	return p
}

// fine serve para comparar textos e telas inteiras; rough, para procurar descrições.
func fine(m *image.RGBA) *plane  { return shade(m, max(1, m.Rect.Dy()/720)) }
func rough(m *image.RGBA) *plane { return shade(m, max(2, m.Rect.Dy()/240)) }

// change devolve que fração da tela mudou de verdade entre as duas imagens.
func change(a, b *plane) float64 { return moved(a, b, 28) }

func moved(a, b *plane, lim int) float64 {
	if a == nil || b == nil || a.w != b.w || a.h != b.h || len(a.l) != len(b.l) || len(b.l) == 0 {
		return 1
	}
	diff := 0
	for i, v := range b.l {
		if d := int(v) - int(a.l[i]); d > lim || d < -lim {
			diff++
		}
	}
	return float64(diff) / float64(len(b.l))
}

// crop recorta sem copiar. m mostra a área at da tela, e box também está em pontos da tela.
// O recorte vale enquanto m valer.
func crop(m *image.RGBA, at, box image.Rectangle) *image.RGBA {
	if m == nil || box.Empty() || !box.In(at) {
		return nil
	}
	w, h, o := box.Dx(), box.Dy(), (box.Min.Y-at.Min.Y)*m.Stride+(box.Min.X-at.Min.X)*4
	return &image.RGBA{Pix: m.Pix[o : o+(h-1)*m.Stride+w*4], Stride: m.Stride, Rect: image.Rect(0, 0, w, h)}
}

// camera guarda as duas imagens grandes que são reaproveitadas: a área em volta do mouse e a janela inteira.
type camera struct {
	near, full shot
	rest       *time.Timer
	low        bool // o programa está atrás do jogo na fila do processador
	lowT       time.Time
}

// look é uma olhada: captura só o que for pedido, e uma vez só.
type look struct {
	c         *camera
	win, area image.Rectangle
	m, all    *image.RGBA
}

// whole é a janela inteira; around, a faixa em volta do mouse.
func (k *look) whole() *image.RGBA {
	if k.all == nil {
		k.all = k.c.full.grab(k.win)
	}
	return k.all
}

func (k *look) around() *image.RGBA {
	if k.m == nil {
		if k.m = crop(k.all, k.win, k.area); k.m == nil {
			k.m = k.c.near.grab(k.area)
		}
	}
	return k.m
}

// part é um pedaço pequeno: sai do que já foi capturado, ou é capturado sozinho.
func (k *look) part(box image.Rectangle) *image.RGBA {
	if p := crop(k.all, k.win, box); p != nil {
		return p
	}
	if p := crop(k.m, k.area, box); p != nil {
		return p
	}
	return grab(box)
}

const restAfter = 8 * time.Second

// used avisa que alguém está olhando; idle, que parou. Sem ninguém por um tempo, a memória volta para o computador.
// O que já foi lido continua lembrado: em um computador lento, a página pode levar mais que isso em uma leitura só.
func (s *server) used() {
	if s.cam.rest != nil {
		s.cam.rest.Stop()
	}
}

func (s *server) idle() {
	s.cam.rest = time.AfterFunc(restAfter, s.release)
}

func (s *server) release() {
	if !s.eye.TryLock() {
		return
	}
	defer s.eye.Unlock()
	s.cam.near.drop()
	s.cam.full.drop()
	s.yield(false)
	debug.FreeOSMemory()
}

// yield deixa o jogo passar na frente enquanto ele está na tela. De tempo em tempo repete, porque a janela pode abrir processos novos.
func (s *server) yield(on bool) {
	if on == s.cam.low && (!on || time.Since(s.cam.lowT) < 30*time.Second) {
		return
	}
	s.cam.low, s.cam.lowT = on, time.Now()
	giveWay(on)
}
