"use strict";
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path"), C = require("../web/personagem.js");
const cat = JSON.parse(fs.readFileSync(path.join(__dirname, "../web/catalog.json"), "utf8")), ix = C.prepare(cat), read = (l) => C.parseItem(l, ix);
const real = [...require("./amostras/parser_equipment.json"), ...require("./amostras/parser_charms.json"), ...require("./amostras/parser_seals.json")];
const WAND = ["MAGIA EQUIPADA", "Varinha Rara", "Poder do item: 252", "56 Dano por segundo", "[38 - 56] de dano por acerto", "◆ +20 da vida máxima [17 - 22]", "◆ x3% de multiplicador de todo o dano", "[3-5]%", "◆ x9% de multiplicador de dano ao", "longo do tempo [6 - 9]%", "⚒ P +8% de dano [5 - 10]%"], END = ["Nível necessário: 22", "Vinculado à conta", "Valor de venda: 1.594"];
const wand = (...l) => read([...WAND, ...l, ...END]);

test("catálogo: toda gema e toda runa tem nome e imagem, e cada valor é de um grau só", () => {
  assert.equal(cat.gems.length, 8);
  for (const g of cat.gems) for (const l of g.l) assert.ok(l.p && l.e && l.g > 0, l.e);
  for (const g of cat.gems.filter((x) => x.t.length)) { assert.equal(g.l.length, 8); for (let n = 0; n < 3; n++) assert.equal(new Set(g.l.map((l) => l.v[n])).size, 8, g.k + n); }
  for (const r of cat.runes) assert.ok(r.g > 0 && /^[ri]$/.test(r.k), r.e);
});
test("descrições reais do jogo: gemas e engastes vazios, e nada onde não há", () => {
  const got = Object.fromEntries(real.map((c) => read(c.input)).filter((x) => x?.sockets.length).map((x) => [x.orig, x.sockets]));
  assert.deepEqual(got, {
    "BLOOD ARTISANS CUIRASS": ["vazio"], "HARLEQUIN CREST": ["Topázio Real", "Topázio Impecável"], "CONCEITED DREAD SHIELD": ["vazio"], "CORPSE RENDER": ["vazio"], "FOE SCAR": ["vazio"],
    "THE GRANDFATHER": ["Caveira Impecável", "Caveira Impecável"], "ASCENDANT QUARTERSTAFF OF UNYIELDING HITS": ["vazio"], "LIMBIC BOUNDARY OF THE RABID BEAST": ["Diamante Impecável"], "SHEPHERDS DEATHLINGS EYELET": ["vazio"],
  });
});
test("em português: vazio, gema em uma ou duas linhas e com restos do ícone", () => {
  for (const l of [["⚒ (O Engaste vazio"], ["Engaste vazio"], ["◈ Engaste vazio"]]) { const w = wand(...l); assert.deepEqual([w.sockets, w.socks, w.affixes.length], [["vazio"], true, 4], l[0]); }
  for (const l of [["x16% de multiplicador de dano elétrico"], ["◈ x16% de multiplicador de dano", "elétrico"], ["⚒ O x16% de multiplicador de dano elétrico |"], ["◈ é x16% de multiplicador de dano elétrico"], ["(4)x16% de multiplicador de dano |", "elétrico", "ANIVEI LITATSDALIV. 44"]]) { const w = wand(...l); assert.deepEqual([w.sockets, w.affixes.length], [["Topázio Lascado"], 4], l.join(" / ")); }
  // Linha com jeito de gema que não dá para reconhecer: não diz que a peça não tem engaste
  for (const l of ["x17% de multiplicador de dano elétrico", "x16% de mu tipl cador do dano e"]) assert.equal(wand(l).socks, undefined, l);
  assert.deepEqual([wand().socks, wand().sockets], [true, []]);
  // Todo grau de toda gema, na arma, no elmo e no anel
  const kinds = [["Varinha Lendária", 0], ["Elmo Lendário", 1], ["Anel Lendário", 2]];
  for (const [type, n] of kinds) for (const g of cat.gems.filter((x) => x.t.length)) for (const x of g.l) {
    const it = read(["PEÇA DE TESTE", type, "Poder do item: 500", "◆ +40 de vida máxima [30 - 50]", "◆ 5% de redução de recarga [4 - 6]%", g.t[n][0].replace("#", x.v[n].toLocaleString("pt-BR")), "Engaste vazio", "Nível necessário: 30"]);
    assert.deepEqual([it.sockets, it.affixes.length], [[x.p, "vazio"], 2], type + " " + x.p);
  }
});
test("afixo igual ao efeito de uma gema continua afixo", () => {
  const ring = (l) => read(["ANEL DE TESTE", "Anel Raro", "Poder do item: 500", "◆ +40 de vida máxima [30 - 50]", ...l, "Nível necessário: 30"]);
  let r = ring(["◆ +250 de resistência a todos os elementos [200 - 260]"]); assert.deepEqual([r.sockets, r.affixes.length], [[], 2]); // mostra o intervalo
  r = ring(["◆ +251 de resistência a todos os elementos"]); assert.deepEqual([r.sockets, r.affixes.length], [[], 2]); // não é valor de gema
  // Sem nenhum intervalo à vista não dá para separar: não arrisca
  r = read(["ANEL DE TESTE", "Anel Raro", "Poder do item: 500", "+40 de vida máxima", "+250 de resistência a todos os elementos", "Nível necessário: 30"]); assert.deepEqual([r.sockets, r.affixes.length], [[], 2]);
  // Luvas e botas não têm engaste
  r = read(["LUVAS DE TESTE", "Luvas Raras", "Poder do item: 500", "◆ +40 de vida máxima [30 - 50]", "◆ 60 de Inteligência", "Nível necessário: 30"]); assert.deepEqual([r.sockets, r.affixes.length], [[], 2]);
});
test("trecho do poder lendário não vira gema; descrição cortada não diz nada", () => {
  const amulet = (l, end = ["Nível necessário: 30"]) => read(["COLAR DE TESTE", "Amuleto Lendário", "Poder do item: 500", "◆ +40 de vida máxima [30 - 50]", ...l, ...end]);
  let a = amulet(["Ao lançar uma habilidade, você ganha", "+250 de resistência a todos os elementos", "por 4 segundos, até o máximo de 3 vezes.", "+125 de resistência a todos os elementos"]); assert.deepEqual(a.sockets, ["Diamante Impecável"]);
  a = amulet([], []); assert.equal(a.socks, undefined);
  a = amulet(["Engaste vazio"], []); assert.deepEqual([a.socks, a.sockets], [true, ["vazio"]]);
});
test("runas: pelo nome ou pelo texto, sem contar duas vezes", () => {
  const helm = (...l) => read(["ELMO DE TESTE", "Elmo Lendário", "Poder do item: 500", "◆ +40 de vida máxima [30 - 50]", ...l, "Nível necessário: 30"]), r = (e) => cat.runes.find((x) => x.e === e);
  assert.deepEqual(helm("Cem", "Ceh").sockets, ["Cem", "Ceh"]);
  assert.deepEqual(helm(r("Tam").d, r("Ceh").d).sockets, [r("Tam").p, r("Ceh").p]);
  assert.deepEqual(helm("Tam", r("Tam").d, "Ceh", r("Ceh").d).sockets, [r("Tam").p, r("Ceh").p]);
});
test("peça já guardada: aprende os engastes, conserta gema anotada como afixo e registra só a troca", () => {
  const it = wand("x16% de multiplicador de dano elétrico"), old = { ...wand("Engaste vazio"), sockets: [], affixes: [...structuredClone(it.affixes), { t: "x16% de multiplicador de dano elétrico", en: "", k: "e", ga: false }] }; delete old.socks;
  const me = (x) => ({ gear: { weapon1: structuredClone(x) }, skills: [] }), say = { slot: () => "Arma", board: String, skill: String };
  assert.equal(C.sockSig(old), ""); const was = me(old); assert.ok(C.plug(old, it, ix)); assert.deepEqual([old.sockets, old.socks, old.affixes.length], [["Topázio Lascado"], true, 4]); assert.ok(!C.plug(old, it, ix));
  const other = { ...wand(), sockets: [], affixes: [...structuredClone(it.affixes), { t: "x16% de multiplicador de dano do tipo Eletricidade", en: "", k: "e", ga: false }] }; delete other.socks;
  assert.ok(C.covers(other, it)); assert.ok(C.plug(other, it, ix)); assert.deepEqual(other.affixes.map((x) => x.t), it.affixes.map((x) => x.t));
  assert.ok(!C.diff(C.snap(was), C.snap(me(old)), say).some((x) => /engaste/.test(x.t)));
  const now = wand("x18% de multiplicador de dano elétrico"), d = C.diff(C.snap(me(old)), C.snap(me(now)), say); assert.deepEqual(d.map((x) => x.t), ["Arma, MAGIA EQUIPADA: engastes agora com Topázio, antes com Topázio Lascado"]);
  // Engaste não some: ler menos que antes é leitura ruim
  const none = wand(); assert.ok(!C.plug(now, none, ix)); assert.deepEqual([now.sockets, C.carry(now, none).sockets], [["Topázio"], ["Topázio"]]);
  assert.ok(C.plug(now, wand("Engaste vazio"), ix)); assert.deepEqual(now.sockets, ["vazio"]);
  // Leitura que não viu os engastes não apaga os que já se sabia
  const blind = wand(); delete blind.socks; blind.sockets = []; assert.deepEqual(C.carry(now, blind).sockets, ["vazio"]);
});
