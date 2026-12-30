const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const C = require("../web/personagem.js"), cat = require("../web/catalog.json"), ix = C.prepare(cat);
const samples = ["equipment", "charms", "seals"].flatMap((f) => JSON.parse(fs.readFileSync(path.join(__dirname, `amostras/parser_${f}.json`))));

test("itens reais lidos pelo leitor de tela (amostras do d4lf)", () => {
  let ok = 0, all = 0;
  for (const { input, expected: e } of samples) {
    const r = C.parseItem(input, ix);
    assert.ok(r && r.cat, input[0]);
    assert.equal(r.power, e.power, input[0]);
    assert.equal(r.rarity, ["rare", "magic", "common"].includes(e.rarity) ? "common" : e.rarity, input[0]);
    if (/unique|mythic/.test(e.rarity)) assert.ok(r.en, "único sem nome: " + input[0]);
    all += e.affixes.length;
    ok += e.affixes.filter((a) => r.affixes.some((m) => C.keyOf(m.en) === C.keyOf(a.text))).length;
    if (e.rarity === "legendary" && e.aspect) assert.equal(C.keyOf(r.en).replace(/ /g, ""), e.aspect.name.replace(/[^a-z]/g, ""), input[0]);
  }
  assert.ok(ok / all > 0.88, `${ok} de ${all}`);
});

const PT = ["ELMO DO TOQUE AMALDIÇOADO", "Elmo Lendário Ancestral", "800 de Poder do Item", "1.200 de armadura", "8,5% de redução de recarga [7,0 - 9,0]%", "+99 de Força +[80 - 100]", "+1.225 de vida máxima", "Engaste Vazio", "Botão direito do mouse"];
test("item em português", () => {
  const r = C.parseItem(PT, ix);
  assert.equal(r.name, "Aspecto: do Toque Amaldiçoado"); assert.equal(r.cat, "helm"); assert.equal(r.power, 800);
  assert.deepEqual(r.affixes.map((a) => [C.keyOf(a.en), a.ga]), [["cooldown reduction", false], ["strength", false], ["maximum life", true]]);
  assert.match(r.affixes[0].t, /^8,5%/); assert.match(r.affixes[2].t, /1\.225/);
});
test("texto do print com ruído dos ícones", () => {
  const r = C.parseItem(["4 se | PA) Transmog: ON rm", "+ EQUIPADO e", "ELMO DO TOQUE", "AMALDIÇOADO X", "Elmo Lendário", "Ancestral '", "º 800 de Poder do Item", "4 8,5% de redução de recarga [7,0 - 9,0]%", "€ * +1.225 de vida", "máxima [1.000 -", "[1.300]", "+ MZ Link"], ix);
  assert.equal(r.name, "Aspecto: do Toque Amaldiçoado"); assert.equal(r.affixes.length, 2); assert.match(r.affixes[0].t, /^8,5%/); assert.match(r.affixes[1].t, /1\.225/);
});
test("poder desconhecido não vira palpite", () => {
  const r = C.parseItem(["TOQUE DO MAGO", "Varinha Lendária", "925 de Poder do Item", "+93 de Inteligência", "Você causa 120% a mais de dano por 6 s depois que a passiva principal atinge inimigos 10 vezes."], ix);
  assert.equal(r.name, "TOQUE DO MAGO"); assert.equal(r.en, "");
});
test("falas do NVDA viram itens", () => {
  assert.deepEqual(C.speechText("[LangChangeCommand ('pt_BR'), 'M\\xe1scara d\\'água', CharacterModeCommand(True), \"D'or\"]"), ["Máscara d'água D'or"]);
  const c = C.collector();
  assert.equal(c.push(["Área de trabalho", ...PT.slice(0, 4)]).length, 0);
  const [it] = c.push(PT.slice(4));
  assert.equal(it[0], PT[0]); assert.equal(it.length, PT.length);
  c.push(PT.slice(0, -1)); assert.equal(c.flush().length, 1); assert.equal(c.flush().length, 0);
});
test("comparação casa anéis trocados e aponta melhoria", () => {
  const a = (...t) => t.map((x) => ({ t: x, en: x, k: "e" })), it = (name, en, cat_, ...af) => ({ name, en, cat: cat_, rarity: "legendary", affixes: a(...af) });
  const want = { ring1: it("A", "A", "", "5% Attack Speed", "10 Strength"), ring2: it("B", "B", "", "9 Maximum Life") };
  const mine = { ring1: it("B", "B", "ring", "3 Maximum Life"), ring2: it("C", "C", "ring", "1% Attack Speed") };
  const g = C.align(mine, want);
  assert.equal(g.ring2.name, "B"); assert.equal(g.ring1.name, "C");
  const s = C.suggestions(it("A", "A", "ring", "2% Attack Speed", "4 Strength"), g, want)[0];
  assert.equal(s.slot, "ring1"); assert.ok(s.then.score > s.now.score);
});

