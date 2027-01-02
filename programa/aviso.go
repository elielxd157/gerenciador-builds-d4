package main

import (
	"encoding/json"
	"image"
	"net/http"
	"sort"
	"sync"
	"time"
)

// Avisos por cima do jogo: uma janelinha que não recebe cliques nem rouba o teclado.
// Só desenha por cima da tela, não toca no jogo.
type notice struct {
	ID     string      `json:"id"` // um aviso novo com o mesmo id toma o lugar do antigo
	Title  string      `json:"title"`
	Text   string      `json:"text"`
	Tone   string      `json:"tone"`
	Secs   int         `json:"secs"`   // 0: fica até mandar tirar, só com o jogo na frente
	Corner string      `json:"corner"` // tl, tr, bl, br
	Sound  bool        `json:"sound"`
	Size   float64     `json:"size"` // tamanho da letra: 1 é o normal
	Rows   []noticeRow `json:"rows"` // linhas do quadro, no lugar do título e do texto
	until  time.Time
}

// noticeRow é uma linha do quadro: o assunto, em cor, e o que fazer.
type noticeRow struct {
	Label string `json:"k"`
	Text  string `json:"t"`
	Tone  string `json:"c"`
}

type noticeList struct {
	sync.Mutex
	l []notice
}

var notices noticeList

func cut(s string, n int) string {
	if r := []rune(s); len(r) > n {
		return string(r[:n]) + "…"
	}
	return s
}

// put guarda o aviso; sem título e sem texto, tira o que tinha esse id.
func (n *noticeList) put(x notice, now time.Time) {
	n.Lock()
	defer n.Unlock()
	keep := n.l[:0]
	for _, o := range n.l {
		if o.ID != x.ID {
			keep = append(keep, o)
		}
	}
	n.l = keep
	if x.Title == "" && x.Text == "" && len(x.Rows) == 0 {
		return
	}
	size := 400
	if x.ID == "ia" { // a resposta a uma pergunta pode ser mais longa
		size = 900
	}
	x.Title, x.Text = cut(x.Title, 90), cut(x.Text, size)
	x.Rows = x.Rows[:min(len(x.Rows), 7)]
	for i, r := range x.Rows {
		x.Rows[i].Label, x.Rows[i].Text = cut(r.Label, 14), cut(r.Text, 260)
	}
	if !(x.Size >= 1) { // também o que não é número
		x.Size = 1
	}
	x.Size = min(x.Size, 1.6)
	if x.Secs > 0 {
		x.until = now.Add(time.Duration(min(x.Secs, 120)) * time.Second)
	}
	n.l = append(n.l, x)
	// O fixo fica sempre na ponta de cima
	sort.SliceStable(n.l, func(i, j int) bool { return n.l[i].until.IsZero() && !n.l[j].until.IsZero() })
	for len(n.l) > 4 {
		i := 0
		for i < 3 && n.l[i].until.IsZero() { // os fixos ficam; sai o mais antigo dos outros
			i++
		}
		n.l = append(n.l[:i], n.l[i+1:]...)
	}
}

// live tira os vencidos e devolve o que mostrar. game: o jogo está na frente.
func (n *noticeList) live(now time.Time, game bool) []notice {
	n.Lock()
	defer n.Unlock()
	keep, out := n.l[:0], []notice{}
	for _, o := range n.l {
		if !o.until.IsZero() && !now.Before(o.until) {
			continue
		}
		keep = append(keep, o)
		if game || !o.until.IsZero() {
			out = append(out, o)
		}
	}
	n.l = keep
	return out
}

// corner escolhe onde fica a janelinha de tamanho size dentro da tela do jogo.
func cornerAt(name string, in image.Rectangle, size image.Point, gap int) image.Point {
	p := image.Pt(in.Min.X+gap, in.Min.Y+gap)
	if name == "tr" || name == "br" {
		p.X = in.Max.X - gap - size.X
	}
	if name == "bl" || name == "br" {
		p.Y = in.Max.Y - gap - size.Y
	}
	return p
}

func (s *server) notify(w http.ResponseWriter, r *http.Request) {
	var n notice
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 8<<10)).Decode(&n) != nil || n.ID == "" || len(n.ID) > 40 || n.Secs < 0 {
		fail(w, 400, "aviso inválido")
		return
	}
	notices.put(n, time.Now())
	if err := showNotices(n); err != nil {
		fail(w, 500, "Não consegui abrir o aviso por cima do jogo: "+err.Error())
		return
	}
	w.WriteHeader(204)
}
