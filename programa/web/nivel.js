"use strict";
// Nível do personagem: o número no losango, à esquerda da barra de experiência. Só contas, sem tela.
(function (root) {
  const GW = 9, GH = 13;
  const DIGITS = root.LEVEL_DIGITS || (typeof require === "function" ? require("./nivel-dados.js") : {});
  // Onde o losango fica com a tela inteira do jogo, em uma tela de 1080 de altura: contado do meio e de baixo
  const AT = { x: -191, y: 128 };
  const px = (img, x, y) => (Math.max(0, Math.min(img.height - 1, y)) * img.width + Math.max(0, Math.min(img.width - 1, x))) * 4;
  const bronze = (d, i) => d[i] >= d[i + 1] - 2 && d[i + 1] > d[i + 2] + 4 && d[i] - d[i + 2] > 18 && d[i] > 60 && d[i] < 190;
  const white = (d, i) => Math.min(d[i], d[i + 1], d[i + 2]) > 130;
  const steel = (d, i) => d[i + 2] >= d[i] - 2 && d[i] < 150;
  // Quanto este ponto parece o meio do losango: fundo de bronze, moldura de aço azulado
  function frame(img, cx, cy, s) {
    const d = img.data; let a = 0, n = 0, b = 0, m = 0;
    for (const r of [9, 12, 14.5]) for (let k = 0; k < 16; k++) { // passeia pelos lados do losango
      const t = k / 4, q = Math.floor(t) % 4, f = t - Math.floor(t), [ux, uy] = [[1 - f, f], [-f, 1 - f], [f - 1, -f], [f, f - 1]][q], i = px(img, Math.round(cx + ux * r * s), Math.round(cy + uy * r * s));
      n++; if (bronze(d, i) || (white(d, i) && Math.abs(uy) < 0.45)) a++;
    }
    for (let k = 0; k < 24; k++) {
      const t = k / 6, q = Math.floor(t) % 4, f = t - Math.floor(t), [ux, uy] = [[1 - f, f], [-f, 1 - f], [f - 1, -f], [f, f - 1]][q]; m++;
      if ([18.5, 19.5, 20.5].some((r) => steel(d, px(img, Math.round(cx + ux * r * s), Math.round(cy + uy * r * s))))) b++;
    }
    return a / n + b / m;
  }
  // Melhor ponto em volta do lugar esperado; null se não há losango ali
  function locate(img, x, y, s, rx, ry) {
    let best = null;
    for (let cy = Math.round(y - ry); cy <= y + ry; cy++) for (let cx = Math.round(x - rx); cx <= x + rx; cx++) {
      if (cx < 22 * s || cy < 22 * s || cx > img.width - 22 * s || cy > img.height - 22 * s) continue;
      const v = frame(img, cx, cy, s); if (!best || v > best.v) best = { v, x: cx, y: cy, n: 1 }; else if (v === best.v) { best.n++; best.x += cx; best.y += cy; }
    }
    if (!best || best.v < 1.72) return null;
    return { x: best.x / best.n, y: best.y / best.n, v: best.v };
  }
  // Força da letra em cada ponto, de 0 (fundo) a 1
  function ink(img, x0, y0, w, h, inside, value) {
    const v = new Float32Array(w * h), l = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inside(x, y)) l.push(v[y * w + x] = value(img.data, px(img, x0 + x, y0 + y))); else v[y * w + x] = NaN;
    l.sort((a, b) => a - b); const bg = l[Math.floor(l.length * 0.4)], fg = l[Math.floor(l.length * 0.985)];
    if (!(fg - bg > 45)) return null;
    for (let i = 0; i < v.length; i++) v[i] = Number.isNaN(v[i]) ? 0 : Math.max(0, Math.min(1, (v[i] - bg) / (fg - bg)));
    return { v, w, h };
  }
  const at = (g, x, y) => { // entre os pontos, a média dos vizinhos
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, p = (a, b) => (a < 0 || b < 0 || a >= g.w || b >= g.h ? 0 : g.v[b * g.w + a]);
    return (p(x0, y0) * (1 - fx) + p(x0 + 1, y0) * fx) * (1 - fy) + (p(x0, y0 + 1) * (1 - fx) + p(x0 + 1, y0 + 1) * fx) * fy;
  };
  const grid = (g, b) => { const o = []; for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) o.push(at(g, b.x0 + ((x + 0.5) * (b.x1 - b.x0)) / GW - 0.5, b.y0 + ((y + 0.5) * (b.y1 - b.y0)) / GH - 0.5)); return o; };
  // Separa os algarismos: colunas com letra, e o número todo com a mesma altura
  function cut(g) {
    const col = [], row = []; for (let x = 0; x < g.w; x++) { let m = 0; for (let y = 0; y < g.h; y++) m = Math.max(m, g.v[y * g.w + x]); col.push(m); }
    const T = 0.42, runs = []; for (let x = 0, a = -1; x <= g.w; x++) { const on = x < g.w && col[x] > T; if (on && a < 0) a = x; if (!on && a >= 0) { runs.push([a, x]); a = -1; } }
    if (!runs.length) return [];
    for (let y = 0; y < g.h; y++) { let m = 0; for (const [a, b] of runs) for (let x = a; x < b; x++) m = Math.max(m, g.v[y * g.w + x]); row.push(m); }
    const y0 = row.findIndex((m) => m > T), y1 = row.findLastIndex((m) => m > T) + 1, h = y1 - y0, out = [];
    for (const [a, b] of runs) {
      if (b - a > h * 1.12) { // dois algarismos encostados: corta na coluna mais fraca do meio
        let k = 0, low = 9; for (let x = a + Math.floor((b - a) * 0.3); x <= a + Math.ceil((b - a) * 0.7); x++) { let q = 0; for (let y = y0; y < y1; y++) q += g.v[y * g.w + x]; if (q < low) { low = q; k = x; } }
        out.push([a, k], [k, b]);
      } else out.push([a, b]);
    }
    // A borda cai no meio de um ponto: a força dele diz quanto a letra ocupa
    const soft = (l, a, b) => { const q = (i) => Math.min(1, l[i] || 0); return [a + 1 - q(a) - (q(a - 1) < T ? q(a - 1) : 0), b - 1 + q(b - 1) + (q(b) < T ? q(b) : 0)]; }, [v0, v1] = soft(row, y0, y1);
    return out.filter(([a, b]) => b - a >= h * 0.12).map(([a, b]) => { const [u0, u1] = soft(col, a, b); return { x0: u0, x1: u1, y0: v0, y1: v1 }; });
  }
  const corr = (a, b) => { const n = a.length, ma = a.reduce((s, x) => s + x, 0) / n, mb = b.reduce((s, x) => s + x, 0) / n; let p = 0, q = 0, r = 0; for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; p += x * y; q += x * x; r += y * y; } return p / Math.sqrt(q * r || 1); };
  // Algarismo mais parecido, tentando meio ponto para cada lado; null na dúvida
  function digit(g, b, models = DIGITS) {
    const h = b.y1 - b.y0, w = (b.x1 - b.x0) / h, score = {};
    for (const [n, l] of Object.entries(models)) for (const m of l) for (const e of [-0.4, 0, 0.4]) for (const f of [-0.4, 0, 0.4]) {
      const c = corr(grid(g, { x0: b.x0 - e, x1: b.x1 + e, y0: b.y0 - f, y1: b.y1 + f }), m.g) - Math.max(0, Math.abs(w - m.w) - 0.12) * 1.2;
      if (!(score[n] > c)) score[n] = c;
    }
    const l = Object.entries(score).sort((x, y) => y[1] - x[1]); if (!l.length) return null;
    return { n: l[0][1] >= 0.72 && l[0][1] - (l[1]?.[1] ?? -1) >= 0.06 ? +l[0][0] : null, top: l.slice(0, 2).map(([n, s]) => [+n, +s.toFixed(2)]) };
  }
  const R = 17;
  // Lê o número do losango com o meio em cx, cy. null se não deu para ter certeza
  function read(img, cx, cy, s) {
    const r = Math.round(R * s), x0 = Math.round(cx) - r, y0 = Math.round(cy) - r, w = 2 * r + 1;
    const g = ink(img, x0, y0, w, w, (x, y) => Math.abs(x - r) + Math.abs(y - r) < r, (d, i) => Math.min(d[i], d[i + 1], d[i + 2])); if (!g) return null;
    const l = cut(g), h = l[0] ? l[0].y1 - l[0].y0 : 0; if (!l.length || l.length > 2 || h < 8 * s || h > 15 * s) return null;
    const n = l.map((b) => digit(g, b)); if (n.some((x) => !x || x.n === null)) return null;
    const v = +n.map((x) => x.n).join(""); return n[0].n && v <= 70 ? v : null;
  }
  // box: recorte em volta do lugar (tela ao vivo). Sem box, a imagem é um print da tela inteira, talvez com as bordas cortadas
  // from: { x, y, k } do losango, quando outra coisa no print já diz onde ele está
  // Devolve o número e o lugar dele: { n, x, y, k }
  function find(img, s, from) {
    const at = (x, y, k, rx, ry) => { const p = locate(img, x, y, k, rx, ry), n = p && read(img, p.x, p.y, k); return n ? { n, x: p.x, y: p.y, k } : null; };
    if (from) return at(from.x, from.y, from.k, 5 * from.k, 5 * from.k);
    if (s) return at(img.width / 2, img.height / 2, s, 5 * s, 5 * s);
    if (img.width < 1000 || img.width / img.height < 1.5) return null;
    for (const k of new Set([img.width / 1920, img.height / 1080].map((x) => +x.toFixed(2)))) {
      const r = at(img.width / 2 + (AT.x + 5) * k, img.height - (AT.y - 22) * k, k, 18 * k, 26 * k); if (r) return r;
    }
    return null;
  }
  const look = (img, s, from) => find(img, s, from)?.n ?? null;
  // O que fazer com o número lido. Nível nunca desce, e quem já tem excelência já passou do último nível
  function judge(who, n) {
    if (!n || Object.values(who.paragon || {}).some((l) => l.length)) return { kind: "" };
    n = who.levelFix?.[n] || n; const now = who.level || 0;
    return n === now ? { kind: "same", n } : n > now ? { kind: "up", n } : { kind: "low", n };
  }
  const api = { AT, frame, locate, ink, cut, grid, digit, read, find, look, judge, GW, GH };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.LEVEL = api;
})(typeof self !== "undefined" ? self : globalThis);
