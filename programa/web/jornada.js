"use strict";
// Jornada da temporada: o que já foi feito, o que o programa consegue conferir sozinho e o que mais ajuda a build. Só contas.
(function (root) {
  const fold = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const LEVELS = ["common", "magic", "rare", "legendary", "set", "unique", "mythic"], atLeast = (it, r) => LEVELS.indexOf(it.rarity) >= LEVELS.indexOf(r);
  const ancient = (it) => /\bancestra(l|is)\b/.test(fold(it.type)), hora = (it) => /\bhoradric[oa]s?\b/.test(fold(it.type)) && !/^(seal|charm)$/.test(it.cat);
  const BOTH = /duas maos|two-handed|arma de haste|polearm|cajado|staff|bastao|\barco\b|\bbow\b|\bbesta\b(?! de mao)|glaive/;
  const BODY = ["helm", "chest", "gloves", "pants", "boots", "amulet", "ring1", "ring2"];
  // Espaços que a classe enche. null quando não dá para saber: faltou ler a arma
  function places(gear, cls) {
    if (cls === 2) return [...BODY, "weapon1", "weapon2", "weapon3", "weapon4"]; if (cls === 3) return [...BODY, "weapon1", "weapon2", "ranged"];
    return !gear.weapon1 ? null : BOTH.test(fold(gear.weapon1.type)) ? [...BODY, "weapon1"] : [...BODY, "weapon1", "offhand"];
  }
  const part = (it, k) => (k === "jewel" ? /^(ring|amulet)$/.test(it.cat) : k === "weapon" ? /^(weapon|ranged)$/.test(it.cat) : /^(helm|chest|gloves|pants|boots)$/.test(it.cat));
  // Quanto de uma regra o personagem lido já mostra: { n, of }. Só conta o que foi visto no jogo ou anotado no programa
  function seen([kind, a], n = 1, who, sets = []) {
    const gear = who.gear || {}, worn = Object.entries(gear).filter(([s]) => !/^(charm|seal)/.test(s)).map(([, it]) => it), all = [...worn, ...(who.bag || [])];
    switch (kind) {
      case "set": { const p = places(gear, who.cls), ok = (it) => !!it && (a === "ancestral" ? atLeast(it, "legendary") && ancient(it) : atLeast(it, a)); return p ? { n: p.filter((s) => ok(gear[s])).length, of: p.length } : { n: 0, of: 1 }; }
      case "charms": return { n: Math.min(a, Math.max(0, ...sets.map((x) => (x.bonus.some((b) => b.on && b.need >= a - (x.less || 0)) ? a : Math.min(a - 1, x.n))))), of: a };
      case "glyph": return { n: Math.min(n, Object.values(who.glyphs || {}).filter((v) => v >= a).length), of: n };
      case "quality": return { n: Math.min(n, all.filter((it) => it.q >= a).length), of: n };
      case "boss": return { n: (who.hunt || []).some((e) => e.b === a) ? 1 : 0, of: 1 };
      case "hora": return { n: all.some((it) => hora(it) && (!a || (ancient(it) && part(it, a)))) ? 1 : 0, of: 1 };
    }
    return { n: 0, of: 1 };
  }
  const parts = (x) => x.l || [[x.t, x.n || 1, x.s]], key = (x, i) => (x.l ? x.i + "." + i : x.i);
  // done: Set com os códigos feitos, dos objetivos inteiros (código) e das partes (código.número)
  const isDone = (done, x) => (x.l ? x.l.every((_, i) => done.has(key(x, i))) : done.has(x.i));
  const left = (done, x) => parts(x).map((p, i) => [p, key(x, i)]).filter(([, k]) => !done.has(k));
  // Marca ou desmarca um objetivo inteiro. no: o que a pessoa desmarcou, para a leitura não marcar de novo
  function flip(done, no, x, on = !isDone(done, x)) { for (let i = 0; i < parts(x).length; i++) { const k = key(x, i); if (on) { done.add(k); no.delete(k); } else { done.delete(k); no.add(k); } } }
  function flipPart(done, no, k) { if (done.delete(k)) no.add(k); else { done.add(k); no.delete(k); } }
  // Acrescenta o que a leitura mostra pronto. Nunca desmarca: trocar de peça depois não desfaz o objetivo
  function learn(J, done, no, who, sets) {
    const out = [];
    for (const r of J.ranks) for (const x of r.l) parts(x).forEach(([, n, s], i) => { const k = key(x, i); if (!s || done.has(k) || no.has(k)) return; const g = seen(s, n, who, sets); if (g.n >= g.of) { done.add(k); out.push(x); } });
    return [...new Set(out)];
  }
  const full = (done, r) => (r.need ? r.l.filter((x) => isDone(done, x)).length >= r.need : done.has(r.cap.i));
  // Classificação em que a pessoa está: a primeira que ainda não fechou
  const rankNow = (J, done) => { const i = J.ranks.findIndex((r) => !full(done, r)); return i < 0 ? J.ranks.length : i; };
  const worth = (x) => (x.h || 0) * 4 + (x.e || 0) + (x.m ? 20 : 0);
  // O que fazer primeiro: das classificações já abertas, o que dá pontos para a build; depois o que já está quase pronto
  function best(J, done, who, sets, n = 3) {
    const now = rankNow(J, done), near = (x) => { const l = left(done, x).filter(([p]) => p[2]); return l.length && l.length === left(done, x).length ? Math.max(...l.map(([p]) => { const g = seen(p[2], p[1], who, sets); return g.n / g.of; })) : 0; };
    return J.ranks.slice(0, now + 1).flatMap((r, i) => r.l.filter((x) => !isDone(done, x)).map((x) => ({ x, r: i, v: worth(x), near: near(x) }))).filter((o) => o.v || o.near >= 0.6).sort((a, b) => b.v - a.v || a.r - b.r || b.near - a.near).slice(0, n);
  }
  // Pontos que ainda estão por pegar nas classificações já abertas
  function points(J, done) { const o = { h: 0, e: 0 }; J.ranks.slice(0, rankNow(J, done) + 1).forEach((r) => [...r.l.filter((x) => !isDone(done, x)), ...(!r.need && !done.has(r.cap.i) ? [r.cap] : [])].forEach((x) => { o.h += x.h || 0; o.e += x.e || 0; })); return o; }
  const api = { places, seen, parts, key, isDone, left, flip, flipPart, learn, full, rankNow, best, points, worth };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.JOURNEY = api;
})(typeof self !== "undefined" ? self : globalThis);
