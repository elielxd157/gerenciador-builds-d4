package main

import (
	"archive/zip"
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"
)

// IA do próprio programa: o motor é o llama.cpp oficial, ligado só neste computador.
// Motor e modelo são baixados uma vez, de endereços fixos, e só valem se o conteúdo for exatamente o esperado.
type pack struct {
	URL  string
	Sum  string // SHA-256
	Size int64
}

const engineTag = "b13691"

var engine = pack{
	"https://github.com/ggml-org/llama.cpp/releases/download/" + engineTag + "/llama-" + engineTag + "-bin-win-vulkan-x64.zip",
	"3f02c039dfb2adbdf8dacfcf2b4bd5cc98f78e8ef29cf57a232fb96104720ac4", 31169301,
}

type brain struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	pack
}

var brains = []brain{
	{"medio", "Qwen3.5 4B", pack{"https://huggingface.co/unsloth/Qwen3.5-4B-GGUF/resolve/e87f176479d0855a907a41277aca2f8ee7a09523/Qwen3.5-4B-Q4_K_M.gguf", "00fe7986ff5f6b463e62455821146049db6f9313603938a70800d1fb69ef11a4", 2740937888}},
}

// Do motor só entram estes arquivos: o servidor e o que ele usa.
var engineFile = regexp.MustCompile(`^(llama-server\.exe|(ggml|ggml-base|ggml-vulkan|ggml-cpu-[a-z0-9]+|libomp|llama|llama-common|llama-server-impl|mtmd)\.dll|LICENSE[A-Za-z-]*)$`)

// De onde o download pode vir, contando os desvios que esses sites fazem.
var packHost = func(u *url.URL) bool {
	h := strings.ToLower(u.Hostname())
	return u.Scheme == "https" && (h == "github.com" || strings.HasSuffix(h, ".githubusercontent.com") || h == "huggingface.co" || strings.HasSuffix(h, ".huggingface.co") || strings.HasSuffix(h, ".hf.co"))
}

type motor struct {
	dir string
	one sync.Mutex // liga ou desliga uma vez de cada vez

	mu          sync.Mutex
	job         string // modelo que está sendo baixado
	step        string // baixando ou conferindo
	done, total int64
	err         string
	missing     bool // falta o Visual C++ da Microsoft
	stopJob     context.CancelFunc
	state       string // "", ligando, pronta
	model       string
	gpu         bool
	cmd         *exec.Cmd
	base, key   string
	tail        *lastText

	asked chan string // perguntas feitas por cima do jogo
}

func newMotor(root string) *motor {
	return &motor{dir: filepath.Join(root, "ia"), asked: make(chan string, 4)}
}

func (m *motor) modelPath(b *brain) string { return filepath.Join(m.dir, b.ID+".gguf") }

// enginePath devolve o servidor do motor. D4BUILDS_MOTOR aponta para outro, nos testes.
func (m *motor) enginePath() string {
	if v := os.Getenv("D4BUILDS_MOTOR"); v != "" {
		return v
	}
	return filepath.Join(m.dir, "motor-"+engineTag, "llama-server.exe")
}

func isFile(p string) bool {
	st, err := os.Stat(p)
	return err == nil && st.Mode().IsRegular()
}

func brainBy(id string) *brain {
	for i := range brains {
		if brains[i].ID == id {
			return &brains[i]
		}
	}
	return nil
}

