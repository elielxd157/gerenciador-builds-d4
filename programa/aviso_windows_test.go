package main

import (
	"image"
	"image/png"
	"os"
	"runtime"
	"testing"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
)

// Precisa de uma tela: D4BUILDS_FOTO=arquivo.png
func TestJanelaDeAviso(t *testing.T) {
	out := os.Getenv("D4BUILDS_FOTO")
	if out == "" {
		t.Skip("sem tela")
	}
	before, _, _ := getFront.Call()
	put := func(n notice) {
		notices.put(n, time.Now())
		if err := showNotices(n); err != nil {
			t.Fatal(err)
		}
	}
	put(notice{ID: "item", Title: "Guardar: melhor que o seu", Text: "Botas: 3 de 5 afixos da build. O atual tem 1. Ação & reação.", Tone: "good", Secs: 3, Corner: "tl"})
	put(notice{ID: "quadro", Corner: "tl", Secs: 3, Size: 1.2, Rows: []noticeRow{{"Ponto", "Lança de Gelo, grau 3", "ia"}, {"Evento", "Morte Errante em 1 h 12", "boss"}, {"Meta", "Procure algo melhor para Anel 1, com chance de acerto crítico e dano crítico", "good"}}})
	put(notice{ID: "boss", Title: "Chefe mundial em 15 min", Text: "Morte Errante (previsão). Abra o mapa do jogo: a arena já está marcada.", Tone: "boss", Secs: 3, Corner: "tl"})
	time.Sleep(900 * time.Millisecond)
	visible := user32.NewProc("IsWindowVisible")
	name, _ := windows.UTF16PtrFromString(noticeClass)
	h, _, _ := user32.NewProc("FindWindowW").Call(uintptr(unsafe.Pointer(name)), 0)
	if v, _, _ := visible.Call(h); h == 0 || v == 0 {
		t.Fatal("o aviso não apareceu", h)
	}
	if now, _, _ := getFront.Call(); now == h || now != before {
		t.Fatal("o aviso roubou o foco", before, now, h)
	}
	var r rect
	user32.NewProc("GetWindowRect").Call(h, uintptr(unsafe.Pointer(&r)))
	t.Log("janela", r, "cartões", len(overlay.cards), overlay.cards[0].box, overlay.cards[1].box)
	if len(overlay.cards) != 3 || len(overlay.cards[1].rows) != 3 || r.b-r.t < 100 || r.l != r.t || r.l < 10 {
		t.Fatal("tamanho ou lugar", r)
	}
	os.WriteFile(out+".pronto", nil, 0o644) // quem chamou fotografa a tela de fora
	if m := grab(image.Rect(int(r.l), int(r.t), int(r.r), int(r.b))); m != nil {
		f, _ := os.Create(out)
		png.Encode(f, m)
		f.Close()
	}
	time.Sleep(3 * time.Second)
	if v, _, _ := visible.Call(h); v != 0 {
		t.Fatal("o aviso não sumiu")
	}
}

func TestPastaDocumentos(t *testing.T) {
	d := documents("outra")
	if st, err := os.Stat(d); d == "outra" || err != nil || !st.IsDir() {
		t.Fatal(d, err)
	}
	t.Log(d)
}

// Precisa de uma tela e de alguém apertando as teclas: D4BUILDS_PERGUNTA=pasta. O jogo é uma janela qualquer com o mesmo título.
func TestCaixaDePergunta(t *testing.T) {
	dir := os.Getenv("D4BUILDS_PERGUNTA")
	if dir == "" {
		t.Skip("sem tela")
	}
	until := func(ok func() bool) bool {
		for end := time.Now().Add(6 * time.Second); time.Now().Before(end); time.Sleep(50 * time.Millisecond) {
			if ok() {
				return true
			}
		}
		return false
	}
	step := func(name string) { os.WriteFile(dir+"/"+name, nil, 0o644) }
	text := func() string {
		var b [askMax + 1]uint16
		winText.Call(askBox.edit, uintptr(unsafe.Pointer(&b[0])), uintptr(len(b)))
		return windows.UTF16ToString(b[:])
	}
	closed := func() bool { now, _, _ := getFront.Call(); return !askBox.open && now != askBox.hwnd }
	go func() { // o jogo de mentira
		runtime.LockOSThread()
		static, _ := windows.UTF16PtrFromString("STATIC")
		title, _ := windows.UTF16PtrFromString("Diablo IV")
		h, _, _ := createWin.Call(0, uintptr(unsafe.Pointer(static)), uintptr(unsafe.Pointer(title)), 0x90000000, 0, 0, 1280, 720, 0, 0, 0, 0)
		setFront.Call(h)
		var m winMsg
		for {
			getMsg.Call(uintptr(unsafe.Pointer(&m)), 0, 0, 0)
			dispatch.Call(uintptr(unsafe.Pointer(&m)))
		}
	}()
	time.Sleep(time.Second)
	game, _, _ := getFront.Call()
	if _, front := gameRect(); !front {
		t.Fatal("o jogo de mentira não ficou na frente")
	}
	asked := make(chan string, 4)
	if err := setAskKey("F9", asked); err != nil {
		t.Fatal(err)
	}
	if setAskKey("F1", asked) == nil {
		t.Error("aceitou uma tecla fora da lista")
	}
	time.Sleep(time.Second)
	if keyRing.l[keyAsk].held != keyCodes["F9"] {
		t.Fatal("não reservou a tecla", keyRing.l[keyAsk].held)
	}
	step("abre") // F9
	if !until(func() bool { now, _, _ := getFront.Call(); return askBox.open && now == askBox.hwnd }) {
		t.Fatal("a tecla não abriu a caixa")
	}
	step("escreve")
	if !until(func() bool { return text() == "onde fica o Varshan" }) {
		t.Fatalf("escreveu %q", text())
	}
	step("envia") // foto e Enter
	if !until(closed) || len(asked) != 1 || <-asked != "onde fica o Varshan" {
		t.Error("a pergunta não chegou")
	}
	if now, _, _ := getFront.Call(); now != game {
		t.Error("não voltou para o jogo", now, game)
	}
	step("desiste") // F9, texto
	until(func() bool { return text() == "abc" })
	step("esc")
	if !until(closed) || len(asked) > 0 {
		t.Error("Esc não fechou, ou mandou a pergunta")
	}
	step("vazia") // F9
	until(func() bool { return askBox.open })
	step("enter")
	if !until(closed) || len(asked) > 0 {
		t.Error("mandou pergunta vazia")
	}
	setAskKey("", asked)
	time.Sleep(700 * time.Millisecond)
	if keyRing.l[keyAsk].held != 0 {
		t.Error("não soltou a tecla")
	}
}
