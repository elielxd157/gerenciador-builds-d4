package main

import (
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"
)

// Só estas imagens do Maxroll: itens do jogo e ícones de classe.
var imageRe = regexp.MustCompile(`^(d4-tools/images/webp/\d{1,12}|wordpress/[A-Za-z0-9_-]{1,120}|images/icons/d4/[a-z0-9-]{1,60}/[a-z0-9-]{1,80})\.(webp|png)$`)

// picture entrega uma imagem guardada no computador e baixa na primeira vez.
func (s *server) picture(w http.ResponseWriter, r *http.Request) {
	p := r.PathValue("path")
	if !imageRe.MatchString(p) {
		http.NotFound(w, r)
		return
	}
	// Outro site aberto no navegador não pode usar esta rota
	if v := r.Header.Get("Sec-Fetch-Site"); v != "" && v != "same-origin" && v != "none" {
		http.Error(w, "acesso negado", http.StatusForbidden)
		return
	}
	file := filepath.Join(s.cache, "img", strings.ReplaceAll(p, "/", "_"))
	b, err := os.ReadFile(file)
	if err != nil {
		// Uma falha recente não é tentada de novo a cada tela
		if t, ok := s.missed.Load(p); ok && time.Since(t.(time.Time)) < 10*time.Minute {
			http.NotFound(w, r)
			return
		}
		s.pics <- struct{}{} // no máximo 4 por vez
		var code int
		b, code, err = s.get("https://assets-ng.maxroll.gg/" + p)
		<-s.pics
		if err != nil || code != 200 || len(b) > 3<<20 || !strings.HasPrefix(http.DetectContentType(b), "image/") {
			s.missed.Store(p, time.Now())
			http.NotFound(w, r)
			return
		}
		if os.MkdirAll(filepath.Dir(file), 0o755) == nil {
			_ = writeAtomic(file, b)
		}
	}
	w.Header().Set("Content-Type", http.DetectContentType(b))
	w.Header().Set("Cache-Control", "private, max-age=2592000")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Write(b)
}
