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
  const isSearch = (u) => { try { const x = new URL(u); return isOurs(u) && x.pathname.startsWith("/listings") && [...x.searchParams.keys()].some((k) => k !== "cursor" && x.searchParams.get(k)); } catch { return false; } };
  const clean = (u) => { const x = new URL(u); x.searchParams.delete("cursor"); return x.href; };

  const POWER = /\bitem power\b/i, KINDS = /\b(legendary|unique|mythic|rare|magic|common|set|ancestral)\b/i, END = /^(exact price|taking offers|price|requires level|sold|listed\b|make offer|buy now)/i;
  // O preço vem abaixo de "Exact Price"; em "Taking Offers" quem vende espera propostas
  function price(rows) {
    const at = rows.findIndex(([t]) => /exact price/i.test(t)); if (at < 0) return { ask: 0, offers: rows.some(([t]) => /taking offers/i.test(t)) };
    for (const [t] of rows.slice(at, at + 4)) { const m = t.replace(/exact price:?/i, "").match(/\d[\d.,]*\s*(k|m|b|mil|million|billion)?\b/i); if (m) { const u = (m[1] || "")[0]?.toLowerCase(), n = u ? parseFloat(m[0].replace(/,/g, "")) * { k: 1e3, m: 1e6, b: 1e9 }[u] : +m[0].replace(/[^\d]/g, ""); if (n > 0) return { ask: Math.round(n), offers: false }; } }
    return { ask: 0, offers: false };
  }
  // O leitor de itens espera o nome em maiúsculas, o tipo embaixo e o poder depois, como no jogo
  function shape(rows) {
    const l = rows.map(([t]) => t), pw = l.findIndex((t) => POWER.test(t) && /\d{3}/.test(t)); let at = pw, num = pw >= 0 ? l[pw] : "";
    if (at < 0) { at = l.findIndex((t) => POWER.test(t)); const n = [l[at - 1], l[at + 1]].find((t) => /^\d{3,4}$/.test(t || "")); if (at < 0 || !n) return null; num = n + " Item Power"; }
    const own = num.match(/(\d{3,4})\s*item power|item power\s*:?\s*(\d{3,4})/i), rest = own ? num.replace(own[0], " ").trim() : "";
    let head = l.slice(0, at).filter((t) => !/^\d{3,4}$/.test(t)); const kind = [...head.keys()].reverse().find((i) => KINDS.test(head[i])) ?? -1;
    const type = kind >= 0 ? head[kind] : KINDS.test(rest) ? rest : "", name = (kind >= 0 ? head.slice(0, kind) : head).filter((t) => /\p{L}{2}/u.test(t) && !/^(wts|wtb|new|sold|online|offline|softcore|hardcore|seasonal|eternal)$/i.test(t)).slice(-2).map((t) => t.toUpperCase());
    let body = l.slice(at + 1).filter((t, i) => !(i === 0 && /^\d{3,4}$/.test(t))); const end = body.findIndex((t) => END.test(t)); if (end >= 0) body = body.slice(0, end);
    if (!name.length && !type) return null;
    return [...(name.length ? name : ["?"]), type || "Legendary Item", `${own ? own[1] || own[2] : num.match(/\d{3,4}/)[0]} Item Power`, ...body];
  }
  const only = (t) => CHAR.fold(t).replace(/\[[^\]]*\]/g, "").replace(/[^a-z]+/g, " ").trim();
  function read(rows, ix) {
    const lines = shape(rows), it = lines && CHAR.settle(CHAR.parseItem(lines, ix)); if (!it || !CHAR.readable(it)) return null;
    // Com o desenho da estrela na página, vale só ele. Sem nenhum, fica o que os números já diziam
    if (rows.some(([, g]) => g)) for (const a of it.affixes) a.ga = false;
    for (const [t, g] of rows) if (g) { const k = only(t), a = it.affixes.find((x) => !x.ga && x.en && only(x.en) === k) || it.affixes.find((x) => !x.ga && x.en && (k.includes(only(x.en)) || only(x.en).includes(k))); if (a) a.ga = true; }
    return Object.assign(it, { offer: price(rows) });
  }
  // As linhas do item, sem o que vem depois (quem vende, há quanto tempo), para relatar uma leitura errada
  const sample = (rows) => { const n = rows.findIndex(([t]) => END.test(t)); return rows.slice(0, n < 0 ? 14 : Math.min(n, 14)).map(([t, g]) => (g ? "*" : "") + t); };
  return { sample, HOME, slug, searchLink, isOurs, isSearch, clean, price, shape, read };
});
