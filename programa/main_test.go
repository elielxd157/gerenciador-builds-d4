package main

import (
	"bytes"
	"encoding/json"
	"image"
	"image/color"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestAPI(t *testing.T) {
	s, err := newServer(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	h := s.handler("127.0.0.1:1")
	do := func(method, path, body, host string, hdr bool) *httptest.ResponseRecorder {
		r := httptest.NewRequest(method, path, strings.NewReader(body))
		r.Host = host
		if hdr {
			r.Header.Set(appHeader, "1")
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w
	}
	const ok = "127.0.0.1:1"
	for _, c := range []struct {
		m, p, b, host string
		hdr           bool
		code          int
	}{
		{"PUT", "/api/builds/abc123", `{"id":"abc123"}`, ok, true, 204},
		{"PUT", "/api/builds/abc123", `{"id":"outra1"}`, ok, true, 400},
		{"PUT", "/api/builds/..%2F..%2Fx", `{}`, ok, true, 400},
		{"GET", "/api/builds", "", ok, false, 403},
		{"GET", "/api/builds", "", "evil.com", true, 403},
		{"POST", "/api/open?url=https://evil.com/", "", ok, true, 400},
		{"POST", "/api/open?url=file:///c:/x.exe", "", ok, true, 400},
		{"POST", "/api/show", "", ok, true, 204},
		{"POST", "/api/show", "", ok, false, 403},
		{"GET", "/api/fetch?url=http://maxroll.gg/", "", ok, true, 400},
		{"GET", "/api/fetch?url=https://evil.com/", "", ok, true, 400},
		{"GET", "/api/fetch?url=https://maxroll.gg@evil.com/", "", ok, true, 400},
	} {
		if w := do(c.m, c.p, c.b, c.host, c.hdr); w.Code != c.code {
			t.Errorf("%s %s: %d, esperado %d", c.m, c.p, w.Code, c.code)
		}
	}
	if got := do("GET", "/api/builds", "", ok, true).Body.String(); strings.TrimSpace(got) != `[{"id":"abc123"}]` {
		t.Error(got)
	}
	do("DELETE", "/api/builds/abc123", "", ok, true)
	if got := do("GET", "/api/builds", "", ok, true).Body.String(); strings.TrimSpace(got) != `[]` {
		t.Error(got)
	}
}

func TestNVDA(t *testing.T) {
	p := filepath.Join(t.TempDir(), "nvda.log")
	t.Setenv("D4BUILDS_NVDA_LOG", p)
	s, _ := newServer(t.TempDir())
	get := func(pos string) (r struct {
		Found bool
		Pos   int64
		Lines []string
	}) {
		w := httptest.NewRecorder()
		s.nvda(w, httptest.NewRequest("GET", "/api/nvda?pos="+pos, nil))
		if err := json.Unmarshal(w.Body.Bytes(), &r); err != nil {
			t.Fatal(err)
		}
		return
	}
	if get("-1").Found {
		t.Error("log inexistente")
	}
	os.WriteFile(p, []byte("Speaking ['velho']\r\n"), 0o644)
	r := get("-1")
	if !r.Found || r.Pos != 20 || len(r.Lines) != 0 {
		t.Errorf("início: %+v", r)
	}
	f, _ := os.OpenFile(p, os.O_APPEND|os.O_WRONLY, 0)
	f.WriteString("IO - speech (1):\r\nSpeaking ['novo']\r\nInput: kb:a\r\nSpeaking ['pela me")
	r = get("20")
	if len(r.Lines) != 1 || r.Lines[0] != "['novo']" {
		t.Errorf("novas: %+v", r)
	}
	f.WriteString("tade']\r\n")
	f.Close()
	if r = get("99999"); len(r.Lines) != 3 { // NVDA reiniciado: arquivo menor, relê do começo
		t.Errorf("reinício: %+v", r)
	}
}

func TestSiteDeTrocasSoAbre(t *testing.T) {
	if _, err := checkURL("https://diablo.trade/listings/items"); err == nil {
		t.Error("o programa não deve baixar do site de trocas")
	}
}

func TestIA(t *testing.T) {
	o := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b, _ := io.ReadAll(r.Body)
		w.Write([]byte(r.Method + " " + r.URL.Path + " " + string(b)))
	}))
	t.Setenv("D4BUILDS_OLLAMA", o.URL)
	s, _ := newServer(t.TempDir())
	do := func(method, what, body string) (int, string) {
		w, r := httptest.NewRecorder(), httptest.NewRequest(method, "/api/ai/"+what, strings.NewReader(body))
		r.SetPathValue("what", what)
		s.ai(w, r)
		return w.Code, w.Body.String()
	}
	if c, b := do("POST", "chat", "oi"); c != 200 || b != "POST /api/chat oi" {
		t.Error(c, b)
	}
	for _, x := range [][2]string{{"POST", "delete"}, {"GET", "chat"}, {"DELETE", "tags"}} {
		if c, _ := do(x[0], x[1], ""); c != 404 {
			t.Error("rota não permitida passou:", x)
		}
	}
	o.Close()
	if c, _ := do("GET", "tags", ""); c != 503 {
		t.Error("Ollama fechado:", c)
	}
}

