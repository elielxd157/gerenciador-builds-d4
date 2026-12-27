// node --test test/importar.test.js
const test = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const D4 = require("../web/importar.js");
const cat = JSON.parse(fs.readFileSync(path.join(__dirname, "../web/catalog.json"), "utf8"));

const state = { x: { userGeneratedDocumentBySlug: { data: { tags: { data: [{ groupSlug: "class", name: "Barbarian" }, { name: "Season 14" }] }, data: {
  name: "Teste WW", buildVariants: { values: [{ id: "v1", genericBuilder: { slots: [
    { gameSlotSlug: "helm", gameEntity: { type: "uniqueItems", title: "Harlequin Crest", modifiers: { gearStats: [{ id: "cooldown-reduction", isGreater: true }, { id: "maximum-life" }] } } },
    { gameSlotSlug: "ring-1", gameEntity: { type: "aspects", title: "Aspect of Heavy Blows", modifiers: null } },
    { gameSlotSlug: "ring-2", gameEntity: { type: "aspects", title: "Coisa Nova", modifiers: {} } } ] },
    paragon: { boards: [{ board: { slug: "barbarian-carnage" }, glyph: { slug: "barbarian-wrath" }, rotation: 90 }], nodes: [{ slug: "barbarian-carnage-x11-y1" }, { slug: "barbarian-carnage-x1-y2" }] } }] } } } },
  c: { childrenVariants: [{ id: "v1", title: "Endgame" }] } } };

test("Mobalytics colado", () => {
  const b = D4.importMobalytics(`<html><script>window.__PRELOADED_STATE__=${JSON.stringify(state)};</script></html>`, cat, "");
  const v = b.variants[0];
  assert.deepEqual([b.name, b.cls, b.season, v.name], ["Teste WW", 2, "14", "Endgame"]);
  assert.equal(v.gear.helm.en, "Harlequin Crest");
  assert.deepEqual(v.gear.helm.affixes.map((a) => [a.t, a.ga]), [["#% de redução de recarga", true], ["+# de vida máxima", false]]);
  assert.ok(v.gear.ring1 && v.gear.ring2);
  assert.deepEqual([v.paragon[0].boards[0].n, v.paragon[0].boards[0].rot, v.paragon[0].boards[0].nodes], ["Carnificina", 1, [10, 21]]);
});
test("entrada inválida dá erro claro", () => {
  assert.throws(() => D4.importMobalytics("<html>", cat), /incompleto/);
  assert.throws(() => D4.importMobalytics("{}", cat), /Não achei/);
  assert.throws(() => D4.normalize({ a: 1 }), /não é uma build/);
});
test("normalize limpa dados hostis", () => {
  const b = D4.normalize({ id: "../x", url: "javascript:alert(1)", variants: [{ gear: { helm: { name: 5, affixes: [null, {}] }, zzz: {} }, paragon: [{ boards: [{ nodes: [1, 999, "a"] }] }] }] });
  assert.match(b.id, /^[a-z0-9]{6,40}$/); assert.equal(b.url, "");
  assert.deepEqual(Object.keys(b.variants[0].gear), ["helm"]); assert.deepEqual(b.variants[0].paragon[0].boards[0].nodes, [1]);
});

test("lista de guias do Maxroll", () => {
  const hit = { post_title: "Orbe &#8211; &quot;X&quot; {", permalink: "https://maxroll.gg/d4/build-guides/orbe-guide", post_author: { display_name: "A" }, taxonomies: { classes: ["d4-sorcerer"], metas: ["d4-leveling"] }, post_modified_unix: 5 };
  const ctx = { state: { loaderData: { r: { searchData: { initialSearchResponse: { hits: [hit, { ...hit, permalink: "https://evil.com/x" }], estimatedTotalHits: 7 } } } } } };
  const r = D4.parseGuides(`<script>window.__remixContext = ${JSON.stringify(ctx)};outra = {};</script>`);
  assert.equal(r.items.length, 1); assert.equal(r.total, 7);
  assert.deepEqual([r.items[0].title, r.items[0].cls, r.items[0].kind], ['Orbe – "X" {', 0, "leveling"]);
  assert.throws(() => D4.parseGuides("<html>"), /mudou a página/);
});

test("tier list: faixas, ordem, setas e itens de fora", () => {
  const it = (name, tier, more) => ({ name, tier, link: "https://maxroll.gg/d4/build-guides/" + name.toLowerCase(), icon: "d4/rogue", tierIndicator: { value: "none" }, isNew: false, ...more });
  const items = [it("Um", "S"), it("Dois", "A", { tierIndicator: { value: "isDown2" } }), it("Tres", "S", { isNew: true, tierIndicator: "isUp1" }), it("Bug", "X"), it("Mau", "S", { link: "https://evil.com/x" })];
  const ctx = { state: { p: { post: { modifiedIso: "2026-12-05", gutenbergBlock: [{ attributes: { tiers: [{ name: "S" }, { name: "A" }, { name: "F" }], items } }] } } } };
  const r = D4.parseTiers(`<script>window.__remixContext = ${JSON.stringify(ctx)};</script>`);
  assert.deepEqual(r.tiers.map((t) => [t.name, t.items.map((x) => [x.name, x.cls, x.move, x.fresh])]), [["S", [["Um", 3, 0, false], ["Tres", 3, 1, true]]], ["A", [["Dois", 3, -2, false]]]]);
  assert.equal(r.updated, "2026-12-05");
  assert.throws(() => D4.parseTiers("<html>"), /tier list/);
});

