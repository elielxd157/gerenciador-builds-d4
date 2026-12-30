// Olha a árvore de habilidades na imagem da tela e diz o que está comprado: a ligação entre o
// centro e uma habilidade comprada é vermelha; a de uma não comprada é cinza.
const SKILLTREE = (() => {
  // Quadros brancos que podem ser o da habilidade sob o mouse, do melhor para o pior: [{x, y, side}]
  function frames(img, skip) {
    const { data: d, width: W, height: H } = img, row = new Int32Array((W + 1) * (H + 1)), col = new Int32Array((W + 1) * (H + 1)), w1 = W + 1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4, v = Math.min(d[o], d[o + 1], d[o + 2]) > 195 ? 1 : 0, i = y * w1 + x;
      row[i + 1] = row[i] + v; col[i + w1] = col[i] + v;
    }
    const h = (x, y, n) => (row[y * w1 + x + n] - row[y * w1 + x]) / n, v = (x, y, n) => (col[(y + n) * w1 + x] - col[y * w1 + x]) / n;
    const lo = Math.round(H * 0.03), hi = Math.round(H * 0.11), list = [];
    for (let y = 1; y + lo < H; y++) for (let x = 1; x + lo < W; x++) {
      // Canto de cima à esquerda: começa um traço para a direita e outro para baixo
      const o = (y * W + x) * 4; if (Math.min(d[o], d[o + 1], d[o + 2]) <= 195 || h(x, y, lo) < 0.8 || v(x, y, lo) < 0.8) continue;
      for (let n = lo; n <= hi && x + n < W && y + n < H; n++) {
        const s = [h(x, y, n), v(x, y, n), v(x + n - 1, y, n), h(x, y + n - 1, n)]; if (s[0] < 0.75 || s[1] < 0.75) break;
        if (s[2] < 0.55 || s[3] < 0.3) continue; // o grau e o ponteiro cobrem parte do canto de baixo
        const q = Math.round(n * 0.14), m = n - 2 * q, inner = (h(x + q, y + q, m) + v(x + q, y + q, m) + v(x + n - q, y + q, m) + h(x + q, y + (n >> 1), m)) / 4;
        if (inner > 0.4 || (skip && x + n > skip.x0 && x < skip.x1 && y + n > skip.y0 && y < skip.y1)) continue;
        const t = s[0] + s[1] + s[2] + s[3] - inner; list.push({ t, x: x + n / 2, y: y + n / 2, side: n });
      }
    }
    const out = []; for (const f of list.sort((a, b) => b.t - a.t)) if (out.length < 6 && !out.some((o) => Math.hypot(o.x - f.x, o.y - f.y) < o.side / 2)) out.push(f);
    return out;
  }
  // Contorno branco do aprimoramento sob o mouse: um anel, ou um losango nos que mudam a habilidade
  function rings(img, skip, loz) {
    const { data: d, width: W, height: H } = img, out = [], N = 40, big = loz ? 1.4 : 1;
    // O tamanho do contorno acompanha o da descrição
    const lo = Math.max(6, Math.round(skip ? (skip.x1 - skip.x0) * 0.031 * big : H * 0.011)), hi = Math.round(skip ? (skip.x1 - skip.x0) * 0.049 * big : H * (loz ? 0.05 : 0.04));
    const min = (x, y) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= W || y >= H) return 0; const o = (y * W + x) * 4; return Math.min(d[o], d[o + 1], d[o + 2]); };
    const dir = Array.from({ length: N }, (_, i) => { const a = (i * 2 * Math.PI) / N, c = Math.cos(a), s = Math.sin(a), k = loz ? 1 / (Math.abs(c) + Math.abs(s)) : 1; return [c * k, s * k]; });
    const near = (x, y, dx, dy) => Math.max(min(x, y), min(x + dx, y + dy), min(x - dx, y - dy)) > 140;
    // O jogo abre a descrição encostada no ponto: longe dela, um círculo claro é do cenário
    const m = skip ? (skip.x1 - skip.x0) * 0.3 : 0, [x0, x1, y0, y1] = skip ? [skip.x0 - m, skip.x1 + m, skip.y0 - m, skip.y1 + m] : [0, W, 0, H];
    for (let y = Math.max(1, Math.round(y0)); y < Math.min(y1, H - 2 * lo); y++) for (let x = Math.max(lo, Math.round(x0)); x < Math.min(x1, W - lo); x++) {
      if (min(x, y) < 160 || (skip && x > skip.x0 && x < skip.x1 && y > skip.y0 && y < skip.y1)) continue;
      for (let r = lo; r <= hi; r++) {
        if (!near(x, y + 2 * r, 0, 1) || !near(x - r, y + r, 1, 0) || !near(x + r, y + r, 1, 0)) continue;
        let on = 0, inn = 0; for (const [a, b] of dir) { if (near(x + a * r, y + r + b * r, a, b)) on++; if (min(x + a * r * 0.8, y + r + b * r * 0.8) > 185) inn++; }
        if (on < N * 0.65 || inn > N * 0.35) continue;
        // Em volta do ponto, a árvore é pedra escura e sem cor
        let rock = 0; for (const [a, b] of dir) { const X = Math.round(x + a * r * 1.6), Y = Math.round(y + r + b * r * 1.6); if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const o = (Y * W + X) * 4, hi1 = Math.max(d[o], d[o + 1], d[o + 2]); if (hi1 < 85 && hi1 - Math.min(d[o], d[o + 1], d[o + 2]) < 26) rock++; }
        if (rock > N * 0.55) out.push({ t: on - inn, x, y: y + r, r });
      }
    }
    const best = []; for (const f of out.sort((a, b) => b.t - a.t)) if (best.length < 8 && !best.some((o) => Math.hypot(o.x - f.x, o.y - f.y) < 8)) best.push(f);
    return best;
  }
  // Centros já abertos: um losango vermelho grande, com um desenho claro no meio. k: escala, com 1 = 1080 linhas
  function hubs(img, scales) {
    const { data: d, width: W, height: H } = img, R = new Uint8Array(W * H), out = [];
    for (let i = 0, o = 0; o < d.length; i++, o += 4) R[i] = d[o] > 85 && d[o] > 2.2 * d[o + 1] && d[o] > 2.2 * d[o + 2] ? 1 : 0;
    for (const k of scales) {
      const ring = (r) => Array.from({ length: 32 }, (_, i) => { const t = i / 8, q = Math.floor(t), f = t - q, [x, y] = [[1 - f, f], [-f, 1 - f], [f - 1, -f], [f, f - 1]][q]; return Math.round(y * r * k) * W + Math.round(x * r * k); });
      const on = ring(38), far = ring(66), few = on.filter((_, i) => i % 4 === 2), mid = []; for (let j = -12; j <= 12; j += 6) for (let i = -12; i <= 12; i += 6) mid.push(Math.round(j * k) * W + Math.round(i * k));
      const m = Math.ceil(66 * k) + 1, sum = (l, i) => { let n = 0; for (const a of l) n += R[i + a] || 0; return n; };
      for (let y = 40; y < H - 20; y += 2) for (let x = m; x < W - m; x += 2) {
        const i = y * W + x; let n = 0; for (const a of few) n += R[i + a] || 0; if (n < 3) continue;
        n = sum(on, i); if (n < 15) continue; // a descrição pode cobrir metade
        const a = sum(far, i), b = sum(mid, i); if (a <= 10 && b <= 6) out.push({ v: n - a / 2 - b / 2, x, y, k });
      }
    }
    const best = []; for (const f of out.sort((a, b) => b.v - a.v)) if (best.length < 5 && !best.some((o) => Math.hypot(o.x - f.x, o.y - f.y) < 40 * f.k)) best.push(f);
    return best;
  }
  // tree: árvore do catálogo; hover: índice da habilidade sob o mouse, ou o próprio nó do aprimoramento; skip: área coberta pela descrição.
  // Sem hover, o encaixe parte dos centros vermelhos: serve para a tela da árvore inteira, sem o mouse em nada.
  // Devolve {on: [compradas], off: [não compradas]}; o que não dá para ver não entra em nenhuma.
  function read(img, tree, hover, skip) {
    const { data: d, width: W, height: H } = img, mod = typeof hover === "object" && hover, me = mod || tree.n.find((n) => n.k === "s" && n.s === hover); if (!me && hover !== undefined) return null;
    const links = tree.l.map(([a, b]) => [tree.n[a], tree.n[b]]).map(([a, b]) => (a.k === "h" ? [a, b] : [b, a])).filter(([a, b]) => a.k === "h" && b.k === "s");
    const px = (x, y) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= W || y >= H || (skip && x >= skip.x0 && x < skip.x1 && y >= skip.y0 && y < skip.y1)) return -1; return (y * W + x) * 4; };
    const luma = (o) => (d[o] * 77 + d[o + 1] * 150 + d[o + 2] * 29) >> 8, redOf = (o) => d[o] - Math.max(d[o + 1], d[o + 2]);
    const stone = (o) => luma(o) < 80 && Math.max(d[o], d[o + 1], d[o + 2]) - Math.min(d[o], d[o + 1], d[o + 2]) < 26;
    // Pedra da árvore: cinza puxando para o roxo. O fundo das descrições puxa para o marrom ou o verde, e as brasas da borda, para o laranja.
    // Sem saber onde está a descrição, só vale a linha que está inteira sobre a pedra
    const blind = !me;
    // Ao longo da ligação: quanto é vermelho e quanto a faixa é mais clara que o fundo dos dois lados
    function look([a, b], s, ox, oy) {
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy), nx = -dy / len, ny = dx / len; let red = 0, band = 0, all = 0, hit = 0, seen = 0, line = 0;
      for (let t = 57; t < len - 32; t += 1) {
        const at = (k) => px(ox + (a.x + (dx * t) / len + nx * k) * s, oy + (a.y + (dy * t) / len + ny * k) * s), o = [-2, 0, 2, -8, 8].map(at);
        all++; if (o.includes(-1)) continue; seen++; if (!stone(o[3]) || !stone(o[4])) continue; hit++;
        if (redOf(o[1]) > 60) red++;
        const v = (luma(o[0]) + luma(o[1]) + luma(o[2])) / 3 - (luma(o[3]) + luma(o[4])) / 2; band += v; if (v > 2) line++;
      }
      return seen < 6 || seen < all * 0.9 ? null : hit < all * 0.7 ? { red: 0, band: 0, line: 0 } : { red: red / hit, band: band / hit, line: line / hit };
    }
    if (!me) return whole();
    let best = null; const near = links.filter(([, b]) => Math.hypot(b.x - me.x, b.y - me.y) < 380);
    const spots = mod ? rings(img, skip, mod.v).map((f) => ({ x: f.x, y: f.y, s0: f.r / (mod.v ? 24 : 17.4) })) : frames(img, skip).map((f) => ({ x: f.x, y: f.y, s0: f.side / 50.7 })), wide = mod ? 12 : 6;
    for (const f of spots) {
    let fit = null; const s0 = f.s0;
    for (let k = -wide; k <= wide; k++) for (let ex = -4; ex <= 4; ex++) for (let ey = -4; ey <= 4; ey++) {
      const s = s0 * (1 + k * 0.008), ox = f.x + ex - me.x * s, oy = f.y + ey - me.y * s; let t = 0;
      for (const l of near) { const r = look(l, s, ox, oy); if (r) t += r.red * 25 + Math.min(20, Math.max(0, r.band)); }
      if (!fit || t > fit.t) fit = { t, s, ox, oy };
    }
    const { on, off, shown } = judge(fit);
    // Poucas ligações reconhecidas: o encaixe não é confiável
    if (on.length + off.length >= Math.max(3, shown * 0.6) && (!best || on.length + off.length > best.on.length + best.off.length)) best = { on, off, scale: fit.s, fit };
    }
    if (best) Object.assign(best, upgrades(best));
    return best;
    // Os dois lados da linha, do começo ao fim, são a pedra da árvore
    function paved(a, b, from, to, { s, ox, oy }) {
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy), L = len - to - from, parts = L > 40 ? 3 : 2;
      for (let q = 0; q < parts; q++) {
        let all = 0, n = 0, r = 0, g = 0, l = 0;
        for (let t = from + (L * q) / parts; t < from + (L * (q + 1)) / parts; t += 1) for (const k of [-13, -11, -9, -7, 7, 9, 11, 13]) {
          const o = px(ox + (a.x + (dx * t - dy * k) / len) * s, oy + (a.y + (dy * t + dx * k) / len) * s); all++; if (o < 0) return false;
          if (!stone(o)) continue; n++; r += d[o]; g += d[o + 1]; l += d[o + 2];
        }
        if (n < all * 0.5 || l - r < 0.8 * n || g - r > 1.2 * n) return false;
      }
      return true;
    }
    // Linha vermelha de verdade é fina: dos dois lados não há vermelho, como há nas brasas
    function slim(a, b, from, to, { s, ox, oy }) {
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy); let all = 0, n = 0;
      for (let t = from; t < len - to; t += 1) for (const k of [-10, 10]) { const o = px(ox + (a.x + (dx * t - dy * k) / len) * s, oy + (a.y + (dy * t + dx * k) / len) * s); all++; if (o >= 0 && redOf(o) < 35 && luma(o) < 90) n++; }
      return n > all * 0.8;
    }
    // O que cada ligação diz com este encaixe
    function judge(fit) {
      const on = [], off = []; let shown = 0;
      for (const l of links) {
        const r = look(l, fit.s, fit.ox, fit.oy); if (!r) continue; shown++;
        if (blind && !(r.red > 0.8 ? slim : paved)(l[0], l[1], 57, 32, fit)) continue;
        if (r.red > 0.8) on.push(l[1].s); else if (r.red < 0.05 && r.band > 6 && r.line > 0.8) off.push(l[1].s);
      }
      return { on, off, shown };
    }
    // Encaixe pela posição dos centros. Só vale se um lugar da árvore explicar a imagem bem melhor que os outros
    function whole() {
      const u = H / 1080, all = [], first = [];
      // As ligações saem do centro em linha reta e não dizem a escala; as dos aprimoramentos, espalhadas, dizem
      const thin = tree.l.map(([a, b]) => [tree.n[a], tree.n[b]]).map(([a, b]) => (a.k === "." ? [a, b] : [b, a])).filter(([a, b]) => a.k === "." && b.k === "m");
      const edge = (a, b, s, ox, oy) => {
        const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy), cut = b.v ? 27 : 20; let v = 0, n = 0;
        for (let t = 9; t < len - cut; t += 4) {
          const at = (k) => px(ox + (a.x + (dx * t - dy * k) / len) * s, oy + (a.y + (dy * t + dx * k) / len) * s), o = [-1, 0, 1, -7, 7].map(at); if (o.includes(-1)) return null;
          n++; v += Math.max(luma(o[0]), luma(o[1]), luma(o[2])) - Math.max(luma(o[3]), luma(o[4]));
        }
        return n ? Math.max(-0.3, Math.min(1, v / n / 12)) : null;
      };
      const roads = (l, s, ox, oy) => { let t = 0, n = 0; for (const x of l) { const r = look(x, s, ox, oy); if (!r) continue; n++; const v = Math.max(r.red, r.band > 6 ? r.line : 0); t += v > 0.8 ? v : -1; } return { t, n }; };
      const fine = (s, ox, oy) => { let t = 0, n = 0; for (const [a, b] of thin) { const r = edge(a, b, s, ox, oy); if (r === null) continue; n++; t += r; } return { t, n }; };
      for (const h of hubs(img, [0.95, 1.05, 1.15, 1.27].map((k) => k * u))) for (const c of tree.n) {
        if (c.k !== "h") continue;
        const own = links.filter(([a]) => a === c); let r = null;
        for (const k of [0.92, 1, 1.08]) for (const ex of [-3, 0, 3]) for (const ey of [-3, 0, 3]) { const s = h.k * k, q = roads(own, s, h.x + ex - c.x * s, h.y + ey - c.y * s); if (!r || q.t > r.t) r = q; }
        if (r.t > 1.6) first.push({ h, c, t: r.t });
      }
      for (const { h, c } of first.sort((a, b) => b.t - a.t).slice(0, 4)) {
        let f = null; const near = (s0, X, Y, ks, es) => { f = null; for (const k of ks) for (const ex of es) for (const ey of es) { const s = s0 * k, x = X + ex, y = Y + ey, ox = x - c.x * s, oy = y - c.y * s, e = fine(s, ox, oy); if (!f || e.t > f.t) f = { ...e, s, ox, oy, x, y }; } };
        near(h.k, h.x, h.y, Array.from({ length: 19 }, (_, i) => 0.87 + i * 0.015), [-3, 0, 3]); near(f.s, f.x, f.y, [0.985, 0.99, 0.995, 1, 1.005, 1.01, 1.015], [-2, -1, 0, 1, 2]);
        const r = roads(links, f.s, f.ox, f.oy); all.push({ ...f, edges: f.n, fit: f.t / Math.max(1, f.n), t: f.t + 2 * r.t });
      }
      all.sort((a, b) => b.t - a.t); const f = all[0]; if (!f) return null;
      const rival = all.find((o) => Math.hypot(o.ox - f.ox, o.oy - f.oy) > 12), { on, off, shown } = judge(f), n = on.length + off.length;
      const out = { on, off, shown, scale: f.s, fit: f, rival: rival?.t };
      if (!n || f.t < 15 || f.fit < 0.4 || (rival && rival.t > f.t * 0.6)) return null;
      return Object.assign(out, upgrades(out));
    }
    // Aprimoramentos: a ligação entre a passagem e o comprado é vermelha; entre a habilidade e a passagem, também
    function upgrades({ on, fit }) {
      const { s, ox, oy } = fit;
      const mods = { on: [], off: [] }, P = (n) => [ox + n.x * s, oy + n.y * s];
      const strip = (a, b, from, to) => {
        const [x1, y1] = P(a), [x2, y2] = P(b), len = Math.hypot(x2 - x1, y2 - y1), dx = (x2 - x1) / len, dy = (y2 - y1) / len; let all = 0, seen = 0, red = 0, line = 0;
        for (let t = from * s; t < len - to * s; t++) {
          const at = (k) => px(x1 + dx * t - dy * k * s, y1 + dy * t + dx * k * s), o = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map(at), side = [-9, 9].map(at); all++; if ([...o, ...side].includes(-1)) continue; seen++;
          if (o.filter((q) => redOf(q) > 60).length > 1) red++;
          if (o.some((q) => luma(q) > Math.min(...side.map(luma)) + 6)) line++;
        }
        return all < 3 || seen < all ? null : { red: red / all, line: line / all };
      };
      // As formas do Druida ficam entre duas passagens: a de entrada é a que está mais perto da habilidade
      const doorOf = (m) => {
        const i = tree.n.indexOf(m), from = tree.n.find((n) => n.k === "s" && n.s === m.s), far = (n) => Math.hypot(n.x - from.x, n.y - from.y);
        return tree.l.filter((l) => l[0] === i || l[1] === i).map((l) => tree.n[l[0] === i ? l[1] : l[0]]).filter((n) => n.k === ".").sort((a, b) => far(a) - far(b))[0];
      };
      tree.n.forEach((g, gi) => {
        if (g.k !== ".") return;
        const kids = tree.l.filter((l) => l[0] === gi || l[1] === gi).map((l) => tree.n[l[0] === gi ? l[1] : l[0]]).filter((n) => n.k === "m" && doorOf(n) === g).map((n) => { const cut = n.v ? 27 : 20, r = strip(g, n, 8, cut); return { n, r: r && blind && !(r.red > 0.8 ? slim : paved)(g, n, 8, cut, fit) ? null : r }; });
        const lit = kids.filter((k) => k.r?.red > 0.8);
        // Só um por passagem: dois acesos é leitura errada
        if (lit.length > 1 || (lit.length && !on.includes(lit[0].n.s))) return;
        for (const { n, r } of kids) if (r) { if (r.red > 0.8) mods.on.push(n); else if (r.red < 0.1 && r.line > 0.8) mods.off.push(n); }
      });
      return { mods };
    }
  }
  return { read, frames, rings, hubs };
})();
if (typeof module !== "undefined") module.exports = SKILLTREE; // só para os testes
