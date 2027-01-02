"use strict";
// Testar a troca: o que muda ao pôr uma peça no lugar de outra. Só contas, com os números que estão escritos nas duas.
(function (root) {
  const node = typeof module !== "undefined" && module.exports, C = node ? require("./personagem.js") : root.CHAR, D = node ? require("./defesa.js") : root.DEFENSE, J = node ? require("./conjuntos.js") : root.CONJ;
  const fold = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const TWO = /duas maos|two-handed|arma de haste|polearm|cajado|staff|bastao|\barco\b|\bbow\b|\bbesta\b(?! de mao)|glaive/, two = (it) => !!it && TWO.test(fold(it.type));
  // Espaços em que a peça cabe nesta classe
  function places(it, cls) { const arms = { 2: ["weapon1", "weapon2", "weapon3", "weapon4"], 3: ["weapon1", "weapon2"] }[cls] || ["weapon1"], l = C.slotsOf(it.cat); return it.cat === "weapon" ? l.filter((s) => arms.includes(s)) : l; }
  // O equipamento depois da troca. Arma de duas mãos tira a mão secundária, e a mão secundária tira a arma de duas mãos
  function after(gear, slot, it, cls) {
    const g = { ...gear, [slot]: it }, off = []; if (cls === 2 || cls === 3) return { gear: g, off };
    const drop = (s) => { if (g[s]) { delete g[s]; off.push(s); } };
    if (slot === "weapon1" && two(it)) drop("offhand"); if (slot === "offhand" && two(gear.weapon1)) drop("weapon1");
    return { gear: g, off };
  }
  // "+25,5% de dano crítico [20 - 30]" → a linha sem o número e quanto ela vale
  function amount(t) {
    const s = String(t).replace(/\s*[[(]\s*[\d+x].*$/, "").trim(), m = /\d[\d.,]*/.exec(s); if (!m) return null;
    const n = D.num(m[0].replace(/[.,]$/, "")), head = s.slice(0, m.index).replace(/\+/g, ""), tail = s.slice(m.index + m[0].length);
    return Number.isFinite(n) ? { n, k: fold(head + "#" + tail).replace(/[^a-z#%]+/g, " ").trim(), tail, head: head.trim() } : null;
  }
  // As linhas de uma lista de peças, somadas pelo que dizem. Armadura, vida e resistência ficam para a defesa
  function lines(items) {
    const out = new Map();
    for (const it of items) for (const a of it?.affixes || []) {
      const d = D.line(a.t); if (d && !d.pct) continue;
      const x = amount(a.t) || { n: 1, k: fold(a.t), text: a.t }, o = out.get(x.k) || { ...x, n: 0, temper: true }; o.n += x.n; o.temper &&= a.k === "t"; out.set(x.k, o);
    }
    return out;
  }
  const show = (n) => Math.abs(n).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  const special = (it) => (it && it.rarity !== "common" && it.name && it.name !== it.type && (it.rarity !== "rare" && it.rarity !== "magic") ? it.name : "");
  // gear: o que está em uso; want: a build, se houver; sheet: números da tela de atributos do jogo.
  // Devolve { slot, old, off, rows: [{ t, n, ask, temper, now }], sets, powers, fit, notes }
  function swap(gear, slot, it, { cls = 0, want = null, sheet = null } = {}) {
    const { gear: next, off } = after(gear, slot, it, cls), old = gear[slot] || null, out = [old, ...off.map((s) => gear[s])].filter(Boolean), rows = [];
    // ---- defesa. As gemas passam para a peça nova, então não entram na conta
    const was = D.total(out.map((x) => D.piece(x))), now = D.piece(it), els = D.ELEMENTS.map(([k]) => k), put = (k, n) => { if (Math.abs(n) >= 0.5) rows.push({ k, t: `${n > 0 ? "+" : "−"}${show(n)} de ${D.NAME[k]}`, n, def: true, ...(sheet?.[k] > 0 && { now: sheet[k], then: Math.max(0, sheet[k] + n) }) }); };
    put("armor", now.armor - was.armor); put("life", now.life - was.life);
    const res = els.map((k) => now[k] + now.all - was[k] - was.all);
    if (res.every((n) => Math.abs(n - res[0]) < 0.5)) put("all", res[0]); else els.forEach((k, i) => put(k, res[i]));
    // ---- o resto das linhas
    const a = lines(out), b = lines([it]);
    for (const k of new Set([...b.keys(), ...a.keys()])) {
      const x = b.get(k), y = a.get(k), n = (x?.n || 0) - (y?.n || 0); if (Math.abs(n) < 0.005) continue;
      const o = x || y; rows.push({ k, t: o.text || `${n > 0 ? "+" : "−"}${show(n)}${o.tail}`, n, ...(!x && y.temper && { temper: true }) });
    }
    // ---- o que a build pede nesse espaço
    let fit = null;
    if (want && Object.keys(want).length) {
      const al = C.align(gear, want), at = (old && Object.keys(al).find((s) => al[s] === old)) || slot, asked = new Set();
      for (const [s, x] of [[at, old], [at, it], ...off.map((s) => [s, gear[s]])]) if (x && want[s]) for (const r of C.compare(x, want[s]).rows) if (r.mine) { const d = D.line(r.mine.t); asked.add(d && !d.pct ? d.k : amount(r.mine.t)?.k || fold(r.mine.t)); }
      for (const r of rows) if (asked.has(r.k) || (r.def && els.includes(r.k) && asked.has("all"))) r.ask = true;
      fit = { was: C.fit(Object.values(gear), want).pct, now: C.fit(Object.values(next), want).pct };
    }
    rows.sort((p, q) => (q.n > 0) - (p.n > 0) || !!q.ask - !!p.ask || !!q.def - !!p.def);
    // ---- conjuntos: bônus que liga ou desliga
    const sets = [], c0 = J.count(gear), c1 = J.count(next);
    for (const s of new Set([...c1, ...c0].map((x) => x.s))) {
      const on = (l) => (l.find((x) => x.s === s)?.bonus || []).filter((x) => x.on), p = on(c0), q = on(c1);
      for (const x of q) if (!p.some((y) => y.t === x.t)) sets.push({ on: true, set: s.p, need: x.need, t: x.t }); for (const x of p) if (!q.some((y) => y.t === x.t)) sets.push({ on: false, set: s.p, need: x.need, t: x.t });
    }
    const hora = (x) => (x?.plus || []).filter((t) => J.line(t) && !J.line(t).n), powers = { out: [], in: [] };
    const gone = out.map(special).filter(Boolean), got = special(it);
    powers.out = [...gone.filter((n) => n !== got), ...out.flatMap(hora).filter((t) => !hora(it).some((y) => J.sameLine(t, y)))]; powers.in = [...(got && !gone.includes(got) ? [got] : []), ...hora(it).filter((t) => !out.flatMap(hora).some((y) => J.sameLine(t, y)))];
    // ---- o que a conta não vê
    const notes = [];
    if (old && Math.abs((old.q || 0) - (it.q || 0)) >= 5) notes.push((old.q || 0) > (it.q || 0) ? `A sua está na qualidade ${old.q} e a nova na ${it.q || 0}: maximizada, a nova sobe.` : `A nova já está na qualidade ${it.q} e a sua na ${old.q || 0}: parte da diferença vem daí.`);
    if (old?.socks && it.socks && old.sockets.length !== it.sockets.length) notes.push(`A nova tem ${it.sockets.length} ${it.sockets.length === 1 ? "engaste" : "engastes"} e a sua tem ${old.sockets.length}.`);
    return { slot, old, off, rows, sets, powers, fit, notes };
  }
  const api = { swap, places, after, amount, two };
  if (node) module.exports = api; else root.TRYON = api;
})(typeof self !== "undefined" ? self : globalThis);
