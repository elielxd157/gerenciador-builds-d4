"use strict";
const test = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const P = require("../web/poder.js"), cat = JSON.parse(fs.readFileSync(path.join(__dirname, "../web/catalog.json"), "utf8"));
const asp = (e) => cat.aspects.find((x) => x.e === e), say = (e) => P.text(asp(e).d, asp(e).n);
test("a descrição do aspecto sai com os números do jogo", () => {
  assert.equal(say("Duelist's"), "Ao usar uma arma de uma mão, ataques aumentam seu de dano de arma em 4,5 a 6,5%, até 10 vezes. Esse bônus é perdido ao trocar de armas.");
  // Iguais aos de itens de verdade em test/amostras: escudo [40 - 55]% (60 só no ancestral) e anel ancestral [40 - 80]%
  assert.deepEqual(asp("Conceited").n, [[40, 60]]); assert.deepEqual(asp("of the Rabid Beast").n, [[40, 80]]);
});
test("um número para cada # do texto, e nenhum torto", () => {
  for (const x of cat.aspects) {
    if (!x.n) continue;
    assert.equal(x.n.length, x.d.split("#").length - 1, x.p);
    for (const v of x.n) assert.ok(v === 0 || (v.length <= 2 && v.every((y) => Number.isFinite(y) && y > 0 && y <= 100000) && (v.length < 2 || v[0] < v[1])), x.p + " " + JSON.stringify(x.n));
  }
  assert.ok(cat.aspects.filter((x) => x.n || !x.d.includes("#")).length >= cat.aspects.length - 2);
});
test("sem número certo, mostra X em vez de inventar", () => {
  assert.equal(P.text("Causa # de dano por # s.", [0, [3]]), "Causa X de dano por 3 s."); assert.equal(P.text("Causa #% e #%.", [[5]]), "Causa X% e X%.");
  assert.equal(P.text("Causa #%#% a mais\n\nde dano."), "Causa X% a mais de dano."); assert.equal(P.text(undefined), ""); assert.deepEqual(P.parts(""), []);
  const [, a, , b] = P.parts("Ganha #% por # s.", [[10, 20], [5]]); assert.ok(a.v && !b.v, "só destaca o número que muda");
});
test("colar e arma de duas mãos", () => {
  assert.equal(P.more("amulet", ""), "No colar"); assert.equal(P.more("gloves", "Luvas"), "");
  for (const t of ["Espada de Duas Mãos", "Machado de duas mãos (corte)", "Cajado Lendário", "Arco", "Besta Rara", "Arma de Haste", "Bastão", "Glaive"]) assert.ok(P.more("weapon1", t), t);
  for (const t of ["Varinha Lendária", "Besta de Mão", "Espada", "Foco", ""]) assert.equal(P.more("weapon1", t), "", t);
});
// ---------- o número lido na peça ----------
const C = require("../web/personagem.js"), ix = C.prepare(cat), vm = require("node:vm");
const glove = (n, { range = " [40 - 60]%", life = 20, power = 400, type = "Luvas Lendárias" } = {}) => C.parseItem(["LUVAS CAÓTICAS", type, "Poder do item: " + power, `+${life} da vida máxima [17 - 22]`, "+4% de chance de acerto crítico [3 - 9]%", `Causa ${n}%[x]${range} a mais de dano enquanto tem uma`, "barreira ativa.", "Nível necessário: 30"], ix);
const want = { gloves: { name: glove(41).name, rarity: "legendary", sockets: [], affixes: [{ t: "+# da vida máxima", k: "e" }, { t: "+#% de chance de acerto crítico", k: "e" }] } };
test("guarda a força do aspecto e a faixa", () => {
  assert.deepEqual(glove(41).pw, [[41, 40, 60]]); assert.deepEqual(glove(41, { range: "" }).pw, [[41]]);
  assert.equal(glove(95).pw, undefined, "fora da faixa foi lido errado"); assert.equal(glove(12, { range: "" }).pw, undefined);
  const x = asp("of Tempering Blows"); assert.deepEqual(C.powerNums(x, "After swapping weapons 5 times, gain 25% [20 - 30]% Damage Reduction for 10 seconds."), [0, [25, 20, 30], 0]);
  assert.equal(C.powerNums(x, "After swapping weapons, gain 25% [20 - 30]% Damage Reduction for 10 seconds."), null, "faltou um número: não dá para saber qual é qual");
});
test("aspecto mais forte: guardar; mais fraco ou igual: pode vender", () => {
  const go = (worn, it) => C.advise(it, { gloves: worn }, want), up = go(glove(41), glove(59));
  assert.equal(up.kind, "better"); assert.equal(C.rollList(up.by.ups), "aspecto com 59% (o seu: 41%)"); assert.equal(C.helps(glove(59), { gloves: glove(41) }, [want]), "up");
  assert.equal(go(glove(59), glove(41)).kind, "sell"); assert.equal(go(glove(41), glove(41)).kind, "sell");
  const mix = go(glove(41), glove(59, { life: 18 })); assert.deepEqual([mix.kind, mix.why], ["look", "rolls"]);
  // Sem o número de uma das duas, não manda vender
  for (const [a, b, u] of [[glove(95), glove(59), "worn"], [glove(59), glove(95), "item"]]) { const r = go(a, b); assert.deepEqual([r.kind, r.why, r.unread], ["look", "aspect", u]); }
  assert.equal(C.noBetter(glove(59), glove(41)), false); assert.equal(C.noBetter(glove(41), glove(59)), true);
});
test("menor é melhor quando a faixa do jogo diminui", () => {
  const it = (n) => ({ rarity: "unique", desc: "Ao coletar # orbes.", pw: [[n, 10, 3]] });
  assert.equal(C.powerGap(it(5), it(8)).ups.length, 1); assert.equal(C.powerGap(it(9), it(8)).downs.length, 1);
});
test("peça já anotada ganha o número, e duas leituras diferentes não valem", () => {
  const old = glove(95), it = glove(59); assert.equal(C.rolls(old, it), 1); C.rolls(old, it, true); assert.deepEqual(old.pw, it.pw);
  assert.equal(C.sureRolls(glove(59), glove(58)).pw, undefined); assert.deepEqual(C.sureRolls(glove(59), glove(59)).pw, [[59, 40, 60]]);
  assert.equal(C.powerNews(glove(41), glove(59)), true); assert.equal(C.powerNews(glove(41), glove(41, { range: "" })), false); assert.equal(C.powerSay(glove(41)), "41%");
});
test("o texto da peça mostra o número dela", () => {
  const x = asp("Conceited"), l = P.parts(x.d, x.n, [[59, 40, 60]]).filter((p) => p.n); assert.deepEqual([l[0].n, l[0].r], ["59%", "de 40 a 60%"]);
});
test("Códice: desmanchar só quando o aspecto é mais forte que o seu", () => {
  const web = (f) => fs.readFileSync(path.join(__dirname, "../web", f), "utf8"), c = vm.createContext({ cat, POWER: P, builds: [], called: (it) => it.orig, byName: (l, n) => l.find((x) => x.p === n), isCharm: () => false, target: () => ({ v: { gear: want } }) });
  vm.runInContext(web("codice.js") + ";globalThis.api = { cxPow, cxTake, cxStrong, cxAdvice, cxNum, cxPut };", c); const X = c.api, x = asp("Conceited");
  const amulet = { ...glove(75, { range: " [60 - 90]%" }), cat: "amulet" }; assert.equal(X.cxPow(amulet), 50, "no colar o jogo aumenta: vale a medida das outras peças"); assert.equal(X.cxPow({ ...glove(75, { range: "" }), cat: "amulet" }), null);
  const me = { cls: 0, bag: [], gear: { gloves: glove(50) } };
  assert.match(X.cxAdvice(me, glove(59))[1], /mais forte: 59%, e o seu é 50%.*imprima de novo/); assert.equal(X.cxStrong(me, glove(45)), null);
  me.gear.gloves = glove(95); assert.match(X.cxAdvice(me, glove(59)).join(" "), /Compare o aspecto.*Ainda não li o número do seu/);
  me.gear = {}; X.cxPut(me, x); assert.match(X.cxAdvice(me, glove(59))[1], /Veja o número no Códice/); // marcado à mão: não sei o número
  X.cxPut(me, x, false); assert.equal(X.cxTake(me, glove(50)), true); assert.equal(X.cxNum(me, x), 50); assert.equal(X.cxTake(me, glove(45)), false); assert.equal(X.cxNum(me, x), 50);
  assert.match(X.cxAdvice(me, glove(59))[0], /Não venda/); X.cxTake(me, glove(59)); assert.equal(X.cxNum(me, x), 59); X.cxPut(me, x, false); assert.equal(X.cxNum(me, x), null);
});
test("sem a faixa na tela do jogo, a peça comum usa a do catálogo", () => {
  const r = (pw, plain) => P.parts("Causa #% a mais.", [[30, 50]], pw, plain).find((p) => p.n);
  assert.deepEqual([r([[41]], true).n, r([[41]], true).r], ["41%", "de 30 a 50%"]);
  assert.equal(r([[41]], false).r, undefined, "no colar e na arma de duas mãos a faixa é outra");
  assert.equal(r([[80]], true).r, undefined, "fora da faixa: não inventa");
  assert.equal(r([[41, 40, 60]], true).r, "de 40 a 60%", "a do jogo vale mais");
});
