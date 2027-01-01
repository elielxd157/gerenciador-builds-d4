const test = require("node:test"), assert = require("node:assert"), C = require("../web/personagem.js"), L = require("../web/anuncio.js"), ix = C.prepare(require("../web/catalog.json"));
const rows = (s) => s.split("\n").map((t) => (t[0] === "*" ? [t.slice(1), 1] : [t, 0])), read = (s) => L.read(rows(s), ix), ga = (it) => it.affixes.filter((a) => a.ga).length;
test("lê um anúncio em inglês: nome, peça, poder, afixos e preço", () => {
  const r = read("Storm Chaser's Ring\nAncestral Legendary Ring\n900 Item Power\n+1,400 Maximum Life [1,226 - 1,450]\n*+5.0% Critical Strike Chance\n9.0% Cooldown Reduction\nRequires Level 70\nVendedor\nExact Price\n500,000,000");
  assert.equal(r.cat, "ring"); assert.equal(r.rarity, "legendary"); assert.equal(r.power, 900); assert.equal(r.affixes.length, 3); assert.match(r.affixes[0].t, /vida máxima/); assert.deepEqual(r.offer, { ask: 5e8, offers: false }); assert.ok(!JSON.stringify(r).includes("Vendedor"));
  const u = read("Harlequin Crest\nAncestral Unique Helm\nItem Power: 900\n20% Damage Reduction\n+4 to All Skills\nTaking Offers\nbob"); assert.equal(u.name, "Brasão da Arlequim"); assert.equal(u.cat, "helm"); assert.ok(u.offer.offers && !u.offer.ask);
});
test("afixo maior: com a estrela na página, vale só ela", () => {
  const body = (star) => `Storm Chaser's Ring\nAncestral Legendary Ring\n900 Item Power\n+5.0% Critical Strike Chance\n${star}x28% Vulnerable Damage Multiplier\n9.0% Cooldown Reduction\nRequires Level 70\nExact Price\n500,000,000`;
  const r = read(body("*")); assert.equal(ga(r), 1); assert.match(r.affixes.find((a) => a.ga).t, /vulnerab/);
});
test("o que não é anúncio não vira item", () => { for (const s of ["", "Item Power\nLegendary\nExact Price", "Displaying 500 results", "Items\nServices"]) assert.ok(!read(s)?.affixes?.length, s); });
test("endereços: só do site, e a busca guardada sem a página", () => {
  assert.equal(L.slug("Yen's Blessing"), "yens-blessing"); assert.equal(L.searchLink({ rarity: "unique", en: "Harlequin Crest" }, "helm"), L.HOME + "?uniqueItem=harlequin-crest"); assert.equal(L.searchLink({ rarity: "legendary", type: "Anel" }, "ring2"), L.HOME + "?equipment=ring");
  assert.ok(L.isOurs(L.HOME) && !L.isOurs("https://evil.com/") && !L.isOurs("javascript:alert(1)")); assert.ok(!L.isSearch(L.HOME + "?cursor=2") && L.isSearch(L.HOME + "?equipment=ring&cursor=2")); assert.equal(L.clean(L.HOME + "?cursor=2&equipment=ring"), L.HOME + "?equipment=ring");
});
test("relato: as linhas do item, sem quem vende", () => { const l = L.sample(rows("Anel\nLegendary Ring\n*+5% Critical Strike Chance\nRequires Level 70\nVendedor")); assert.deepEqual(l.slice(0, 3), ["Anel", "Legendary Ring", "*+5% Critical Strike Chance"]); assert.ok(!l.includes("Vendedor")); });
