"use strict";
const test = require("node:test"), assert = require("node:assert"), B = require("../web/bolsa.js"), P = require("../web/lugar.js"), raw = require("./amostras/bolsa.json");
const W = 690, px = (k) => Buffer.from(raw[k], "base64"), KINDS = ["peito", "luvas", "calcas", "botas"];
// Monta o painel com pedaços reais da tela: a grade vazia e peças em alguns espaços. dx, dy: print cortado; lit: quadrado aceso
function panel(items, { dx = 0, dy = 0, lit = 0 } = {}) {
  const H = 1080, data = new Uint8ClampedArray(W * H * 4).fill(30), put = (x, y, r, g, b) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (y * W + x) * 4; data[o] = r + lit; data[o + 1] = g + lit; data[o + 2] = b + lit; };
  const paste = (src, w, x0, y0) => { for (let i = 0; i < src.length / 3; i++) put(Math.round(x0) + (i % w), Math.round(y0) + Math.floor(i / w), src[i * 3], src[i * 3 + 1], src[i * 3 + 2]); };
  for (const step of ["vazio", "peça"]) for (let n = 0; n < 33; n++) {
    const x = W - (B.RIGHT - dx) - B.W * (11 - (n % 11)), y = B.TOP - dy + B.H * Math.floor(n / 11);
    if (step === "vazio") paste(px("vazio"), 60, x - 2, y - 3); else if (items[n]) paste(px(items[n]), 44, x + B.W / 2 - 22, y + B.H / 2 - 35);
  }
  return { data, width: W, height: H };
}
const mask = (c) => c.map((x, i) => (x ? i : -1)).filter((i) => i >= 0).join();

test("acha os espaços ocupados, também em print cortado", () => {
  assert.equal(mask(B.read(panel({}))), "");
  const some = { 0: "peito", 5: "luvas", 11: "botas", 32: "calcas" };
  for (const o of [{}, { dx: 19 }, { dx: 8, dy: 12 }]) assert.equal(mask(B.read(panel(some, o))), "0,5,11,32", JSON.stringify(o));
});
test("o que não é o inventário não é lido, e espaço tapado não conta como vazio", () => {
  assert.equal(B.read({ data: new Uint8ClampedArray(W * 1080 * 4).fill(24), width: W, height: 1080 }), null);
  const img = panel({}); for (let y = 700; y < 1000; y++) for (let x = 0; x < 160; x++) { const o = (y * W + x) * 4; img.data[o] = 26; img.data[o + 1] = 25; img.data[o + 2] = 28; } // janela lisa por cima
  const c = B.read(img); assert.ok(c[0] && c[1] && c[11] && c[22]); assert.equal(c[10], "");
});
test("reconhece a mesma peça e não confunde com outra", () => {
  const cells = B.read(panel(KINDS)), lit = B.read(panel(KINDS, { lit: 14 })), again = B.read(panel([...KINDS].reverse(), { dx: 8 }));
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const s = B.alike(cells[i], again[3 - j]); assert.ok(i === j ? s > 0.9 : s < 0.75, `${KINDS[i]} ${KINDS[j]} ${s}`); }
  assert.ok(lit && B.alike(cells[0], lit[0]) > 0.95);
});
const at = (it) => it.vi, looks = B.read(panel(KINDS)), it = (name, vi, look) => ({ name, vi, ...(look && { look }) });
test("diz o que saiu do jogo", () => {
  const list = KINDS.map((k, i) => it(k, i + 1, looks[i]));
  const r = B.gone(list, B.read(panel({ 7: "luvas", 20: "botas" })), at); // mudou de lugar: continua lá
  assert.deepEqual([r.n, r.sure.map((x) => x.name), r.rest], [2, ["peito", "calcas"], []]);
  assert.deepEqual(B.gone(list, B.read(panel(KINDS)), at).sure, []);
});
test("desenho que nunca serviu para achar nada não dá certeza", () => {
  const luvas = it("luvas", 5, looks[1]), cells = B.read(panel({ 0: "peito", 1: "botas" }));
  assert.deepEqual([B.gone([luvas], cells, at).sure, B.gone([luvas], cells, at).rest], [[], []]);
  assert.deepEqual(B.gone([{ ...luvas, met: true }], cells, at).sure.map((x) => x.name), ["luvas"]);
  assert.deepEqual(B.gone([luvas], B.read(panel({})), at).sure.length, 1); // inventário vazio
  assert.deepEqual(B.gone([luvas], B.read(panel({ 4: "luvas" })), at).here, [luvas]);
});
test("sem conhecer o desenho, só sai o que não cabe, do mais antigo para o mais novo", () => {
  const list = [it("novo", 9), it("velho", 1), it("meio", 5), it("luvas", 7, looks[1])], cells = B.read(panel({ 0: "luvas", 1: "peito" })), r = B.gone(list, cells, at);
  assert.deepEqual([r.sure, r.rest.map((x) => x.name)], [[], ["velho", "meio"]]);
  assert.deepEqual(B.gone(list, B.read(panel({ 0: "luvas", 1: "peito", 2: "botas", 3: "calcas" })), at).rest, []); // cabe tudo: não diz nada
});
test("duas peças iguais e só uma no jogo: sai a que foi vista há mais tempo", () => {
  const r = B.gone([it("a", 1, looks[1]), it("b", 2, looks[1])], B.read(panel({ 3: "luvas" })), at); assert.deepEqual(r.sure.map((x) => x.name), ["a"]);
});
test("a primeira coluna do inventário também é inventário", () => {
  for (let c = 0; c < 11; c++) assert.equal(P.of(B.RIGHT + (c + 0.5) * B.W, B.TOP + 40, "amulet"), "bag");
});
