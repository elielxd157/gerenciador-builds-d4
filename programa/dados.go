package main

import (
	"archive/zip"
	"bytes"
	"context"
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Dados da temporada: horários dos eventos, listas de chefes, catálogo. Eles vêm dentro do programa, e um pacote mais novo,
// assinado com a mesma chave das versões, pode chegar pela internet e ficar no lugar deles. Não troca o programa nem obriga a nada.
// O pacote fica no ramo "versoes" do repositório, na pasta "dados": dados.json, o aviso, e um zip por versão (tools/dados.sh).

// dataFormat muda quando uma versão do programa passa a esperar os dados de outro jeito: pacote de outro formato não serve.
const dataFormat = 1

// Só estes arquivos da tela podem vir no pacote.
var dataFiles = map[string]string{
	"temporada.js": "text/javascript", "eventos-dados.js": "text/javascript", "unicos-dados.js": "text/javascript", "curiosidades-dados.js": "text/javascript", "jornada-dados.js": "text/javascript",
	"pontos-dados.js": "text/javascript", "mapa-dados.js": "text/javascript", "filtro-dados.js": "text/javascript", "conjuntos-dados.js": "text/javascript", "catalog.json": "application/json",
}

const (
	maxData   = 8 << 20
	dataEach  = 3 * time.Hour
	dataAgain = 10 * time.Minute
)

var dataStamp = regexp.MustCompile(`\bv: "(20\d{10})"`)

type dataNews struct {
	Versao  string `json:"versao"`
	Formato int    `json:"formato"`
	Tamanho int64  `json:"tamanho"`
	Soma    string `json:"sha256"`
}

type gameData struct {
	look  sync.Mutex // uma procura de cada vez
	mu    sync.Mutex
	dir   string
	base  string // versão dos dados que vieram no programa
	v     string // versão em uso
	files map[string][]byte
	at    time.Time
	fine  bool
}

func readDataNews(b []byte) (*dataNews, error) {
	var seal struct{ Dados, Assinatura string }
	if err := json.Unmarshal(b, &seal); err != nil {
		return nil, errSeal
	}
	key, e1 := base64.StdEncoding.DecodeString(versionKey)
	sig, e2 := base64.StdEncoding.DecodeString(seal.Assinatura)
	if e1 != nil || e2 != nil || len(key) != ed25519.PublicKeySize || !ed25519.Verify(key, []byte("d4builds-dados|"+seal.Dados), sig) {
		return nil, errSeal
	}
	n := &dataNews{}
	if json.Unmarshal([]byte(seal.Dados), n) != nil || !stampRe.MatchString(n.Versao) || n.Tamanho <= 0 || n.Tamanho > maxData {
		return nil, errSeal
	}
	return n, nil
}

// readData confere o zip pelo aviso assinado e devolve os arquivos.
func readData(n *dataNews, b []byte) (map[string][]byte, error) {
	sum := sha256.Sum256(b)
	if int64(len(b)) != n.Tamanho || hex.EncodeToString(sum[:]) != n.Soma {
		return nil, errSeal
	}
	z, err := zip.NewReader(bytes.NewReader(b), int64(len(b)))
	if err != nil {
		return nil, errSeal
	}
	out := map[string][]byte{}
	for _, f := range z.File {
		if dataFiles[f.Name] == "" || f.UncompressedSize64 > maxData {
			continue
		}
		r, err := f.Open()
		if err != nil {
			return nil, errSeal
		}
		c, err := io.ReadAll(io.LimitReader(r, maxData))
		r.Close()
		if err != nil {
			return nil, errSeal
		}
		out[f.Name] = c
	}
	if m := dataStamp.FindSubmatch(out["temporada.js"]); m == nil || string(m[1]) != n.Versao {
		return nil, errSeal
	}
	return out, nil
}

// start põe em uso o pacote guardado, se for deste formato e mais novo que os dados do programa.
func (d *gameData) start(root string) {
	d.dir = filepath.Join(root, "dados")
	if b, err := webFS.ReadFile("web/temporada.js"); err == nil {
		if m := dataStamp.FindSubmatch(b); m != nil {
			d.base = string(m[1])
		}
	}
	d.v = d.base
	b, err := os.ReadFile(filepath.Join(d.dir, "dados.json"))
	if err != nil {
		return
	}
	n, err := readDataNews(b)
	if err != nil || n.Formato != dataFormat || n.Versao <= d.base {
		return
	}
	// A tela conta quando abriu bem. Duas vezes sem contar, e o pacote fica de fora
	if d.opening() >= 2 {
		log.Print("dados da temporada: a tela não abriu com a versão ", n.Versao)
		_ = writeAtomic(filepath.Join(d.dir, "ruim"), []byte(n.Versao))
		os.Remove(filepath.Join(d.dir, "dados.json"))
		os.Remove(filepath.Join(d.dir, "abrindo"))
		return
	}
	z, err := os.ReadFile(filepath.Join(d.dir, "dados.zip"))
	if err != nil {
		return
	}
	if f, err := readData(n, z); err == nil {
		d.v, d.files = n.Versao, f
		d.mark()
	}
}

func (d *gameData) opening() int {
	b, _ := os.ReadFile(filepath.Join(d.dir, "abrindo"))
	n, _ := strconv.Atoi(strings.TrimSpace(string(b)))
	return n
}

func (d *gameData) mark() {
	_ = writeAtomic(filepath.Join(d.dir, "abrindo"), []byte(strconv.Itoa(d.opening()+1)))
}

// file devolve um arquivo do pacote em uso, ou nil para valer o que veio no programa.
func (d *gameData) file(name string) []byte {
	d.mu.Lock()
	defer d.mu.Unlock()
	return d.files[name]
}

// check procura dados mais novos, no máximo de tempos em tempos, e já deixa prontos para a próxima vez que a tela abrir.
func (d *gameData) check() {
	if repo == "" || d.base == "" || !stampRe.MatchString(stamp) {
		return
	}
	d.look.Lock()
	defer d.look.Unlock()
	if !d.at.IsZero() && (time.Since(d.at) < dataAgain || d.fine && time.Since(d.at) < dataEach) {
		return
	}
	err := d.fetch()
	d.at, d.fine = time.Now(), err == nil
	if err != nil {
		log.Print("dados da temporada: ", err)
	}
}

func (d *gameData) fetch() error {
	b, err := getSmall(published("dados/dados.json"), 64<<10)
	if err != nil {
		return err
	}
	n, err := readDataNews(b)
	if err != nil {
		return err
	}
	bad, _ := os.ReadFile(filepath.Join(d.dir, "ruim"))
	d.mu.Lock()
	now := d.v
	d.mu.Unlock()
	if n.Formato != dataFormat || n.Versao <= now || n.Versao == string(bad) {
		return nil
	}
	z, err := getSmall(published("dados/"+n.Versao+".zip"), maxData)
	if err != nil {
		return err
	}
	f, err := readData(n, z)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(d.dir, 0o755); err != nil {
		return err
	}
	// O aviso vai por último: sem ele, o zip não vale
	os.Remove(filepath.Join(d.dir, "dados.json"))
	os.Remove(filepath.Join(d.dir, "abrindo"))
	if err := writeAtomic(filepath.Join(d.dir, "dados.zip"), z); err != nil {
		return err
	}
	if err := writeAtomic(filepath.Join(d.dir, "dados.json"), b); err != nil {
		return err
	}
	d.mu.Lock()
	d.v, d.files = n.Versao, f
	d.mu.Unlock()
	d.mark()
	return nil
}

func getSmall(url string, max int64) ([]byte, error) {
	ctx, stop := context.WithTimeout(context.Background(), time.Minute)
	defer stop()
	req, err := http.NewRequestWithContext(ctx, "GET", url, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "GerenciadorBuildsD4")
	res, err := packClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return nil, errors.New(filepath.Base(url) + ": " + res.Status)
	}
	b, err := io.ReadAll(io.LimitReader(res.Body, max+1))
	if err == nil && int64(len(b)) > max {
		err = errors.New(filepath.Base(url) + ": grande demais")
	}
	return b, err
}

// data: a tela conta que abriu bem com a versão ?v= e pergunta se há dados mais novos.
func (s *server) data(w http.ResponseWriter, r *http.Request) {
	d := &s.game
	d.mu.Lock()
	same := r.URL.Query().Get("v") == d.v
	d.mu.Unlock()
	if same {
		os.Remove(filepath.Join(d.dir, "abrindo"))
	}
	d.check()
	d.mu.Lock()
	out := map[string]string{"v": d.v, "base": d.base}
	d.mu.Unlock()
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	json.NewEncoder(w).Encode(out)
}