test("assistente ordena os passos e respeita o que dá para fazer", () => {
  const a = (t, k = "e") => ({ t, en: t, k, ga: false }), it = (name, cat_, rarity, ...affixes) => ({ name, en: name, cat: cat_, rarity, affixes });
  const want = {
    helm: it("Asp H", "", "legendary", a("1 Armor"), a("2 Strength"), a("3 Maximum Life"), a("4 Thorns", "t")),
    gloves: it("Uni G", "", "unique", a("1 Armor")),
    boots: it("Asp B", "", "legendary", a("1 Armor"), a("2 Strength")),
    ring1: it("Asp R", "", "legendary", a("5% Attack Speed"), a("6 Dexterity")),
  };
  const gear = { helm: it("Outro", "helm", "legendary", a("1 Armor"), a("2 Strength"), a("9 Willpower")), gloves: it("Luva", "gloves", "common", a("1 Armor")), ring1: it("Anel", "ring", "common", a("6 Dexterity")) };
  const bag = [it("Asp R", "ring", "legendary", a("5% Attack Speed"))];
  const p = C.plan(gear, bag, want);
  assert.deepEqual(p.map((s) => s.kind + ":" + s.slot), ["swap:ring1", "imprint:helm", "enchant:helm", "temper:helm", "hunt:gloves", "empty:boots"]);
  assert.equal(p[2].out.t, "9 Willpower");
  assert.equal(C.plan(want, [], want).length, 0);
  assert.equal(C.fit([], want).pct, 0);
  assert.equal(C.fit(Object.entries(want).map(([s, x]) => ({ ...x, cat: s.replace("1", "") })), want).pct, 100);
});

test("comércio: ouro, anúncio e item que não ajuda", () => {
  for (const [t, n] of [["1,5m", 15e5], ["200k", 2e5], ["2 bi", 2e9], ["3.500.000", 35e5], ["20 mi", 2e7], ["abc", null], ["", null]]) assert.equal(C.gold(t), n, t);
  assert.equal(C.goldText(15e5), "1,5 mi"); assert.equal(C.goldText(15e5, true), "1.5M");
  const r = C.parseItem(PT, ix);
  assert.equal(C.sellAd(r, 15e5), "WTS Legendary Helm (800 Item Power)\n- 8.5% Cooldown Reduction\n- 99 Strength\n- +1,225 Maximum Life (Greater Affix)\nPrice: 1.5M gold");
  assert.equal(C.buyAd({ ...r, cat: "" }, "helm", 0), "WTB Legendary Helm\n- Cooldown Reduction\n- Strength\n- Maximum Life\nPM me your price");
  const w = { helm: { name: "X", en: "X", rarity: "unique", affixes: r.affixes } };
  assert.equal(C.useful(r, {}, [w]), true); assert.equal(C.useful(r, { helm: r }, [w]), false); assert.equal(C.useful(r, {}, []), false);
});

test("conversa: reconhece quando a pessoa já fez ou quer comprar", () => {
  for (const [t, e] of [["Já equipei o anel", "done"], ["acabei de encantar o peitoral", "done"], ["equipei o anel", "done"], ["Põe a bota na minha lista de compras", "buy"], ["coloca as luvas na lista", "buy"],
    ["Já posso ir pro Endgame?", ""], ["ainda não equipei o anel", ""], ["Devo equipar o anel ou vender?", ""], ["o que eu faço agora", ""], ["vale a pena comprar luvas", ""]]) assert.equal(C.wish(t), e, t);
});

