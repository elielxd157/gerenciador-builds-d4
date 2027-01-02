"use strict";
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path"), vm = require("node:vm");
const src = fs.readFileSync(path.join(__dirname, "../web/quadro.js"), "utf8"), box = {}; vm.runInNewContext(src + "\nthis.ahead = paragonAhead;", box);
const go = (...a) => { const r = box.ahead(...a); return r && { ...r }; };
// Tabuleiro de 21 por 21: 10 é o começo, e a build sobe a coluna de 21 em 21
test("conta os pontos até o próximo nó que vale", () => {
  const kind = { 10: "x", 31: "n", 52: "n", 73: "m", 94: "n", 115: "r" }, k = (i) => kind[i], nodes = [31, 52, 73, 94, 115];
  assert.deepEqual(go(nodes, new Set(), k, 10), { i: 73, n: 3 });
  assert.deepEqual(go(nodes, new Set([31, 52, 73]), k, 10), { i: 115, n: 2 });
  assert.equal(go(nodes, new Set(nodes), k, 10), null);
});
test("não passa de uma ponta da linha para a outra, nem por nó que a build não usa", () => {
  const k = (i) => (i === 21 || i === 5 ? "m" : "n");
  assert.equal(go([20, 21], new Set([20]), k), null);
  assert.equal(go([3, 5], new Set([3]), k), null);
});
