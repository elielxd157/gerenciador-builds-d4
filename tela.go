package main

import (
	"encoding/binary"
	"encoding/json"
	"fmt"
	"image"
	"io"
	"net/http"
	"sort"
	"strconv"
	"sync"
	"time"
)

// Acompanhar o jogo: olha a imagem da janela do Diablo IV, como um gravador de tela.
// Não lê a memória do jogo, não envia teclas e só funciona enquanto a pessoa deixa ligado.

// view diz onde está a janela do jogo e o mouse, em pixels da tela.
type view struct {
	win    image.Rectangle
	cursor image.Point
}

const (
	stWait  = "esperando" // jogo na frente, sem descrição parada na tela
	stAway  = "fora"      // o jogo não é a janela da frente
	stBlack = "preto"     // a captura veio toda preta (tela cheia exclusiva)
)

func luma(p []uint8) int { return (int(p[0])*77 + int(p[1])*150 + int(p[2])*29) >> 8 }

var sums = sync.Pool{New: func() any { return new([][3]int32) }}

// findPanel procura uma descrição de item: um bloco parado entre as duas imagens a e b,
// com fundo escuro e texto claro. m é a imagem inteira de b. Devolve a área encontrada. A árvore de habilidades também é
// escura e parada, então a melhor área que ainda não estava em seen é que vale.
func findPanel(a, b *plane, m *image.RGBA, seen *plane) (image.Rectangle, bool) {
	if a == nil || a.w != b.w || a.h != b.h {
		return image.Rectangle{}, false
	}
	H, step := b.h, b.step
	gw, gh := b.w/step, H/step
	bw, bh := H/5/step, H*3/10/step
	if gw <= bw || gh <= bh {
		return image.Rectangle{}, false
	}
	// Somas acumuladas de: parado, escuro, claro
	mem := sums.Get().(*[][3]int32)
	defer sums.Put(mem)
	if n := (gw + 1) * (gh + 1); cap(*mem) < n {
		*mem = make([][3]int32, n)
	}
	sum := (*mem)[:(gw+1)*(gh+1)]
	clear(sum[:gw+1])
	for y := 0; y < gh; y++ {
		var row [3]int32
		sum[(y+1)*(gw+1)] = row
		for x := 0; x < gw; x++ {
			l, k := int(b.l[y*b.gw+x]), int(a.l[y*a.gw+x])
			if d := l - k; d > -14 && d < 14 {
				row[0]++
			}
			if l < 62 {
				row[1]++
			} else if l > 110 {
				row[2]++
			}
			up := &sum[y*(gw+1)+x+1]
			sum[(y+1)*(gw+1)+x+1] = [3]int32{up[0] + row[0], up[1] + row[1], up[2] + row[2]}
		}
	}
	// Quanto de cada coisa há em um pedaço da grade
	part := func(x, y, w, h int) (v [3]float64) {
		for i := range v {
			v[i] = float64(sum[(y+h)*(gw+1)+x+w][i]-sum[y*(gw+1)+x+w][i]-sum[(y+h)*(gw+1)+x][i]+sum[y*(gw+1)+x][i]) / float64(w*h)
		}
		return
	}
	type spot struct {
		s  float64
		at image.Point
	}
	var spots []spot
	for y := 0; y+bh <= gh; y += 3 {
		for x := 0; x+bw <= gw; x += 3 {
			v := part(x, y, bw, bh)
			if v[0] < 0.97 || v[1] < 0.66 || v[2] < 0.045 || v[2] > 0.25 {
				continue
			}
			spots = append(spots, spot{v[1] + 3*v[2], image.Pt(x, y)})
		}
	}
	sort.Slice(spots, func(i, j int) bool { return spots[i].s > spots[j].s })
	var tried []image.Point
	at, ok := image.Point{}, false
next:
	for _, p := range spots {
		for _, t := range tried {
			if d := p.at.Sub(t); d.X*2 < bw && -d.X*2 < bw && d.Y*2 < bh && -d.Y*2 < bh {
				continue next
			}
		}
		tried = append(tried, p.at)
		if !sameText(seen, m, image.Rect(p.at.X*step, p.at.Y*step, (p.at.X+bw)*step, (p.at.Y+bh)*step)) {
			at, ok = p.at, true
			break
		}
	}
	if !ok {
		return image.Rectangle{}, false
	}
	// Cresce para cima e para baixo enquanto continuar parado e escuro
	top, bottom := at.Y, at.Y+bh
	on := func(y int) bool { v := part(at.X, y, bw, 4); return v[0] > 0.96 && v[1] > 0.4 }
	for top >= 4 && on(top-4) {
		top -= 4
	}
	for bottom+4 <= gh && on(bottom) {
		bottom += 4
	}
	return image.Rect(at.X*step, top*step, (at.X+bw)*step, bottom*step), true
}