func panelIn(a, b, seen *image.RGBA) (image.Rectangle, bool) {
	var old *plane
	if seen != nil {
		old = fine(seen)
	}
	return findPanel(rough(a), rough(b), b, old)
}

func TestTela(t *testing.T) {
	W, H := 1280, 720
	fill := func(m *image.RGBA, r image.Rectangle, c uint8) {
		for y := r.Min.Y; y < r.Max.Y; y++ {
			for x := r.Min.X; x < r.Max.X; x++ {
				m.SetRGBA(x, y, color.RGBA{c, c, c, 255})
			}
		}
	}
	// Cena clara que muda a cada quadro, com ou sem uma descrição de item
	scene := func(seed int, item bool) *image.RGBA {
		m := image.NewRGBA(image.Rect(0, 0, W, H))
		for i := range m.Pix {
			m.Pix[i] = uint8((i*31 + seed*i/7 + seed*97) % 251)
		}
		if item {
			fill(m, image.Rect(700, 40, 960, 680), 30)
			for y := 60; y < 660; y += 18 {
				for x := 716; x < 940; x += 9 {
					fill(m, image.Rect(x, y, x+4, y+8), 200)
				}
			}
		}
		return m
	}
	if _, ok := panelIn(scene(1, false), scene(2, false), nil); ok {
		t.Error("achou descrição em combate")
	}
	a, b := scene(1, true), scene(2, true)
	box, ok := panelIn(a, b, nil)
	if !ok || !box.Overlaps(image.Rect(720, 60, 900, 640)) || box.Dy() < 500 {
		t.Fatal("não achou a descrição:", ok, box)
	}
	if !sameText(fine(a), b, box) {
		t.Error("o fundo mudou, mas o texto é o mesmo")
	}
	fill(b, image.Rect(716, 300, 940, 330), 30)
	if sameText(fine(a), b, box) {
		t.Error("não percebeu a linha trocada")
	}
	if !isBlack(image.NewRGBA(image.Rect(0, 0, 200, 200))) || isBlack(a) {
		t.Error("isBlack")
	}
}

func TestGradeDaExcelencia(t *testing.T) {
	draw := func(step, jitter int) *image.RGBA {
		m := image.NewRGBA(image.Rect(0, 0, 1920, 1080))
		for i := range m.Pix {
			m.Pix[i] = 10
		}
		for j := 0; j < 21; j++ {
			for i := 0; i < 21; i++ {
				if (i*7+j*5)%3 == 0 {
					continue
				}
				c := image.Pt(760+i*step+(i*j*13)%(jitter+1), 200+j*step+(i*31+j*17)%(jitter+1))
				v := uint8(58)
				if (i+j)%4 == 0 {
					v = 140
				}
				for y := -10; y <= 10; y++ {
					for x := -10; x <= 10; x++ {
						if x*x+y*y <= 100 {
							m.SetRGBA(c.X+x, c.Y+y, color.RGBA{v, v, v, 255})
						}
					}
				}
			}
		}
		return m
	}
	a, b := draw(34, 0), draw(34, 0)
	if !boardGrid(a) || boardGrid(draw(34, 30)) || boardGrid(image.NewRGBA(a.Rect)) {
		t.Error("boardGrid")
	}
	if change(fine(a), fine(b)) != 0 || change(nil, fine(b)) != 1 {
		t.Error("change em imagens iguais")
	}
	for y := 200; y < 212; y++ { // um ponto recém-comprado
		for x := 755; x < 767; x++ {
			b.SetRGBA(x+34, y, color.RGBA{200, 200, 200, 255})
		}
	}
	if c := change(fine(a), fine(b)); c <= 0.00005 || c > 0.01 {
		t.Error("mudança de um ponto:", c)
	}
}

type fakeNet func(*http.Request) (*http.Response, error)

