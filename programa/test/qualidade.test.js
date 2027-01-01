"use strict";
// Peças maximizadas: a qualidade soma 1% por ponto em cada afixo e, no máximo, um deles ganha mais 50%
const test = require("node:test"), assert = require("node:assert"), C = require("../web/personagem.js"), cat = require("../web/catalog.json"), ix = C.prepare(cat);
const GLOVES = (q = "Qualidade 25 (*: +25)") => ["MANOPLAS DA RUÍNA DE", "EXORCISMO", "Luvas Lendárias Ancestrais", "Poder do item: 900", q, "—— - —", "1.001 de Armadura", "◆ e x24% de multiplicador de todo o dano", "[12 - 20]%",
  "◆ e +9,8% de chance de acerto crítico [6,5", "-8,5]%", "◆ e x21% de multiplicador de dano de", "vulnerabilidade [16 - 28]%", "◈ o x61% de multiplicador de dano de", "acerto crítico [26 - 50]%", "★✹ % +100% de dano de acerto crítico",
  "◈ * Caminho Tríplice de Tal Rasha:", "+10 [3 - 10] de mana quando uma", "habilidade de Maestria é ativada.", "◈ * Golpe de Sorte: Até 37% [30 - 45]%.", "chance de executar inimigos.", "Nível necessário: 70"].filter(Boolean);
const HELM = ["ESR ROA DA", "LUCION %", "Elmo Único Ancestral", "Poder do item: 900", "Qualidade 25 (»: +25)", "2.004 de Armadura", "◆ o +151 de Inteligência +[100 - 121]", "◆ e +1.813 da vida máxima [1.226 - 1.450]", "◆ e 8,7% de redução de custo de recursos", "[6,0 - 7,0]%",
  "◆✹ e 14,0% de redução de recarga [5,0 -", "8,0]%", "★ % +2.250 da vida máxima", "◆ * Sempre que usa uma habilidade com", "custo de recurso primário, você ganha", "9,8%[x] [6,5 - 9,8]% a mais de dano e o", "custo de recurso aumenta em 30%[+]", "por 6 s, acumulando até 6 vezes.",
  "3) Mot de Poc (5/150) - Voraz Sombra", "é Gaste 150% do seu recurso máximo.", "Receba 1 sombra da habilidade Véu", "Sombrio do Renegado, reduzindo o", "dano recebido por sombra.", "(Excedente: Receba várias sombras)", "⚒ O príncipe do Ódio, aprazível feito vermes em", "carniça."];
const gloves = C.parseItem(GLOVES(), ix), helm = C.parseItem(HELM, ix), at = (it, i) => { const r = C.rollAt(it.affixes[i], it.q); return r && [Math.round(r.n * 100) / 100, r.lo, r.hi, r.cap, r.top]; };

