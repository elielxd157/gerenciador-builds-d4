package main

import (
	"bytes"
	"io"
	"net/http"
	"os"
	"time"
)

// Quem já tem o Ollama instalado no próprio computador pode usar o dele. O endereço é fixo:
// nada do personagem sai daqui.
func ollama() string {
	if v := os.Getenv("D4BUILDS_OLLAMA"); v != "" {
		return v
	}
	return "http://127.0.0.1:11434"
}

// Só estas duas rotas do Ollama são usadas: listar e conversar.
var aiRoutes = map[string]struct{ method, path string }{
	"tags": {"GET", "/api/tags"},
	"chat": {"POST", "/api/chat"},
}

// Sem proxy: a conversa é sempre com o próprio computador.
var aiClient = &http.Client{Transport: &http.Transport{Proxy: nil}}

func (s *server) ai(w http.ResponseWriter, r *http.Request) {
	rt, ok := aiRoutes[r.PathValue("what")]
	if !ok || rt.method != r.Method {
		fail(w, 404, "não encontrado")
		return
	}
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 4<<20))
	if err != nil {
		fail(w, 400, "mensagem grande demais")
		return
	}
	req, _ := http.NewRequestWithContext(r.Context(), rt.method, ollama()+rt.path, bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	relay(w, req, "O Ollama não está aberto neste computador.")
}

// relay repassa cada pedaço na hora, para a resposta aparecer enquanto é escrita.
func relay(w http.ResponseWriter, req *http.Request, off string) {
	c := aiClient
	if req.Method == "GET" {
		c = &http.Client{Transport: aiClient.Transport, Timeout: 4 * time.Second}
	}
	res, err := c.Do(req)
	if err != nil {
		fail(w, 503, off)
		return
	}
	defer res.Body.Close()
	w.Header().Set("Content-Type", "application/x-ndjson; charset=utf-8")
	w.WriteHeader(res.StatusCode)
	rc, buf := http.NewResponseController(w), make([]byte, 16<<10)
	for {
		n, err := res.Body.Read(buf)
		if n > 0 {
			if _, e := w.Write(buf[:n]); e != nil {
				return
			}
			rc.Flush()
		}
		if err != nil {
			return
		}
	}
}
