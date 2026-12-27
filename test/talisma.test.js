const test = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const C = require("../web/personagem.js"), ix = C.prepare(JSON.parse(fs.readFileSync(path.join(__dirname, "../web/catalog.json"), "utf8")));
const item = (type, ...afs) => C.parseItem(["AMULETO PIROMANÍACO", type, "Poder do item: 75", ...afs, "Nível necessário: 6"], ix);
const fire = ["e Golpe de Sorte: Até 40% de chance de", "causar +45 de dano do tipo Fogo [30 -", "75]"], life = ["+40 de vida máxima [30 - 50]"], str = ["+5 de Força [3 - 8]"];
test("peça mágica do Talismã não vira colar", () => {
  const it = item("Amuleto Mágico", ...fire); assert.equal(it.cat, "charm"); assert.ok(!it.unsure); assert.equal(C.slotsOf(it.cat)[0], "charm1");
});
test("bônus que serve aos dois: usa a aba do jogo, ou fica em dúvida", () => {
  const it = item("Amuleto Mágico", ...str); assert.ok(it.unsure);
  assert.equal(C.settle(item("Amuleto Mágico", ...str), "charm").cat, "charm"); assert.equal(C.settle(item("Amuleto Mágico", ...str), "amulet").cat, "amulet"); assert.ok(C.settle(item("Amuleto Mágico", ...str), "").unsure);
  assert.equal(C.settle(item("Amuleto Mágico", ...fire), "amulet").cat, "charm"); // o bônus vale mais que a aba
});
test("item guardado como colar é corrigido, e a escolha da pessoa fica", () => {
  const old = () => ({ ...item("Amuleto Mágico", ...fire), cat: "amulet" }), me = { inbox: [old()], bag: [{ ...old(), byHand: true }], gear: { amulet: old() } };
  assert.equal(C.recast(me, ix), 2); assert.equal(me.inbox[0].cat, "charm"); assert.equal(me.bag[0].cat, "amulet"); assert.ok(!me.gear.amulet); assert.equal(me.bag[1].cat, "charm");
  assert.equal(C.recast(me, ix), 0);
});
test("relido em dúvida é o mesmo item, sem repetir", () => {
  const known = { ...item("Amuleto Mágico", ...str, ...life), cat: "charm" }; delete known.unsure;
  assert.equal(C.seen({ gear: {}, bag: [known], inbox: [] }, item("Amuleto Mágico", ...str, ...life), false).kind, "same");
});