const mk = (orig, cat, ...a) => ({ name: orig, orig, en: "", cat, power: 800, rarity: "common", affixes: a.map((t) => ({ t, en: t, k: "e", ga: false, ok: false })) });
test("acompanhar: decide o que fazer com o item visto", () => {
  const helm = mk("ELMO A", "helm", "+1 a", "+2 b", "+3 c"), me = { cls: 4, gear: { helm }, bag: [mk("ANEL X", "ring", "+1 x", "+2 y", "+3 z")], inbox: [] };
  assert.equal(C.seen(me, structuredClone(helm), true).kind, "same");
  assert.equal(C.seen(me, mk("ELMO A", "helm", "+1 a", "+2 b"), true).kind, "same", "leitura cortada");
  assert.deepEqual(C.seen(me, mk("ELMO A", "helm", "+1 a", "+2 b", "+9 d"), true), { kind: "update", slot: "helm" });
  assert.deepEqual(C.seen(me, mk("COROA", "helm", "+7 q", "+8 r"), true), { kind: "equip", slot: "helm" });
  assert.equal(C.seen(me, mk("COROA", "helm", "+7 q", "+8 r"), false).kind, "ask", "sem a faixa EQUIPADO não troca sozinho");
  assert.equal(C.seen(me, structuredClone(me.bag[0]), false).kind, "same");
  assert.deepEqual(C.seen(me, structuredClone(me.bag[0]), true), { kind: "equip", slot: "ring1" });
  me.gear.ring1 = mk("ANEL 1", "ring", "+1 k"); me.gear.ring2 = mk("ANEL 2", "ring", "+1 l");
  assert.equal(C.seen(me, structuredClone(me.bag[0]), true).kind, "ask", "dois anéis: não dá para saber qual saiu");
  me.gear.weapon1 = mk("VARA", "weapon", "+1 w");
  assert.deepEqual(C.seen(me, mk("FOICE", "weapon", "+5 v"), true), { kind: "equip", slot: "weapon1" });
});
test("histórico: frases do que mudou", () => {
  const n = { slot: (s) => s, board: () => "Ira", skill: (s) => s }, a = { gear: { helm: mk("ELMO", "helm", "+1 a", "+2 b", "+3 c") }, paragon: { p: [1, 2] }, skills: [] }, go = (f) => { const b = C.snap(a); f(b); return C.diff(C.snap(a), b, n).map((x) => x.t); };
  assert.deepEqual(go(() => {}), []);
  assert.deepEqual(go((b) => { b.gear.helm.affixes[2].t = "+9 d"; }), ["helm, ELMO: +3 c virou +9 d"]);
  assert.deepEqual(go((b) => { b.gear.helm.name = "Aspecto: do Teste"; }), ["helm, ELMO: agora tem Aspecto: do Teste"]);
  assert.deepEqual(go((b) => { b.gear.helm = mk("COROA", "helm", "+7 q"); }), ["helm: trocou ELMO por COROA"]);
  assert.deepEqual(go((b) => { b.paragon.p.push(3); b.skills.push("Salto"); }), ["Excelência, Ira: 2 para 3 pontos", "Habilidade pronta: Salto"]);
  assert.deepEqual(go((b) => { delete b.gear.helm; }), ["helm: tirou ELMO"]);
});

test("intervalo quebrado em duas linhas não vira valor do próximo afixo", () => {
  const r = C.parseItem(["OLD WAND", "Legendary Wand", "925 Item Power", "+49.5% Critical Strike Damage [46.0 -", "57.5]%", "+54.6% Summoning Damage [47.7 -", "63.2]%", "+93 Intelligence +[87 - 104]"], ix);
  assert.deepEqual(r.affixes.map((a) => a.t.match(/[\d,]+/)[0]), ["49,5", "54,6", "93"]);
  for (const tail of ["57 5]%", "57.5)%", "57.5%"]) assert.match(C.parseItem(["OLD WAND", "Legendary Wand", "925 Item Power", "+49.5% Critical Strike Damage (46.0 -", tail, "+54.6% Summoning Damage"], ix).affixes[1].t, /^\+54,6/, tail);
});

