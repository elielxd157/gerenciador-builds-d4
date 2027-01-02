// assinar monta o zip de uma versão com a assinatura que o botão "Trocar agora" confere (trocar.go).
// Também escreve dist/versao.json, o aviso assinado que o programa lê no GitHub (rede.go), com as linhas de novidades.txt.
// Uso: go run ./tools/assinar CARIMBO [EXE ZIP], com o carimbo no formato AAAAMMDDhhmm, o mesmo de -X main.stamp.
// Dados da temporada: go run ./tools/assinar dados, com a versão que está em web/temporada.js. Escreve dist/dados.json e dist/dados.zip.
// A chave fica em chave-da-versao.key, na pasta do projeto. Quem tiver a chave pode fazer versões que o programa aceita:
// não publique. Se ela se perder, gere outra (basta apagar o arquivo), troque versionKey em trocar.go e troque o exe à mão uma vez.
package main

import (
	"archive/zip"
	"bytes"
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"
)

const keyFile = "chave-da-versao.key"

func must(err error) {
	if err != nil {
		fmt.Fprintln(os.Stderr, "erro:", err)
		os.Exit(1)
	}
}

func main() {
	if _, err := os.Stat(keyFile); os.IsNotExist(err) {
		_, k, err := ed25519.GenerateKey(nil)
		must(err)
		must(os.WriteFile(keyFile, []byte(base64.StdEncoding.EncodeToString(k.Seed())), 0o600))
	}
	b, err := os.ReadFile(keyFile)
	must(err)
	seed, err := base64.StdEncoding.DecodeString(string(b))
	must(err)
	key := ed25519.NewKeyFromSeed(seed)
	fmt.Println("versionKey:", base64.StdEncoding.EncodeToString(key.Public().(ed25519.PublicKey)))
	if len(os.Args) < 2 {
		return
	}
	if os.Args[1] == "dados" {
		signData(key)
		return
	}
	stamp := os.Args[1]
	if !regexp.MustCompile(`^20\d{10}$`).MatchString(stamp) {
		must(fmt.Errorf("carimbo torto: %q", stamp))
	}
	from, to := "dist/GerenciadorBuildsD4.exe", "dist/GerenciadorBuildsD4.zip"
	if len(os.Args) > 3 {
		from, to = os.Args[2], os.Args[3]
	}
	exe, err := os.ReadFile(from)
	must(err)
	seal, _ := json.Marshal(map[string]string{"versao": stamp, "assinatura": base64.StdEncoding.EncodeToString(ed25519.Sign(key, append([]byte("d4builds|"+stamp+"|"), exe...)))})
	f, err := os.Create(to)
	must(err)
	z := zip.NewWriter(f)
	when, err := time.Parse("200601021504", stamp)
	must(err)
	put := func(name string, data []byte) {
		w, err := z.CreateHeader(&zip.FileHeader{Name: name, Method: zip.Deflate, Modified: when})
		must(err)
		_, err = w.Write(data)
		must(err)
	}
	put("GerenciadorBuildsD4.exe", exe)
	put("versao.json", seal)
	for _, p := range [][2]string{{"LICENSE-Diablo4Companion.txt"}, {"LICENSE-d4-tracker.txt"}, {"LICENSE-d4data.txt"}, {"web/ocr/LICENSE.txt", "LICENSE-Tesseract.txt"}, {"web/fonte/LICENSE.txt", "LICENSE-Grenze.txt"}} {
		src, err := os.Open(p[0])
		must(err)
		data, err := io.ReadAll(src)
		must(err)
		src.Close()
		if p[1] == "" {
			p[1] = p[0]
		}
		put(p[1], data)
	}
	must(z.Close())
	must(f.Close())
	st, err := os.Stat(to)
	must(err)
	notes := []string{}
	text, _ := os.ReadFile("novidades.txt")
	for _, l := range strings.Split(string(text), "\n") {
		if l = strings.TrimSpace(l); l != "" {
			notes = append(notes, l)
		}
	}
	data, _ := json.Marshal(map[string]any{"versao": stamp, "tamanho": st.Size(), "novidades": notes})
	news, _ := json.Marshal(map[string]string{"dados": string(data), "assinatura": base64.StdEncoding.EncodeToString(ed25519.Sign(key, append([]byte("d4builds-aviso|"), data...)))})
	must(os.WriteFile(filepath.Join(filepath.Dir(to), "versao.json"), news, 0o644))
	fmt.Println("zip pronto:", stamp)
}

// Os mesmos nomes de dataFiles, em dados.go. dados_test.go confere.
var dataFiles = []string{"temporada.js", "eventos-dados.js", "unicos-dados.js", "curiosidades-dados.js", "jornada-dados.js", "pontos-dados.js", "mapa-dados.js", "filtro-dados.js", "conjuntos-dados.js", "catalog.json"}

const dataFormat = 1

func signData(key ed25519.PrivateKey) {
	head, err := os.ReadFile("web/temporada.js")
	must(err)
	m := regexp.MustCompile(`\bv: "(20\d{10})"`).FindSubmatch(head)
	if m == nil {
		must(fmt.Errorf("web/temporada.js não diz a versão dos dados"))
	}
	when, err := time.Parse("200601021504", string(m[1]))
	must(err)
	var buf bytes.Buffer
	z := zip.NewWriter(&buf)
	for _, name := range dataFiles {
		b, err := os.ReadFile(filepath.Join("web", name))
		must(err)
		w, err := z.CreateHeader(&zip.FileHeader{Name: name, Method: zip.Deflate, Modified: when})
		must(err)
		_, err = w.Write(b)
		must(err)
	}
	must(z.Close())
	sum := sha256.Sum256(buf.Bytes())
	data, _ := json.Marshal(map[string]any{"versao": string(m[1]), "formato": dataFormat, "tamanho": buf.Len(), "sha256": hex.EncodeToString(sum[:])})
	news, _ := json.Marshal(map[string]string{"dados": string(data), "assinatura": base64.StdEncoding.EncodeToString(ed25519.Sign(key, append([]byte("d4builds-dados|"), data...)))})
	must(os.WriteFile("dist/dados.zip", buf.Bytes(), 0o644))
	must(os.WriteFile("dist/dados.json", news, 0o644))
	fmt.Println("dados prontos:", string(m[1]), buf.Len()/1024, "KB")
}
