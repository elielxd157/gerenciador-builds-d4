const test = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const J = require("../web/conjuntos.js"), D4 = require("../web/importar.js"), C = require("../web/personagem.js"), U = require("../web/atualizar.js"), cat = JSON.parse(fs.readFileSync(path.join(__dirname, "../web/catalog.json"), "utf8")), ix = C.prepare(cat);
const TAL = "Caminho Tríplice de Tal Rasha", ONE = "+1 na contagem do conjunto " + TAL;
const e = (t, x) => ({ t, en: "", k: "e", ga: false, ok: false, ...x }), piece = (name, affixes, x) => ({ name, en: "", type: "", rarity: "legendary", desc: "", affixes: affixes.map((a) => (typeof a === "string" ? e(a) : a)), sockets: [], own: false, ...x });
const build = (gear) => D4.normalize({ name: "b", cls: 0, variants: [{ name: "v", gear }] }), gearOf = (b) => b.variants[0].gear;
// O anel horádrico como o leitor devolve: ◆ afixo, ◈ outro ícone, ★ maior, ✹ número laranja
const { e: E, g: G, c: O } = C.MARKS, HOT = C.HOT;
const ring = (x50, count) => ["ANEL TRIMETÁLICO DO", "DIVISOR DE", "TEMPESTADE %", "Anel Lendário Ancestral", "Poder do item: 900", "Qualidade 25 (*: +25)", "Todas as resistências: 216", E + " o +1.599 da vida máxima [1.226 - 1.450]", E + " o +5,0% de chance de acerto crítico [3,5", "- 5,0%",
  O + HOT + " " + x50 + " de multiplicador de dano de", "acerto crítico", E + " e 6,3% de redução de recarga [5,0 -", "8,0]%", G + " * 9,0% de redução de recarga", O + " * " + count, "Caminho Tríplice de Tal Rasha.",
  O + " * Gravado: Suas habilidades de Choque", "não canalizadas causam 39% [x] [30 -", "45]% a mais de dano e têm 15% de", "chance de se ativarem novamente ao", "serem lançadas.", "66) +2.625 de resistência a Fogo", "Nível necessário: 70"];

