package main

import (
	"encoding/json"
	"net/http"
	"net/url"
)

// O diablo.trade dentro do programa: a página do site abre em um pedaço da própria janela.
// O programa não pesquisa nem baixa nada de lá. Ele mostra a página e lê o texto dos anúncios que já estão na tela (web/site-trade.js).

const tradeHome = "https://diablo.trade/listings/items"

// siteAsk é um pedido da tela: mostrar em um lugar, esconder, ir para um endereço, voltar, recarregar ou pôr etiquetas nos anúncios.
type siteAsk struct {
	Do         string
	X, Y, W, H int
	URL        string
	List       json.RawMessage
}

// tradeURL: só endereços do próprio site.
func tradeURL(raw string) bool {
	u, err := url.Parse(raw)
	return err == nil && u.Scheme == "https" && u.Host == "diablo.trade" && u.User == nil
}

func (s *server) trade(w http.ResponseWriter, r *http.Request) {
	if r.Method == "GET" {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		json.NewEncoder(w).Encode(map[string]bool{"ok": s.site != nil})
		return
	}
	var a siteAsk
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 64<<10)).Decode(&a); err != nil {
		fail(w, 400, "Pedido inválido.")
		return
	}
	switch a.Do {
	case "show", "hide", "go", "back", "reload", "mark":
	default:
		fail(w, 400, "Pedido inválido.")
		return
	}
	if a.URL != "" && !tradeURL(a.URL) {
		fail(w, 400, "Só abro endereços do diablo.trade aqui.")
		return
	}
	if s.site == nil {
		fail(w, 501, "Este computador não abre o site dentro do programa.")
		return
	}
	s.site(a)
	w.WriteHeader(204)
}
