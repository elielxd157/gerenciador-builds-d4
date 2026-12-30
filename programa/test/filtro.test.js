"use strict";
const { test } = require("node:test"), assert = require("node:assert");
const F = require("../web/filtro.js"), CHAR = require("../web/personagem.js"), DATA = require("../web/filtro-dados.js"), cat = require("../web/catalog.json");
const ix = CHAR.prepare(cat);
const af = (t, k = "e", ga = false) => ({ t, en: "", k, ga, ok: false });
const HELM = { name: "Aspecto: Aceleradora", en: "", type: "Elmo", rarity: "legendary", desc: "", affixes: [af("8% de redução de recarga"), af("+100 de Força"), af("+900 de vida máxima"), af("+400 de armadura"), af("+5% de dano", "t")] };
const worn = (n, x = {}) => ({ name: "Elmo Velho", en: "", type: "Elmo Lendário", cat: "helm", rarity: "legendary", power: 800, desc: "", affixes: HELM.affixes.slice(0, n), ...x });
const make = (o) => F.make({ cat, ix, ...o }), rule = (r, n) => r.rules.find((x) => x.name === n);

test("código: escreve os zeros que o jogo escreve e volta igual", () => {
  const f = { name: "Força é ç", x: 3, y: 7, rules: [{ name: "a", act: 0, color: "FF0000", on: false, when: [{ t: 0, a: 850, b: 900 }, { t: 6, ids: [1829582, 4294967295], big: [[1829582, 1829582]], a: 2 }] }, { act: 3, color: "00FF00", on: true, when: [{ t: 3, flag: 1 }] }] };
  const c = F.encode(f); assert.deepEqual(F.decode(c), f);
  // 1:{1:"a" 2:0 3:ffff0000 4:{1:0 4:850 5:900} ... 5:0}
  assert.equal(Buffer.from(c, "base64").subarray(2, 22).toString("hex"), "0a016110001d0000ffff2208080020d206288407");
  assert.throws(() => F.decode(c.slice(0, 20)));
});
test("números: um só por afixo, todos com nome no catálogo", () => {
  for (const k of Object.keys(DATA.a)) assert.ok(cat.affixes.some((x) => x.i[0] === k), k);
  assert.equal(new Set(Object.values(DATA.a)).size, Object.keys(DATA.a).length);
  for (const x of cat.icons) assert.ok(DATA.t[x.t], x.t);
  for (const x of cat.uniques) assert.ok(DATA.u[x.i[0]]?.flat().length, x.p);
  // Conferidos dentro do jogo por quem abriu o formato
  const id = (t) => DATA.a[CHAR.affixOf(ix, t).i[0]];
  assert.deepEqual(["10% de chance de acerto crítico", "+50 de Força", "+22 da vida máxima", "8% de redução de recarga", "+400 de armadura"].map(id), [1829582, 1829570, 1829592, 1829560, 1829554]);
});
test("pede um afixo a mais que a peça em uso, sem contar têmpera", () => {
  const n = (g) => rule(make({ gear: g, want: { helm: HELM } }), "Melhora Elmo").when.find((c) => c.t === 6);
  assert.equal(n({}).a, 2); assert.equal(n({ helm: worn(1) }).a, 2); assert.equal(n({ helm: worn(2) }).a, 3); assert.equal(n({ helm: worn(3) }).a, 4);
  assert.deepEqual(n({}).ids, [1829560, 1829570, 1829592, 1829554]);
  assert.equal(n({ helm: worn(2, { affixes: [...HELM.affixes.slice(0, 2), af("+900 de vida máxima", "t")] }) }).a, 3);
});
test("a vida máxima escrita de outro jeito vira a que vem no chão", () => assert.ok(F.wanted(HELM, ix).some((q) => q.id === 1829592)));
test("peça completa: só com afixo maior, ou nada se ela já tem um", () => {
  const a = make({ gear: { helm: worn(4) }, want: { helm: HELM } }); assert.deepEqual(rule(a, "Melhora Elmo").when.at(-1), { t: 4, a: 1, flag: 1 });
  const b = make({ gear: { helm: worn(4, { affixes: HELM.affixes.map((x, i) => ({ ...x, ga: i === 0 })) }) }, want: { helm: HELM } });
  assert.ok(!rule(b, "Melhora Elmo")); assert.equal(b.out[0].why, "done");
});
test("conta o que está guardado, e a mais fraca de duas iguais", () => {
  const w = make({ gear: { helm: worn(1) }, bag: [worn(3, { name: "Outro" })], want: { helm: HELM } }); assert.equal(rule(w, "Melhora Elmo").when[1].a, 4);
  const ring = { ...HELM, type: "Anel" }, r = (n) => worn(n, { cat: "ring", type: "Anel Lendário", name: "Anel " + n });
  const two = make({ gear: { ring1: r(3), ring2: r(1) }, want: { ring1: ring, ring2: ring } }); assert.equal(two.rules.filter((x) => x.name === "Melhora Anel").length, 1); assert.equal(rule(two, "Melhora Anel").when[1].a, 2);
});
test("único que falta entra; o que já tem, só com afixo maior", () => {
  const x = cat.uniques.find((u) => u.e === "Harlequin Crest"), w = { ...HELM, name: x.p, en: x.e, rarity: "mythic" };
  const a = make({ want: { helm: w } }); assert.deepEqual(rule(a, "Único que falta").when[0].ids, DATA.u[x.i[0]][0]);
  const b = make({ gear: { helm: worn(1, { name: x.p, en: x.e, rarity: "mythic" }) }, want: { helm: w } }); assert.ok(!rule(b, "Único que falta")); assert.equal(rule(b, "Seu único, com maior").when[1].t, 4);
  const c = make({ want: { charm1: { ...w, rarity: "unique" } } }); assert.deepEqual(rule(c, "Único que falta").when[0].ids, DATA.u[x.i[0]][1]);
  const none = make({ want: { helm: { ...w, name: "Não Existe", en: "Nope" } } }); assert.equal(none.out[0].why, "unique");
});
test("esconder vem por último, e o que tem valor fica à vista antes", () => {
  for (const [hide, mask] of [["low", 3], ["mid", 7]]) {
    const { rules } = make({ want: { helm: HELM }, hide }), i = rules.findIndex((r) => r.act === F.HIDE);
    assert.equal(i, rules.length - 1); assert.deepEqual(rules[i].when, [{ t: 1, a: mask }]);
    assert.ok(rules.slice(0, i).some((r) => r.when.length === 1 && r.when[0].t === 4 && r.act === F.SHOW)); assert.ok(rules.slice(0, i).some((r) => r.when[0].t === 3));
  }
  assert.ok(make({ want: { helm: HELM } }).rules.every((r) => r.act !== F.HIDE));
});
test("respeita os limites do jogo mesmo com tudo diferente", () => {
  const types = cat.icons.filter((x) => !/^(Charm|HoradricSeal)$/.test(x.t)), want = {};
  types.slice(5, 19).forEach((x, i) => { want["weapon" + (i + 1)] = { ...HELM, type: x.p, affixes: [...HELM.affixes.slice(0, 3), af(i % 2 ? "10% de chance de acerto crítico" : "+400 de armadura")] }; });
  cat.uniques.slice(0, 24).forEach((x, i) => { want["charm" + i] = { ...HELM, name: x.p, en: x.e, rarity: "unique", type: "Amuleto" }; });
  Object.assign(want, { helm: HELM, chest: { ...HELM, type: "Peitoral" }, gloves: { ...HELM, type: "Luvas" }, pants: { ...HELM, type: "Calças" }, boots: { ...HELM, type: "Botas" }, amulet: { ...HELM, type: "Amuleto" }, ring1: { ...HELM, type: "Anel" } });
  for (const short of [false, true]) {
    const { rules } = make({ want, hide: "mid", short, gear: { helm: worn(2) } }); assert.ok(rules.length <= F.MAX.rules);
    for (const r of rules) { assert.ok(Buffer.byteLength(r.name) <= F.MAX.name, r.name); assert.ok(r.when.length && new Set(r.when.map((c) => c.t)).size === r.when.length); for (const c of r.when) { assert.ok((c.ids?.length || 0) <= { 6: 15, 8: 10, 9: 5, 5: 99 }[c.t] || !c.ids); if (c.t === 6) assert.ok(c.a >= 1 && c.a <= 4 && c.a <= c.ids.length); } }
    assert.equal(new Set(rules.map((r) => r.name)).size, rules.length, "nomes repetidos"); assert.equal(rules.at(-1).act, F.HIDE);
  }
});
test("palavras: afixo sem número e condição legível", () => {
  const n = (t) => F.affixName(CHAR.affixOf(ix, t)); assert.equal(n("+50 de Força"), "Força"); assert.equal(n("8% de redução de recarga"), "Redução de recarga");
  assert.deepEqual(F.words({ t: 1, a: 3 }), ["Raridade", "Comum, Mágico", "Item Rarity Match"]);
});
