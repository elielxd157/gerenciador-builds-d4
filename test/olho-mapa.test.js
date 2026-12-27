const test = require("node:test"), assert = require("node:assert"), M = require("../web/olho-mapa.js");
// Mapa inventado: caminhos claros sobre terra escura, com fundo liso em volta
const unit = 4, W = 700, H = 560, D = { boss: { a: [1200, 900], b: [1700, 1300] }, altar: { r: [[900, 1500, "Sul"], [1500, 700, "Norte"]] }, hell: { r: [["Área", "700,600 1700,600 1700,1700 700,1700"]] } };
function world() {
  const d = new Uint8ClampedArray(W * H * 4); let s = 11; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < W * H; i++) { const x = i % W, y = (i / W) | 0, land = x > 60 && y > 40 && x < 640 && y < 520; d.set(land ? [80, 70, 55, 255] : [108, 101, 82, 255], i * 4); }
  for (let n = 0; n < 900; n++) { let x = 70 + rnd() * 560, y = 50 + rnd() * 460, a = rnd() * 7; for (let k = 0; k < 40; k++) { a += rnd() - 0.5; x += Math.cos(a) * 2; y += Math.sin(a) * 2; if (x < 62 || y < 42 || x > 636 || y > 516) break; for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) d.set([190, 175, 150, 255], ((Math.round(y) + j) * W + Math.round(x) + i) * 4); } }
  return { data: d, width: W, height: H };
}
const map = world(), ref = { img: map, sums: M.sums(map), unit };
// A tela do jogo: um pedaço do mapa, mais claro, com Maré e ícones
function screen({ s, x, y, w = 1920, h = 1080, hell, icons = [] }) {
  const d = new Uint8ClampedArray(w * h * 4), f = h / 1080;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const X = (i - x) / s, Y = (j - y) / s, a = Math.round(X / unit), b = Math.round(Y / unit), o = (j * w + i) * 4, inside = a >= 0 && b >= 0 && a < W && b < H, c = inside ? map.data.subarray((b * W + a) * 4, (b * W + a) * 4 + 3) : [108, 101, 82];
    const red = hell && X > 700 && X < 1700 && Y > 600 && Y < 1700 && c[0] < 120; d.set(red ? [120, 20, 16, 255] : [c[0] * 1.3, c[1] * 1.3, c[2] * 1.3, 255], o);
  }
  for (const [X, Y, kind] of icons) for (let j = -17; j <= 17; j++) for (let i = -17; i <= 17; i++) {
    if (Math.hypot(i, j) > 15.5) continue; if (kind === "CYAN") { d.set([70, 220, 240, 255], (Math.round(Y * s + y + j * f) * w + Math.round(X * s + x + i * f)) * 4); continue; } const v = M[kind][Math.min(20, Math.max(0, Math.round(j / 1.5) + 10)) * 21 + Math.min(20, Math.max(0, Math.round(i / 1.5) + 10))] * 7;
    for (let q = 0; q < f; q++) for (let p = 0; p < f; p++) d.set(kind === "CAMP" ? [60 + v * 0.8, 60 - v * 0.12, 60 - v * 0.12, 255] : kind === "SHUT" ? [v, v, v, 255] : [Math.max(150, v), v, v, 255], (Math.round(Y * s + y + j * f + q) * w + Math.round(X * s + x + i * f + p)) * 4);
  }
  return { data: d, width: w, height: h };
}
test("encaixa a tela no mapa em qualquer aproximação e tamanho de tela", () => {
  for (const [s, x, y, w, h] of [[0.7, -40, -300, 1920, 1080], [1.05, -600, -500, 1920, 1080], [1.2, -500, -400, 2560, 1440]]) {
    const r = M.read(screen({ s, x, y, w, h }), ref, D); assert.ok(r, `não reconheceu em ${s}`);
    assert.ok(Math.abs(r.t.s / s - 1) < 0.01 && Math.abs(1200 * r.t.s + r.t.x - 1200 * s - x) < 4 && Math.abs(900 * r.t.s + r.t.y - 900 * s - y) < 4, JSON.stringify(r.t));
    assert.deepEqual([r.boss, r.hell], [[], []]);
  }
});
test("chefe, Maré e altar só onde o jogo mostra", () => {
  const at = { s: 0.7, x: -40, y: -300 };
  let r = M.read(screen({ ...at, hell: true, icons: [[1200, 900, "BOSS"], [900, 1500, "SKULL"]] }), ref, D); assert.deepEqual([r.boss, r.hell, r.altar], [["a"], ["r"], { r: "Sul" }]);
  r = M.read(screen({ ...at, icons: [[1200, 900, "SKULL"]] }), ref, D); assert.deepEqual([r.boss, r.hell, r.calm], [[], [], ["r"]], "outro ícone no lugar não vale");
});
test("Legião: ícone perto do lugar, dois ao mesmo tempo, e só o desenho certo", () => {
  const at = { s: 0.7, x: -40, y: -300 }, L = { ...D, legion: { perto: [1200, 900], longe: [1700, 1300], vazio: [900, 1500], outro: [2100, 700] } };
  let r = M.read(screen({ ...at, icons: [[1212, 940, "LEGION"], [1690, 1330, "LEGION"], [900, 1500, "BOSS"], [2100, 700, "SKULL"]] }), ref, L); assert.deepEqual([r.legion, r.boss], [["perto", "longe"], []]);
  r = M.read(screen({ ...at, icons: [[1450, 1100, "LEGION"]] }), ref, L); assert.deepEqual(r.legion, [], "longe de todos os lugares não vale");
  assert.deepEqual(M.read(screen(at), ref, D).legion, []);
});
test("tela que não é o mapa não passa", () => {
  const d = new Uint8ClampedArray(1920 * 1080 * 4); let s = 5; for (let j = 0; j < 1080; j++) for (let i = 0; i < 1920; i++) { const v = 60 + 60 * Math.sin(i / 90) * Math.cos(j / 70) + ((s = (s * 48271) % 2147483647) % 30); d.set([v, v * 0.9, v * 0.8, 255], (j * 1920 + i) * 4); }
  assert.equal(M.read({ data: d, width: 1920, height: 1080 }, ref, D), null);
});
test("fortalezas e teletransportes: só o que dá para ver com clareza", () => {
  const at = { s: 0.7, x: -40, y: -300 }, img = screen({ ...at, icons: [[1200, 900, "CYAN"], [900, 1500, "SHUT"], [1500, 700, "CAMP"], [1700, 1300, "SKULL"]] }), t = M.read(img, ref, D).t;
  const l = [["livre", "wp", 1200, 900], ["fechado", "wp", 900, 1500], ["vazio", "wp", 1100, 1200], ["presa", "camp", 1500, 700], ["outro", "wp", 1700, 1300], ["nada", "camp", 1100, 1200], ["fora", "camp", 9000, 900]].map(([id, c, x, y]) => ({ id, c, x, y }));
  assert.deepEqual(M.places(img, ref, t, l), { livre: "free", fechado: "shut", presa: "held", nada: "bare" });
  // Uma janela do jogo por cima do lugar: não dá para dizer nada
  for (let j = 400; j < 700; j++) for (let i = 600; i < 900; i++) img.data.set([20, 18, 16, 255], (j * img.width + i) * 4);
  assert.deepEqual(M.places(img, ref, t, l.filter((p) => p.id === "nada")), {});
});