test("lê a qualidade nas duas formas do jogo", () => {
  for (const [l, q, max] of [["Qualidade 25 (*: +25)", 25], ["Qualidade 7 (+7)", 7], ["Quality 12 (+12)", 12], ["12/25 Obra-prima", 12, 25], ["Qualidade 0", undefined], ["", undefined]]) { const it = C.parseItem(GLOVES(l), ix); assert.deepEqual([it.q, it.qmax], [q, max], l); }
});
test("luvas: quatro afixos, a têmpera maior e o bônus de conjunto à parte", () => {
  assert.deepEqual(gloves.affixes.map((a) => [a.k, a.ga, !!a.cap]), [["e", false, false], ["e", false, false], ["e", false, false], ["e", false, false], ["t", true, true]]);
  assert.deepEqual(gloves.plus, ["Caminho Tríplice de Tal Rasha: +10 de mana quando uma habilidade de Maestria é ativada."]);
  assert.equal(gloves.name, "Aspecto: de Exorcismo"); assert.deepEqual(gloves.pw, [[37, 30, 45]]);
});
test("o que foi sorteado, sem a qualidade e sem o bônus final", () => {
  assert.deepEqual([0, 1, 2, 3].map((i) => at(gloves, i)), [[19.2, 12, 20, false, false], [7.84, 6.5, 8.5, false, false], [16.8, 16, 28, false, false], [48.8, 26, 50, false, false]]);
  assert.deepEqual([0, 1, 2, 3].map((i) => at(helm, i)), [[121, 100, 121, false, true], [1450, 1226, 1450, false, true], [7, 6, 7, false, true], [8, 5, 8, true, true]]);
});
test("único com o nome mal lido: o poder diz qual é, e as runas são lidas", () => {
  assert.deepEqual([helm.name, helm.orig, C.trust(helm, ix)], ["Coroa de Lúcion", "COROA DE LÚCION", 2]); assert.deepEqual(helm.sockets, ["Poc", "Mot"]); assert.deepEqual([helm.pw, helm.pv], [[[9.8, 6.5, 9.8], 0, 0, 0], [9.8, 30, 6, 6]]);
  assert.deepEqual(helm.affixes.map((a) => a.k + (a.ga ? "★" : "")), ["e", "e", "e", "e", "t★"], "o segundo de vida máxima é a têmpera");
});
test("rótulo com número não é bônus de conjunto", () => {
  for (const l of ["w É Nível necessário: 22 | |", "◈ Nível necessário: 22", "Poder do item: 343 / é", "Golpe de Sorte:", "Valor de venda: 10"]) assert.equal(C.parseItem([...GLOVES().slice(0, 16), l, "+10 de mana quando algo"], ix).plus, undefined, l);
  // Em uma linha só, e sem os ícones
  assert.deepEqual(C.parseItem([...GLOVES().slice(0, 16), "◈ Caminho Tríplice de Tal Rasha: +10 [3 - 10] de mana quando uma", "habilidade de Maestria é ativada.", "Nível necessário: 70"], ix).plus, gloves.plus);
  assert.deepEqual(C.parseItem(GLOVES().map((x) => x.replace(/^[◆★◈]✹? \S /, "")), ix).plus, gloves.plus);
});
test("afixo maior de verdade continua sendo afixo", () => {
  const it = C.parseItem(["MANOPLAS", "Luvas Lendárias Ancestrais", "Poder do item: 900", "◆ x24% de multiplicador de todo o dano [12 - 20]%", "◆ +9,8% de chance de acerto crítico [6,5 - 8,5]%", "★ +100 de Inteligência", "Nível necessário: 70"], ix);
  assert.deepEqual(it.affixes.map((a) => a.k), ["e", "e", "e"]); assert.equal(it.affixes[2].ga, true);
  // O atributo que já vem na bota não tem ícone e não entra na conta dos quatro
  const five = C.parseItem(["BOTAS", "Botas Lendárias Ancestrais", "Poder do item: 900", "+20% de velocidade de ataque", ...GLOVES().slice(7, 13), "★ +600 da vida máxima", "Nível necessário: 70"], ix);
  assert.equal(five.affixes.at(-1).k, "e");
});
test("sem a qualidade na leitura, número acima da faixa continua sem conta", () => {
  const it = C.parseItem(GLOVES(""), ix); assert.equal(it.q, undefined); assert.equal(it.affixes[0].r, undefined); assert.deepEqual(at(it, 2), [21, 16, 28, false, false]);
});
test("graus de habilidade não são divididos pela qualidade", () => {
  assert.equal(C.rollAt({ t: "+3 para Nevasca", r: [2, 3, 3] }, 25).n, 3);
});

// ---------- comparação ----------
const a = (t, k = "e", more) => ({ t, en: "", k, ga: false, ok: false, ...more });
const ALL = "multiplicador de todo o dano", CRIT = "de chance de acerto crítico", VUL = "multiplicador de dano de vulnerabilidade", CDM = "multiplicador de dano de acerto crítico";
const want = { gloves: { name: "Aspecto: X", en: "X", type: "Luvas", rarity: "legendary", desc: "", sockets: [], affixes: [a(`x20% de ${ALL}`), a(`+8% ${CRIT}`), a(`x20% de ${VUL}`), a(`x50% de ${CDM}`), a("+50% de dano de acerto crítico", "t")] } };
const piece = (name, l, temper, more) => ({ name, en: "", orig: name, type: "Luvas Lendárias", cat: "gloves", rarity: "legendary", power: 900, desc: "", sockets: [], iconed: true, affixes: [...l.map((t) => a(t)), ...(temper ? [a(temper, "t")] : [])], ...more });
const go = (it, worn) => C.advise(it, { gloves: worn }, want);

