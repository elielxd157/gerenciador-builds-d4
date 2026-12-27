const test = require("node:test"), assert = require("node:assert"), P = require("../web/lugar.js"), C = require("../web/personagem.js");
const mk = (name, cat, ...af) => ({ name, orig: name, cat, type: "", power: 100, rarity: "rare", affixes: af.map((t) => ({ t })) });
const view = (boxes) => { // painel escuro com molduras brancas de 2 pontos
  const W = 620, H = 1080, d = new Uint8ClampedArray(W * H * 4).fill(20), dot = (x, y) => { const o = (y * W + x) * 4; d[o] = d[o + 1] = d[o + 2] = 250; };
  for (const [x, y, w, h, open] of boxes) for (let k = 0; k < 2; k++) { for (let i = x; i <= x + w; i++) { dot(i, y + k); if (!open) dot(i, y + h - k); } for (let j = y; j <= y + h; j++) { dot(x + k, j); dot(x + w - k, j); } }
  return { width: W, height: H, data: d };
};
test("moldura: acha o quadrado e ignora o que não fecha", () => {
  const f = P.frame(view([[171, 170, 62, 93]])); assert.equal(P.of(620 - f.x - f.w / 2, f.y + f.h / 2, "amulet"), "chest");
  assert.equal(P.frame(view([[171, 170, 62, 93, true]])), null);
  const v = view([[171, 170, 72, 112]]); for (let y = 172; y < 200; y++) for (let x = 230; x < 250; x++) { const o = (y * 620 + x) * 4; v.data[o] = v.data[o + 1] = v.data[o + 2] = 30; } // ícone por cima do canto
  assert.ok(Math.abs(P.frame(v).h - 112) < 3, "com um ícone tapando o canto"); assert.equal(P.frame(view([])), null); assert.equal(P.frame(view([[100, 200, 300, 93]])), null);
});
test("cada espaço do corpo e o inventário", () => {
  for (const [r, y, s] of [[418, 122, "helm"], [418, 311, "gloves"], [53, 223, "amulet"], [53, 317, "ring1"], [53, 411, "ring2"], [59, 603, "offhand"], [562, 762, "bag"], [66, 920, "bag"], [250, 300, ""], [900, 800, ""], [700, 300, ""]]) assert.equal(P.of(r, y, "amulet"), s, `${r},${y}`);
  assert.equal(P.of(345, 222, "charm"), "charm1"); assert.equal(P.of(562, 762, "charm"), "bag");
});
const A = () => mk("ANEL A", "ring", "+1 a", "+2 b"), B = () => mk("ANEL B", "ring", "+3 c", "+4 d"), N = () => mk("ANEL NOVO", "ring", "+5 e", "+6 f");
test("anel: o jogo mostra em qual dos dois lugares ele está", () => {
  const me = { cls: 0, gear: { ring1: A(), ring2: B() }, bag: [], inbox: [] };
  assert.equal(C.seen(me, N(), true).kind, "ask"); assert.deepEqual(C.seen(me, N(), true, "ring2"), { kind: "equip", slot: "ring2" });
  assert.equal(C.seen(me, B(), true, "ring2").kind, "same"); assert.deepEqual(C.seen(me, A(), true, "ring2"), { kind: "move", from: "ring1", slot: "ring2" });
  const barb = { cls: 2, gear: { weapon1: mk("MACHADO", "weapon", "+1 a", "+2 b"), weapon2: mk("ESPADA", "weapon", "+3 a", "+2 b"), weapon3: mk("MAÇA", "weapon", "+4 a", "+2 b"), weapon4: mk("CLAVA", "weapon", "+5 a", "+2 b") }, bag: [], inbox: [] };
  assert.equal(C.seen(barb, mk("FOICE", "weapon", "+7 a", "+8 b"), true, "weapon1").kind, "ask");
  assert.deepEqual(C.seen(me, N(), true, "helm").kind, "ask", "lugar que não serve para a peça é ignorado");
});
test("apontado no inventário: guarda, tira do corpo e não repete", () => {
  const me = { cls: 0, gear: { ring1: A() }, bag: [B()], inbox: [N()] };
  assert.deepEqual(C.seen(me, A(), false, "bag"), { kind: "off", slot: "ring1" }); assert.equal(C.seen(me, B(), false, "bag").kind, "same");
  assert.deepEqual(C.seen(me, N(), false, "bag"), { kind: "bag", i: 0 }); assert.equal(C.seen(me, mk("ELMO", "helm", "+9 x"), false, "bag").i, -1);
  const plain = { cls: 0, gear: { gloves: mk("LUVAS", "gloves") }, bag: [], inbox: [] };
  assert.equal(C.seen(plain, mk("LUVAS", "gloves"), false, "bag").kind, "same", "peça simples igual pode ser outra: não tira do corpo");
  assert.equal(C.seen(me, N(), false).kind, "same"); assert.equal(C.seen(me, mk("ELMO", "helm", "+9 x"), false).kind, "ask", "sem saber o lugar, pergunta");
});