func (f fakeNet) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestImagens(t *testing.T) {
	s, _ := newServer(t.TempDir())
	hits := 0
	s.http = &http.Client{Transport: fakeNet(func(r *http.Request) (*http.Response, error) {
		hits++
		w := httptest.NewRecorder()
		switch {
		case r.URL.Host != "assets-ng.maxroll.gg":
			t.Error("host", r.URL)
		case strings.HasSuffix(r.URL.Path, "/1.webp"):
			w.WriteString("RIFF\x00\x00\x00\x00WEBPVP8 ")
		case strings.HasSuffix(r.URL.Path, "/2.webp"):
			w.WriteString("<html>")
		default:
			w.WriteHeader(404)
		}
		return w.Result(), nil
	})}
	h := s.handler("127.0.0.1:1")
	get := func(p, site string) *httptest.ResponseRecorder {
		w, r := httptest.NewRecorder(), httptest.NewRequest("GET", "http://127.0.0.1:1"+p, nil)
		if site != "" {
			r.Header.Set("Sec-Fetch-Site", site)
		}
		h.ServeHTTP(w, r)
		return w
	}
	const dir = "/img/d4-tools/images/webp/"
	for i := 0; i < 2; i++ {
		if w := get(dir+"1.webp", "same-origin"); w.Code != 200 || w.Header().Get("Content-Type") != "image/webp" {
			t.Error(w.Code, w.Header())
		}
		if get(dir+"2.webp", "").Code != 404 || get(dir+"3.webp", "").Code != 404 {
			t.Error("aceitou o que não é imagem")
		}
	}
	if hits != 3 {
		t.Error("deveria baixar cada uma só uma vez:", hits)
	}
	if get(dir+"1.webp", "cross-site").Code != 403 || get("/img/d4-tools/game/data.json", "").Code != 404 || get("/img/wordpress/a%2F..%2Fb.webp", "").Code != 404 || hits != 3 {
		t.Error("rota aberta demais")
	}
}

// A descrição pequena abre em um canto enquanto outra área escura com texto continua parada na tela.
func TestDescricaoNovaAoLadoDeOutraArea(t *testing.T) {
	text := func(m *image.RGBA, box image.Rectangle, seed int) {
		for y := box.Min.Y; y < box.Max.Y; y++ {
			for x := box.Min.X; x < box.Max.X; x++ {
				c := uint8(20)
				if (y/8)%3 == 0 && (x/5*7+y/8*seed)%3 == 0 {
					c = 220
				}
				m.SetRGBA(x, y, color.RGBA{c, c, c, 255})
			}
		}
	}
	bg := func() *image.RGBA {
		m := image.NewRGBA(image.Rect(0, 0, 1280, 720))
		for i := range m.Pix {
			m.Pix[i] = 90
		}
		text(m, image.Rect(800, 60, 1200, 660), 5)
		return m
	}
	before, after := bg(), bg()
	text(after, image.Rect(100, 200, 400, 560), 11)
	if _, ok := panelIn(before, before, before); ok {
		t.Error("nada mudou")
	}
	if box, ok := panelIn(after, after, before); !ok || box.Min.X > 400 {
		t.Error("não viu a descrição nova", box, ok)
	}
}

func TestVersaoETelaSemCache(t *testing.T) {
	s, _ := newServer(t.TempDir())
	h := s.handler("127.0.0.1:1")
	for path, want := range map[string]string{"/api/version": version, "/boneco.js": "dollView"} {
		r := httptest.NewRequest("GET", "http://127.0.0.1:1"+path, nil)
		r.Header.Set(appHeader, "1")
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != 200 || !strings.Contains(w.Body.String(), want) {
			t.Fatalf("%s: %d", path, w.Code)
		}
		if path == "/boneco.js" && w.Header().Get("Cache-Control") != "no-store" {
			t.Fatal("a tela não pode ficar guardada entre versões")
		}
	}
}