test("anel horádrico: a linha do conjunto não é afixo nem têmpera", () => {
  for (const [x50, count] of [["x50%", "+1 na contagem do conjunto"], ["4: x50%", "+] na contagem do conjunto"], ["4 x50%", "+1 na contagem do conjunto"]]) {
    const it = C.parseItem(ring(x50, count), ix);
    assert.equal(it.orig, "ANEL TRIMETÁLICO DO DIVISOR DE TEMPESTADE"); assert.deepEqual(it.plus, [ONE]); assert.deepEqual(it.sockets, ["Rubi Grandioso"]);
    assert.deepEqual(it.affixes.map((a) => [a.k, a.t]), [["e", "+1.599 da vida máxima"], ["e", "+5% de chance de acerto crítico"], ["e", "x50% de multiplicador de dano de acerto crítico"], ["e", "6,3% de redução de recarga"], ["t", "9% de redução de recarga"]]);
    assert.equal(it.affixes[2].cap, true); assert.deepEqual(it.affixes[1].r?.slice(0, 2), [3.5, 5]);
  }
});
test("nome do conjunto: aceita letra errada, não adivinha, e nenhum se confunde com outro", () => {
  assert.equal(J.byName("Caminho Triplce de TaI Rasha").p, TAL); assert.equal(J.byName("Tal Rasha's Threefold Way").p, TAL); assert.equal(J.byName("Golpe de Sorte"), null); assert.equal(J.byName("conjunto"), null);
  for (const s of J.SETS) { assert.equal(J.byName(s.p), s); assert.equal(J.byName(s.e), s); for (const m of s.m) assert.equal(J.ofCharm({ name: m }), m === "Phoba do Fulcro de Mefis" ? null : s, m); assert.equal(J.line(J.countLine(s)).s, s); assert.ok(s.b.length && s.b.every(([n, t]) => n > 1 && t.length > 8)); }
  assert.equal(J.line("+1 Set count to Tal Rasha's Threefold Way. You may equip 1 additional Unique Charm.").s.p, TAL);
});
test("amuleto lido do jogo guarda o conjunto, e os bônus dele não viram afixo", () => {
  const it = C.parseItem(["PHOBA DA TRÍPLICE", "Amuleto de Conjunto", "Poder do item: 800", "◆ +40 de vida máxima [30 - 50]", "Caminho Tríplice de Tal Rasha (2/5)", "(2) Conjunto: Uma vez por lançamento, causar dano invoca o poder", "+5% de redução de dano", "Nível necessário: 70"], ix);
  assert.equal(it.cat, "charm"); assert.equal(it.set, TAL); assert.equal(it.affixes.length, 1); assert.equal(J.ofCharm(it).p, TAL);
});
test("conta amuletos e joias, e liga os bônus certos", () => {
  const gear = { charm1: piece("Phoba da Tríplice", []), charm2: piece("X", [], { desc: "Conjunto: " + TAL }), ring1: piece("r", [], { plus: [ONE] }), gloves: piece("g", [], { plus: [TAL + ": +10 de mana"] }) };
  const [c] = J.count(gear); assert.equal(c.n, 3); assert.deepEqual(c.bonus.map((b) => b.on), [true, true, false]); assert.deepEqual(c.next, { need: 5, left: 2 }); assert.equal(c.lines[0].slot, "gloves");
  // O Selo da Mente de Diamante pede um a menos, até o mínimo de 2
  const [d] = J.count({ ...gear, seal: piece("Selo da Mente de Diamante", []) }); assert.deepEqual(d.bonus.map((b) => b.need), [2, 2, 4]); assert.equal(d.next.left, 1);
  assert.equal(J.count({ gloves: gear.gloves })[0].on, false); assert.deepEqual(J.count({}), []); assert.deepEqual(J.count(undefined), []);
});
test("trocar a joia que segura um bônus não é melhora", () => {
  const life = "+1.000 da vida máxima", crit = "+5% de chance de acerto crítico", want = { ring1: piece("Aspecto: x", [life, crit]), charm1: piece("Phoba da Tríplice", [], { rarity: "set" }) };
  const worn = piece("a", [life], { cat: "ring", power: 800, plus: [ONE] }), drop = piece("b", [life, crit], { cat: "ring", power: 800 }), gear = { ring1: worn, charm1: piece("Phoba da Tríplice", [], { cat: "charm" }) };
  const a = C.advise(drop, gear, want); assert.equal(a.kind, "look"); assert.equal(a.why, "off"); assert.equal(a.by.off.need, 2); assert.equal(C.helps(drop, gear, [want]), "look"); assert.ok(!C.plan(gear, [drop], want).some((s) => s.kind === "swap"));
  assert.equal(C.advise(drop, { ...gear, ring1: { ...worn, plus: undefined } }, want).kind, "better");
});
test("horádrico do conjunto da build nunca é pode vender", () => {
  const want = { ring1: piece("Aspecto: x", ["+1.000 da vida máxima"]), ring2: piece("Aspecto: x", ["+1.000 da vida máxima"]), charm1: piece("Phoba da Tríplice", [], { rarity: "set" }) }, worn = () => piece("a", ["+1.000 da vida máxima"], { cat: "ring", power: 800 }), gear = { ring1: worn(), ring2: worn() };
  const it = piece("b", ["+3% de velocidade de ataque"], { cat: "ring", power: 800, plus: [ONE] }), a = C.advise(it, gear, want);
  assert.deepEqual([a.kind, a.why, a.set, a.one, a.sure], ["look", "set", TAL, true, true]); assert.equal(C.helps(it, gear, [want]), "look"); assert.equal(C.advise({ ...it, plus: undefined }, gear, want).kind, "sell");
  assert.equal(C.advise({ ...it, plus: ["+1 na contagem do conjunto Maestria"] }, gear, want).kind, "sell");
});