// sameText diz se o texto dentro da área é o mesmo na imagem lembrada e na de agora.
func sameText(a *plane, b *image.RGBA, box image.Rectangle) bool {
	if a == nil || a.w != b.Rect.Dx() || a.h != b.Rect.Dy() {
		return false
	}
	bright, diff, step := 1, 0, a.step
	for y := (box.Min.Y + step - 1) / step; y*step < box.Max.Y; y++ {
		for x := (box.Min.X + step - 1) / step; x*step < box.Max.X; x++ {
			l, k := luma(b.Pix[y*step*b.Stride+x*step*4:]), int(a.l[y*a.gw+x])
			if l > 110 {
				bright++
			}
			if l-k > 45 || k-l > 45 {
				diff++
			}
		}
	}
	return diff*200 < bright
}

func isBlack(m *image.RGBA) bool {
	for i := 0; i+3 < len(m.Pix); i += 4 * 97 {
		if m.Pix[i]|m.Pix[i+1]|m.Pix[i+2] > 6 {
			return false
		}
	}
	return true
}

// area é a faixa em volta do mouse onde as descrições aparecem.
func (v view) area() image.Rectangle {
	d := v.win.Dy() * 95 / 100
	return image.Rect(v.cursor.X-d, v.win.Min.Y, v.cursor.X+d, v.win.Max.Y).Intersect(v.win)
}

// still diz se o mouse está praticamente parado: a mão treme um pouco e isso não conta.
func still(a, b view) bool {
	d, lim := a.cursor.Sub(b.cursor), max(3, b.win.Dy()/100)
	return a.win == b.win && d.X <= lim && -d.X <= lim && d.Y <= lim && -d.Y <= lim
}

// writeBMP envia a imagem sem compactar, que levava mais tempo do que transportar. Vai em pedaços, sem montar outra cópia inteira.
func writeBMP(out io.Writer, m *image.RGBA) error {
	w, h := m.Rect.Dx(), m.Rect.Dy()
	row := (w*3 + 3) &^ 3
	b := make([]byte, 54, max(54, 32*row))
	le := binary.LittleEndian
	copy(b, "BM")
	le.PutUint32(b[2:], uint32(54+row*h))
	le.PutUint32(b[10:], 54)
	le.PutUint32(b[14:], 40)
	le.PutUint32(b[18:], uint32(w))
	le.PutUint32(b[22:], uint32(-int32(h))) // de cima para baixo
	le.PutUint16(b[26:], 1)
	le.PutUint16(b[28:], 24)
	if _, err := out.Write(b); err != nil {
		return err
	}
	for y := 0; y < h; {
		b = b[:min(32, h-y)*row]
		for i := 0; i < len(b); i, y = i+row, y+1 {
			src, dst := m.Pix[y*m.Stride:y*m.Stride+w*4], b[i:i+row]
			for x, o := 0, 0; x+3 < len(src) && o+2 < len(dst); x, o = x+4, o+3 {
				dst[o], dst[o+1], dst[o+2] = src[x+2], src[x+1], src[x]
			}
		}
		if _, err := out.Write(b); err != nil {
			return err
		}
	}
	return nil
}

const (
	lookEvery = 400 * time.Millisecond // ritmo normal
	lookSoon  = 140 * time.Millisecond // logo depois de o mouse parar
	lookNext  = 100 * time.Millisecond // para confirmar que a descrição está parada
	lookSlow  = time.Second            // sem ninguém mexer no teclado nem no mouse
	restTime  = 80 * time.Millisecond  // mouse parado por este tempo: já olha
	soonFor   = 900 * time.Millisecond // por quanto tempo depois da parada olha mais vezes
	handsOff  = 5 * time.Second        // sem mexer em nada por este tempo: ritmo lento
)

// pause escolhe a espera até a próxima olhada. Se capturar a tela for lento neste computador,
// espera mais, para não pesar no jogo.
func pause(cost, rested, hands time.Duration, found, grid bool) time.Duration {
	switch {
	case hands > handsOff:
		return lookSlow
	case !grid && found:
		return max(lookNext, min(4*cost, lookEvery))
	case !grid && rested < soonFor:
		return max(lookSoon, min(4*cost, lookEvery))
	}
	return max(lookEvery, min(8*cost, lookSlow))
}