test("peça solta melhor que a maximizada: não manda vender", () => {
  const worn = piece("Aspecto: X", [`x16% de ${ALL}`, `+8,1% ${CRIT}`, `x21% de ${VUL}`], "", { q: 25 }), drop = piece("Aspecto: X", [`x15% de ${ALL}`, `+6,5% ${CRIT}`, `x20% de ${VUL}`]), r = go(drop, worn);
  assert.equal(r.kind, "better"); assert.equal(C.rollList(r.by.ups), `x15% de ${ALL} (o seu: 12,8% sem a qualidade); x20% de ${VUL} (o seu: 16,8% sem a qualidade)`);
  // E a pior continua sendo pior, mesmo com a sua ainda sem melhoria
  assert.equal(go(piece("Aspecto: X", [`x15% de ${ALL}`, `+8,1% ${CRIT}`, `x25% de ${VUL}`], "", { q: 25 }), piece("Aspecto: X", [`x15% de ${ALL}`, `+8,1% ${CRIT}`, `x25% de ${VUL}`])).kind, "sell");
});
test("a folga do arredondamento não vira melhora", () => {
  const worn = piece("Aspecto: X", [`x24% de ${ALL}`, `+9,8% ${CRIT}`], "", { q: 25 }); assert.equal(go(piece("Aspecto: X", [`x19% de ${ALL}`, `+7,8% ${CRIT}`]), worn).kind, "sell");
});
test("o bônus final não conta na comparação", () => {
  const worn = piece("Aspecto: X", [`x24% de ${ALL}`, `+12,3% ${CRIT}`], "", { q: 25 }); worn.affixes[1].cap = true;
  const r = go(piece("Aspecto: X", [`x19% de ${ALL}`, `+8% ${CRIT}`]), worn); assert.equal(r.kind, "better"); assert.match(C.rollList(r.by.ups), /o seu: 7% sem a qualidade/);
});
test("quatro afixos da build sem aspecto nem têmpera: olhar, nunca vender", () => {
  const worn = piece("Aspecto: X", [`x24% de ${ALL}`, `+9,8% ${CRIT}`, `x21% de ${VUL}`, "+5% de velocidade de ataque"], "+100% de dano de acerto crítico", { q: 25 }), drop = piece("Aspecto: Z", [`x20% de ${ALL}`, `+8,5% ${CRIT}`, `x28% de ${VUL}`, `x50% de ${CDM}`]);
  const r = go(drop, worn); assert.deepEqual([r.kind, r.why], ["look", "base"]); assert.equal(C.helps(drop, { gloves: worn }, [want]), "look");
  assert.equal(go({ ...drop, power: 400 }, worn).why !== "base", true, "fraca demais para compensar");
  assert.equal(go(piece("Aspecto: Z", [`x12% de ${ALL}`, `+6,5% ${CRIT}`, `x16% de ${VUL}`]), worn).kind, "sell");
});
test("repetido: a maximizada não é igual à que não foi", () => {
  const one = piece("Aspecto: X", [`x20% de ${ALL}`, `+8% ${CRIT}`]), up = piece("Aspecto: X", [`x20% de ${ALL}`, `+8% ${CRIT}`], "", { q: 25 }); assert.ok(C.noBetter(up, one)); assert.ok(!C.noBetter(one, up));
});

// ---------- a mesma peça, depois de mexer ----------
const base = [`x19% de ${ALL}`, `+7,8% ${CRIT}`, `x17% de ${VUL}`, "+1.400 da vida máxima"], done = [`x24% de ${ALL}`, `+9,8% ${CRIT}`, `x21% de ${VUL}`, "+1.750 da vida máxima"];
test("maximizar uma peça não cria outra", () => {
  const old = piece("RUÍNA", base), now = piece("RUÍNA", done, "", { q: 25 }), me = { cls: 0, gear: { gloves: old }, bag: [], inbox: [] };
  assert.ok(C.alike(old, now)); assert.deepEqual(C.seen(me, now, true, "gloves"), { kind: "update", slot: "gloves" });
  const cap = piece("RUÍNA", [...done.slice(0, 3), "+2.450 da vida máxima"], "", { q: 25 }); cap.affixes[3].cap = true;
  assert.ok(C.alike(old, cap), "com o bônus final"); assert.ok(C.alike(now, cap), "o bônus final entrou depois");
  const other = piece("RUÍNA", [...done.slice(0, 2), `x35% de ${VUL}`, "+1.750 da vida máxima"], "", { q: 25 }), moved = piece("RUÍNA", [`x33% de ${ALL}`, ...done.slice(1)], "", { q: 25 }); assert.ok(C.alike(cap, moved), "o bônus final mudou de afixo");
  assert.ok(!C.alike(old, { ...other, affixes: other.affixes.map((x, i) => (i ? a(x.t.replace(/\d/, "9")) : x)) }), "números que não cresceram juntos são outra peça");
  assert.ok(!C.alike(piece("RUÍNA", base), piece("RUÍNA", [`x12% de ${ALL}`, `+6,5% ${CRIT}`, `x28% de ${VUL}`, "+1.226 da vida máxima"], "", { q: 25 })));
});
test("peça já anotada aprende a qualidade, a têmpera maior e perde o falso afixo", () => {
  const old = structuredClone(gloves); delete old.q; delete old.plus; old.affixes.forEach((x) => { delete x.r; delete x.cap; }); old.affixes[4].k = "e"; old.affixes.push(a("+10 de mana quando uma habilidade de Maestria é ativada.", "e", { r: [3, 10, 10] }));
  const me = { cls: 0, gear: { gloves: old }, bag: [], inbox: [] }; assert.equal(C.seen(me, gloves, true, "gloves").kind, "same");
  assert.ok(C.finer(old, gloves)); assert.ok(C.refine(old, gloves)); assert.ok(!C.finer(old, gloves));
  assert.deepEqual(old.affixes, gloves.affixes); assert.deepEqual([old.q, old.plus], [25, gloves.plus]);
});
test("qualidade lida de um jeito em cada leitura: não vale", () => {
  const x = structuredClone(gloves), y = { ...structuredClone(gloves), q: 23 }; C.sureRolls(x, y); assert.equal(x.q, undefined); assert.ok(x.affixes.every((v) => !v.cap && (!v.r || v.r[2] <= v.r[1])));
});