// O programa olha mais vezes logo que o mouse para, e menos quando capturar a tela é lento.
func TestRitmo(t *testing.T) {
	ms := time.Millisecond
	for _, c := range []struct {
		cost, rested, hands time.Duration
		found, grid         bool
		want                time.Duration
	}{{10 * ms, 0, 0, false, false, lookSoon}, {10 * ms, 0, 0, true, false, lookNext}, {10 * ms, 5000 * ms, 0, false, false, lookEvery}, {60 * ms, 0, 0, true, false, 240 * ms}, {900 * ms, 0, 0, true, false, lookEvery}, {10 * ms, 0, 0, true, true, lookEvery},
		{100 * ms, 5000 * ms, 0, false, false, 800 * ms}, {900 * ms, 5000 * ms, 0, false, false, lookSlow}, {10 * ms, 9000 * ms, 9000 * ms, false, false, lookSlow}, {10 * ms, 3000 * ms, 3000 * ms, false, false, lookEvery}} {
		if got := pause(c.cost, c.rested, c.hands, c.found, c.grid); got != c.want {
			t.Error(c, got)
		}
	}
	w := image.Rect(0, 0, 1920, 1080)
	if !still(view{w, image.Pt(100, 100)}, view{w, image.Pt(108, 95)}) || still(view{w, image.Pt(100, 100)}, view{w, image.Pt(130, 100)}) {
		t.Error("mouse parado")
	}
	m := image.NewRGBA(image.Rect(0, 0, 3, 2))
	m.SetRGBA(1, 1, color.RGBA{10, 20, 30, 255})
	var out bytes.Buffer
	writeBMP(&out, m)
	if b := out.Bytes(); len(b) != 54+24 || b[54+12+3] != 30 || b[54+12+5] != 10 || !strings.HasPrefix(http.DetectContentType(b), "image/bmp") {
		t.Error("imagem", b)
	}
}

func TestAvisos(t *testing.T) {
	var n noticeList
	now := time.Now()
	n.put(notice{ID: "item", Title: "a", Secs: 8}, now)
	n.put(notice{ID: "fixo", Title: "f"}, now)
	n.put(notice{ID: "item", Title: "b", Secs: 8}, now)
	if l := n.live(now, true); len(l) != 2 || l[0].ID != "fixo" || l[1].Title != "b" {
		t.Fatalf("fixo em cima e o novo no lugar do antigo: %+v", l)
	}
	if l := n.live(now, false); len(l) != 1 || l[0].ID != "item" {
		t.Fatalf("sem o jogo na frente, o fixo some: %+v", l)
	}
	for _, id := range []string{"1", "2", "3", "4", "5"} {
		n.put(notice{ID: id, Title: id, Secs: 5}, now)
	}
	if l := n.live(now, true); len(l) != 4 || l[0].ID != "fixo" || l[3].ID != "5" {
		t.Fatalf("no máximo 4, os mais novos: %+v", l)
	}
	n.put(notice{ID: "fixo"}, now)
	if l := n.live(now.Add(6*time.Second), true); len(l) != 0 {
		t.Fatalf("vencidos: %+v", l)
	}
	n.put(notice{ID: "quadro", Rows: []noticeRow{{"Ponto", strings.Repeat("a", 400), "ia"}}, Size: 9}, now)
	if l := n.live(now, true); len(l) < 1 || l[0].ID != "quadro" || len([]rune(l[0].Rows[0].Text)) != 261 || l[0].Size != 1.6 {
		t.Fatalf("quadro: %+v", l)
	}
	n.put(notice{ID: "quadro"}, now)
	if l := n.live(now.Add(6*time.Second), true); len(l) != 0 {
		t.Fatalf("quadro sem linhas sai: %+v", l)
	}
	in := image.Rect(100, 50, 1100, 850)
	if p := cornerAt("tl", in, image.Pt(300, 100), 10); p != image.Pt(110, 60) {
		t.Fatal(p)
	}
	if p := cornerAt("br", in, image.Pt(300, 100), 10); p != image.Pt(790, 740) {
		t.Fatal(p)
	}
}