// screen segura o pedido até aparecer uma descrição nova, ou até o estado mudar.
// Quem espera é o servidor porque a janela, atrás do jogo, tem os relógios freados.
func (s *server) screen(w http.ResponseWriter, r *http.Request) {
	// Quem acabou de religar espera o pedido anterior terminar
	free := s.eye.TryLock()
	for i := 0; i < 20 && !free; i++ {
		time.Sleep(100 * time.Millisecond)
		free = s.eye.TryLock()
	}
	if !free {
		fail(w, 409, "Já estou acompanhando o jogo em outra janela.")
		return
	}
	defer s.eye.Unlock()
	s.used()
	defer s.idle()
	known := r.URL.Query().Get("state")
	if known == "" {
		s.treeN = 0
		s.seen, s.board, s.dull, s.chart, s.level, s.spell, s.tree, s.sack = nil, nil, nil, nil, nil, nil, nil, nil
	}
	var prev, base, grid, gridR, chart *plane // grid e chart: a última imagem inteira da tela de excelência e do mapa; base: a última em que não havia descrição nova
	atMap, atTree := false, false
	var red []bool // a árvore na olhada anterior
	var was view
	var again bool
	moment := time.Now()
	end := moment.Add(20 * time.Second)
	send := func(m *image.RGBA, kind string) {
		w.Header().Set("Content-Type", "image/bmp")
		w.Header().Set("X-Tela", kind)
		w.Header().Set("Content-Length", strconv.Itoa(54+(m.Rect.Dx()*3+3)&^3*m.Rect.Dy()))
		writeBMP(w, m)
	}
	for turn := 0; ; turn++ {
		v, state := gameView()
		s.yield(state == "")
		cost, found := time.Duration(0), false
		if state == "" {
			state = stWait
			if still(v, was) {
				v = was
			} else {
				prev, base, was, moment = nil, nil, v, time.Now()
			}
			t0 := time.Now()
			k := &look{c: &s.cam, win: v.win, area: v.area()}
			// Nestas telas a janela inteira é usada de qualquer jeito: uma captura só, e o resto sai dela
			if atMap || atTree || grid != nil {
				k.whole()
			}
			var m *image.RGBA
			if !atMap {
				m = k.around()
			}
			// O mapa vai inteiro, depois de parado, se mudou ou a cada minuto: o ícone do chefe pode ter surgido
			if atMap || turn%2 == 0 {
				strip := k.part(mapStrip(v.win))
				atMap = strip != nil && mapTab(strip)
			}
			if atMap {
				var now *plane
				if all := k.whole(); all != nil {
					now = fine(all)
					if change(chart, now) < 0.02 && (change(s.chart, now) > 0.03 || time.Since(s.chartT) > time.Minute) {
						s.chart, s.chartT = now, time.Now()
						send(all, "mapa")
						return
					}
				}
				chart, prev, base, grid, m = now, nil, nil, nil, nil
			} else {
				chart = nil
				m = k.around()
			}
			// O nível é um recorte pequeno: vai quando o número muda, e mais uma vez para confirmar
			if m != nil && turn%5 == 2 {
				if box := k.part(levelBox(v.win)); box != nil {
					if ink := levelInk(box); ink != nil {
						if !sameLevel(s.level, ink) {
							s.level, s.levelN = ink, 0
						}
						// De tempo em tempo manda de novo: uma leitura que falhou não pode valer para sempre
						if s.levelN > 1 && time.Since(s.levelT) > 20*time.Second {
							s.levelN = 0
						}
						if s.levelN == 0 || s.levelN == 1 && time.Since(s.levelT) > 500*time.Millisecond {
							s.levelN, s.levelT = s.levelN+1, time.Now()
							send(box, "nivel")
							return
						}
					}
				}
			}
			// Os encantamentos do Mago também: um recorte pequeno, só com a tela de habilidades aberta
			if m != nil && turn%5 == 4 {
				if box := k.part(enchantBox(v.win)); box != nil && enchantRings(box) {
					if is := fine(box); change(s.spell, is) > 0.02 {
						s.spell, s.spellN = is, 0
					}
					if s.spellN > 1 && time.Since(s.spellT) > 20*time.Second {
						s.spellN = 0 // como no nível: uma leitura que falhou não pode valer para sempre
					}
					if s.spellN == 0 || s.spellN == 1 && time.Since(s.spellT) > time.Second {
						s.spellN, s.spellT = s.spellN+1, time.Now()
						send(box, "encanto")
						return
					}
				}
			}
			// O inventário, para saber o que já saiu dele
			if m != nil && turn%5 == 3 && !atTree && bagTab(k.part(bagTabs(v.win))) && s.bag(k.part(bagGrid(v.win))) {
				if all := k.part(bagPanel(v.win)); all != nil {
					send(all, "bolsa")
					return
				}
			}
			// A árvore de habilidades vai inteira quando o que está comprado muda na tela, depois de parada
			if m != nil {
				if atTree = treeTab(k.part(treeStrip(v.win))); !atTree {
					red = nil
				} else if time.Since(s.treeT) > 700*time.Millisecond || s.tree == nil {
					if now := k.whole(); now != nil {
						is := treeRed(now, v.win)
						// Perto das brasas a imagem nunca para: passados 2 segundos, vai assim mesmo
						calm := red != nil && (treeMoved(red, is) < 12 || time.Since(s.treeT) > 2*time.Second)
						if calm && (s.tree == nil || treeMoved(s.tree, is) >= 12) {
							s.treeN = 0
						}
						// Mais uma vez um pouco depois: o mouse ou uma animação podia estar em cima do que mudou
						if calm && (s.treeN == 0 || s.treeN == 1 && time.Since(s.treeT) > 1500*time.Millisecond) {
							s.tree, s.treeT, s.treeN = is, time.Now(), s.treeN+1
							send(now, "arvore")
							return
						}
						red = is
					}
				}
			}
			cost = time.Since(t0)
			if m != nil {
				if isBlack(m) {
					state = stBlack
				} else {
					now := rough(m)
					// A tela de excelência vai inteira, depois de parada e só se mudou. Reconhecer essa tela é o que mais
					// pesa: se a imagem é a mesma da última vez, a resposta também é
					if grid != nil || turn%3 == 0 && (moved(s.dull, now, 14) > 0.002 || time.Since(s.dullT) > 10*time.Second) {
						var is *plane
						if !atTree && (grid != nil && moved(gridR, now, 14) < 0.002 || boardGrid(m)) {
							if all := k.whole(); all != nil {
								is = fine(all)
								if change(grid, is) < 0.01 && change(s.board, is) > 0.00005 {
									s.board = is
									send(all, "tabuleiro")
									return
								}
							}
						} else if !atTree {
							s.dull, s.dullT = now, time.Now()
						}
						grid, gridR = is, now
					}
					// Nada mudou desde a última procura, que não achou nada: não procura de novo. De três em três, procura mesmo assim
					if grid == nil && (turn%3 == 0 || moved(base, now, 6) > 0) {
						if box, ok := findPanel(prev, now, m, s.seen); ok {
							s.seen = fine(m)
							// Onde está a descrição na imagem, e o mouse contado da direita e do alto da janela
							w.Header().Set("X-Painel", fmt.Sprintf("%d,%d,%d,%d", box.Min.X, box.Min.Y, box.Dx(), box.Dy()))
							if atTree {
								w.Header().Set("X-Arvore", "1")
							}
							w.Header().Set("X-Mouse", fmt.Sprintf("%d,%d", v.win.Max.X-v.cursor.X, v.cursor.Y-v.win.Min.Y))
							send(m, "descricao")
							return
						}
						// Já há uma descrição nova na imagem, falta só confirmar que está parada
						_, dark := findPanel(now, now, m, s.seen)
						found, again = dark && !again, dark && !again
						if base = now; dark {
							base = nil
						}
					}
					prev = now
				}
			}
		} else {
			prev, base, grid, chart, atMap = nil, nil, nil, nil, false
		}
		if state != known || time.Now().After(end) {
			w.Header().Set("Content-Type", "application/json; charset=utf-8")
			json.NewEncoder(w).Encode(map[string]string{"state": state})
			return
		}
		// Espera de olho só na posição do mouse, que não custa nada: parou, olha na hora
		watch := state == stWait && grid == nil && !atMap
		next, dirty, nap := time.Now().Add(pause(cost, time.Since(moment), handsIdle(), found, !watch)), false, 20*time.Millisecond
		if !watch {
			nap = lookEvery // sem descrição para esperar: dorme direto
		}
		for time.Now().Before(next) && time.Now().Before(end) {
			select {
			case <-r.Context().Done():
				return
			case <-time.After(min(nap, max(time.Millisecond, time.Until(next)))):
			}
			if !watch {
				continue
			}
			if v, st := gameView(); st == "" && !still(v, was) {
				prev, base, was, moment, dirty = nil, nil, v, time.Now(), true
				next = moment.Add(lookEvery)
			} else if dirty && time.Since(moment) >= restTime {
				break
			}
		}
	}
}