test("item comum, sem afixo: é aceito e reconhecido de novo; raridade maior sem afixo não", () => {
  const read = (type, power = "5 de Poder do Item") => C.parseItem(["CAJADO GASTO", type, power, "7 de dano por segundo", "1,00 ataques por segundo", "Requer nível 1"], ix);
  const a = read("Cajado Comum"); assert.equal(a.cat, "weapon"); assert.equal(a.power, 5); assert.equal(a.affixes.length, 0);
  assert.ok(C.readable(a)); assert.ok(C.readable(read("Cajado", "Poder do Item: 5")));
  for (const t of ["Cajado Mágico", "Cajado Raro", "Cajado Lendário", "Botas Mágicas"]) assert.ok(!C.readable(read(t)), t);
  assert.equal(C.seen({ cls: 0, gear: { weapon1: a }, bag: [], inbox: [] }, read("Cajado Comum"), true).kind, "same");
  assert.ok(!C.alike(a, read("Cajado Comum", "9 de Poder do Item")));
});
test("item real do jogo em português: poder colado, tipo sujo e armadura da própria peça", () => {
  const a = C.parseItem(["TÚNICA DE COURO", "PA Peitoral VAN É N", "Poder doitem: 10", "+26 de Armadura", "Valor de venda: 2", "Durabilidade: 100/100"], ix);
  assert.deepEqual([a.orig, a.type, a.cat, a.power, a.affixes.length], ["TÚNICA DE COURO", "Peitoral", "chest", 10, 0]);
  assert.equal(C.parseItem(PT, ix).type, "Elmo Lendário Ancestral");
});

test("a peça comporta 4 afixos: excesso vira opção e a têmpera fica separada", () => {
  const a = (t, k = "e") => ({ t, en: t, k, ga: false, ok: false });
  const w = { name: "Elmo", type: "Elmo", en: "", cat: "helm", rarity: "common", affixes: [a("um"), a("dois"), a("tres"), a("quatro"), a("cinco"), a("seis"), a("forja", "t"), a("nato", "i")] };
  const it = (...l) => ({ name: "X", orig: "X", en: "", type: "Elmo", cat: "helm", rarity: "common", power: 1, affixes: l.map((t) => a(t, t === "forja" ? "t" : "e")) });
  assert.deepEqual([C.parts(w).need, C.parts(w).affixes.length, C.parts(w).temper.length, C.parts(w).base.length], [4, 6, 1, 1]);
  assert.deepEqual([C.compare(null, w).all, C.compare(it("um", "tres"), w).hits, C.compare(it("um", "tres"), w).short], [5, 2, 2]);
  assert.ok(C.complete(C.compare(it("dois", "tres", "cinco", "seis", "forja"), w)));
  // Afixo comum com o mesmo texto da têmpera não conta como têmpera, nem o contrário
  const plain = it("dois", "tres", "cinco", "seis", "zzz"); plain.affixes[4] = a("forja"); assert.equal(C.compare(plain, w).hits, 4); assert.deepEqual(C.compare(plain, w).extra.map((x) => x.t), ["forja"]);
  const forged = it("dois", "tres", "cinco"); forged.affixes.push(a("um", "t")); assert.equal(C.compare(forged, w).hits, 3);
  assert.deepEqual(C.plan({ helm: it("dois", "tres", "cinco", "seis") }, [], { helm: w }).map((s) => s.kind), ["temper"]);
  assert.deepEqual(C.plan({ helm: it("dois", "tres", "cinco", "zzz") }, [], { helm: w }).map((s) => [s.kind, s.miss.t || s.miss[0].t]), [["enchant", "um"], ["temper", "forja"]]);
  assert.match(C.wantText(w), /^4 destes afixos: um; .*seis\. Têmpera, feita depois no Ferreiro: forja$/);
  assert.match(C.buyAd(w, "helm", 0), /^WTB Rare\/Legendary Helm\nAny 4 of:\n- um/); assert.ok(!/forja|nato/.test(C.buyAd(w, "helm", 0)));
  assert.equal(C.parts({ ...w, rarity: "unique" }).need, 6);
});

