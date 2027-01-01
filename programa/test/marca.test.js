const test = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path"), zlib = require("node:zlib"), M = require("../web/marca.js"), C = require("../web/personagem.js");
const ix = C.prepare(JSON.parse(fs.readFileSync(path.join(__dirname, "../web/catalog.json"), "utf8")));
// icones.json: recortes dos ícones do jogo em quatro tamanhos, do projeto Diablo4Companion (MIT)
test("ícones: têmpera, comum, maior e colorido, em vários tamanhos", () => {
  for (const [d, n, z] of JSON.parse(fs.readFileSync(path.join(__dirname, "icones.json"), "utf8"))) {
    const q = zlib.inflateSync(Buffer.from(z, "base64")), data = new Uint8ClampedArray(48 * 52 * 4); for (let i = 0; i < 48 * 52; i++) for (let j = 0; j < 3; j++) data[i * 4 + j] = q[i * 3 + j];
    const got = M.of({ width: 48, height: 52, data }), want = /^temper/.test(n) ? "t" : /^normal/.test(n) ? "e" : /^greater(_2)?$/.test(n) ? "g" : null;
    if (want) assert.equal(got, want, `${d} ${n}`); else assert.notEqual(got, "t", `${d} ${n}`);
  }
  assert.equal(M.of({ width: 48, height: 52, data: new Uint8ClampedArray(48 * 52 * 4).fill(25) }), "");
});
const read = (type, power, ...l) => C.parseItem(["PEÇA DE TESTE", type, `Poder do item: ${power}`, ...l, "Nível necessário: 6"], ix), short = (it) => it.affixes.map((a) => a.k + (a.ga ? "*" : "") + " " + a.t);
test("armadura da própria peça não é afixo, com ou sem a diferença ao lado", () => {
  for (const l of ["58 de Armadura", "+58 de Armadura", "58 de Armadura (+32)", "58 de Armadura (+32", "58 de Armadura [+32]", "x 58 de Armadura", "e 58 de Armadura", "A 58 de Armadura", "4 58 de Armadura"]) {
    const it = read("Botas Mágicas", 78, "— 4", l, "e +8% de velocidade de movimento [8 -", "10]%");
    assert.deepEqual(short(it), ["e +8% de velocidade de movimento"], l); assert.match(it.base, /^58 de armadura$/i, l);
  }
  const two = read("Elmo Raro", 750, "310 de Armadura", "◆ +980 de Armadura [900 - 1.000]", "◆ +99 de Inteligência [90 - 100]"); assert.equal(two.affixes.length, 2, "a segunda armadura é afixo"); assert.match(two.base, /^310/);
  assert.equal(read("Anel Raro", 750, "◆ +980 de Armadura [900 - 1.000]").affixes.length, 1);
});
test("o ícone separa têmpera, maior e comum", () => {
  const it = read("Botas Lendárias", 800, "310 de Armadura", "◆ +8% de velocidade de movimento [8 - 10]%", "★ +99 de Inteligência", "◆ +1.225 da vida máxima", "⚒ +8% de velocidade de movimento [8 -", "10]%");
  assert.deepEqual(it.affixes.map((a) => a.k + (a.ga ? "*" : "")), ["e", "e*", "e", "t"], "sem intervalo, mas com losango: não é maior");
  assert.ok(!read("Botas Mágicas", 78, "58 de Armadura", "+8% de velocidade de movimento [8 - 10]%", "+3 de Inteligência").affixes.some((a) => a.ga), "item fraco não tem afixo maior");
});
test("item salvo errado é corrigido, e a releitura ensina o que faltava", () => {
  const bad = () => ({ name: "B", orig: "B", cat: "boots", type: "Botas Mágicas", rarity: "common", power: 78, affixes: [{ t: "+58 de armadura", en: "", k: "e", ga: true }, { t: "+8% de velocidade de movimento", en: "", k: "e", ga: false }] });
  const me = { gear: { boots: bad() }, bag: [], inbox: [] }; assert.equal(C.recast(me, ix), 1); assert.deepEqual(short(me.gear.boots), ["e +8% de velocidade de movimento"]); assert.equal(me.gear.boots.base, "58 de armadura"); assert.equal(C.recast(me, ix), 0);
  const old = { ...bad(), power: 800 }, now = read("Botas Lendárias", 800, "58 de Armadura", "⚒ +8% de velocidade de movimento [8 - 10]%"); assert.equal(C.recast({ gear: { boots: old } }, ix), 0, "item forte: espera reler");
  assert.ok(C.learn(old, now)); assert.deepEqual(short(old), ["t +8% de velocidade de movimento"]); assert.ok(!C.learn(old, now));
  const again = read("Botas Lendárias", 800, "58 de Armadura", "+8% de velocidade de movimento [8 - 10]%"); C.carry(old, again); assert.equal(again.affixes[0].k, "t", "leitura sem ícone não apaga a têmpera");
});
test("ícones: encantado, bônus final e poder têm sinal próprio", () => {
  const want = { reroll: "r", masterworking: "m", greater_master: "s", rune_ritual: "p" };
  for (const [d, n, z] of JSON.parse(fs.readFileSync(path.join(__dirname, "icones.json"), "utf8"))) {
    const q = zlib.inflateSync(Buffer.from(z, "base64")), data = new Uint8ClampedArray(48 * 52 * 4); for (let i = 0; i < 48 * 52; i++) for (let j = 0; j < 3; j++) data[i * 4 + j] = q[i * 3 + j];
    const got = M.of({ width: 48, height: 52, data }); if (want[n]) assert.equal(got, want[n], `${d} ${n}`); else assert.ok(!"rmsp".includes(got), `${d} ${n}: ${got}`);
  }
});
const GLOVES = (x = []) => ["Qualidade 25 (*: +25)", "1.001 de Armadura", "◆ x24% de multiplicador de todo o dano", "[12 - 20]%", "◆ +9,8% de chance de acerto crítico [6,5", "- 8,5]%", "◆ x21% de multiplicador de dano de", "vulnerabilidade [16 - 28]%", "↻ x61% de multiplicador de dano de", "acerto crítico [26 - 50]%", "★✹ +100% de dano de acerto crítico", ...x,
  "✦ Golpe de Sorte: Até 37% [30 - 45]% de", "chance de executar inimigos."], parse = (x) => C.parseItem(["MANOPLAS DA RUINA DE", "EXORCISMO", "Luvas Lendárias Ancestrais", "Poder do item: 900", ...GLOVES(x), "Nível necessário: 70"], ix);
