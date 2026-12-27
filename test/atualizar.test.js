"use strict";
const test = require("node:test"), assert = require("node:assert"), D4 = require("../web/importar.js"), R = require("../web/atualizar.js");
const A = (t, o = {}) => ({ t, en: "", k: "e", ga: false, ok: false, ...o }), W = (name, ...affixes) => ({ name, rarity: "legendary", affixes, sockets: [] });
const make = (...variants) => D4.normalize({ name: "Nevasca", cls: 0, source: "Maxroll", url: "https://maxroll.gg/d4/build-guides/x", variants });
const START = () => ({ name: "Starter", gear: { helm: W("Aspecto: Um", A("+# da vida máxima"), A("+#% de armadura")), boots: W("Aspecto: Dois", A("+#% de velocidade de movimento")) }, skills: [{ n: "Nevasca", r: 3, mods: ["A"] }], paragon: [{ name: "Final", boards: [{ id: "P0", n: "Início", g: "Glifo A", nodes: [1, 2, 3] }] }] });
const old = () => { const b = make(START(), { ...START(), name: "Endgame" }); b.notes = "minhas notas"; b.name = "Minha Nevasca"; b.active = 1; b.variants[1].gear.helm.own = true; b.variants[1].gear.helm.affixes[0].ok = true; return b; };

test("sem mudança no guia: nada muda", () => { const o = old(), r = R.merge(o, make(START(), { ...START(), name: "Endgame" })); assert.equal(r.changed, false); assert.deepEqual(r.news, []); });
test("a ordem em que os campos foram gravados não é mudança", () => {
  const o = old(); delete o.got; o.got = 5; o.variants[0] = Object.fromEntries(Object.entries(o.variants[0]).reverse());
  const r = R.merge(o, { ...make(START(), { ...START(), name: "Endgame" }), got: 9 }); assert.deepEqual([r.changed, r.news, r.b.got], [false, [], 9]);
});
test("junta a versão nova e guarda o que é da pessoa", () => {
  const o = old(), was = JSON.stringify(o), end = START(); end.name = "Endgame";
  end.gear.helm.affixes = [A("+# da vida máxima"), A("+# de Inteligência")]; end.gear.boots = W("Aspecto: Três", A("+#% de velocidade de movimento")); end.gear.gloves = W("Luvas do Iluminador");
  end.skills = [{ n: "Nevasca", r: 5, mods: ["B"] }, { n: "Raio", r: 1, mods: [] }]; end.paragon[0].boards[0].nodes = [1, 2, 9, 10]; end.paragon[0].boards[0].g = "Glifo B";
  const r = R.merge(o, make(START(), end, { ...START(), name: "Fosso" })), v = r.b.variants[1];
  assert.equal(JSON.stringify(o), was); // a antiga fica inteira, para desfazer
  assert.deepEqual([r.b.id, r.b.name, r.b.notes, r.b.active, v.id], [o.id, "Minha Nevasca", "minhas notas", 1, o.variants[1].id]);
  assert.deepEqual([v.gear.helm.own, v.gear.helm.affixes.map((a) => a.ok)], [true, [true, false]]); assert.equal(v.gear.boots.own, false);
  assert.deepEqual(r.news, [{ name: "Endgame", l: ["Elmo: Um, entra +# de Inteligência; sai +#% de armadura", "Luvas: entra Luvas do Iluminador", "Botas: Três no lugar de Dois", "Habilidades que entram: Raio 1", "Nevasca: de 3 para 5 pontos; entra B; sai A", "Tabuleiro Início: glifo Glifo B no lugar de Glifo A, 2 pontos a mais, 1 ponto a menos"] }, { name: "Fosso", l: ["Etapa nova no guia"] }]);
});
test("etapa criada ou renomeada pela pessoa não some", () => {
  const o = old(); o.variants[0].name = "Começo do meu jeito"; o.variants.push({ ...structuredClone(o.variants[1]), id: "copia1234", name: "Endgame (cópia)" });
  const r = R.merge(o, make(START(), { ...START(), name: "Endgame" }));
  assert.deepEqual(r.b.variants.map((v) => [v.id, v.name]), [[o.variants[0].id, "Começo do meu jeito"], [o.variants[1].id, "Endgame"], ["copia1234", "Endgame (cópia)"]]);
  assert.equal(r.changed, false);
});
test("peça que a pessoa mudou à mão fica como está", () => {
  const o = old(), end = { ...START(), name: "Endgame" }; Object.assign(o.variants[1].gear.helm, { name: "Meu elmo", hand: true });
  const r = R.merge(D4.normalize(o) && o, make(START(), end)); assert.equal(r.b.variants[1].gear.helm.name, "Meu elmo"); assert.match(r.news[0].l[0], /à mão, fica a sua/);
  assert.equal(D4.normalize(o).variants[1].gear.helm.hand, true);
});
test("só números diferentes: avisa sem inventar mudança", () => {
  const n = (x) => { const s = START(); s.gear.helm.affixes[0].t = `+${x} da vida máxima`; return make(s); }, r = R.merge(n(20), n(30));
  assert.equal(r.changed, true); assert.deepEqual(r.news, [{ name: "", l: ["Pequenos ajustes de números e posições"] }]); assert.equal(r.b.variants[0].gear.helm.affixes[0].t, "+30 da vida máxima");
});
