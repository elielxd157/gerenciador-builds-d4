const test = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const C = require("../web/personagem.js"), cat = JSON.parse(fs.readFileSync(path.join(__dirname, "../web/catalog.json"), "utf8"));
const mods = (c) => cat.trees[c].n.filter((n) => n.k === "m"), skill = (n) => cat.skills[n.s].e;
// Lido do print do jogo, com os erros do leitor de texto
const seen = ["' . f.", "J Ferocidade É", "| — fede |", "'  Açoite do Arco concede 1 acúmulo de", "| ferocidade. |", "! Você pode selecionar apenas um modificador. |", "\"| BE Devolução Sn", "* Ferocidade aumenta sua velocidade de E", "ataque em 5%[+] por acúmulo. Esse efeito", "acumula até 4 vezes e dura 4 segundos."];
test("aprimoramento: nome, habilidade e se está comprado", () => {
  const a = C.parseMod(seen, mods(0)); assert.deepEqual([skill(a.n), a.n.e, a.got], ["Arc Lash", "Ferocity", true]);
  assert.equal(C.parseMod(seen.filter((l) => !/Devol/.test(l)), mods(0)).got, false);
  assert.equal(C.parseMod(["Ferocidade", "Texto de outra coisa qualquer do jogo"], mods(0)), null);
});
test("aprimoramento: cada um das 8 classes é reconhecido pela própria descrição", () => {
  let bad = 0, none = 0, all = 0;
  cat.trees.forEach((t, c) => { for (const n of mods(c)) { all++; const r = C.parseMod([n.p, ...(n.d.match(/.{1,38}(\s|$)/g) || []), "Devolução"], mods(c)); if (!r) none++; else if (r.n !== n || !r.got) bad++; } });
  assert.equal(bad, 0); assert.ok(none < all * 0.02, `${none} de ${all} sem reconhecer`);
});
