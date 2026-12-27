"use strict";
// Lê os encantamentos do Mago na tela de habilidades do jogo, comparando o círculo com o ícone de cada habilidade. Só contas, sem tela.
(function (root) {
  // Onde ficam os dois círculos com a tela inteira, em 1080 de altura: contado do meio e de baixo. E onde fica o losango do nível, a partir do meio dos dois
  const AT = { x: 43, y: 213, w: 78, h: 35 }, LEVEL_AT = { x: -191, y: 85 };
  const R = 19, PTS = []; for (let y = -R; y <= R; y += 2) for (let x = -R; x <= R; x += 2) if (x * x + y * y <= R * R) PTS.push([x, y]);
  const SIZES = [48, 51, 54, 57, 60, 63];
  const SOFT = [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]; // média de quatro pontos: um deslocamento de meio ponto não atrapalha
  const px = (img, x, y, c) => { // entre os pontos, a média dos vizinhos
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, g = (a, b) => img.data[(Math.max(0, Math.min(img.height - 1, b)) * img.width + Math.max(0, Math.min(img.width - 1, a))) * 4 + c];
    return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy;
  };
  // Tira a média e o contraste: o jogo pode estar mais claro ou mais escuro
  const even = (v) => { let m = 0, q = 0; for (const x of v) m += x; m /= v.length; for (let i = 0; i < v.length; i++) { v[i] -= m; q += v[i] * v[i]; } q = Math.sqrt(q); if (q < 700) return null; for (let i = 0; i < v.length; i++) v[i] /= q; return v; };
  const sample = (img, cx, cy, k) => { const v = new Float32Array(PTS.length * 3); let i = 0; for (const [x, y] of PTS) for (let c = 0; c < 3; c++) { let s = 0; for (const [a, b] of SOFT) s += px(img, cx + (x + a) * k, cy + (y + b) * k, c); v[i++] = s; } return even(v); };
  // Cada ícone em vários tamanhos, porque o círculo mostra só o meio dele
  const model = (img) => SIZES.map((z) => sample(img, img.width / 2 - 0.5, img.height / 2 - 0.5, img.width / z)).filter(Boolean);
  // img em escala de 1080. icons: [{ id, m }]. Devolve o ícone que está em cx, cy, ou null se não deu para ter certeza
  function look(img, cx, cy, icons) {
    const best = icons.map(() => -1);
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const v = sample(img, cx + dx, cy + dy, 1); if (!v) continue;
      icons.forEach((ic, k) => { for (const m of ic.m) { let s = 0; for (let i = 0; i < v.length; i++) s += v[i] * m[i]; if (s > best[k]) best[k] = s; } });
    }
    const l = icons.map((ic, k) => [ic.id, best[k]]).sort((a, b) => b[1] - a[1]), top = l[0], next = l.find((x) => x[0] !== top?.[0]);
    return { id: top && top[1] >= 0.82 && top[1] - (next?.[1] ?? -1) >= 0.15 ? top[0] : null, top: l.slice(0, 2).map(([a, b]) => [a, +b.toFixed(2)]) };
  }
  // O recorte ao vivo tem os dois círculos em volta do meio dele
  const pair = (img, icons) => [-1, 1].map((k) => look(img, img.width / 2 - 0.5 + k * AT.x, img.height / 2 - 0.5, icons).id || "");
  // Os dois aros claros no fundo preto, com cx, cy no meio deles. Devolve quanto parece, ou 0
  const T = 24, ring = Array.from({ length: T }, (_, i) => [Math.cos((i / T) * 2 * Math.PI), Math.sin((i / T) * 2 * Math.PI)]);
  function rings(img, cx, cy, k) {
    const l = (x, y) => { const i = (Math.round(cy + y * k) * img.width + Math.round(cx + x * k)) * 4, d = img.data; return (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8; };
    for (const [x, y] of [[0, -30], [-10, -32], [10, -32], [-14, -27], [14, -27], [0, -45], [-43, -42], [43, -42]]) if (l(x, y) > 24) return 0;
    let sum = 0;
    for (const c of [-AT.x, AT.x]) { let lit = 0; for (const [a, b] of ring) { let m = 0; for (const r of [29.5, 31, 32.5]) m = Math.max(m, l(c + a * r, b * r)); if (m > 48) lit++; sum += Math.min(m, 140); } if (lit < T * 0.7) return 0; }
    return sum;
  }
  // Procura os círculos em um print cortado dos lados, em cima ou embaixo, desde que tenha quase toda a altura da tela
  function search(img) {
    let best = null; const l = [];
    for (const k of new Set([1, 4 / 3, 2, 0.8333, 0.6667].filter((k) => img.height <= 1080 * k + 1 && img.height >= 1000 * k))) {
      const y1 = (1080 - AT.y) * k + 6, y0 = y1 - 12 - (1080 * k - img.height), mx = 80 * k;
      for (let y = Math.floor(y0); y <= Math.min(y1, img.height - 40 * k); y += 1) for (let x = Math.ceil(mx); x < img.width - mx; x += 1) { const v = rings(img, x, y, k); if (!v) continue; const q = { x, y, k, v }; l.push(q); if (!best || v > best.v) best = q; }
    }
    if (!best) return null;
    // Vários pontos vizinhos servem: o meio deles é o centro
    const near = l.filter((q) => q.k === best.k && Math.hypot(q.x - best.x, q.y - best.y) < 14 * best.k), mid = (c) => (Math.min(...near.map((q) => q[c])) + Math.max(...near.map((q) => q[c]))) / 2;
    return { x: mid("x"), y: mid("y"), k: best.k, v: best.v };
  }
  const api = { AT, LEVEL_AT, model, look, pair, search };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.ENCH = api;
})(typeof self !== "undefined" ? self : globalThis);