func (m *motor) status() map[string]any {
	type row struct {
		brain
		Size int64 `json:"size"`
		Have bool  `json:"have"`
	}
	rows, ok := []row{}, isFile(m.enginePath())
	for i := range brains {
		rows = append(rows, row{brains[i], brains[i].Size, ok && isFile(m.modelPath(&brains[i]))})
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	return map[string]any{"models": rows, "job": m.job, "step": m.step, "done": m.done, "total": m.total, "err": m.err, "vc": m.missing,
		"state": m.state, "model": m.model, "gpu": m.gpu, "ram": memoryGB(), "works": engineWorks()}
}

// ---------- baixar ----------

var packClient = &http.Client{
	Transport: &http.Transport{Proxy: http.ProxyFromEnvironment, ResponseHeaderTimeout: 40 * time.Second, TLSHandshakeTimeout: 20 * time.Second},
	CheckRedirect: func(r *http.Request, via []*http.Request) error {
		if len(via) > 6 {
			return errors.New("redirecionamentos demais")
		}
		if !packHost(r.URL) {
			return errors.New("desvio para um site inesperado: " + r.URL.Hostname())
		}
		return nil
	},
}

var errChanged = errors.New("o arquivo baixado não é o esperado")

// fetchPart baixa o que falta para a parte já guardada. Devolve quando o arquivo está completo.
func fetchPart(ctx context.Context, p pack, part string, tick func(n int64)) error {
	f, err := os.OpenFile(part, os.O_CREATE|os.O_RDWR, 0o644)
	if err != nil {
		return err
	}
	defer f.Close()
	at, err := f.Seek(0, io.SeekEnd)
	if err != nil {
		return err
	}
	if at > p.Size { // sobra de outra coisa
		if err := f.Truncate(0); err != nil {
			return err
		}
		at, _ = f.Seek(0, io.SeekStart)
	}
	tick(at)
	if at == p.Size {
		return nil
	}
	ctx, stop := context.WithCancel(ctx)
	defer stop()
	req, err := http.NewRequestWithContext(ctx, "GET", p.URL, nil)
	if err != nil {
		return err
	}
	if !packHost(req.URL) {
		return errors.New("endereço não permitido")
	}
	req.Header.Set("User-Agent", "GerenciadorBuildsD4")
	if at > 0 {
		req.Header.Set("Range", fmt.Sprintf("bytes=%d-", at))
	}
	res, err := packClient.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	switch {
	case res.StatusCode == 200 && at > 0: // o site não continua: começa de novo
		if err := f.Truncate(0); err != nil {
			return err
		}
		at, _ = f.Seek(0, io.SeekStart)
	case res.StatusCode != 200 && res.StatusCode != 206:
		return fmt.Errorf("%s respondeu com erro %d", req.URL.Hostname(), res.StatusCode)
	}
	// Sem nenhum dado por um minuto, desiste desta tentativa
	quiet := time.AfterFunc(time.Minute, stop)
	defer quiet.Stop()
	buf := make([]byte, 256<<10)
	for {
		n, rerr := res.Body.Read(buf)
		if n > 0 {
			quiet.Reset(time.Minute)
			if at+int64(n) > p.Size {
				return errChanged
			}
			if _, err := f.Write(buf[:n]); err != nil {
				return fmt.Errorf("não consegui gravar no disco: %w", err)
			}
			at += int64(n)
			tick(at)
		}
		if rerr == io.EOF {
			if at < p.Size {
				return io.ErrUnexpectedEOF
			}
			return nil
		}
		if rerr != nil {
			return rerr
		}
	}
}

func sumOf(ctx context.Context, p string) (string, error) {
	f, err := os.Open(p)
	if err != nil {
		return "", err
	}
	defer f.Close()
	h, buf := sha256.New(), make([]byte, 1<<20)
	for {
		if ctx.Err() != nil {
			return "", ctx.Err()
		}
		n, err := f.Read(buf)
		h.Write(buf[:n])
		if err == io.EOF {
			return hex.EncodeToString(h.Sum(nil)), nil
		}
		if err != nil {
			return "", err
		}
	}
}

var retryWait = 3 * time.Second

// download traz o arquivo inteiro e confere. Queda da internet continua de onde parou.
func download(ctx context.Context, p pack, dest string, tick func(n int64), step func(string)) error {
	part := dest + ".parte"
	for try := 0; ; try++ {
		step("baixando")
		var before int64
		if st, err := os.Stat(part); err == nil {
			before = st.Size()
		}
		err := fetchPart(ctx, p, part, tick)
		if err == nil {
			step("conferindo")
			sum, err := sumOf(ctx, part)
			if err != nil {
				return err
			}
			if sum == p.Sum {
				return os.Rename(part, dest)
			}
			os.Remove(part)
			return errChanged
		}
		if ctx.Err() != nil {
			return ctx.Err()
		}
		if err == errChanged {
			os.Remove(part)
			return err
		}
		if st, e := os.Stat(part); e == nil && st.Size() > before {
			try = 0 // andou: a conta de tentativas recomeça
		}
		if try >= 4 || strings.HasPrefix(err.Error(), "não consegui gravar") {
			return err
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(retryWait):
		}
	}
}

// unpack abre o motor em uma pasta provisória, para não deixar um motor pela metade.
func unpack(file, dest string) error {
	z, err := zip.OpenReader(file)
	if err != nil {
		return err
	}
	defer z.Close()
	tmp := dest + ".novo"
	os.RemoveAll(tmp)
	if err := os.MkdirAll(tmp, 0o755); err != nil {
		return err
	}
	defer os.RemoveAll(tmp)
	for _, f := range z.File {
		name := path.Base(f.Name)
		if !engineFile.MatchString(name) || f.FileInfo().IsDir() {
			continue
		}
		in, err := f.Open()
		if err != nil {
			return err
		}
		out, err := os.OpenFile(filepath.Join(tmp, name), os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o755)
		if err == nil {
			_, err = io.Copy(out, io.LimitReader(in, 256<<20))
			if e := out.Close(); err == nil {
				err = e
			}
		}
		in.Close()
		if err != nil {
			return err
		}
	}
	os.RemoveAll(dest)
	return os.Rename(tmp, dest)
}

// install baixa em segundo plano o que falta para este modelo.
func (m *motor) install(b *brain) error {
	if !engineWorks() {
		return errors.New("A IA do programa só funciona no Windows de 64 bits.")
	}
	if err := os.MkdirAll(m.dir, 0o755); err != nil {
		return err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.job != "" {
		return errors.New("Já estou baixando. Espere terminar.")
	}
	needEngine := !isFile(m.enginePath())
	var have int64
	if st, err := os.Stat(m.modelPath(b) + ".parte"); err == nil {
		have = st.Size()
	}
	if free := freeSpace(m.dir); free > 0 && free < b.Size-have+(1<<30) {
		return fmt.Errorf("Falta espaço no disco: preciso de %.1f GB livres e há %.1f GB.", float64(b.Size-have+(1<<30))/1e9, float64(free)/1e9)
	}
	ctx, stop := context.WithCancel(context.Background())
	m.job, m.step, m.err, m.missing, m.done, m.total, m.stopJob = b.ID, "baixando", "", false, 0, b.Size, stop
	if needEngine {
		m.total += engine.Size
	}
	go func() {
		defer stop()
		var base int64
		tick := func(n int64) { m.mu.Lock(); m.done = base + n; m.mu.Unlock() }
		step := func(s string) { m.mu.Lock(); m.step = s; m.mu.Unlock() }
		err := func() error {
			if needEngine {
				file := filepath.Join(m.dir, "motor.zip")
				if err := download(ctx, engine, file, tick, step); err != nil {
					return err
				}
				err := unpack(file, filepath.Dir(m.enginePath()))
				os.Remove(file)
				if err != nil {
					return fmt.Errorf("não consegui abrir o motor: %w", err)
				}
				base = engine.Size
			}
			if isFile(m.modelPath(b)) {
				return nil
			}
			return download(ctx, b.pack, m.modelPath(b), tick, step)
		}()
		m.mu.Lock()
		defer m.mu.Unlock()
		m.job, m.step, m.stopJob = "", "", nil
		if err != nil && !errors.Is(err, context.Canceled) {
			log.Print("IA: ", err)
			m.err = "Não terminei de baixar: " + friendly(err) + " Clique em Instalar para continuar de onde parou."
		}
	}()
	return nil
}

func friendly(err error) string {
	var ne net.Error
	switch {
	case errors.Is(err, errChanged):
		return "o arquivo veio diferente do esperado, então apaguei."
	case errors.As(err, &ne), errors.Is(err, io.ErrUnexpectedEOF):
		return "a internet caiu ou o site não respondeu."
	}
	return strings.TrimSuffix(err.Error(), ".") + "."
}

// ---------- ligar e desligar ----------

// lastText guarda o fim do que o motor escreveu, para o arquivo de erros.
type lastText struct {
	sync.Mutex
	b []byte
}

func (t *lastText) Write(p []byte) (int, error) {
	t.Lock()
	defer t.Unlock()
	if t.b = append(t.b, p...); len(t.b) > 6000 {
		t.b = append([]byte(nil), t.b[len(t.b)-4000:]...)
	}
	return len(p), nil
}
func (t *lastText) String() string { t.Lock(); defer t.Unlock(); return string(t.b) }

// threads: o jogo precisa dos núcleos mais do que a IA.
func threads(cpus int) int { return min(8, max(2, cpus/2)) }

func engineArgs(model string, port int, gpu bool) []string {
	a := []string{"-m", model, "--host", "127.0.0.1", "--port", strconv.Itoa(port), "--offline", "--no-ui",
		"-c", "12288", "-np", "1", "-t", strconv.Itoa(threads(runtime.NumCPU())), "--poll", "0", "--prio", "-1", "--reasoning", "off", "-cram", "512", "-lm", "none", "-lv", "1"} // -lm none: sem o arquivo mapeado, 3,3 GB de memória em vez de 4,6
	if gpu {
		return append(a, "--fit-target", "2048") // deixa memória de vídeo para o jogo
	}
	return append(a, "--device", "none")
}

func (m *motor) start(b *brain, gpu bool) error {
	m.one.Lock()
	defer m.one.Unlock()
	m.mu.Lock()
	if m.state != "" && m.model == b.ID && m.gpu == gpu {
		m.mu.Unlock()
		return nil
	}
	m.mu.Unlock()
	m.stop()
	if !isFile(m.enginePath()) || !isFile(m.modelPath(b)) {
		return errors.New("A IA ainda não está instalada.")
	}
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return err
	}
	port := ln.Addr().(*net.TCPAddr).Port
	ln.Close()
	secret := make([]byte, 24)
	rand.Read(secret)
	key, tail := hex.EncodeToString(secret), &lastText{}
	cmd := exec.Command(m.enginePath(), engineArgs(m.modelPath(b), port, gpu)...)
	cmd.Dir = filepath.Dir(m.enginePath())
	cmd.Env = append(os.Environ(), "LLAMA_API_KEY="+key) // só este programa consegue falar com ele
	cmd.Stdout, cmd.Stderr = tail, tail
	quietly(cmd)
	if err := cmd.Start(); err != nil {
		return errors.New("O Windows não deixou ligar a IA: " + err.Error())
	}
	tie(cmd) // se o programa fechar de qualquer jeito, o motor fecha junto
	base := fmt.Sprintf("http://127.0.0.1:%d", port)
	m.mu.Lock()
	m.cmd, m.state, m.model, m.gpu, m.base, m.key, m.tail, m.err, m.missing = cmd, "ligando", b.ID, gpu, base, key, tail, "", false
	m.mu.Unlock()
	gone := make(chan struct{})
	go func() {
		err := cmd.Wait()
		close(gone)
		m.mu.Lock()
		defer m.mu.Unlock()
		if m.cmd != cmd {
			return // foi desligado por nós
		}
		log.Printf("IA parou: %v\n%s", err, tail)
		m.cmd, m.state = nil, ""
		if m.missing = noRuntime(cmd); m.missing {
			m.err = "Falta um componente gratuito da Microsoft, o Visual C++."
		} else if m.err = "A IA fechou sozinha. Pode ter faltado memória: feche outros programas ou use o modelo Leve."; gpu {
			m.err = "A IA fechou sozinha. Tente sem a placa de vídeo, em Opções da IA."
		}
	}()
	go func() {
		for end := time.Now().Add(3 * time.Minute); time.Now().Before(end); {
			req, _ := http.NewRequest("GET", base+"/health", nil)
			if res, err := aiClient.Do(req); err == nil {
				res.Body.Close()
				if res.StatusCode == 200 {
					m.mu.Lock()
					if m.cmd == cmd {
						m.state = "pronta"
					}
					m.mu.Unlock()
					return
				}
			}
			select {
			case <-gone:
				return
			case <-time.After(250 * time.Millisecond):
			}
		}
		m.stop()
		m.mu.Lock()
		m.err = "A IA demorou demais para ligar."
		m.mu.Unlock()
	}()
	return nil
}

func (m *motor) stop() {
	m.mu.Lock()
	cmd := m.cmd
	m.cmd, m.state = nil, ""
	m.mu.Unlock()
	if cmd != nil {
		cmd.Process.Kill()
	}
}

// ---------- pedidos da tela ----------

func (s *server) ia(w http.ResponseWriter, r *http.Request) {
	m, q, what := s.motor, r.URL.Query(), r.Method+" "+r.PathValue("what")
	b := brainBy(q.Get("m"))
	if b == nil && (what == "POST install" || what == "POST start" || what == "POST remove") {
		fail(w, 400, "modelo desconhecido")
		return
	}
	var err error
	switch what {
	case "GET status":
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		json.NewEncoder(w).Encode(m.status())
		return
	case "GET heard": // espera uma pergunta feita por cima do jogo
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		text := ""
		select {
		case text = <-m.asked:
		case <-r.Context().Done():
			return
		case <-time.After(20 * time.Second):
		}
		json.NewEncoder(w).Encode(map[string]string{"text": text})
		return
	case "POST chat":
		m.chat(w, r)
		return
	case "POST install":
		err = m.install(b)
	case "POST cancel":
		m.mu.Lock()
		if m.stopJob != nil {
			m.stopJob()
		}
		m.mu.Unlock()
	case "POST start":
		err = m.start(b, q.Get("gpu") == "1")
	case "POST stop":
		m.stop()
	case "POST remove":
		m.mu.Lock()
		busy, used := m.job == b.ID, m.model == b.ID
		m.mu.Unlock()
		if busy {
			err = errors.New("Este modelo está sendo baixado.")
			break
		}
		if used {
			m.stop()
		}
		// No Windows o arquivo só solta depois que o motor fecha
		for i := 0; i < 20; i++ {
			if err = os.Remove(m.modelPath(b)); err == nil || os.IsNotExist(err) {
				err = nil
				break
			}
			time.Sleep(100 * time.Millisecond)
		}
		os.Remove(m.modelPath(b) + ".parte")
	case "POST key":
		err = setAskKey(q.Get("k"), m.asked)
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

func (m *motor) chat(w http.ResponseWriter, r *http.Request) {
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 1<<20))
	if err != nil {
		fail(w, 400, "mensagem grande demais")
		return
	}
	m.mu.Lock()
	state, base, key := m.state, m.base, m.key
	m.mu.Unlock()
	if state != "pronta" {
		fail(w, 503, "A IA está desligada.")
		return
	}
	req, _ := http.NewRequestWithContext(r.Context(), "POST", base+"/v1/chat/completions", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+key)
	relay(w, req, "A IA parou de responder.")
}