test("leveling: acha o endereço no índice e separa por classe quando não há tier list", () => {
  assert.deepEqual(D4.levelingLinks('<a href="/d4/tierlists/endgame-tier-list"><a href="/d4/tierlists/leveling-builds-tier-list"><a href="/d4/tierlists/leveling-builds-tier-list">'), ["https://maxroll.gg/d4/tierlists/leveling-builds-tier-list"]);
  const g = (title, cls, kind) => ({ title, cls, kind, url: "https://maxroll.gg/d4/build-guides/" + title.length });
  const r = D4.levelingByClass({ items: [g("Rend Barbarian Leveling Guide", 2, "leveling"), g("Rend", 2, "endgame"), g("Shred Druid Leveling Build Guide", 1, "leveling")] });
  assert.deepEqual(r.tiers.map((t) => [t.name, t.items.map((x) => x.name)]), [["Druida", ["Shred Druid"]], ["Bárbaro", ["Rend Barbarian"]]]);
});
test("imagem do item: a própria, a do único, a do tipo", () => {
  const C = require("../web/personagem.js"), icon = (t) => cat.icons.find((x) => x.t === t).g, u = cat.uniques[0];
  assert.equal(C.imageOf({ img: 7, name: "x" }, "helm", cat), 7);
  assert.equal(C.imageOf({ name: "?", en: u.e }, "weapon1", cat), u.g);
  assert.equal(C.imageOf({ name: "X", type: "Machado de Duas Mãos Lendário" }, "", cat), icon("Axe2H"));
  assert.equal(C.imageOf({ name: "X", type: "Rare Axe (Slashing)", cat: "weapon" }, undefined, cat), icon("Axe"));
  assert.equal(C.imageOf({ name: "Aspecto: Y" }, "helm", cat), icon("Helm"));
  assert.equal(C.imageOf({ name: "Aspecto: Y" }, "weapon1", cat), 0);
});
test("converte uma build do Maxroll com o catálogo real, sem internet", () => {
  const start = cat.boards.find((b) => b.i[0] === "Paragon_Barb_00"), names = { skills: { P: { name: "Golpe" } }, paragonBoards: { Paragon_Barb_00: { name: start.p } }, items: {}, affixes: {}, paragonGlyphs: {} };
  const data = { items: {}, affixes: {}, skills: { P: {} }, paragonGlyphs: {}, skillTrees: { Barbarian: { nodes: [{ id: 1, rewardId: "R" }] } }, skillTreeRewards: { R: { type: 0, power: "P", ranks: 15 } }, paragonBoards: { Paragon_Barb_00: { nodes: Array(441).fill("Normal") } } };
  const prof = { name: "V", items: {}, skillBar: ["P"], skillTree: { steps: [{ data: { 1: 5 } }] }, paragon: { steps: [{ data: [{ id: "Paragon_Barb_00", rotation: 1, nodes: { 3: 1 } }] }] } };
  const b = D4.convertMaxroll({ name: "B", class: "Barbarian", data: JSON.stringify({ profiles: [prof], items: {}, activeProfile: 0 }) }, { data, pt: names, en: names }, cat, "https://maxroll.gg/d4/build-guides/x");
  const v = b.variants[0];
  assert.equal(b.cls, 2); assert.deepEqual([v.skills[0].n, v.skills[0].r], ["Golpe", 5]);
  assert.deepEqual([v.paragon[0].boards[0].id, v.paragon[0].boards[0].nodes], ["Paragon_Barb_00", [3]]);
});