test("o poder da peça não vira afixo, e a têmpera maior e o encantado são reconhecidos", () => {
  const it = parse(["✦ Caminho Tríplice de Tal Rasha:", "+10 [3 - 10] de mana quando uma", "habilidade de Maestria é ativada."]);
  assert.deepEqual(it.affixes.map((a) => [a.k, a.ga, !!a.re, !!a.cap]), [["e", false, false, false], ["e", false, false, false], ["e", false, false, false], ["e", false, true, false], ["t", true, false, true]]);
  assert.equal(it.orig, "MANOPLAS DA RUÍNA DE EXORCISMO"); assert.equal(it.name, "Aspecto: de Exorcismo"); assert.equal(it.type, "Luvas Lendárias Ancestrais"); assert.deepEqual(it.pw, [[37, 30, 45]]); assert.equal(it.plus.length, 1);
  // Poder que o catálogo não conhece: nem ele nem o resto do texto dele viram afixo
  const odd = C.parseItem(["LUVAS DE TESTE", "Luvas Lendárias", "Poder do item: 800", "◆ +9,8% de chance de acerto crítico [6,5 - 8,5]%", "✦ Ao usar algo que não existe,", "+10 de Inteligência por 5 s", "Nível necessário: 70"], ix); assert.equal(odd.affixes.length, 1);
  // O maior com o bônus final é afixo, mesmo sendo o último
  const s = parse(["✪ x50% de multiplicador de dano de Fogo"]); assert.deepEqual([s.affixes.at(-1).k, s.affixes.at(-1).ga, s.affixes.at(-1).cap], ["e", true, true]);
});
test("peça guardada com o poder entre os afixos é acertada ao abrir e ao reler", () => {
  const old = () => { const it = parse(); it.affixes.forEach((a) => { delete a.re; }); it.affixes.at(-1).k = "e"; it.affixes.push({ t: "Golpe de Sorte: Até +37% de chance de enfraquecer inimigos por # s", en: "", k: "e", ga: false, ok: false }); return it; };
  const me = { gear: { gloves: old() }, bag: [], inbox: [] }; assert.equal(C.recast(me, ix), 1); assert.deepEqual(short(me.gear.gloves).slice(3), ["e x61% de multiplicador de dano de acerto crítico", "t* +100% de dano de acerto crítico"]); assert.equal(C.recast(me, ix), 0);
  const g = old(); assert.ok(C.refine(g, parse())); assert.deepEqual(g.affixes, parse().affixes); assert.ok(!C.finer(g, parse()));
  // Com quatro afixos, "Golpe de Sorte" pode ser afixo de verdade
  const four = { ...old(), affixes: old().affixes.slice(3) }; assert.equal(C.recast({ gear: { gloves: four } }, ix), 0);
});
test("peça já encantada: só dá para trocar o mesmo afixo", () => {
  const g = parse(), T = g.affixes.map((a) => a.t), want = (l) => ({ gloves: { ...g, affixes: l.map((t) => ({ t, en: "", k: "e", ga: false, ok: false })) } }), out = (l) => C.plan({ gloves: g }, [], want(l)).find((s) => s.kind === "enchant")?.out.t;
  assert.equal(out([T[0], T[1], T[2], "225 de Inteligência"]), T[3]); assert.equal(out([T[0], T[1], T[3], "225 de Inteligência"]), undefined);
});
