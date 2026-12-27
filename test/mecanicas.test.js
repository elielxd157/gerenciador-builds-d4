"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const M = require("../web/mecanicas.js"), D4 = require("../web/importar.js"), ENCH = require("../web/encantos.js"), CHAR = require("../web/personagem.js");
const cat = JSON.parse(fs.readFileSync(path.join(__dirname, "../web/catalog.json"), "utf8")), mage = cat.mechs[0], names = (l) => l.map((o) => o.p);

test("catálogo: as 8 classes, sem código repetido nem texto vazio", () => {
  assert.equal(cat.mechs.length, 8);
  assert.deepEqual(cat.mechs.map((m) => m.g.map((g) => g.o.length)), [[22], [4, 4, 4, 4], [7], [3], [9, 9, 9], [4, 4], [4], [4, 12]]);
  for (const m of cat.mechs) {
    const ids = m.g.flatMap((g) => g.o.flatMap((o) => o.i)); assert.equal(new Set(ids.map((x) => x.toLowerCase())).size, ids.length, m.p);
    for (const o of m.g.flatMap((g) => g.o)) { assert.ok(o.p && o.d, m.p); assert.ok(!/[{}\[|]|undefined|null/.test(o.d.replace(/\[[+x]\]/g, "")), o.p + ": " + o.d); }
  }
  assert.ok(cat.mercs.every((m) => m.g && m.r.g));
});

test("cada classe do Maxroll traz a sua escolha, etapa por etapa", () => {
  const T = { skills: { Barbarian_Whirlwind: { name: "Redemoinho" }, Barbarian_Leap: { name: "Salto" } }, affixes: {}, items: {}, itemTypes: {}, mercenaries: {}, paragonBoards: {}, paragonGlyphs: {}, itemSets: {} }, data = { skillTrees: { x: { nodes: [] } }, skillTreeRewards: {}, skills: {}, affixes: {}, items: {}, paragonBoards: {} };
  const run = (cls, ...p) => D4.normalize(D4.convertMaxroll({ name: "G", class: cls, data: JSON.stringify({ profiles: p.map((x, i) => ({ name: "E" + i, items: {}, ...x })), items: {}, activeProfile: 0 }) }, { data, pt: T, en: T }, { ...cat, affixes: [], aspects: [], uniques: [] }, "", "")).variants.map((v) => v.mech);
  const see = (c, m) => names(M.wanted(cat.mechs[c], m.w).list.map((x) => x.o)), id = (c, g, o) => cat.mechs[c].g[g].o[o].i[0];
  const [a, b, none] = run("Sorcerer", { enchants: ["Sorcerer_Teleport", null, "Sorcerer_Fireball"] }, { enchants: ["Sorcerer_Hydra"] }, {});
  assert.deepEqual(see(0, a), ["Teleporte", "Bola de Fogo"]); assert.deepEqual(see(0, b), ["Hidra"]); assert.equal(none, undefined, "etapas não se misturam");
  assert.equal(see(1, run("Druid", { spiritBoons: [0, 1, 2, 3].flatMap((g) => id(1, g, 1)).concat(id(1, 0, 0)) })[0]).length, 5);
  const bar = run("Barbarian", { technique: "Barbarian_WeaponExpertise_2HAxe", arsenal: { Barbarian_Whirlwind: "slash", Barbarian_Leap: "dual", zzz: "slash", x: 3 }, expertise: {} })[0];
  assert.deepEqual(see(2, bar), ["Perícia com Machado de Duas Mãos"]); assert.deepEqual(bar.a, [{ n: "Redemoinho", t: "slash" }, { n: "Salto", t: "dual" }]);
  assert.equal(see(3, run("Rogue", { specialization: +cat.mechs[3].g[0].o[1].i.at(-1) })[0]).length, 1); assert.equal(see(3, run("Rogue", { specialization: id(3, 0, 2) })[0]).length, 1);
  assert.equal(see(4, run("Necromancer", { minionSpec: [1, 0, 2], minionUpgrades: [id(4, 0, 3), id(4, 1, 2), id(4, 2, 7)] })[0]).length, 3);
  assert.deepEqual(see(5, run("Spiritborn", { animalSpirits: [id(5, 0, 0), id(5, 1, 1)] })[0]), ["Jaguar", "Águia"]); assert.deepEqual(see(5, run("Spiritborn", { animalSpirits: ["gorilla", "gorilla"] })[0]), ["Gorila", "Gorila"]);
  assert.equal(see(6, run("Paladin", { oath: id(6, 0, 3) })[0]).length, 1); assert.equal(see(7, run("Warlock", { warlockShard: id(7, 0, 0), warlockFragment: id(7, 1, 1) })[0]).length, 2);
  assert.deepEqual(D4.normalize({ variants: [{ name: "x", mech: { w: ["a", {}, 5], a: [{ n: "k", t: "outra" }, 3] } }] }).variants[0].mech, { w: ["a", "5"], a: [] });
});

test("só pede o que cabe no nível, e diz o que sai", () => {
  const w = ["Sorcerer_Teleport", "Sorcerer_Fireball"], at = (mine, lv, ids = w) => M.status(mage, ids, mine, lv).groups[0];
  let g = at([], 22); assert.deepEqual([names(g.go), g.wait.map((x) => [x.o.p, x.q])], [["Teleporte"], [["Bola de Fogo", 30]]]);
  assert.equal(at([], 9).go.length, 0, "antes do 15 não há espaço"); assert.equal(at([], 0).go.length, 2, "sem saber o nível, mostra tudo"); assert.equal(at([], 30).go.length, 2);
  g = at(["Sorcerer_Hydra"], 22); assert.deepEqual([names(g.go), names(g.drop)], [["Teleporte"], ["Hidra"]]);
  g = at(["Sorcerer_Hydra"], 40); assert.deepEqual([names(g.go), names(g.drop)], [["Teleporte", "Bola de Fogo"], ["Hidra"]], "um vai no espaço livre");
  g = at(["Sorcerer_Teleport"], 22); assert.equal(g.go.length, 0); assert.equal(at(["Sorcerer_Hydra"], 40, []).drop.length, 0, "sem build, nada a tirar");
  assert.deepEqual(M.status(mage, ["Sorcerer_Teleport", "nada"], []).odd, ["nada"]);
  const rogue = cat.mechs[3], hi = rogue.g[0].o.at(-1); assert.deepEqual(M.status(rogue, [hi.i[0]], [], 16).groups[0].wait.map((x) => x.q), [hi.q]);
});

test("marcar respeita quantas cabem", () => {
  let l = []; for (const x of ["Sorcerer_Teleport", "Sorcerer_Hydra", "Sorcerer_Fireball"]) l = M.toggle(mage, l, x); assert.deepEqual(l, ["Sorcerer_Hydra", "Sorcerer_Fireball"]); assert.deepEqual(M.toggle(mage, l, "Sorcerer_Hydra"), ["Sorcerer_Fireball"]);
  const d = cat.mechs[1], id = (g, o) => d.g[g].o[o].i[0]; l = []; for (const [g, o] of [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0]]) l = M.toggle(d, l, id(g, o)); assert.deepEqual(l, [id(0, 0), id(0, 1), id(1, 1), id(2, 0)], "o vínculo dá só uma a mais");
  const w = cat.mechs[7], f = w.g[1].o[4]; l = M.toggle(w, [], f.i[0]); assert.deepEqual(l, [f.u, f.i[0]], "o fragmento traz o estilhaço"); l = M.toggle(w, l, w.g[0].o[0].i[0]); assert.deepEqual(l, [w.g[0].o[0].i[0]], "trocar o estilhaço tira o fragmento do outro");
  assert.deepEqual(M.clean(mage, ["Sorcerer_Hydra", 4, "x"]), ["Sorcerer_Hydra"]); assert.deepEqual(M.clean(undefined, null), []);
});