test("a build mostra só 4 afixos: os maiores primeiro, depois a ordem do guia", () => {
  const list = ["a", "b", "c", "d", "e", "f", "g"].map((x) => e("+1 de " + x)); list[5].ga = true;
  const g = gearOf(build({ gloves: { ...piece("Aspecto: do Duelista", []), affixes: [e("+1 de própria", { k: "i" }), ...list, e("+75% de têmpera", { k: "t" })] } })).gloves;
  assert.deepEqual(g.affixes.map((a) => a.t), ["+1 de própria", "+1 de a", "+1 de b", "+1 de c", "+1 de f", "+75% de têmpera"]); assert.deepEqual(g.spare.map((a) => a.t), ["+1 de d", "+1 de e", "+1 de g"]);
  // Passar de novo pela regra não muda nada, e a build salva antes é acertada uma vez só
  assert.deepEqual(gearOf(build({ gloves: g })).gloves, g); const old = { variants: [{ gear: { boots: piece("x", ["+1 de a", "+1 de b", "+1 de c", "+1 de d", "+1 de e"]) } }] };
  assert.equal(D4.trim4(old), true); assert.equal(old.variants[0].gear.boots.affixes.length, 4); assert.equal(D4.trim4(old), false);
});
test("afixo que o guia também aceita não conta como fora da build", () => {
  const w = { ...piece("Aspecto: x", ["+1.000 da vida máxima", "+5% de chance de acerto crítico", "6% de redução de recarga", "100 de Inteligência"]), spare: [{ t: "+10% de velocidade de ataque", en: "" }] }, want = { ring1: w, ring2: w };
  const it = (l) => piece("a", l, { cat: "ring", power: 800 }), full = it(["+1.000 da vida máxima", "+5% de chance de acerto crítico", "100 de Inteligência"]), near = it(["+1.000 da vida máxima", "+5% de chance de acerto crítico", "+10% de velocidade de ataque"]), c = C.compare(near, w);
  assert.equal(c.hits, 2); assert.equal(c.all, 4); assert.deepEqual(c.also.map((a) => a.t), ["+10% de velocidade de ataque"]);
  const a = C.advise(near, { ring1: full, ring2: structuredClone(full) }, want); assert.deepEqual([a.kind, a.why], ["look", "swap"]);
});
test("Atualizar não vê mudança só porque a regra dos 4 entrou", () => {
  const raw = () => ({ gloves: piece("Aspecto: x", ["a", "b", "c", "d", "e", "f"].map((x) => "+1 de " + x)) }), a = build(raw()), b = build(raw()); a.variants[0].gear.gloves.affixes[0].ok = true;
  const r = U.merge(a, b); assert.equal(r.changed, false); assert.deepEqual(r.news, []);
  const c = build({ gloves: { ...raw().gloves, plus: [TAL + ": +2 para Nevasca"] } }); assert.match(U.merge(a, c).news[0].l[0], /da temporada: Caminho Tríplice/);
});
// Onde o site guarda a linha horádrica pode mudar: o programa procura pelo que ela é, não pelo nome do campo
test("importa a linha horádrica do planejador, em qualquer campo", () => {
  const data = { items: { R: { type: "Ring" } }, affixes: { Life: { id: 1, attributes: [] }, One: { id: 2, attributes: [{ id: 829, param: 77, value: 1 }] }, Talisman_SealAffix_Set_X: { id: 3, attributes: [] }, A1: { id: 4, attributes: [] }, A2: { id: 5, attributes: [] } }, itemSets: { Tal: { id: 77, bonuses: [] } }, skills: {}, paragonGlyphs: {}, paragonBoards: {}, skillTrees: {}, skillTreeRewards: {} };
  const T = { items: { R: { name: "Anel" } }, itemTypes: { Ring: { name: "Anel" } }, affixes: { Life: { desc: "+{c_number}[Affix_Value_1||]{/c} de Vida" }, One: { desc: "+1" }, Talisman_SealAffix_Set_X: { desc: "{c_set}" + TAL + "{/c}:\n+{c_number}[Affix_Value_1||]{/c} para {c_important}Nevasca{/c}." }, A1: { desc: "x", suffix: "do Primeiro" }, A2: { desc: "y", suffix: "do Segundo" } }, itemSets: { Tal: { name: TAL } }, skills: {}, paragonBoards: {}, paragonGlyphs: {} };
  const run = (x) => { const b = D4.convertMaxroll({ name: "B", class: "Sorcerer", data: JSON.stringify({ profiles: [{ name: "V", items: { 14: "i" } }], items: { i: { id: "R", power: 900, explicits: [{ nid: 1, values: [10] }], ...x } }, activeProfile: 0 }) }, { data, pt: T, en: T }, cat, "u", ""), g = Object.values(b.variants[0].gear)[0]; return [g?.plus, g?.affixes.length, b.odd, g?.more]; };
  const count = [[ONE], 1, undefined, undefined], effect = [[TAL + ": +2 para Nevasca"], 1, undefined, undefined];
  assert.deepEqual(run({ explicits: [{ nid: 1, values: [10] }, { nid: 2, values: [1] }] }), count); assert.deepEqual(run({ horadric: { nid: 2 } }), count); assert.deepEqual(run({ novo: 77 }), count); assert.deepEqual(run({ novo: { set: "Tal" } }), count);
  assert.deepEqual(run({ explicits: [{ nid: 1, values: [10] }, { nid: 3, values: [2] }] }), effect); assert.deepEqual(run({ lista: [{ nid: 3, values: [2] }] }), effect);
  // O que não deu para entender fica anotado para o Relatar problema, e nada é inventado
  assert.deepEqual(run({ novo: { a: 1 } }), [undefined, 1, ["novo"], undefined]); assert.deepEqual(run({}), [undefined, 1, undefined, undefined]);
  assert.deepEqual(run({ aspects: [{ nid: 4, values: [1] }, { nid: 5, values: [1] }] })[3], ["do Segundo"]);
});
// O número do atributo que conta as peças muda a cada atualização do jogo: era 828, virou 829. Vale o nome dele
test("a linha horádrica é achada mesmo quando o jogo troca o número do atributo", () => {
  const COUNT = "+1 na contagem do conjunto {c_set}" + TAL + "{/c}. É possível equipar {c_number}1{/c} amuleto Único adicional.";
  const run = (id, attributes, desc, x = {}) => {
    const data = { attributes, items: { R: { type: "Ring" } }, affixes: { Life: { id: 1, attributes: [] }, One: { id: 2, attributes: [{ id, param: 77, value: 1 }] }, Fx: { id: 3, attributes: [], condition: { id, param: 77, value: 2 } } }, itemSets: { Tal: { id: 77, bonuses: [] } }, skills: {}, paragonGlyphs: {}, paragonBoards: {}, skillTrees: {}, skillTreeRewards: {} };
    const T = { items: { R: { name: "Anel" } }, itemTypes: { Ring: { name: "Anel" } }, affixes: { Life: { desc: "+{c_number}[Affix_Value_1||]{/c} de Vida" }, One: { desc }, Fx: { desc: "+{c_number}[Affix_Value_1||]{/c} para {c_important}Nevasca{/c}." } }, itemSets: { Tal: { name: TAL } }, skills: {}, paragonBoards: {}, paragonGlyphs: {} };
    const five = Array.from({ length: 5 }, (_, i) => ({ nid: 1, values: [10 + i] }));
    const g = Object.values(D4.convertMaxroll({ name: "B", class: "Sorcerer", data: JSON.stringify({ profiles: [{ name: "V", items: { 14: "i" } }], items: { i: { id: "R", power: 900, explicits: [...five, { nid: 2, values: [1] }], ...x } }, activeProfile: 0 }) }, { data, pt: T, en: T }, cat, "u", "").variants[0].gear)[0]; return [g.plus, g.affixes.length, g.spare.length];
  };
  const names = (k) => ({ 20: { name: "Dexterity" }, [k]: { name: "Set_Item_Count" } });
  for (const id of [828, 829, 846]) assert.deepEqual(run(id, names(id), "+1"), [[ONE], 4, 1]);
  // Sem a tabela de nomes, o texto da linha ainda diz o que ela é
  assert.deepEqual(run(846, undefined, COUNT), [[ONE], 4, 1]);
  const one = [{ nid: 1, values: [10] }], six = Array.from({ length: 5 }, () => one[0]);
  assert.deepEqual(run(846, names(846), COUNT, { explicits: six, horadric: 2 })[0], [ONE]); assert.deepEqual(run(846, names(846), COUNT, { explicits: six, novo: { affix: "One", value: 1 } })[0], [ONE]);
  assert.deepEqual(run(846, names(846), COUNT, { explicits: [...six, { nid: 3, values: [2] }] })[0], [TAL + ": +2 para Nevasca"]);
});
test("build salva com a linha horádrica entre os afixos é acertada ao abrir", () => {
  const g = (x) => ({ ...piece("Aspecto: x", ["+1 de a", "+1 de b"]), ...x }), b = { variants: [{ gear: { ring1: g({ spare: [{ t: ONE + ". É possível equipar 1 amuleto Único adicional.", en: "" }] }), gloves: g({ affixes: [e("+1 de a"), e(TAL + ": +2 para Nevasca")], spare: [{ t: "+1 de c", en: "" }] }), seal: g({ affixes: [e(TAL + ": +2 para Nevasca")] }), boots: g() } }] };
  assert.equal(D4.trim4(b), true); const r = b.variants[0].gear; assert.deepEqual([r.ring1.plus, r.ring1.spare, r.ring1.affixes.length], [[ONE], undefined, 2]);
  assert.deepEqual([r.gloves.plus, r.gloves.spare.length, r.gloves.affixes.length], [[TAL + ": +2 para Nevasca"], 1, 1]); assert.equal(r.seal.plus, undefined); assert.equal(r.seal.affixes.length, 1); assert.equal(r.boots.plus, undefined); assert.equal(D4.trim4(b), false);
});
test("sem a linha no guia, só anel e colar lendários ganham sugestão, com os conjuntos da build", () => {
  const ring = { ...piece("Aspecto: x", []), rarity: "legendary" }, gear = { ring1: ring, charm1: piece("a", [], { desc: "Conjunto: " + TAL }), charm2: piece("b", [], { desc: "Conjunto: Caldeirão de Habacalva" }), charm3: piece("c", [], { desc: "Conjunto: Caldeirão de Habacalva" }) };
  assert.deepEqual(J.jewelHint(ring, "ring1", gear).map((s) => s.p), ["Caldeirão de Habacalva", TAL]); assert.deepEqual(J.jewelHint(ring, "gloves", gear), []); assert.deepEqual(J.jewelHint({ ...ring, rarity: "unique" }, "ring1", gear), []);
  assert.deepEqual(J.jewelHint({ ...ring, plus: [ONE] }, "ring1", gear), []); assert.deepEqual(J.jewelHint(ring, "ring1", { ring1: ring }), []);
  assert.ok(J.sameLine(TAL + ": +9% de dano de Gelo", TAL + ": +7% de dano de Gelo")); assert.ok(!J.sameLine(TAL + ": +9% de dano de Gelo", TAL + ": +9% de vida")); assert.ok(!J.sameLine(ONE, TAL + ": +9% de vida")); assert.ok(J.sameLine(ONE, ONE + ".")); assert.equal(J.line("Correntes de Horazon: +9% de dano").s.p, "Correntes do Horizonte");
});
test("a busca da parte horádrica só mexe nela", () => {
  const g = (n, x) => ({ ...piece(n, ["+1 de a"]), ...x }), a = build({ ring1: g("Aspecto: x"), ring2: g("Aspecto: y"), boots: g("Aspecto: z") }), b = build({ ring1: g("Aspecto: x", { plus: [ONE], affixes: [] }), ring2: g("Aspecto: outro", { plus: [ONE] }), boots: g("Aspecto: z") });
  assert.equal(U.season(a, b), 1); const r = a.variants[0].gear; assert.deepEqual([r.ring1.plus, r.ring1.affixes.length, r.ring2.plus, r.ring2.name, r.boots.plus], [[ONE], 1, undefined, "Aspecto: y", undefined]); assert.equal(U.season(a, b), 0);
});
