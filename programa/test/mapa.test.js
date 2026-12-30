const test = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const MAP = require("../web/mapa.js"), { keyOf } = require("../web/personagem.js");
const cat = JSON.parse(fs.readFileSync(path.join(__dirname, "../web/catalog.json"), "utf8"));

test("catálogo: árvores e tabuleiros completos", () => {
  assert.equal(cat.trees.length, 8);
  cat.trees.forEach((t, c) => {
    for (const l of t.l) assert.ok(t.n[l[0]] && t.n[l[1]]);
    assert.equal(new Set(t.n.filter((n) => n.k === "s").map((n) => n.s)).size, cat.skills.filter((s) => s.c === c).length);
    for (const n of t.n) if (n.s !== undefined) assert.equal(cat.skills[n.s].c, c);
  });
  for (const b of cat.boards) assert.equal(b.d.length, [...b.l[0]].filter((k) => k !== ".").length);
  for (const n of cat.nodes) for (const l of n.d || []) assert.doesNotMatch(l, /[{}|]|undefined/);
});
test("encaixa os tabuleiros pelas portas quando o site não diz o lugar", () => {
  const b = (rot, ...nodes) => ({ rot, nodes }); // 10 cima, 230 direita, 430 baixo, 210 esquerda
  const l = [b(0, 10), b(0, 430, 230), b(1, 430)]; // girado 90°, a porta de baixo vira a da esquerda
  assert.deepEqual(MAP.place(l), [{ x: 0, y: 0, sure: true }, { x: 0, y: -1, sure: true }, { x: 1, y: -1, sure: true }]);
  assert.deepEqual(MAP.place([b(0, 10), b(0, 5)])[1], { x: 1, y: 0, sure: false });
  assert.deepEqual(MAP.place([{ ...b(0), x: 0, y: 0 }, { ...b(0), x: -1, y: 2 }])[1], { x: -1, y: 2, sure: true });
});
test("acende na árvore só o que a build usa", () => {
  const T = cat.trees[2], k = T.n.findIndex((n) => n.k === "m"), n = T.n[k], s = cat.skills[n.s];
  const r = MAP.light(T, [{ n: s.p, en: "", r: 5, mods: [n.p] }, { n: "Não existe", en: "", r: 1, mods: [] }], cat, keyOf);
  assert.equal(r.on.size, 2); assert.ok(r.on.has(k)); assert.deepEqual(r.lost.map((x) => x.n), ["Não existe"]);
  assert.ok(r.lit.size >= 4); // habilidade, aprimoramento, passagem e categoria
});