test("encantamentos vistos no jogo: só mexe no que foi visto", () => {
  const A = "Sorcerer_Teleport", B = "Sorcerer_Hydra", C = "Sorcerer_Fireball", put = (ids, seen, was) => M.place(mage, ids, seen, was);
  let r = put([], [A, ""], []); assert.deepEqual(r, { ids: [A], slots: [A, ""] }); r = put(r.ids, [A, B], r.slots); assert.deepEqual(r, { ids: [A, B], slots: [A, B] });
  r = put(r.ids, [C, ""], r.slots); assert.deepEqual([r.ids.sort(), r.slots], [[C, B].sort(), [C, B]], "trocou só o primeiro"); r = put([A, B], [B, A], [A, B]); assert.deepEqual(r.ids.sort(), [A, B].sort(), "trocar de lugar não perde nenhum");
  assert.deepEqual(put([A, B], ["", ""], [A, B]).ids, [A, B]); assert.deepEqual(put([A, B], [C, ""], []).ids, [B, C], "sem saber o lugar, sai o mais antigo");
});

const RAW = JSON.parse(fs.readFileSync(path.join(__dirname, "amostras/encantos.json"), "utf8"));
const im = (b, w, h) => { const s = Buffer.from(b, "base64"), data = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) { for (let c = 0; c < 3; c++) data[i * 4 + c] = s[i * 3 + c]; data[i * 4 + 3] = 255; } return { width: w, height: h, data }; };
test("lê o encantamento no print real e não inventa no cadeado", () => {
  const icons = Object.entries(RAW.icones).map(([id, b]) => ({ id, m: ENCH.model(im(b, 64, 64)) })), dim = (i, f) => ({ ...i, data: i.data.map((v, k) => (k % 4 === 3 ? 255 : v * f)) }), par = im(RAW.par, 157, 71);
  assert.deepEqual(ENCH.pair(par, icons), ["Sorcerer_Teleport", ""]); assert.deepEqual(ENCH.pair(dim(par, 0.8), icons), ["Sorcerer_Teleport", ""], "tela mais escura");
  assert.deepEqual(ENCH.pair(par, icons.filter((x) => x.id !== "Sorcerer_Teleport")), ["", ""], "sem o ícone certo, não chuta outro"); assert.deepEqual(ENCH.pair(im(RAW.outro, 157, 71), icons), ["", ""]);
  for (const [id, b] of Object.entries(RAW.grade)) assert.equal(ENCH.look(im(b, 71, 71), 35, 35, icons).id || "", id);
});
test("acha os círculos em print cortado", () => {
  const W = 700, H = 1040, img = { width: W, height: H, data: new Uint8ClampedArray(W * H * 4) }, p = im(RAW.par, 157, 71), X = 300, Y = 850; // faltam 40 linhas embaixo ou em cima
  for (let y = 0; y < 71; y++) for (let x = 0; x < 157; x++) for (let c = 0; c < 4; c++) img.data[((Y - 35 + y) * W + X - 78 + x) * 4 + c] = p.data[(y * 157 + x) * 4 + c];
  const r = ENCH.search(img); assert.ok(r && Math.hypot(r.x - X, r.y - Y) < 4, JSON.stringify(r)); assert.equal(ENCH.search({ width: W, height: H, data: new Uint8ClampedArray(W * H * 4) }), null); assert.equal(ENCH.search({ width: 400, height: 300, data: new Uint8ClampedArray(400 * 300 * 4) }), null);
});

test("histórico anota a troca", () => {
  const c = (mech) => CHAR.snap({ gear: {}, mech }), l = CHAR.diff(c(["a"]), c(["b"]), { slot: (x) => x, board: (x) => x, skill: (x) => x, mech: (x) => "Encantamentos: " + x });
  assert.deepEqual(l.map((x) => x.t), ["Encantamentos: b, passou a usar", "Encantamentos: a, deixou de usar"]);
});