// Estes acessam o maxroll.gg; rode só quando precisar: MAXROLL=1 node --test ...
const cache = new Map();
const get = (u) => { if (!cache.has(u)) cache.set(u, fetch(u).then((r) => { if (!r.ok) throw new Error(u + " " + r.status); return r.text(); })); return cache.get(u); };
const GUIAS = ["double-swing-barbarian-guide", "blessed-hammer-paladin-guide", "frozen-orb-sorcerer-guide", "minion-necromancer-guide", "quill-volley-spiritborn-guide"];
for (const g of [...GUIAS.map((x) => "https://maxroll.gg/d4/build-guides/" + x), "https://maxroll.gg/d4/planner/ce9zox0y#3"])
  test("Maxroll: " + g, { skip: !process.env.MAXROLL }, async () => {
    const b = await D4.importMaxroll(g, get, cat, () => {}), s = JSON.stringify(b);
    const v = b.variants[b.active], af = b.variants.flatMap((x) => Object.values(x.gear)).flatMap((x) => x.affixes);
    const bad = af.filter((a) => /desconhecido|[{}\[\]|]/.test(a.t));
    console.log(`${b.name} | ${D4.CLASSES[b.cls]} | ativa: ${v.name} | ${b.variants.length} variantes, ${Object.keys(v.gear).length} itens, ${v.skills.length} hab., ${v.paragon.length} etapas, ${b.filters.length} filtros, ${s.length} bytes, afixos ruins ${bad.length}/${af.length}`, [...new Set(bad.map((a) => a.t))].slice(0, 5));
    assert.ok(Object.keys(v.gear).length >= 8 && v.skills.length >= 5 && v.paragon.length);
    assert.ok(bad.length <= af.length * 0.02); // o Maxroll às vezes usa ids que nem ele descreve
    const pts = v.skills.reduce((n, x) => n + x.r + x.mods.length, 0);
    console.log(D4.toText({ ...b, variants: [v] }).split("EQUIPAMENTO")[0]);
    assert.ok(pts >= 60 && pts <= 100 && v.skills.length <= 14, `pontos ${pts}, habilidades ${v.skills.length}`);
    assert.ok(!v.skills.some((x) => /_/.test(x.n)), JSON.stringify(v.skills.map((x) => x.n)));
  });

test("progressão das habilidades: lista ordenada, fotos por etapa e perfil oculto", () => {
  const node = (id, q) => ({ id, rewardId: "R" + id, requiredLevel: q }), names = { A: { name: "Arco" }, B: { name: "Bola", mods: [{ name: "Ferocidade" }] } };
  const data = { items: {}, affixes: {}, skills: { A: {}, B: { mods: [{ id: 9 }] } }, paragonGlyphs: {}, paragonBoards: {}, skillTrees: { Sorcerer: { nodes: [node(1, 2), node(2, 5), node(3, 8)] } },
    skillTreeRewards: { R1: { type: 0, power: "A", ranks: 15 }, R2: { type: 0, power: "B", ranks: 15 }, R3: { type: 1, power: "B", mod: 9, ranks: 3 } } };
  const T = { items: {}, affixes: {}, skills: names, itemTypes: {}, itemSets: {}, paragonBoards: {}, paragonGlyphs: {}, mercenaries: { M: { name: "[ms]Raheir" } } };
  const prof = (name, steps, more) => ({ name, class: 0, items: {}, skillTree: { steps }, ...more });
  const run = (...profiles) => D4.convertMaxroll({ name: "G", data: JSON.stringify({ profiles, items: {}, activeProfile: 0 }) }, { data, pt: T, en: T }, cat, "", "");
  const seq = (p) => p.steps.map((s) => s.name + ": " + s.pts.map((x) => x.n + (x.m && "/" + x.m) + " " + x.r + (x.c < 0 ? " devolve" : "")).join(", "));
  const plainList = run(prof("Fim", [{ data: { 1: 1 } }], { mercenary: { id: "M", tree: [7, 5], support: "M", supportSkills: ["X", "B"] } }), prof("Subida", [{ name: "Início", data: [1, 2] }, { name: "Tudo", data: [2, 2, 3, 1] }], { hidden: true }));
  assert.equal(plainList.variants.length, 1); assert.equal(plainList.paths.length, 1); assert.ok(plainList.paths[0].sorted);
  assert.deepEqual(seq(plainList.paths[0]), ["Início: Arco 1, Bola 1", "Tudo: Bola 3, Bola/Ferocidade 1, Arco 2"]);
  assert.equal(plainList.paths[0].steps[1].pts[0].c, 2);
  assert.deepEqual(plainList.variants[0].merc, { id: "M", nodes: [7, 5], support: "M", skill: "X", call: "Bola" });
  // Listas que repetem o que já foi feito
  const rep = run(prof("x", [{ name: "a", data: [2, 3] }, { name: "b", data: [2, 3, 1, 1] }])).paths[0];
  assert.deepEqual(seq(rep), ["a: Bola 1, Bola/Ferocidade 1", "b: Arco 2"]);
  // Fotos por etapa: ordem pelo nível, e ponto devolvido vem primeiro
  const shot = run(prof("x", [{ name: "a", data: { 1: 2 } }, { name: "b", data: { 1: 0, 2: 4, 3: 1 } }])).paths[0];
  assert.equal(shot.sorted, false); assert.deepEqual(seq(shot), ["a: Arco 2", "b: Arco 0 devolve, Bola 1, Bola/Ferocidade 1, Bola 4"]);
  assert.deepEqual(D4.normalize(JSON.parse(JSON.stringify(shot && plainList))).paths, plainList.paths);
});
