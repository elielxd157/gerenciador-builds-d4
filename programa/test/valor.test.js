"use strict";
const test = require("node:test"), assert = require("node:assert"), W = require("../web/valor.js");
const af = (en, ga) => ({ t: en, en, k: "e", ga: !!ga }), ring = (l, ask, o = {}) => ({ name: "Aspecto: X", orig: "Anel", rarity: "legendary", cat: "ring", power: 900, affixes: l, sockets: [], ...(ask !== undefined && { offer: { ask } }), ...o });
const L = (a, b, c, ga) => [af(`+${a}% Critical Strike Chance`, ga), af(`+${b} Maximum Life`), af(`${c}% Cooldown Reduction`)], DAY = 864e5, now = 100 * DAY;
test("só entra anúncio com preço e lido por inteiro, e uma vez só", () => {
  const l = []; assert.ok(W.add(l, ring(L(5, 900, 7), 1e7), now)); assert.ok(!W.add(l, ring(L(5, 900, 7), 1e7), now + 1000)); assert.equal(l.length, 1);
  assert.ok(W.add(l, ring(L(5, 900, 7), 8e6), now + 2000)); assert.equal(l.length, 1); assert.equal(l[0].v, 8e6);
  assert.ok(!W.add(l, ring(L(6, 901, 7), 0), now)); assert.ok(!W.add(l, ring(L(6, 901, 7), 5e6, { offer: { ask: 5e6, lost: 1 } }), now)); assert.ok(l.every(W.okRow)); assert.ok(!W.okRow({ s: "a", v: -1 }));
});
test("faixa de preço dos parecidos, sem as pontas", () => {
  const l = []; [20, 25, 30, 40, 5000].forEach((v, i) => W.add(l, ring(L(5 + i / 10, 900 + i, 7), v * 1e6), now)); const r = W.find(l, ring(L(5.5, 950, 8)), now);
  assert.deepEqual(r, { n: 5, ok: true, lo: 25e6, hi: 40e6, mid: 30e6 });
});
test("parecido é parecido: afixo maior, poder, tipo e afixos contam", () => {
  const l = []; for (let i = 0; i < 3; i++) W.add(l, ring(L(5 + i, 900, 7), (i + 1) * 1e6), now); const ok = (it) => W.find(l, it, now).ok;
  assert.ok(ok(ring(L(9, 1, 1)))); assert.ok(!ok(ring(L(9, 1, 1, true)))); assert.ok(!ok(ring(L(9, 1, 1), undefined, { power: 750 }))); assert.ok(!ok(ring(L(9, 1, 1), undefined, { cat: "amulet" }))); assert.ok(!ok(ring(L(9, 1, 1), undefined, { rarity: "rare" })));
  assert.ok(ok(ring([...L(9, 1, 1).slice(0, 2), af("+9 Strength")]))); assert.ok(!ok(ring([L(9, 1, 1)[0], af("+9 Strength"), af("+2% Dodge Chance")]))); assert.ok(!W.find(l, ring(L(9, 1, 1)), now + 30 * DAY).ok);
  assert.equal(W.find(l.slice(0, 2), ring(L(9, 1, 1)), now).n, 2);
});
test("único compara só com o mesmo único", () => {
  const u = (en, v, n) => ring([af(`+${n}% Damage`)], v, { rarity: "unique", en, name: en, cat: "helm" }), l = []; [1, 2, 3].forEach((n) => { W.add(l, u("Harlequin Crest", n * 1e6, n), now); W.add(l, u("Other Helm", n * 1e9, n), now); });
  assert.deepEqual(W.find(l, u("Harlequin Crest", undefined, 9), now), { n: 3, ok: true, lo: 1e6, hi: 3e6, mid: 2e6 });
});
test("guarda os mais novos e esquece os antigos", () => { const l = Array.from({ length: W.MOST + 20 }, (_, i) => ({ s: "x" + i, c: "ring", a: [], v: 1, t: now + i })); assert.equal(W.trim(l, now + 5000).length, W.MOST); assert.equal(W.trim(l, now + 40 * DAY).length, 0); });
