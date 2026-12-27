//go:build !windows

package main

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// O próprio teste faz o papel do motor quando é aberto com esta variável.
func TestMain(m *testing.M) {
	if os.Getenv("D4BUILDS_FALSO") != "" {
		fakeEngine()
		return
	}
	os.Exit(m.Run())
}

func fakeEngine() {
	arg := func(k string) string {
		for i, a := range os.Args {
			if a == k {
				return os.Args[i+1]
			}
		}
		return ""
	}
	if os.Getenv("D4BUILDS_FALSO") == "cai" {
		fmt.Println("sem memória")
		os.Exit(3)
	}
	born := time.Now()
	http.HandleFunc("/health", func(w http.ResponseWriter, _ *http.Request) {
		if time.Since(born) < 300*time.Millisecond {
			w.WriteHeader(503)
		}
	})
	http.HandleFunc("/v1/chat/completions", func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer "+os.Getenv("LLAMA_API_KEY") || os.Getenv("LLAMA_API_KEY") == "" {
			w.WriteHeader(401)
			return
		}
		b, _ := io.ReadAll(r.Body)
		fmt.Fprintf(w, "data: {\"eco\":%d,\"placa\":%q}\n\ndata: [DONE]\n\n", len(b), arg("--device"))
	})
	http.ListenAndServe(arg("--host")+":"+arg("--port"), nil)
}

func sha(b []byte) string { h := sha256.Sum256(b); return hex.EncodeToString(h[:]) }

func call(t *testing.T, s *server, method, what string, body string) (int, string) {
	t.Helper()
	r := httptest.NewRequest(method, "/api/ia/"+what, strings.NewReader(body))
	r.SetPathValue("what", strings.SplitN(what, "?", 2)[0])
	w := httptest.NewRecorder()
	s.ia(w, r)
	return w.Code, w.Body.String()
}

func iaStatus(t *testing.T, s *server) map[string]any {
	_, b := call(t, s, "GET", "status", "")
	m := map[string]any{}
	if err := json.Unmarshal([]byte(b), &m); err != nil {
		t.Fatal(err, b)
	}
	return m
}

func waitFor(t *testing.T, what string, ok func() bool) {
	t.Helper()
	for end := time.Now().Add(8 * time.Second); time.Now().Before(end); time.Sleep(20 * time.Millisecond) {
		if ok() {
			return
		}
	}
	t.Fatal("não aconteceu: " + what)
}

func TestInstalarIA(t *testing.T) {
	model := bytes.Repeat([]byte("modelo de ia "), 90000)
	var zipped bytes.Buffer
	z := zip.NewWriter(&zipped)
	for _, n := range []string{"llama-server.exe", "ggml-cpu-haswell.dll", "ggml-vulkan.dll", "llama-connect.exe", "../../fora.dll", "LICENSE-LLVM-OpenMP"} {
		f, _ := z.Create(n)
		f.Write([]byte(n))
	}
	z.Close()
	cuts, ranges, evil := 0, []string{}, false
	srv := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/motor.zip":
			http.ServeContent(w, r, "", time.Time{}, bytes.NewReader(zipped.Bytes()))
		case "/desvio":
			http.Redirect(w, r, "https://outro.example/x", 302)
		default:
			ranges = append(ranges, r.Header.Get("Range"))
			if cuts++; cuts <= 2 { // a internet cai duas vezes no meio
				w.Header().Set("Content-Length", fmt.Sprint(len(model)))
				w.Write(model[:300000])
				w.(http.Flusher).Flush()
				panic(http.ErrAbortHandler)
			}
			m := model
			if evil {
				m = bytes.Repeat([]byte("x"), len(model))
			}
			http.ServeContent(w, r, "", time.Time{}, bytes.NewReader(m))
		}
	}))
	defer srv.Close()
	oldE, oldB, oldH, oldT, oldW, oldR := engine, brains, packHost, packClient.Transport, engineWorks, retryWait
	defer func() {
		engine, brains, packHost, packClient.Transport, engineWorks, retryWait = oldE, oldB, oldH, oldT, oldW, oldR
	}()
	engine = pack{srv.URL + "/motor.zip", sha(zipped.Bytes()), int64(zipped.Len())}
	brains = []brain{{ID: "leve", pack: pack{srv.URL + "/m", sha(model), int64(len(model))}}, {ID: "desvio", pack: pack{srv.URL + "/desvio", sha(model), int64(len(model))}}}
	packHost = func(u *url.URL) bool { return strings.HasPrefix(u.String(), srv.URL) }
	packClient.Transport = srv.Client().Transport
	engineWorks, retryWait = func() bool { return true }, 10*time.Millisecond

	s, _ := newServer(t.TempDir())
	done := func() bool { return iaStatus(t, s)["job"] == "" }
	if c, b := call(t, s, "POST", "install?m=leve", ""); c != 204 {
		t.Fatal(c, b)
	}
	if c, _ := call(t, s, "POST", "install?m=leve", ""); c != 400 {
		t.Error("começou dois downloads")
	}
	waitFor(t, "instalar", done)
	if e := iaStatus(t, s)["err"]; e != "" {
		t.Fatal(e)
	}
	if got, _ := os.ReadFile(filepath.Join(s.motor.dir, "leve.gguf")); !bytes.Equal(got, model) {
		t.Fatal("modelo diferente", len(got))
	}
	if len(ranges) != 3 || ranges[1] == "" {
		t.Error("não continuou de onde parou:", ranges)
	}
	var names []string
	files, _ := os.ReadDir(filepath.Dir(s.motor.enginePath()))
	for _, f := range files {
		names = append(names, f.Name())
	}
	if strings.Join(names, " ") != "LICENSE-LLVM-OpenMP ggml-cpu-haswell.dll ggml-vulkan.dll llama-server.exe" {
		t.Error("motor com arquivos errados:", names)
	}
	if left, _ := filepath.Glob(s.motor.dir + "/*.parte"); len(left) > 0 || isFile(s.motor.dir+"/motor.zip") {
		t.Error("sobrou download", left)
	}
	// Conteúdo trocado: não instala e não deixa o arquivo
	if c, _ := call(t, s, "POST", "remove?m=leve", ""); c != 204 || isFile(s.motor.dir+"/leve.gguf") {
		t.Error("não removeu")
	}
	evil = true
	call(t, s, "POST", "install?m=leve", "")
	waitFor(t, "recusar", done)
	if e := fmt.Sprint(iaStatus(t, s)["err"]); !strings.Contains(e, "diferente do esperado") || isFile(s.motor.dir+"/leve.gguf") || isFile(s.motor.dir+"/leve.gguf.parte") {
		t.Error("aceitou um arquivo trocado:", e)
	}
	call(t, s, "POST", "install?m=desvio", "")
	waitFor(t, "recusar o desvio", done)
	if isFile(s.motor.dir + "/desvio.gguf") {
		t.Error("seguiu para outro site")
	}
	if c, _ := call(t, s, "POST", "install?m=../x", ""); c != 400 {
		t.Error("modelo desconhecido:", c)
	}
}