func TestBackup(t *testing.T) {
	root := t.TempDir()
	s, err := newServer(root)
	if err != nil {
		t.Fatal(err)
	}
	h := s.handler("127.0.0.1:47114")
	do := func(method, path string) *httptest.ResponseRecorder {
		r := httptest.NewRequest(method, "http://127.0.0.1:47114"+path, nil)
		r.Header.Set(appHeader, "1")
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w
	}
	s.dailyBackup(time.Now())
	if w := do("POST", "/api/backup"); w.Code != 500 {
		t.Fatal("sem nada para guardar devia avisar", w.Code)
	}
	os.WriteFile(filepath.Join(s.chars, "abcdef1.json"), []byte(`{"id":"abcdef1","name":"X"}`), 0o644)
	os.WriteFile(filepath.Join(s.dir, "abcdef2.json"), []byte(`{"id":"abcdef2"}`), 0o644)
	os.WriteFile(filepath.Join(s.dir, "ruim.json"), []byte(`{`), 0o644)
	os.MkdirAll(s.copies, 0o755)
	os.WriteFile(filepath.Join(s.copies, "meu.json"), []byte(`{}`), 0o644) // não é do programa: nunca apaga
	day := time.Date(2026, 12, 1, 9, 0, 0, 0, time.Local)
	for i := 0; i < 13; i++ {
		s.dailyBackup(day.AddDate(0, 0, i))
	}
	if l, _ := os.ReadDir(s.copies); len(l) != 11 || l[0].Name() != "dia-2026-12-04.json" {
		t.Fatalf("ficam 10 dias e o arquivo da pessoa: %v", l)
	}
	os.WriteFile(filepath.Join(s.marks, "mapafeito.json"), []byte(`{"id":"mapafeito","feito":["altar:X"]}`), 0o644)
	if w := do("GET", "/api/marks"); !strings.Contains(w.Body.String(), "altar:X") {
		t.Fatal(w.Body)
	}
	if w := do("POST", "/api/backup"); w.Code != 200 || !strings.Contains(w.Body.String(), `"personagens":1`) || !strings.Contains(w.Body.String(), "Backups Diablo 4") {
		t.Fatal(w.Code, w.Body)
	}
	if w := do("POST", "/api/backup?para=antes"); w.Code != 200 {
		t.Fatal(w.Code, w.Body)
	}
	var list []struct {
		Nome, Origem string
		Builds       int
	}
	json.Unmarshal(do("GET", "/api/backups").Body.Bytes(), &list)
	if len(list) != 12 || list[0].Builds != 1 {
		t.Fatalf("%+v", list)
	}
	if w := do("GET", "/api/backups/"+url.PathEscape(list[0].Nome)); !strings.Contains(w.Body.String(), "altar:X") {
		t.Fatal("as marcas do mapa vão no backup", w.Body)
	}
	seen := map[string]bool{}
	for _, e := range list {
		seen[e.Origem] = true
		if w := do("GET", "/api/backups/"+url.PathEscape(e.Nome)); w.Code != 200 || !strings.Contains(w.Body.String(), "abcdef1") {
			t.Fatal(e.Nome, w.Code)
		}
	}
	if len(seen) != 3 {
		t.Fatal(seen)
	}
	for _, bad := range []string{"meu.json", "..%2Fbuilds%2Fabcdef2.json", "dia-2020-01-01.json"} {
		if w := do("GET", "/api/backups/"+bad); w.Code == 200 {
			t.Fatal("não devia abrir", bad)
		}
	}
}

// Amostras: o menu do alto em prints do jogo, com a aba MAPA acesa. No segundo, a descrição da Legião cobre parte da aba.
func TestMapaAberto(t *testing.T) {
	for _, n := range []string{"menu_mapa.png", "menu_mapa_legiao.png"} {
		t.Run(n, func(t *testing.T) { mapaAberto(t, "test/amostras/"+n) })
	}
}

func mapaAberto(t *testing.T, sample string) {
	f, err := os.Open(sample)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	src, _, err := image.Decode(f)
	if err != nil {
		t.Fatal(err)
	}
	screen := func(w, h, dx int) *image.RGBA { // o menu fica no centro; dx leva a aba acesa para outro lugar
		m := image.NewRGBA(image.Rect(0, 0, w, h))
		k := float64(h) / 1080
		for y := 0; y < int(50*k); y++ {
			for x := 0; x < int(500*k); x++ {
				m.Set(w/2+int(float64(x)-400*k)+dx, y+int(8*k), src.At(src.Bounds().Min.X+int(float64(x)/k), src.Bounds().Min.Y+int(float64(y)/k)))
			}
		}
		return m
	}
	tab := func(m *image.RGBA) bool {
		r := mapStrip(m.Rect)
		s := image.NewRGBA(image.Rect(0, 0, r.Dx(), r.Dy()))
		for y := 0; y < r.Dy(); y++ {
			copy(s.Pix[y*s.Stride:(y+1)*s.Stride], m.Pix[m.PixOffset(r.Min.X, r.Min.Y+y):])
		}
		return mapTab(s)
	}
	for _, c := range [][2]int{{1920, 1080}, {2560, 1440}, {2560, 1080}, {3840, 2160}} {
		if !tab(screen(c[0], c[1], 0)) {
			t.Error("não viu o mapa em", c)
		}
	}
	if tab(screen(1920, 1080, 175)) || tab(screen(1920, 1080, -183)) || tab(image.NewRGBA(image.Rect(0, 0, 1920, 1080))) {
		t.Error("outra aba ou tela sem menu passou por mapa")
	}
	red := image.NewRGBA(image.Rect(0, 0, 1920, 1080))
	for i := 0; i < len(red.Pix); i += 4 {
		red.Pix[i], red.Pix[i+3] = 200, 255
	}
	if tab(red) {
		t.Error("tela toda vermelha passou por mapa")
	}
}