test("pedido de compra: reconhece de qual etapa da build ele é", () => {
  const a = (t, k = "e") => ({ t, en: "", k, ga: false, ok: false }), elmo = (...l) => ({ name: "Elmo", rarity: "common", affixes: l.map((t) => a(t)) });
  const lev = { helm: elmo("30 de Força"), ring2: elmo("x") }, sta = { helm: elmo("99 de Força") }, x = { slot: "helm", want: structuredClone(lev.helm) };
  assert.ok(C.fromStage(x, lev)); assert.ok(!C.fromStage(x, sta)); assert.ok(C.fromStage({ slot: "ring1", want: lev.ring2 }, lev));
  lev.helm.affixes[0].ok = true; assert.ok(C.fromStage(x, lev)); // marcar como pronto não muda a etapa
});
test("prints de 24/12: nome com a palavra Equipada, têmpera, vida em % e número entre parênteses", () => {
  assert.deepEqual(["EQUIPADO", "+] EQUIPADO +] = |", "Equipped", "- 'EQUIPADO os"].map(C.wornBand), [true, true, true, true]);
  assert.deepEqual(["MAGIA EQUIPADA", "Luz Equipada", "Desequipar", "Mão principal", ""].map(C.wornBand), [false, false, false, false, false]);
  const w = C.parseItem(["MAGIA EQUIPADA", "Varinha Rara", "3 SqDO Poder do item: 252", "56 Dano por segundo", "[38 - 56] de dano por acerto", "◆ e +20 da vida máxima [17 - 22]", "◆ e x3% de multiplicador de todo o dano", "[3-5]%", "◆ e x9% de multiplicador de dano ao", "longo do tempo [6 - 9]%", "⚒ P +8% de dano [5 - 10]%", "⚒ (O Engaste vazio", "Nível necessário: 22"], ix);
  assert.deepEqual([w.orig, w.cat, w.power, w.affixes.map((a) => a.k + " " + a.t)], ["MAGIA EQUIPADA", "weapon", 252, ["e +20 da vida máxima", "e x3% de multiplicador de todo o dano", "e x9% de multiplicador de dano ao longo do tempo", "t +8% de dano"]]);
  const lines = ["AMULETO F", "POTENTE DO '", "CONHECIMENTO", "Amuleto Raro", "Poder do item: 191", "—— — +46", "◆ e +6% de bônus de experiência de abate | |", "(0,6% no nível 70) [2 - 6]%[0,2 - 0,6]% |", "◆ e 1,5% de vida máxima [1,0 - 2,0]% |", "Nível necessário: 16"], a = C.parseItem(lines, ix);
  assert.deepEqual([a.orig, a.cat, a.power, a.affixes.map((x) => x.t)], ["AMULETO POTENTE DO CONHECIMENTO", "charm", 191, ["+6% de bônus de experiência de abate (0,6% no nível 70)", "1,5% de vida máxima"]]);
  // Guardado pela versão anterior: a mesma peça, não uma segunda
  const old = { ...a, orig: "AMULETO F POTENTE DO CONHECIMENTO", name: "AMULETO F POTENTE DO CONHECIMENTO", affixes: [{ ...a.affixes[0], t: "+6% de bônus de experiência de abate (#% no nível 70)" }, { ...a.affixes[1], t: "+1,5 de vida máxima" }] };
  assert.ok(C.alike(old, a)); assert.deepEqual(C.seen({ cls: 0, gear: { charm1: old }, bag: [], inbox: [] }, a, true), { kind: "update", slot: "charm1" });
});
test("bônus em número e em % são diferentes, menos quando não dá para saber", () => {
  const f = (p) => cat.affixes.find((x) => x.p === p), af = (t, en = "") => ({ t, en, k: "e" });
  for (const p of ["#% de vida máxima", "+#% de Força", "+#% de Destreza", "+#% de Inteligência", "+#% de Determinação", "+#% para todos os atributos", "+#% de resistência a todos os elementos"]) assert.equal(f(p)?.v, 1, p);
  assert.ok(f("#% de vida máxima").i.includes("2619742") && !f("+# de vida máxima").i.includes("2619742"));
  assert.ok(!C.same(af("+20 da vida máxima", "+20 Maximum Life"), af("1,5% de vida máxima", "1,5% Maximum Life")));
  assert.ok(C.same(af("2% de vida máxima", "2% Maximum Life"), af("1,5% de vida máxima", "1,5% Maximum Life"))); assert.ok(C.same(af("+1.225 da vida máxima", "+1.225 Maximum Life"), af("+20 da vida máxima", "+20 Maximum Life")));
  assert.ok(C.same(af("+# de vida máxima", "+# Maximum Life"), af("1,5% de vida máxima", "1,5% Maximum Life")), "a build não diz o valor");
  assert.ok(C.same(af("+0,02 de vida máxima", "+0,02 Maximum Life"), af("1,5% de vida máxima", "1,5% Maximum Life")), "porcentagem guardada do jeito antigo");
});
