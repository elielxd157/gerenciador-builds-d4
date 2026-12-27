package main

import (
	"encoding/json"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

// Relatar problema: o programa junta os dados técnicos e abre no navegador uma página do GitHub já preenchida.
// Nada é enviado por aqui. Quem envia é a pessoa, lá, depois de ler tudo.

// O Windows recusa abrir endereços muito compridos
const maxLink = 2000

var (
	homePath = regexp.MustCompile(`(?i)([a-z]:\\+users\\+|/home/|/users/)[^\\/\s"':]+`)
	mailText = regexp.MustCompile(`[\w.+-]+@[\w-]+\.[\w.-]+`)
)

// scrub tira do texto o nome da pessoa no computador e e-mails.
func scrub(s string) string {
	return mailText.ReplaceAllString(homePath.ReplaceAllString(s, "${1}…"), "…")
}

// lastErrors devolve as últimas linhas do registro de erros, já limpas.
func lastErrors(root string, n int) []string {
	f, err := os.Open(filepath.Join(root, "erros.log"))
	if err != nil {
		return []string{}
	}
	defer f.Close()
	if st, err := f.Stat(); err == nil && st.Size() > 16<<10 {
		f.Seek(-16<<10, 2)
	}
	b := make([]byte, 16<<10)
	k, _ := f.Read(b)
	l := []string{}
	for _, s := range strings.Split(strings.ToValidUTF8(string(b[:k]), ""), "\n") {
		if s = strings.TrimSpace(s); s == "" {
			continue
		}
		if r := []rune(scrub(s)); len(r) > 220 {
			s = string(r[:220]) + "…"
		} else {
			s = string(r)
		}
		l = append(l, s)
	}
	return l[max(0, len(l)-n):]
}

func issueLink(title, body string) string {
	return "https://github.com/" + repo + "/issues/new?" + url.Values{"title": {title}, "body": {body}}.Encode()
}

// report: GET devolve os dados técnicos; POST abre a página do GitHub com o texto que a pessoa viu na tela.
func (s *server) report(w http.ResponseWriter, r *http.Request) {
	if repo == "" {
		fail(w, 404, "Esta cópia do programa não tem página para receber relatos.")
		return
	}
	w.Header().Set("Content-Type", "application/json")
	if r.Method == http.MethodGet {
		json.NewEncoder(w).Encode(map[string]any{"sistema": systemName(), "erros": lastErrors(filepath.Dir(s.dir), 6)})
		return
	}
	var in struct{ Titulo, Texto string }
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 64<<10)).Decode(&in); err != nil || strings.TrimSpace(in.Titulo) == "" {
		fail(w, 400, "Escreva o que aconteceu.")
		return
	}
	u, long := issueLink(in.Titulo, in.Texto), false
	if len(u) > maxLink { // o texto inteiro vai pela área de transferência
		u, long = issueLink(in.Titulo, "Apague esta linha e aperte Ctrl+V para colar o relato."), true
	}
	openURL(u)
	json.NewEncoder(w).Encode(map[string]bool{"colar": long})
}
