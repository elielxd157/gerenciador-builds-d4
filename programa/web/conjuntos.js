"use strict";
// Conjuntos do Talismã e itens horádricos (temporada 16). Um anel ou colar horádrico soma 1 na contagem de um conjunto;
// uma arma ou armadura horádrica traz um efeito que só vale com o primeiro bônus do conjunto ligado.
(function (root) {
  const node = typeof module !== "undefined" && module.exports, SETS = node ? require("./conjuntos-dados.js") : root.CONJUNTOS;
  const fold = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), letters = (s) => fold(s).replace(/['’]/g, "").replace(/[^a-z]+/g, " ").trim();
  const grams = (s) => { const t = ` ${s} `, out = []; for (let i = 0; i < t.length - 1; i++) out.push(t.slice(i, i + 2)); return out; };
  const like = (a, b) => { const x = grams(a), y = grams(b), left = [...y]; let n = 0; for (const g of x) { const i = left.indexOf(g); if (i >= 0) { left.splice(i, 1); n++; } } return (2 * n) / (x.length + y.length || 1); };
  // O jogo em português chama este conjunto de um jeito no amuleto e de outro na linha do item
  const ALSO = { "Correntes do Horizonte": "Correntes de Horazon" };
  const names = SETS.flatMap((s) => [...new Set([s.p, s.e, ALSO[s.p]].filter(Boolean))].map((n) => ({ s, k: letters(n) })));
  // Nome do amuleto → conjunto. Em português, um amuleto de Carne de Abadom tem o nome de um de Fulcro de Mefis: fica null, em dúvida
  const pieces = new Map(); for (const s of SETS) for (const n of s.m) { const k = letters(n); pieces.set(k, pieces.has(k) && pieces.get(k) !== s ? null : s); }
  // Qual conjunto tem este nome? Aceita uma letra lida errada, mas não adivinha
  function byName(text) {
    const t = letters(text); if (t.length < 5) return null;
    const exact = names.find((x) => x.k === t); if (exact) return exact.s;
    return near(names.map((x) => ({ s: x.s, v: like(x.k, t) })), 0.8, 0.08);
  }
  const isCount = (text) => /contagem d[oe] conjunto|set (bonus )?count/.test(letters(text));
  const countLine = (s) => `+1 na contagem do conjunto ${s.p}`;
  // O que uma linha horádrica diz: { s, n: 1 } soma na contagem; { s, t } é o efeito de arma ou armadura
  function line(text) {
    if (isCount(text)) { const k = letters(text).replace(/^.*?(contagem d[oe] conjunto|set (bonus )?count( (to|of|for))?) ?/, "").replace(/ (e possivel equipar|you may equip).*$/, ""), s = byName(k); return s ? { s, n: 1 } : null; }
    const m = /^([^:]{5,60}):\s*(.+)$/s.exec(String(text || "")), s = m && byName(m[1]); return s ? { s, t: m[2].trim() } : null;
  }
  // O texto de sempre, com o nome do conjunto escrito certo
  const tidy = (text) => { const x = line(text); return !x ? text : x.n ? countLine(x.s) : `${x.s.p}: ${x.t}`; };
  // As duas linhas dizem a mesma coisa? O número do efeito muda de peça para peça
  function sameLine(a, b) { const x = line(a), y = line(b); return !x || !y ? letters(a) === letters(b) : x.s === y.s && (x.n ? !!y.n : !y.n && letters(x.t) === letters(y.t)); }
  const near = (l, min, gap) => { l.sort((a, b) => b.v - a.v); const next = l.find((x) => x.s !== l[0].s); return l[0].v >= min && (!next || l[0].v - next.v > gap) ? l[0].s : null; };
  const pieceSet = (n) => { const k = letters(n); return k.length < 6 ? null : pieces.has(k) ? pieces.get(k) : near([...pieces].filter(([, s]) => s).map(([p, s]) => ({ s, v: like(p, k) })), 0.86, 0.06); };
  // De que conjunto é um amuleto do Talismã
  function ofCharm(it) {
    const m = /^(?:conjunto|set): (.+)$/im.exec(it.desc || "");
    return (it.set && byName(it.set)) || (m && byName(m[1])) || [it.orig, it.name, it.en].map(pieceSet).find(Boolean) || null;
  }
  // O Selo da Mente de Diamante pede um amuleto a menos em cada bônus
  const LESS = /reduz o numero de amuletos necessarios|reduces the number of charms/;
  const lessOf = (seal) => !!seal && (/^(selo da mente de diamante|seal of the diamond mind)$/.test(letters(seal.orig || seal.name)) || [seal.desc, ...(seal.affixes || []).map((a) => a.t), ...(seal.plus || [])].some((t) => LESS.test(letters(t))));
  // Conta os conjuntos de um equipamento (espaço → peça). on: o bônus está ligado; next: o próximo e quanto falta
  function count(gear) {
    const out = new Map(), at = (s) => out.get(s) || out.set(s, { s, charms: [], jewels: [], lines: [], n: 0 }).get(s), less = lessOf(gear?.seal) ? 1 : 0;
    for (const [slot, it] of Object.entries(gear || {})) {
      if (!it) continue;
      const own = /^charm/.test(slot) && ofCharm(it); if (own) at(own).charms.push(slot);
      if (slot !== "seal") for (const t of it.plus || []) { const x = line(t); if (!x) continue; if (x.n) at(x.s).jewels.push(slot); else at(x.s).lines.push({ slot, t: x.t }); }
    }
    for (const x of out.values()) {
      x.n = x.charms.length + x.jewels.length; x.less = less;
      x.bonus = x.s.b.map(([need, t]) => { const n = Math.max(2, need - less); return { need: n, t, on: x.n >= n }; });
      const next = x.bonus.find((b) => !b.on); x.next = next ? { need: next.need, left: next.need - x.n } : null; x.on = x.bonus.some((b) => b.on);
    }
    return [...out.values()].sort((a, b) => b.n - a.n || b.lines.length - a.lines.length);
  }
  // Os conjuntos deste equipamento
  const used = (gear) => new Set(count(gear).filter((x) => x.n > 0).map((x) => x.s));
  // Anel ou colar lendário da build sem linha horádrica marcada no guia: a linha de joia é sempre o +1 de um conjunto, então serve o dos
  // conjuntos que os amuletos da build usam, primeiro o que tem mais. Em arma e armadura o efeito varia, e aí não há o que dizer
  function jewelHint(w, slot, gear) {
    if (!/^(amulet|ring[12])$/.test(slot || "") || w?.rarity !== "legendary" || (w.plus || []).some((t) => line(t)?.n)) return [];
    return count(gear).filter((x) => x.charms.length).sort((a, b) => b.charms.length - a.charms.length).map((x) => x.s);
  }
  // O que a peça em uso dá a um conjunto e a outra não dá: trocar pode desligar um bônus. Se a build usa outros conjuntos, não importa
  function lost(worn, it, gear, slot, want) {
    if (!worn?.plus?.length) return null;
    const asked = used(want), now = count({ ...gear, [slot]: worn }), then = count({ ...gear, [slot]: it });
    for (const a of now) { if (asked.size && !asked.has(a.s)) continue; const b = then.find((x) => x.s === a.s), off = a.bonus.filter((x, i) => x.on && !b?.bonus[i].on); if (off.length) return { s: a.s, need: off[0].need }; }
    return null;
  }
  // Item horádrico de um conjunto que a pessoa ou alguma build usa. Sem conhecer nenhum conjunto, qualquer um conta: sure diz se é certeza
  function wantedBy(it, gears) {
    const l = (it.plus || []).map(line).filter(Boolean); if (!l.length || /^(seal|charm)$/.test(it.cat)) return null;
    const uses = new Set(gears.filter(Boolean).flatMap((g) => [...used(g)])), x = l.find((y) => !uses.size || uses.has(y.s)); return x ? { set: x.s.p, one: !!x.n, sure: uses.size > 0 } : null;
  }
  const api = { SETS, byName, isCount, countLine, line, sameLine, tidy, jewelHint, ofCharm, count, used, lost, wantedBy };
  if (node) module.exports = api; else root.CONJ = api;
})(typeof window !== "undefined" ? window : globalThis);
