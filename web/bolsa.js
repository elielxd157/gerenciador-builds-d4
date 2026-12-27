"use strict";
// Inventário aberto no jogo: quais dos 33 espaços estão vazios e quais itens da lista não estão mais lá.
// Medidas em pontos de uma tela de 1080 linhas, contadas da borda direita, como em lugar.js.
(function (root) {
  const COLS = 11, ROWS = 3, W = 55.35, H = 80.75, RIGHT = 46, TOP = 723, HX = 18, HY = 30, GX = 5, GY = 7;
  // Desenho de um espaço em 5 por 7 quadradinhos, cada cor de 0 a 15: basta para reconhecer a mesma peça depois
  function look({ data: d, width, height }, cx, cy) {
    const x0 = Math.round(cx - HX), y0 = Math.round(cy - HY); if (x0 < 0 || y0 < 0 || x0 + 2 * HX > width || y0 + 2 * HY > height) return "";
    const s = new Float64Array(GX * GY * 3), n = new Uint32Array(GX * GY);
    for (let y = 0; y < 2 * HY; y++) for (let x = 0; x < 2 * HX; x++) { const o = ((y0 + y) * width + x0 + x) * 4, k = Math.floor((y * GY) / (2 * HY)) * GX + Math.floor((x * GX) / (2 * HX)); n[k]++; for (let c = 0; c < 3; c++) s[k * 3 + c] += d[o + c]; }
    let out = ""; for (let i = 0; i < s.length; i++) out += Math.min(15, Math.round(s[i] / n[(i / 3) | 0] / 16)).toString(16);
    return out;
  }
  // De -1 a 1: o quanto dois desenhos são o mesmo. A luz geral não conta, porque o jogo acende o quadrado apontado
  function alike(a, b) {
    if (!a || !b || a.length !== b.length) return 0;
    const v = (s) => { const l = [...s].map((c) => parseInt(c, 16)), m = l.reduce((x, y) => x + y, 0) / l.length; return l.map((x) => x - m); }, p = v(a), q = v(b);
    let pq = 0, pp = 0, qq = 0; for (let i = 0; i < p.length; i++) { pq += p[i] * q[i]; pp += p[i] * p[i]; qq += q[i] * q[i]; }
    return pp && qq ? pq / Math.sqrt(pp * qq) : 0;
  }
  // Acha a grade pelas linhas dela. Num print cortado ela pode estar uns pontos para o lado
  function grid({ data: d, width, height }) {
    const lum = (x, y) => { const o = (y * width + x) * 4; return (d[o] + d[o + 1] + d[o + 2]) / 3; }, line = (at, before, after) => Math.max(-6, Math.min(24, at - (before + after) / 2));
    const xs = [], ys = [], mid = [TOP + 20, TOP + 60, TOP + 100, TOP + 140, TOP + 180, TOP + 220];
    for (let r = 0; r < 700; r++) { const x = width - r; let s = 0; if (x > 3 && x < width - 3) for (const m of mid) for (const y of [m - 6, m, m + 6]) s += line(lum(x, y), lum(x - 3, y), lum(x + 3, y)); xs.push(s / 18); }
    for (let y = 0; y < height; y++) { let s = 0, n = 0; if (y > 3 && y < height - 3) for (let r = RIGHT + 20; r < RIGHT + 600; r += 9) { const x = width - r; if (x < 0) continue; n++; s += line(lum(x, y), lum(x, y - 3), lum(x, y + 3)); } ys.push(n ? s / n : 0); }
    const at = (l, i) => Math.max(l[Math.round(i)] || 0, l[Math.round(i) - 1] || 0, l[Math.round(i) + 1] || 0), best = (from, to, sum) => { let b = [-1, 0]; for (let i = from; i <= to; i++) { const s = sum(i); if (s > b[0]) b = [s, i]; } return b; };
    const [sx, right] = best(22, 54, (r) => { let s = 0; for (let k = 0; k <= COLS; k++) s += at(xs, r + k * W); return s / (COLS + 1); });
    const [sy, top] = best(TOP - 22, TOP + 12, (y) => { let s = 0; for (let k = 0; k <= ROWS; k++) s += at(ys, y + k * H); return s / (ROWS + 1); });
    return sx > 4 && sy > 4 ? { right, top } : null;
  }
  // Espaço vazio: fundo preto-azulado e liso, com a linha da grade em volta. O que não for assim conta como ocupado,
  // porque o erro para esse lado não tira nada da lista
  function empty({ data: d, width }, cx, cy) {
    const s = [0, 0, 0]; let n = 0, q = 0, hi = 0; const lum = (x, y) => { const o = (Math.round(y) * width + Math.round(x)) * 4; return (d[o] + d[o + 1] + d[o + 2]) / 3; };
    for (let y = Math.round(cy) - HY; y < cy + HY; y += 2) for (let x = Math.round(cx) - HX; x < cx + HX; x += 2) { const o = (y * width + x) * 4, v = (d[o] + d[o + 1] + d[o + 2]) / 3; for (let c = 0; c < 3; c++) s[c] += d[o + c]; q += v * v; n++; if (v > 52) hi++; }
    const m = s.map((x) => x / n), v = (m[0] + m[1] + m[2]) / 3, dev = Math.sqrt(Math.max(0, q / n - v * v));
    if (v < 14 || v > 38 || dev > 8 || hi > n * 0.01 || m[2] < m[0] + 1) return false;
    const edge = (f) => { let k = 0; for (let t = -0.6; t <= 0.6; t += 0.1) if (Math.max(f(t, -2), f(t, -1), f(t, 0), f(t, 1), f(t, 2)) > v + 10) k++; return k > 9; };
    return [(t, e) => lum(cx - W / 2 + e, cy + (t * H) / 2), (t, e) => lum(cx + W / 2 + e, cy + (t * H) / 2), (t, e) => lum(cx + (t * W) / 2, cy - H / 2 + e), (t, e) => lum(cx + (t * W) / 2, cy + H / 2 + e)].filter(edge).length >= 3;
  }
  // img: o lado direito da tela, em 1080 linhas. Devolve um desenho por espaço, "" nos vazios; null se não for o inventário
  function read(img) {
    const g = grid(img); if (!g) return null;
    const out = [];
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const cx = img.width - g.right - (COLS - c - 0.5) * W, cy = g.top + (r + 0.5) * H; if (cx - HX < 0) return null; out.push(empty(img, cx, cy) ? "" : look(img, cx, cy)); }
    return out;
  }
  // Quais itens da lista não estão mais no jogo. sure: conheço o desenho e ele não está em lugar nenhum;
  // rest: não conheço o desenho, mas a lista tem mais itens do que o jogo mostra; saem os que não vejo há mais tempo
  const SAME = 0.86;
  function gone(items, cells, seenAt) {
    const full = cells.filter(Boolean), free = new Set(full.keys()), known = items.filter((x) => x.look), sure = [], rest = [], close = [];
    const ps = known.flatMap((it) => full.map((c, i) => ({ it, i, s: alike(it.look, c) }))).filter((p) => p.s >= SAME - 0.1).sort((a, b) => (b.s >= SAME) - (a.s >= SAME) || seenAt(b.it) - seenAt(a.it) || b.s - a.s), here = new Set();
    for (const p of ps) if (!here.has(p.it) && free.has(p.i)) { here.add(p.it); free.delete(p.i); }
    // O desenho foi guardado com o mouse em cima. Só dou por certo que saiu se ele já serviu para achar este item, ou outro
    // agora mesmo, sem o mouse. Quase igual a um que já tem dono também não dá para saber
    for (const it of known) if (!here.has(it)) (ps.some((p) => p.it === it && p.s < SAME) || !(it.met || here.size || !full.length) ? close : sure).push(it);
    const old = [...items.filter((x) => !x.look), ...close].sort((a, b) => seenAt(a) - seenAt(b));
    for (let i = 0; i < old.length - free.size; i++) rest.push(old[i]);
    return { n: full.length, sure, rest, here: [...here] };
  }
  const api = { look, alike, read, gone, RIGHT, TOP, W, H };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.BAG = api;
})(typeof self !== "undefined" ? self : this);
