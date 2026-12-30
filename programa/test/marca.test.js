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
