"use strict";
// Lista da cidade, defesa, maximização e glifos: só as contas, sem tela.
const test = require("node:test"), assert = require("node:assert"), CITY = require("../web/cidade.js"), D = require("../web/defesa.js"), Q = require("../web/maximizar.js"), G = require("../web/glifos.js"), K = require("../web/saber.js"), CHAR = require("../web/personagem.js"), AGORA = require("../web/agora.js"), cat = require("../web/catalog.json");
const gem = (p, k, grade) => ({ p, k, grade }), R = (g) => gem("Rubi " + g, "Ruby", g), S = (g) => gem("Safira " + g, "Sapphire", g);

test("cidade: o que falta em cada engaste, e como a peça fica depois", () => {
  const rows = [{ hole: true, want: R(4) }, { has: S(2), want: R(4) }, { has: R(2), want: R(4), ok: true }, { has: R(4), want: R(4), ok: true }, { hole: true }, { has: S(1) }, { want: S(4), more: true }];
  const n = CITY.sockets(rows, true); assert.deepEqual([n.put.length, n.swap.length, n.raise.length, n.open.length], [1, 1, 1, 1]);
  assert.deepEqual(CITY.plugged(rows, true), ["Rubi 4", "Rubi 4", "Rubi 4", "Rubi 4", null, "Safira 1", "Safira 4"]);
  assert.equal(CITY.sockets(rows, false).open.length, 0, "peça que vai sair não ganha engaste novo"); assert.equal(CITY.plugged(rows, false).length, 6);
  assert.equal(CITY.sockets([{ want: R(4), more: false }], true), null, "engaste que não foi lido não vira tarefa");
  assert.equal(CITY.sockets([{ has: R(4), want: R(2), ok: true }], true), null, "gema melhor que a pedida fica");
});
test("cidade: uma viagem, na ordem, e o que já foi dito como feito some por um tempo", () => {
  const tasks = [{ kind: "obol", key: "obol" }, { kind: "imprint" }, { kind: "temper" }, { kind: "swap" }, { kind: "salvage" }, { kind: "plug", need: { put: [R(4), R(4)], swap: [[S(1), S(4)]], raise: [], open: [] } }];
  const g = CITY.trip(tasks, {}, 1e9); assert.deepEqual(g.map((x) => x.id), ["bag", "smith", "occult", "jewel", "curio"]); assert.equal(g[1].tasks.length, 2); assert.equal(CITY.count(g), 5, "equipar não é coisa da cidade");
  assert.deepEqual(CITY.shopping(tasks), [["Rubi 4", 2], ["Safira 4", 1]]);
  assert.ok(!CITY.trip(tasks, { obol: 1e9 - 1000 }, 1e9).some((x) => x.id === "curio")); assert.ok(CITY.trip(tasks, { obol: 1e9 - 9e7 }, 1e9).some((x) => x.id === "curio"));
  assert.deepEqual(CITY.trip([], {}, 0), []);
});
test("agora: a viagem à cidade junta os cartões de cada artesão", () => {
  const away = { on: false, start: 9e6, end: 9.9e6 }, c = { now: 0, target: true, ev: { hell: away, boss: away, legion: away }, steps: [{ kind: "swap" }, { kind: "imprint" }, { kind: "temper" }] };
  assert.deepEqual(AGORA.list(c).map((x) => x.kind), ["step", "step"]); assert.deepEqual(AGORA.list({ ...c, town: { n: 4 } }).map((x) => x.kind + (x.step?.kind || "")), ["stepswap", "town"]);
});
test("defesa: só conta a linha que vale sempre", () => {
  const l = (t) => { const x = D.line(t); return x && [x.k, x.n, x.pct]; };
  assert.deepEqual(l("58 de Armadura"), ["armor", 58, false]); assert.deepEqual(l("+1.234 de vida máxima"), ["life", 1234, false]); assert.deepEqual(l("+7,5% de resistência a todos os elementos"), ["all", 7.5, true]);
  assert.deepEqual(l("+45 de resistência a dano ígneo"), ["fire", 45, false]); assert.deepEqual(l("+426 Shadow Resistance [416 - 523]"), ["shadow", 426, false]); assert.deepEqual(l("+12% de armadura total"), ["armor", 12, true]);
  for (const t of ["+20% de dano ígneo", "8% de vida máxima para evocações", "+3 para Armadura Gélida", "Ao se ferir, você também recebe de sua poção 5% de vida máxima como barreira", "+5% de armadura total na forma de urso", "Lançar Onda de Sangue fortifica em +5% de vida máxima."]) assert.equal(D.line(t), null, t);
  // Todo afixo do catálogo que fala de resistência sem condição é entendido
  for (const a of cat.affixes) if (/^\+#%? de resistência a/.test(a.p) && !/físico/.test(a.p)) assert.ok(D.line(a.p.replace("#", "10")), a.p);
});
const piece = (o) => ({ armor: 0, life: 0, all: 0, fire: 0, cold: 0, light: 0, poison: 0, shadow: 0, pct: {}, ...o });
test("defesa: soma as peças e aponta a resistência que fica atrás", () => {
  const p = D.piece({ base: "100 de Armadura", affixes: [{ t: "+50 de vida máxima" }, { t: "+30 de resistência a dano gélido" }] }, ["+60 de resistência a dano ígneo"]); assert.deepEqual([p.armor, p.life, p.cold, p.fire], [100, 50, 30, 60]);
  const even = D.resists(D.total([piece({ all: 100, fire: 10 })])); assert.deepEqual(even.weak, [], "10 a menos em 110 não é fraqueza");
  const r = D.resists(D.total([piece({ all: 20, fire: 100, cold: 100, light: 90, poison: 95 })])); assert.deepEqual(r.weak, ["shadow"]); assert.equal(r.list.at(-1).n, 20);
  assert.deepEqual(D.resists(D.total([piece({})])).weak, []); assert.deepEqual(D.resists(D.total([piece({ fire: 10 })])).weak, ["cold", "light", "poison", "shadow"]);
  const g = D.resists(D.total([piece({ fire: 900 })]), { fire: 100, cold: 400, light: 390, poison: 410, shadow: 405 }); assert.ok(g.game); assert.deepEqual(g.weak, ["fire"], "o número do jogo vale mais que a soma");
});
test("defesa: print da tela de atributos, pelo nome de cada linha", () => {
  assert.deepEqual(D.sheet(["Vida Máxima 1.234", "Armadura .... 456", "Resistência a Fogo 120", "Resistência a Dano Gélido: 80", "Dano de Fogo 12%", "Vida por Segundo 5"]), { life: 1234, armor: 456, fire: 120, cold: 80 });
  assert.deepEqual(D.sheet(["Maximum Life 900", "Armor 300", "Poison Resistance 45"]), { life: 900, armor: 300, poison: 45 });
  // Nome à esquerda e número à direita, em duas colunas de atributos na mesma tela
  const at = (text, x0, y0, w = 200) => ({ text, x0, x1: x0 + w, y0, y1: y0 + 20 });
  assert.deepEqual(D.pair([at("Armadura", 0, 0), at("9.870", 400, 2, 60), at("Força", 600, 1), at("120", 900, 1, 30), at("Defesa", 0, 40), at("Vida Máxima", 0, 80), at("Ofensivo", 600, 82), at("48.210", 400, 81, 60), at("Vida por Segundo 5", 0, 120)]), ["Armadura 9.870", "Força 120", "Defesa", "Vida Máxima 48.210", "Ofensivo", "Vida por Segundo 5"]);
  assert.equal(D.sheet(["Armadura 456", "Força 120", "CAJADO DO TROVÃO"]), null, "pouca coisa não é a tela de atributos"); assert.equal(D.sheet(["58 de Armadura", "+45 de resistência a dano ígneo", "+80 de vida máxima"]), null, "descrição de item não é a tela de atributos");
});
test("maximização: a peça pronta e que fica vem antes", () => {
  const p = (slot, o) => ({ slot, hits: 5, all: 5, power: true, done: true, temper: false, stays: true, later: null, q: 0, qmax: 0, ga: 0, ...o });
  const r = Q.rank([p("helm"), p("weapon1"), p("boots", { ga: 2 }), p("gloves", { stays: false, done: false, hits: 1 }), p("pants", { done: false, hits: 4 }), p("ring1", { temper: true, done: false }), p("amulet", { power: false, done: false }), p("chest", { later: false }), p("ring2", { q: 25 })]);
  assert.deepEqual(r.go.map((x) => x.slot), ["weapon1", "boots", "helm"]); assert.deepEqual(r.wait.map((x) => [x.slot, x.why]), [["pants", "lack"], ["ring1", "temper"], ["amulet", "power"], ["chest", "stage"], ["gloves", "swap"]]); assert.deepEqual(r.full.map((x) => x.slot), ["ring2"]);
  assert.equal(Q.rank([p("helm", { q: 12, qmax: 12 })]).full.length, 1, "o máximo lido na peça vale mais que o padrão");
});
test("maximização: a qualidade escrita na descrição da peça", () => {
  const ix = CHAR.prepare(cat), it = (q) => CHAR.parseItem(["ELMO DE FERRO", "Elmo Lendário Ancestral", "Poder do item: 800", "310 de Armadura", ...q, "+80 de vida máxima [70 - 90]", "+60 de Inteligência [50 - 70]"], ix);
  assert.deepEqual([it(["12/25 Obra-prima"]).q, it(["12/25 Obra-prima"]).qmax], [12, 25]); assert.equal(it(["◆ 25/25 Masterwork"]).q, 25); assert.equal(it([]).q, undefined); assert.equal(it(["12/25 Obra-prima"]).affixes.length, it([]).affixes.length);
  assert.equal(CHAR.carry(it(["12/25 Obra-prima"]), it([])).q, 12, "leitura sem a linha não apaga a qualidade");
});
test("glifos: todos ao 15, depois ao 46, e na frente o que pega mais pontos", () => {
  const sock = 10 * 21 + 10, near = sock + 4, far = sock + 5 * 21, g = (name, o) => ({ name, level: 1, goal: 150, open: true, pts: [], sock, ...o });
  const r = G.rank([g("A", {}), g("B", { pts: [near, sock] }), g("C", { level: 20, pts: [far] }), g("D", { level: 150 }), g("E", { open: false }), g("F", { level: 60 }), g("H", { level: 12, goal: 14 })]);
  assert.deepEqual(r.order.map((x) => [x.name, x.next, x.gain]), [["B", 15, 1], ["A", 15, 0], ["C", 46, 1], ["H", 14, 0], ["F", 150, 0]]); assert.equal(r.rows[3].next, 0);
  assert.deepEqual([1, 14, 15, 45, 46, 100].map(G.reach), [3, 3, 4, 4, 5, 5]);
});
test("glifos: nível lido só com o nome e o número juntos", () => {
  const r = (l) => G.read(l, cat.glyphs).map((x) => [x.glyph.p, x.level]);
  assert.deepEqual(r(["ELEMENTALISTA", "Glifo Raro", "Nível 12/100", "Tamanho do Raio: 3"]), [["Elementalista", 12]]); assert.deepEqual(r(["Elementalist", "Rare Glyph", "Level 46"]), [["Elementalista", 46]]);
  assert.deepEqual(r(["Elementalista", "Encantador", "Nível 7"]), [["Encantador", 7]]); assert.deepEqual(r(["Nível 12", "Elementalista"]), []); assert.deepEqual(r(["Elementalista", "Nível 900"]), []);
});
test("conversa: cidade, glifo e maximização", () => {
  for (const [q, w] of [["o que eu faço na cidade?", "town"], ["o que falta no ferreiro", "town"], ["qual glifo eu subo primeiro?", "glyph"], ["qual o nível dos meus glifos", "glyph"], ["qual peça maximizo primeiro?", "quality"], ["onde gasto a obducita", "quality"], ["como faço têmpera no ferreiro", ""], ["como subo o glifo", ""], ["quais glifos eu uso?", ""], ["o que é maximização", ""], ["o que eu faço agora?", ""]]) assert.equal(K.intent(q), w, q);
});