func TestEnderecosDaIA(t *testing.T) {
	for u, want := range map[string]bool{"https://github.com/a": true, "https://release-assets.githubusercontent.com/a": true, "https://huggingface.co/a": true, "https://cas-bridge.xethub.hf.co/a": true,
		"http://github.com/a": false, "https://github.com.example/a": false, "https://xhf.co/a": false} {
		p, _ := url.Parse(u)
		if packHost(p) != want {
			t.Error(u, !want)
		}
	}
	for _, p := range []pack{engine, brains[0].pack} {
		u, err := url.Parse(p.URL)
		if err != nil || !packHost(u) || len(p.Sum) != 64 || p.Size < 1<<20 {
			t.Error("endereço de download incompleto:", p)
		}
	}
}

func TestLigarIA(t *testing.T) {
	t.Setenv("D4BUILDS_MOTOR", os.Args[0])
	t.Setenv("D4BUILDS_FALSO", "1")
	s, _ := newServer(t.TempDir())
	defer s.motor.stop()
	if c, b := call(t, s, "POST", "start?m=medio", ""); c != 400 || !strings.Contains(b, "não está instalada") {
		t.Error("ligou sem modelo", c, b)
	}
	os.MkdirAll(s.motor.dir, 0o755)
	os.WriteFile(filepath.Join(s.motor.dir, "medio.gguf"), []byte("x"), 0o644)
	if c, _ := call(t, s, "POST", "chat", "{}"); c != 503 {
		t.Error("respondeu desligada", c)
	}
	state := func(want string) func() bool { return func() bool { return iaStatus(t, s)["state"] == want } }
	if c, b := call(t, s, "POST", "start?m=medio", ""); c != 204 {
		t.Fatal(c, b)
	}
	waitFor(t, "ligar", state("pronta"))
	pid := s.motor.cmd.Process.Pid
	call(t, s, "POST", "start?m=medio", "") // já está ligada: não reinicia
	if s.motor.cmd.Process.Pid != pid {
		t.Error("reiniciou à toa")
	}
	if c, b := call(t, s, "POST", "chat", `{"a":1}`); c != 200 || !strings.Contains(b, `"eco":7,"placa":"none"`) {
		t.Error("conversa:", c, b)
	}
	call(t, s, "POST", "start?m=medio&gpu=1", "")
	waitFor(t, "ligar com a placa", state("pronta"))
	if _, b := call(t, s, "POST", "chat", `{}`); !strings.Contains(b, `"placa":""`) {
		t.Error("placa de vídeo:", b)
	}
	call(t, s, "POST", "stop", "")
	if !state("")() || iaStatus(t, s)["err"] != "" {
		t.Error("não desligou", iaStatus(t, s))
	}
	t.Setenv("D4BUILDS_FALSO", "cai")
	call(t, s, "POST", "start?m=medio", "")
	waitFor(t, "avisar que caiu", func() bool { return strings.Contains(fmt.Sprint(iaStatus(t, s)["err"]), "fechou sozinha") })
	if !strings.Contains(s.motor.tail.String(), "sem memória") {
		t.Error("não guardou o motivo")
	}
	s.motor.asked <- "o que eu faço?"
	if _, b := call(t, s, "GET", "heard", ""); !strings.Contains(b, "o que eu faço?") {
		t.Error("pergunta:", b)
	}
	if threads(4) != 2 || threads(12) != 6 || threads(32) != 8 || threads(1) != 2 {
		t.Error("núcleos")
	}
}
