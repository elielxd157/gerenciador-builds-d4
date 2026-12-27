"use strict";
// Glifos: nível de cada um e qual subir primeiro. O alcance cresce nos níveis 15 e 46. Só contas.
(function (root) {
  const fold = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9/ ]+/g, " ").replace(/\s+/g, " ").trim();
  const STEPS = [15, 46], TOP = 150, reach = (n) => (n >= 46 ? 5 : n >= 15 ? 4 : 3);
  // Pontos da build dentro do alcance de um nível. pts: casas compradas; sock: casa do glifo, no tabuleiro de 21 por 21
  const inside = (pts, sock, level) => pts.filter((i) => i !== sock && Math.abs((i % 21) - (sock % 21)) + Math.abs(((i / 21) | 0) - ((sock / 21) | 0)) <= reach(level)).length;
  // list: [{ name, level, goal, open, pts, sock }] na ordem dos tabuleiros. open: a casa do glifo já foi comprada
  // Devolve cada um com o próximo passo: { next, gain, stage } e, em order, quem sobe primeiro
  function rank(list) {
    const rows = list.map((g, at) => {
      const lv = g.level || 0, goal = g.goal || TOP, step = STEPS.find((s) => s > lv && s <= goal), next = lv >= goal ? 0 : step || goal;
      return { ...g, at, next, stage: !g.open ? 9 : !next ? 8 : step ? STEPS.indexOf(step) : STEPS.length, gain: step && g.sock >= 0 ? inside(g.pts, g.sock, step) - inside(g.pts, g.sock, lv) : 0, now: g.sock >= 0 ? inside(g.pts, g.sock, lv) : 0 };
    });
    // Os primeiros níveis custam pouco e o alcance rende logo: todos ao 15, depois todos ao 46, depois até o que a build pede
    const order = rows.filter((r) => r.stage < 8).sort((a, b) => a.stage - b.stage || (a.stage < STEPS.length ? b.gain - a.gain : a.level - b.level) || a.at - b.at);
    return { rows, order };
  }
  // Nível escrito no jogo: a linha com o nome do glifo e, logo abaixo, "Nível 12/100". Sem as duas coisas não anota
  function read(lines, glyphs) {
    const l = lines.map(fold), names = glyphs.map((g) => ({ g, k: [fold(g.p), fold(g.e)] })), out = new Map();
    l.forEach((t, i) => {
      const hit = names.find((x) => x.k.includes(t.replace(/^glifo( raro| lendario| magico)? /, ""))); if (!hit) return;
      for (const u of l.slice(i + 1, i + 5)) {
        if (names.some((x) => x.k.includes(u))) break;
        const m = u.match(/\b(?:nivel|level|nv)\s*(\d{1,3})\b/); if (m && +m[1] >= 1 && +m[1] <= TOP) { if (!out.has(hit.g)) out.set(hit.g, +m[1]); break; }
      }
    });
    return [...out].map(([glyph, level]) => ({ glyph, level }));
  }
  const api = { STEPS, TOP, reach, inside, rank, read };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.GLYPH = api;
})(typeof self !== "undefined" ? self : globalThis);
