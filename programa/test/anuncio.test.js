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
test("relato: as linhas do item, sem quem vende", () => { const l = L.sample(rows("VE Vendedor\nAnunciado há 2 minutos\nAnel\nLegendary Ring\n900 Item Power\n*+5% Critical Strike Chance\nRequires Level 70\nVendedor")); assert.deepEqual(l, ["Anel", "Legendary Ring", "900 Item Power", "*+5% Critical Strike Chance"]); });
// O site em português, como no print de 02/01: vendedor em cima, tipo em duas linhas e números em formato americano
const dagger = "VE Vendedor\nAnunciado há 2 minutos\nde Exorcismo\nAncestral Horádrico Lendário\nAdaga\n900 Poder do item\n1,726 Dano por segundo\n[1,152 - 1,726] Dano por acerto\n1.20 Ataques por segundo (Very Fast)\n+115 de dano de arma\n*+790 de vida ao matar\nx22% de multiplicador de dano de vulnerabilidade\n+1,400 de vida máxima\nRequer nível 70";
test("anúncio em português", () => {
  const r = read(dagger + "\nPreço exato\n500,000,000"); assert.equal(r.name, "Aspecto: de Exorcismo"); assert.equal(r.type, "Adaga Lendária Ancestral Horádrica"); assert.equal(r.power, 900); assert.deepEqual(r.affixes.map((a) => a.t + (a.ga ? "*" : "")), ["+115 de dano de arma", "790 de vida ao matar*", "x22% de multiplicador de dano de vulnerabilidade", "+1.400 de vida máxima"]); assert.deepEqual(r.offer, { ask: 5e8, offers: false }); assert.ok(!/Vendedor|há 2/.test(JSON.stringify(r)));
  const u = read("VE Vendedor\nAnunciado há 3 minutos\nObra-prima de Ramaladni\nAncestral Único Espada\n900 Poder do item\n+113 de dano de arma\n*+225 de Força\n*+25 de máximo de Recurso\nAceitando ofertas"); assert.equal(u.en, "Ramaladni's Magnum Opus"); assert.equal(u.type, "Espada Única Ancestral"); assert.equal(ga(u), 2); assert.ok(u.affixes.some((a) => a.t === "+25 de recurso máximo" && a.ga)); assert.ok(u.offer.offers);
});
test("afixo que não existe no catálogo fica avisado, e preço que não entendi não é inventado", () => { const r = read(dagger + "\nx40% de coisa inventada"); assert.equal(r.offer.lost, undefined); const q = read(dagger.replace("+1,400 de vida máxima", "x40% de bônus inventado pelo teste")); assert.equal(q.offer.lost, 1); assert.deepEqual([q.offer.ask, q.offer.offers], [0, false]); });
test("preço escrito de vários jeitos", () => { for (const [s, n] of [["Exact Price\n500,000,000", 5e8], ["Preço: 1.5B", 15e8], ["Preço exato\n20 mi", 2e7], ["Price\n1,250,000 gold", 125e4], ["Preço\nCombinar", 0]]) assert.equal(L.price(rows(s)).ask, n, s); });
test("nome do afixo para o filtro em português", () => { assert.equal(L.barePt("+6,25% de chance de acerto crítico"), "chance de acerto crítico"); assert.equal(L.barePt("x28% de multiplicador de dano de vulnerabilidade"), "multiplicador de dano de vulnerabilidade"); });
