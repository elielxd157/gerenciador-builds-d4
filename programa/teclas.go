package main

import (
	"encoding/json"
	"errors"
	"net/http"
	"time"
)

// Teclas que valem com o jogo na frente: perguntar à IA, abrir o programa por cima do jogo e andar na rota.
// O Windows avisa o programa quando uma delas é apertada; as outras teclas ele não vê, e nada é enviado ao jogo.
const (
	keyAsk = iota + 1
	keyWindow
	keyDone
	keySkip // a da rota, com Shift
)

var keyCodes = map[string]uintptr{"F6": 0x75, "F7": 0x76, "F8": 0x77, "F9": 0x78, "F10": 0x79}

var errKey = errors.New("Essa tecla não está na lista.")

// heard guarda o que foi apertado até a tela buscar.
type heard chan string

func (h heard) put(what string) {
	select {
	case h <- what:
	default: // a tela não está ouvindo
	}
}

// isOver guarda se o programa está por cima do jogo e conta para a tela.
func (s *server) isOver(on bool) {
	s.over.Store(on)
	s.keys.put("janela")
}

// key escolhe as teclas (?k=F8, vazio: nenhuma), espera a próxima e fecha o programa por cima do jogo.
func (s *server) key(w http.ResponseWriter, r *http.Request) {
	name, err := r.URL.Query().Get("k"), error(nil)
	switch r.Method + " " + r.PathValue("what") {
	case "GET ouvir":
		what := ""
		if r.URL.Query().Get("ja") == "" { // a primeira pergunta só quer saber como está
			select {
			case what = <-s.keys:
			case <-r.Context().Done():
				return
			case <-time.After(20 * time.Second):
			}
		}
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		json.NewEncoder(w).Encode(map[string]any{"k": what, "over": s.over.Load()})
		return
	case "POST janela":
		err = setKey(keyWindow, name, func() {
			if s.flip != nil {
				s.flip()
			}
		})
	case "POST rota":
		if err = setKey(keyDone, name, func() { s.keys.put("feito") }); err == nil {
			err = setKey(keySkip, name, func() { s.keys.put("pular") })
		}
	case "POST voltar":
		if s.over.Load() && s.flip != nil {
			s.flip()
		}
	default:
		fail(w, 404, "não encontrado")
		return
	}
	if err != nil {
		fail(w, 400, err.Error())
		return
	}
	w.WriteHeader(204)
}
