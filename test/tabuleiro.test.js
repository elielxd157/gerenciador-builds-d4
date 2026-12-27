const test = require("node:test"), assert = require("node:assert");
const B = require("../web/tabuleiro.js"), CHAR = require("../web/personagem.js"), cat = require("../web/catalog.json");
const list = (c) => cat.boards.flatMap((b) => b.i.map((key, i) => ({ key, lay: b.l[i] }))).filter((x) => x.key.split("_")[1] === c);

// Desenha tabuleiros como o jogo: pontos sobre fundo escuro, comprados mais claros
function scene(boards, { W = 1920, H = 1080, cell = 34, noise = 6 } = {}) {
  const d = new Uint8ClampedArray(W * H * 4); let s = 7; const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647) * noise;
  for (let i = 0; i < d.length; i += 4) { d[i] = d[i + 1] = d[i + 2] = 9 + rnd(); d[i + 3] = 255; }
  for (const { lay, rot, x0, y0, on } of boards) [...lay].forEach((k, i) => {
    if (k === ".") return;
    const [x, y] = B.turn(i, rot), X = x0 + x * cell, Y = y0 + y * cell, r = cell * 0.31, v = on.has(i) ? 135 : 58;
    for (let b = -Math.ceil(r); b <= r; b++) for (let a = -Math.ceil(r); a <= r; a++) {
      const px = Math.round(X + a), py = Math.round(Y + b); if (a * a + b * b > r * r || px < 0 || py < 0 || px >= W || py >= H) continue;
      const o = (py * W + px) * 4; d[o] = v + rnd() + (on.has(i) ? 30 : 0); d[o + 1] = d[o + 2] = v + rnd();
    }
  });
  return { data: d, width: W, height: H };
}
// Pontos comprados a partir de uma porta, sempre encostados
function buy(lay, n) {
  const on = new Set([[...lay].findIndex((k) => k === "g")]);
  for (const i of on) { for (const j of [i + 1, i - 1, i + 21, i - 21]) if (on.size < n && lay[j] && lay[j] !== "." && Math.abs((j % 21) - (i % 21)) < 2) on.add(j); }
  return on;
}

test("reconhece todos os tabuleiros de duas classes, em qualquer giro, com os pontos certos", () => {
  for (const c of ["Barb", "Necro"]) for (const [n, b] of list(c).entries()) {
    const on = buy(b.lay, 8 + n * 5), rot = n % 4;
    const got = B.read(scene([{ ...b, rot, x0: 760, y0: 220, on }]), list(c));
    assert.deepEqual(got.map((g) => [g.key, g.rot, g.sure]), [[b.key, rot, true]]);
    const wrong = got[0].on.filter((i) => !on.has(i)).length + got[0].off.filter((i) => on.has(i)).length;
    assert.equal(wrong, 0, b.key); assert.ok(got[0].on.length + got[0].off.length > 0.9 * [...b.lay].filter((k) => k !== ".").length, b.key);
  }
});
test("tabuleiro sem nenhum ponto ou todo comprado não é adivinhado", () => {
  const [, b] = list("Barb");
  assert.deepEqual(B.read(scene([{ ...b, rot: 0, x0: 760, y0: 220, on: new Set() }]), list("Barb")), []);
});
test("dois tabuleiros lado a lado e outro tamanho de casa", () => {
  const [a, b] = list("Sorc"), p = 30, on = buy(a.lay, 20), on2 = buy(b.lay, 12);
  const got = B.read(scene([{ ...a, rot: 0, x0: 520, y0: 210, on }, { ...b, rot: 1, x0: 520 + 21 * p, y0: 210, on: on2 }], { cell: p }), list("Sorc"));
  assert.deepEqual(got.map((g) => g.key).sort(), [a.key, b.key]);
  for (const g of got) { const t = g.key === a.key ? on : on2; assert.ok(g.on.every((i) => t.has(i)) && g.off.every((i) => !t.has(i))); }
});
test("tela sem tabuleiro", () => assert.deepEqual(B.read(scene([]), list("Barb")), []));
test("junta só o que apareceu", () => assert.deepEqual(CHAR.mergeBoard([5, 9, 30], { on: [2, 5], off: [9] }), [2, 5, 30]));
test("grau da habilidade em português e inglês", () => {
  const sk = cat.skills.filter((s) => s.c === 4), r = (...l) => { const x = CHAR.parseSkill(l, sk); return x && [x.s.e, x.r]; };
  assert.deepEqual(r("Lança de Ossos", "Habilidade principal", "Grau 5/15", "Próximo grau:"), ["Bone Spear", 5]);
  assert.deepEqual(r("BONE SPEAR", "Core", "Rank: 12/l5"), ["Bone Spear", 12]);
  assert.deepEqual(r("Lanca de 0ssos", "Grau 0/15"), ["Bone Spear", 0]);
  assert.equal(r("Lança de Ossos", "Grau 5/75"), null);
  assert.equal(r("Portão do Matadouro", "Grau 5/15"), null);
  assert.equal(r("Grau 5/15"), null);
});
test("graus que vêm de itens não contam como pontos da pessoa", () => {
  const sk = cat.skills.filter((s) => s.c === 0), r = (l, blue) => { const x = CHAR.parseSkill(Object.assign(l, { blue }), sk); return x && [x.s.e, x.r, x.items]; };
  assert.deepEqual(r(["Nevasca", "GRAU: 15/15", "(Contribuição de itens: 2)"], true), ["Blizzard", 13, 2]);
  assert.deepEqual(r(["Blizzard", "Rank 17/15", "(Item Contribution:2)"], true), ["Blizzard", 15, 2]);
  assert.deepEqual(r(["Nevasca", "GRAU: 2/15", "(Contribuicao de ltens: 2)"], false), ["Blizzard", 0, 2]);
  assert.deepEqual(r(["Nevasca", "GRAU: 13/15", "Maestria | Geleira | Principal"], false), ["Blizzard", 13, 0]);
  assert.equal(r(["Nevasca", "GRAU: 15/15", "(Contribuição de itens: Z)"], true), null, "número dos itens não lido");
  assert.equal(r(["Nevasca", "GRAU: 15/15", "Maestria | Geleira"], true), null, "azul sem a linha dos itens");
  assert.equal(r(["Nevasca", "GRAU: 1/15", "(Contribuição de itens: 2)"], true), null, "mais de itens do que o total");
});
test("histórico explica a correção de uma leitura antiga", () => {
  const f = { slot: String, board: String, skill: String }, o = { gear: {}, skills: [], ranks: { Blizzard: 15 } };
  assert.deepEqual(CHAR.diff(CHAR.snap(o), CHAR.snap({ ...o, ranks: { Blizzard: 13 }, bonus: { Blizzard: 2 } }), f).map((x) => x.t), ["Habilidade Blizzard: corrigida para 13 pontos seus, porque 2 vinham de itens"]);
  assert.deepEqual(CHAR.diff(CHAR.snap({ ...o, bonus: { Blizzard: 0 } }), CHAR.snap({ ...o, ranks: { Blizzard: 13 }, bonus: { Blizzard: 2 } }), f).map((x) => x.t), ["Habilidade Blizzard: 15 para 13 pontos"]);
  assert.deepEqual(CHAR.diff(CHAR.snap({ ...o, bonus: { Blizzard: 0 } }), CHAR.snap({ ...o, bonus: { Blizzard: 3 } }), f), []);
});
