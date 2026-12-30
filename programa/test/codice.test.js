"use strict";
const test = require("node:test"), assert = require("node:assert"), vm = require("node:vm"), fs = require("node:fs"), path = require("node:path");
const web = (f) => fs.readFileSync(path.join(__dirname, "../web", f), "utf8"), cat = JSON.parse(web("catalog.json"));
// A tela usa funções das outras: aqui elas são trocadas pelo mínimo
function open(builds, want) {
  const c = vm.createContext({ cat, builds, byName: (l, n) => l.find((x) => x.p === n || x.e === n), isCharm: (it) => /^(charm|seal)$/.test(it.cat), target: () => ({ v: want && { gear: want } }) });
  vm.runInContext(web("codice.js") + ";globalThis.api = { cxOf, cxHas, cxPut, cxNew, cxDonor, cxPrinted, cxAdvice };", c); return c.api;
}
const [A, B] = cat.aspects.filter((x) => x.c & 1), leg = (x, more) => ({ name: "Aspecto: " + x.p, orig: "LUVAS", rarity: "legendary", cat: "gloves", affixes: [], ...more });
test("marca e desmarca, e não repete", () => {
  const X = open([]), me = {};
  assert.equal(X.cxHas(me, "Aspecto: " + A.p), false); assert.equal(X.cxPut(me, "Aspecto: " + A.p), true); assert.equal(X.cxPut(me, A), false);
  assert.equal(X.cxHas(me, A), true); assert.equal(X.cxHas(me, B), false); assert.equal(me.codex.length, 1);
  assert.equal(X.cxPut(me, A, false), true); assert.equal(me.codex.length, 0); assert.equal(X.cxPut(me, "ELMO QUALQUER"), false); assert.equal(X.cxHas(me, undefined), false);
});
test("a peça do inventário que traz o aspecto", () => {
  const X = open([]), it = leg(A), me = { bag: [leg(A, { sale: true }), leg(A, { gone: 1 }), it], gear: {} };
  assert.equal(X.cxDonor(me, A), it); assert.equal(X.cxDonor(me, B), null); X.cxPut(me, A); assert.equal(X.cxDonor(me, A), null);
  assert.equal(X.cxNew({}, leg(A, { cat: "charm" })), null); assert.equal(X.cxNew({}, { ...leg(A), rarity: "rare" }), null);
});
test("aspecto que apareceu na mesma peça foi impresso", () => {
  const X = open([]);
  assert.ok(X.cxPrinted({ name: "LUVAS", rarity: "rare" }, leg(A))); assert.ok(X.cxPrinted(leg(B), leg(A)));
  assert.ok(!X.cxPrinted(leg(A), leg(A))); assert.ok(!X.cxPrinted({ name: "LUVAS", rarity: "legendary" }, leg(A)), "antes não li o aspecto: não prova nada"); assert.ok(!X.cxPrinted(undefined, leg(A)));
});
test("não manda vender a peça com o aspecto que a build pede", () => {
  const want = { gloves: { name: "Aspecto: " + A.p } }, X = open([], want), me = { cls: 0, bag: [], gear: {} };
  assert.match(X.cxAdvice(me, leg(A))[1], /sua build pede .*Se ele ainda não está no seu Códice, desmanche/); assert.equal(X.cxAdvice(me, leg(B)), null);
  assert.equal(X.cxAdvice({ ...me, gear: { gloves: leg(A) } }, leg(A)), null, "já está em uso");
  X.cxPut(me, B); assert.match(X.cxAdvice(me, leg(A))[1], /Ele não está no seu Códice\. Desmanche/); X.cxPut(me, A); assert.equal(X.cxAdvice(me, leg(A)), null);
  const Y = open([{ cls: 0, variants: [{ gear: { helm: { name: "Aspecto: " + B.p } } }] }], want); assert.match(Y.cxAdvice({ cls: 0, bag: [], gear: {} }, leg(B))[1], /build de outra etapa/);
});
