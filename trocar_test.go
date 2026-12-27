package main

import (
	"archive/zip"
	"crypto/ed25519"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"
)

func makeZip(t *testing.T, path, v string, exe []byte, key ed25519.PrivateKey, age time.Duration) {
	t.Helper()
	f, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	z := zip.NewWriter(f)
	w, _ := z.Create("GerenciadorBuildsD4.exe")
	w.Write(exe)
	if key != nil {
		b, _ := json.Marshal(map[string]string{"versao": v, "assinatura": base64.StdEncoding.EncodeToString(ed25519.Sign(key, append([]byte("d4builds|"+v+"|"), exe...)))})
		w, _ = z.Create("versao.json")
		w.Write(b)
	}
	z.Close()
	f.Close()
	at := time.Now().Add(-age)
	os.Chtimes(path, at, at)
}

func withKey(t *testing.T, now string) ed25519.PrivateKey {
	t.Helper()
	pub, key, _ := ed25519.GenerateKey(nil)
	oldKey, oldStamp := versionKey, stamp
	versionKey, stamp = base64.StdEncoding.EncodeToString(pub), now
	t.Cleanup(func() { versionKey, stamp = oldKey, oldStamp })
	return key
}

func TestNewestZip(t *testing.T) {
	key, dir, u := withKey(t, "202612250900"), t.TempDir(), &updates{}
	_, thief, _ := ed25519.GenerateKey(nil)
	put := func(name, v string, k ed25519.PrivateKey) {
		makeZip(t, filepath.Join(dir, name), v, []byte("exe "+v), k, time.Hour)
	}
	if u.newest(dir) != nil || u.newest(filepath.Join(dir, "nada")) != nil {
		t.Fatal("pasta vazia")
	}
	put("GerenciadorBuildsD4.zip", "202612240900", key)                                              // mais antiga
	put("GerenciadorBuildsD4 (2).zip", "202612250900", key)                                          // a mesma
	put("GerenciadorBuildsD4 (3).zip", "202912310000", thief)                                        // assinada por outra pessoa
	put("GerenciadorBuildsD4 (4).zip", "202912310000", nil)                                          // sem assinatura
	put("outra coisa.zip", "202912310000", key)                                                      // outro nome
	os.WriteFile(filepath.Join(dir, "GerenciadorBuildsD4 (5).zip"), []byte("PK pela metade"), 0o644) // baixando
	if r := u.newest(dir); r != nil {
		t.Fatalf("não devia achar nada: %+v", r)
	}
	put("GerenciadorBuildsD4 (1).zip", "202612261010", key)
	if r := u.newest(dir); r == nil || r.stamp != "202612261010" {
		t.Fatalf("não achou a nova: %+v", r)
	}
	// Terminou de baixar com o mesmo nome: olha de novo
	put("GerenciadorBuildsD4 (5).zip", "202612270000", key)
	if r := u.newest(dir); r == nil || r.stamp != "202612270000" {
		t.Fatalf("não olhou de novo: %+v", r)
	}
	if label("202612261010") != "26/12 10:10" || label("26/12") != "" {
		t.Error("data torta")
	}
}

func TestSwapExe(t *testing.T) {
	self := filepath.Join(t.TempDir(), "D4.exe")
	t.Setenv("TMPDIR", "/tmp/nao-existe") // a troca recusa a pasta temporária, que é onde os testes rodam
	t.Setenv("TMP", `C:\nao-existe`)
	os.WriteFile(self, []byte("velho"), 0o755)
	if err := swapExe(self, []byte("novo")); err != nil {
		t.Fatal(err)
	}
	now, _ := os.ReadFile(self)
	old, _ := os.ReadFile(self + oldExe)
	if string(now) != "novo" || string(old) != "velho" {
		t.Fatalf("%q %q", now, old)
	}
	if _, err := os.Stat(self + ".novo"); !os.IsNotExist(err) {
		t.Error("sobrou arquivo")
	}
	dropOld(self)
	if _, err := os.Stat(self + oldExe); !os.IsNotExist(err) {
		t.Error("não apagou o antigo")
	}
	// Sem o programa no lugar, não perde nada nem deixa lixo
	if err := swapExe(filepath.Join(filepath.Dir(self), "nada", "D4.exe"), []byte("x")); err == nil {
		t.Error("devia falhar")
	}
}

func TestSwapRefusesTemp(t *testing.T) {
	self := filepath.Join(os.TempDir(), "zip-aberto", "D4.exe")
	if err := swapExe(self, []byte("x")); err == nil || !strings.Contains(err.Error(), "Extraia") {
		t.Fatal(err)
	}
}

func TestLastUsed(t *testing.T) {
	root := t.TempDir()
	withKey(t, "202612250900")
	if lastUsed(root) != "" {
		t.Error("primeira vez")
	}
	stamp = "202612240900"
	if v := lastUsed(root); v != "202612250900" {
		t.Error("devia avisar que é antiga:", v)
	}
	stamp = "202612260900"
	if lastUsed(root) != "" || lastUsed(root) != "" {
		t.Error("esta é a mais nova")
	}
}

func TestUpdateHandler(t *testing.T) {
	key, dir := withKey(t, "202612250900"), t.TempDir()
	if runtime.GOOS == "windows" {
		t.Skip("usa a pasta Downloads de verdade")
	}
	t.Setenv("D4BUILDS_DOWNLOADS", dir)
	s := &server{}
	get := func() string {
		w := httptest.NewRecorder()
		s.update(w, nil)
		return w.Body.String()
	}
	if strings.Contains(get(), "found") {
		t.Error(get())
	}
	post := func(body string) (int, string) {
		w := httptest.NewRecorder()
		s.applyUpdate(w, httptest.NewRequest(http.MethodPost, "/api/update", strings.NewReader(body)))
		return w.Code, w.Body.String()
	}
	if c, b := post(""); c != 404 {
		t.Error(c, b)
	}
	if c, b := post("não é zip"); c != 409 || !strings.Contains(b, "não é uma versão") {
		t.Error(c, b)
	}
	p := filepath.Join(dir, "GerenciadorBuildsD4.zip")
	makeZip(t, p, "202612240000", []byte("x"), key, time.Hour)
	b, _ := os.ReadFile(p)
	if c, b := post(string(b)); c != 409 || !strings.Contains(b, "mais antiga") {
		t.Error(c, b)
	}
	makeZip(t, p, "202612261010", []byte("x"), key, time.Minute)
	if g := get(); !strings.Contains(g, `"26/12 10:10"`) || strings.Contains(g, dir) {
		t.Error(g)
	}
	if s.up.next != "" {
		t.Error("não devia ter trocado")
	}
}
