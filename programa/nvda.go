package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"time"
)

const nvdaChunk = 2 << 20

// nvda devolve só as falas novas do registro do leitor de tela NVDA.
// Nada mais do arquivo (teclas digitadas, por exemplo) sai daqui.
func (s *server) nvda(w http.ResponseWriter, r *http.Request) {
	// A espera fica aqui porque a janela, atrás do jogo, tem os relógios freados
	if ms, _ := strconv.Atoi(r.URL.Query().Get("wait")); ms > 0 && ms <= 2000 {
		select {
		case <-r.Context().Done():
			return
		case <-time.After(time.Duration(ms) * time.Millisecond):
		}
	}
	path := os.Getenv("D4BUILDS_NVDA_LOG")
	if path == "" {
		path = filepath.Join(os.TempDir(), "nvda.log")
	}
	pos, err := strconv.ParseInt(r.URL.Query().Get("pos"), 10, 64)
	if err != nil {
		pos = -1
	}
	out := struct {
		Found bool     `json:"found"`
		Pos   int64    `json:"pos"`
		Lines []string `json:"lines"`
	}{Lines: []string{}, Pos: -1}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	defer func() { json.NewEncoder(w).Encode(out) }()
	f, err := os.Open(path)
	if err != nil {
		return
	}
	defer f.Close()
	st, err := f.Stat()
	if err != nil {
		return
	}
	out.Found = true
	if pos < 0 { // começa a ouvir a partir de agora
		out.Pos = st.Size()
		return
	}
	if pos > st.Size() {
		pos = 0
	}
	out.Pos = pos
	b, err := io.ReadAll(io.NewSectionReader(f, pos, nvdaChunk))
	if err != nil {
		return
	}
	end := bytes.LastIndexByte(b, '\n') + 1
	if end == 0 && len(b) == nvdaChunk {
		end = len(b)
	}
	out.Pos += int64(end)
	for _, l := range bytes.Split(b[:end], []byte("\n")) {
		if t, ok := bytes.CutPrefix(bytes.TrimSpace(l), []byte("Speaking ")); ok {
			out.Lines = append(out.Lines, string(t))
		}
	}
}
