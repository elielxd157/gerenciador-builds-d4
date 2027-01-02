"use strict";
// Anúncios do diablo.trade: links de busca e o texto de um anúncio virando item. Sem tela e sem rede, para poder testar.
(function (root, make) { if (typeof module === "object" && module.exports) module.exports = make(require("./personagem.js")); else root.LISTING = make(root.CHAR); })(typeof self !== "undefined" ? self : this, function (CHAR) {
  const HOME = "https://diablo.trade/listings/items";
  // "Yen's Blessing" vira "yens-blessing", como nos links do site
  const slug = (n) => String(n || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/['’`]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  // Só os tipos de uma palavra: não sei como o site escreve os outros no link, e um nome errado esvazia a lista
  const KIND = { helm: "helm", gloves: "gloves", pants: "pants", boots: "boots", amulet: "amulet", ring: "ring" };
  const WORD = [[/^varinha/, "wand"], [/^cajado/, "staff"], [/^foco/, "focus"], [/^totem/, "totem"], [/^escudo/, "shield"], [/^adaga/, "dagger"], [/^arco/, "bow"], [/^besta/, "crossbow"]];
  function searchLink(want, slot) {
    if (CHAR.isUnique(want)) return want.en ? `${HOME}?uniqueItem=${slug(want.en)}` : HOME;
    const t = CHAR.fold(want.type || ""), k = KIND[String(slot || "").replace(/\d+$/, "")] || WORD.find(([r]) => r.test(t))?.[1];
    return k ? `${HOME}?equipment=${k}` : HOME;
  }
  const isOurs = (u) => /^https:\/\/diablo\.trade\//.test(u || "");
  // Uma busca que vale guardar: a lista de anúncios com algum filtro
  const isSearch = (u) => { try { const x = new URL(u); return isOurs(u) && /^(\/[a-z]{2}(-[a-z]{2})?)?\/listings(\/|$)/i.test(x.pathname) && [...x.searchParams.keys()].some((k) => k !== "cursor" && x.searchParams.get(k)); } catch { return false; } };
  const clean = (u) => { const x = new URL(u); x.searchParams.delete("cursor"); return x.href; };

  // O site mostra o item em inglês ou em português, sempre com os números em formato americano
  const POWER = /item power|poder d[eo] item/i, NEAR = /(\d{3,4})\s*(?:item power|poder d[eo] item)|(?:item power|poder d[eo] item)\s*:?\s*(\d{3,4})/i;
  const KINDS = /(?<!\p{L})(legendary|unique|mythic|rare|magic|common|set|ancestral|lend[áa]ri[oa]s?|[úu]nic[oa]s?|m[íi]tic[oa]s?|rar[oa]s?|m[áa]gic[oa]s?|comu(m|ns)|de conjunto|ancestrais|hor[áa]dric[oa]s?)(?!\p{L})/iu;
  const END = /^(exact price|taking offers|price|requires level|sold|listed\b|make (an )?offer|buy now|pre[çc]o|(aceit|receb)\S* (ofertas|propostas)|ofertas|fazer (uma )?(oferta|proposta)|requer (o )?n[íi]vel|n[íi]vel (necess|requer|exig|m[íi]n)|vendido|anunciado\b|comprar)/i;
  // Número sozinho na linha, como o site escreve o preço: "500,000,000", "1.5B", "20 mi"
  const gold = (t) => { const m = t.match(/(\d[\d.,]*)\s*(k|mil(?!h)|m|mi|milh\S*|million|b|bi|bilh\S*|billion)?(?!\p{L})/iu); if (!m) return 0; const u = (m[2] || "").toLowerCase(), x = !u ? 1 : /^(k|mil)$/.test(u) ? 1e3 : u[0] === "b" ? 1e9 : 1e6; return Math.round(u ? parseFloat(m[1].replace(/,(?=\d{3})/g, "").replace(",", ".")) * x : +m[1].replace(/\D/g, "")) || 0; };
  // O preço vem no nome "Exact Price" ou logo abaixo dele. Sem preço, quem vende pode aceitar propostas
  function price(rows) {
    const EXACT = /exact price|^(pre[çc]o|price)/i, at = rows.findLastIndex(([t]) => EXACT.test(t)), l = at < 0 ? [] : rows.slice(at, at + 4).map(([t]) => t.replace(/^\D*?(exact price|pre[çc]o( \p{L}+)?|price)\s*:?/iu, ""));
    for (const t of l) { if (!/^\D{0,4}\d[\d.,]*\s*\p{L}*\W*(\p{L}+)?$/u.test(t.trim())) continue; const n = gold(t); if (n > 0) return { ask: n, offers: false }; }
    return { ask: 0, offers: rows.some(([t]) => /taking offers|aceit\S* (ofertas|propostas)|receb\S* (ofertas|propostas)|^ofertas$/i.test(t)) };
  }
  const isType = (t) => KINDS.test(t) && !/\d/.test(t);
  // Onde estão o nome, o tipo e o poder. Acima do nome vêm quem vende e há quanto tempo: isso não entra no item
  function spot(l) {
    const pw = l.findIndex((t) => POWER.test(t) && /\d{3}/.test(t)), at = pw >= 0 ? pw : l.findIndex((t) => POWER.test(t)); if (at < 0) return null;
    const n = pw >= 0 ? l[pw].match(NEAR) : [l[at - 1], l[at + 1]].map((t) => (t || "").match(/^()(\d{3,4})$/)).find(Boolean); if (!n) return null;
    const rest = pw >= 0 ? l[pw].replace(n[0], " ").trim() : "", kind = l.findLastIndex((t, i) => i < at && isType(t)), head = (i) => /\p{L}{2}/u.test(l[i] || "") && !/^(wts|wtb|new|sold|novo|vendido)$|^(listed|anunciado)\b/i.test(l[i]);
    const type = kind >= 0 ? l.slice(kind, at).filter((t) => !/\d/.test(t)).join(" ") : isType(rest) ? rest : "", end = kind >= 0 ? kind : at; let name = end - 1; while (name >= 0 && /^\d{3,4}$/.test(l[name])) name--;
    return { at, pw, power: n[1] || n[2], type, name: head(name) ? name : -1, first: head(name) ? name : end };
  }
  // "Ancestral Horádrico Lendário Adaga", do site, na ordem do jogo: "Adaga Lendária Ancestral Horádrica"
  function gameType(t) {
    if (!/lend[áa]ri|[úu]nic|m[íi]tic|rar[oa]|m[áa]gic|comum|conjunto|hor[áa]dric/i.test(t)) return t;
    const said = (r) => r.test(CHAR.fold(t)), noun = t.split(/\s+/).filter((w) => !/^(ancestra(l|is)|(horadric|lendari|unic|mitic|rar|magic)[oa]s?|comu(m|ns))$/.test(CHAR.fold(w))).join(" ").replace(/\s*\bde conjunto\b/i, "").trim(); if (!noun) return t;
    const k = CHAR.fold(noun).split(" ")[0], many = /s$/.test(k), her = /^(foice|haste)$|as?$/.test(k), end = (w) => w + (her ? "a" : "o") + (many ? "s" : "");
    const r = [[/mitic/, "Mític"], [/unic/, "Únic"], [/lendari/, "Lendári"], [/\brar[oa]/, "Rar"], [/magic/, "Mágic"]].filter(([x]) => said(x)).map(([, w]) => end(w));
    return [noun[0].toUpperCase() + noun.slice(1), said(/conjunto/) && "de Conjunto", ...r, said(/comum|comuns/) && (many ? "Comuns" : "Comum"), said(/ancestra/) && (many ? "Ancestrais" : "Ancestral"), said(/horadric/) && end("Horádric")].filter(Boolean).join(" ");
  }
  // O leitor de itens espera o nome em maiúsculas, o tipo embaixo e o poder depois, como no jogo
  function shape(rows) {
    const l = rows.map(([t]) => t), s = spot(l); if (!s || (s.name < 0 && !s.type)) return null;
    let body = l.slice(s.at + 1).filter((t, i) => !(i === 0 && /^\d{3,4}$/.test(t))); const end = body.findIndex((t) => END.test(t)); if (end >= 0) body = body.slice(0, end);
    return [s.name >= 0 ? l[s.name].toUpperCase() : "?", gameType(s.type) || "Legendary Item", `${s.power} Item Power`, ...body];
  }
  // As palavras, sem a ordem: o site escreve "máximo de Recurso", e o jogo, "recurso máximo"
  const bag = (t) => CHAR.fold(t || "").replace(/\[[^\]]*\]/g, " ").match(/[a-z]{3,}/g)?.sort().join(" ") || "", nums = (t) => (String(t || "").match(/\d[\d.,]*/g) || []).map((n) => n.replace(/\D/g, "")).join();
  const sameLine = (t, a) => { const b = bag(t); return !!b && (b === bag(a.t) || b === bag(a.en)); };
  const AFFIX = /^[+x×]\s?\d|^\d[\d.,]*%/i, BASE = /damage per|attacks per|dano por (segundo|golpe|acerto)|ataques por/i;
  function read(rows, ix) {
    const lines = shape(rows), it = lines && CHAR.settle(CHAR.parseItem(lines, ix)); if (!it || !CHAR.readable(it)) return null;
    // O nome de um lendário no site é só o do aspecto: "de Exorcismo"
    if (it.rarity === "legendary" && !it.desc) { const k = bag(lines[0]), a = k && ix.aspects.find((x) => bag(x.p) === k || bag(x.e) === k); if (a) Object.assign(it, { name: "Aspecto: " + a.p, en: a.e, desc: a.d }); }
    // Com a estrela na página, vale só ela. Sem nenhuma, fica o que os números já diziam
    if (rows.some(([, g]) => g)) for (const a of it.affixes) a.ga = false;
    for (const [t, g] of rows) if (g) { const l = it.affixes.filter((x) => !x.ga), a = l.find((x) => sameLine(t, x)) || l.find((x) => x.en && nums(x.t) && nums(t) === nums(x.t)); if (a) a.ga = true; }
    // Afixos da página que não consegui ligar a nenhum do jogo. Sem eles, não dá para dizer que o item não serve
    const lost = lines.slice(3).filter((t) => AFFIX.test(t) && !BASE.test(t) && !(it.base && nums(it.base) === nums(t)) && !(it.plus || []).some((p) => nums(p) === nums(t)) && !it.affixes.some((a) => a.en && (sameLine(t, a) || nums(a.t) === nums(t)))).length - it.sockets.length;
    return Object.assign(it, { offer: { ...price(rows), ...(lost > 0 && { lost }) } });
  }
  // As linhas do item, sem quem vende e sem o que vem depois, para relatar uma leitura errada
  const sample = (rows) => { const l = rows.map(([t, g]) => (g ? "*" : "") + t), s = spot(rows.map(([t]) => t)); if (!s) return []; const own = l.slice(Math.max(0, s.first)), n = own.findIndex((t) => END.test(t)); return own.slice(0, n < 0 ? 18 : Math.min(n, 18)); };
  // O nome do afixo para o filtro do site em português: "+6,25% de chance de acerto crítico" vira "chance de acerto crítico"
  const barePt = (t) => t.replace(/\([^)]*\)/g, " ").replace(/[+x×]?\s*\d[\d.,]*\s*%?/g, " ").replace(/\s+/g, " ").trim().replace(/^(de|do|da) /, "");
  return { barePt, sample, HOME, slug, searchLink, isOurs, isSearch, clean, price, shape, read };
});
