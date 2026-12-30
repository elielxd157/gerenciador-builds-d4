package main

import (
	"errors"
	"sync"
	"time"
)

var (
	regKey   = user32.NewProc("RegisterHotKey")
	unregKey = user32.NewProc("UnregisterHotKey")
)

type hotKey struct {
	key  uintptr // a escolhida; 0: nenhuma
	bad  bool    // outro programa já usa essa tecla
	hit  func()
	held uintptr // a que está registrada agora; só a linha da janela mexe
}

// A janela da pergunta (pergunta_windows.go) é a dona das teclas: o Windows entrega o aviso a ela.
var keyRing struct {
	once sync.Once
	mu   sync.Mutex
	err  error
	l    [keySkip + 1]hotKey
}

func setKey(id int, name string, hit func()) error {
	key := keyCodes[name]
	if key == 0 && name != "" {
		return errKey
	}
	keyRing.mu.Lock()
	k := &keyRing.l[id]
	k.key, k.hit, k.bad = key, hit, false
	keyRing.mu.Unlock()
	if key == 0 && askBox.hwnd == 0 {
		return nil
	}
	keyRing.once.Do(func() {
		ready := make(chan error, 1)
		go askWindow(ready)
		select {
		case keyRing.err = <-ready:
		case <-time.After(3 * time.Second):
			keyRing.err = errors.New("O Windows não respondeu.")
		}
	})
	return keyRing.err
}

// holdKeys pega as teclas quando o jogo vem para a frente e solta quando ele sai.
func holdKeys() {
	_, game := gameRect()
	front, _, _ := getFront.Call()
	for id := keyAsk; id <= keySkip; id++ {
		keyRing.mu.Lock()
		k := &keyRing.l[id]
		want := k.key
		if k.bad || !(game || id == keyAsk && askBox.open || id == keyWindow && panel.on(front)) {
			want = 0
		}
		keyRing.mu.Unlock()
		if want == k.held {
			continue
		}
		if k.held != 0 {
			unregKey.Call(askBox.hwnd, uintptr(id))
			k.held = 0
		}
		if want == 0 {
			continue
		}
		mod := uintptr(0x4000) // sem repetir enquanto segura
		if id == keySkip {
			mod |= 4 // Shift
		}
		if ok, _, _ := regKey.Call(askBox.hwnd, uintptr(id), mod, want); ok != 0 {
			k.held = want
			continue
		}
		keyRing.mu.Lock()
		k.bad = true
		keyRing.mu.Unlock()
		if id == keySkip { // a rota anda sem ela
			continue
		}
		n := notice{ID: "tecla", Title: "A tecla " + keyName(want) + " está ocupada", Text: "Outro programa já usa essa tecla. Escolha outra em Teclas no jogo, na barra do lado.", Tone: "warn", Secs: 10, Corner: "tl"}
		notices.put(n, time.Now())
		go showNotices(n)
	}
}

func keyName(code uintptr) string {
	for n, c := range keyCodes {
		if c == code {
			return n
		}
	}
	return ""
}

func hitKey(id uintptr) {
	if id == 0 || id > keySkip {
		return
	}
	keyRing.mu.Lock()
	hit := keyRing.l[id].hit
	keyRing.mu.Unlock()
	if hit != nil {
		hit()
	}
}
