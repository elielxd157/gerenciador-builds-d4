// Reconhece os tabuleiros de excelência em uma imagem da tela do jogo, pela forma.
// Não depende do idioma. Puro: roda no navegador e no Node.
(function (root) {
  "use strict";
  const N = 21;

  // Reduz a imagem para o brilho, em 720 linhas, com média exata da área
  function shrink({ data, width, height }) {
    const f = height / 720, w = Math.floor(width / f), h = 720, L = new Float32Array(w * h), T = new Float32Array(w * height);
    const parts = (n) => Array.from({ length: n }, (_, i) => { const a = i * f, b = a + f, l = []; for (let k = Math.floor(a); k < b - 1e-6; k++) l.push([k, (Math.min(b, k + 1) - Math.max(a, k)) / f]); return l; });
    const px = parts(w), py = parts(h);
    for (let y = 0; y < height; y++) for (let x = 0; x < w; x++) { let v = 0; for (const [k, z] of px[x]) { const o = (y * width + Math.min(width - 1, k)) * 4; v += z * (0.3 * data[o] + 0.59 * data[o + 1] + 0.11 * data[o + 2]); } T[y * w + x] = v; }
    for (let y = 0; y < h; y++) for (const [k, z] of py[y]) { const o = Math.min(height - 1, k) * w; for (let x = 0; x < w; x++) L[y * w + x] += z * T[o + x]; }
    return { w, h, L };
  }
  // Fora daqui ficam as abas, o painel de atributos e glifos, a busca e o rodapé
  const LEFT = 0.385, visible = (w, h, x, y) => x > LEFT * h && x < w - 6 && y > 0.082 * h && y < 0.928 * h && !(x > w - 0.41 * h && y < 0.145 * h);

  function integral(A, w, h) {
    const I = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) { let s = 0; for (let x = 0; x < w; x++) { s += A[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + s; } }
    return (x, y, r) => { // média do quadrado de lado 2r+1
      const l = Math.max(0, x - r), t = Math.max(0, y - r), R = Math.min(w, x + r + 1), B = Math.min(h, y + r + 1);
      return [(I[B * (w + 1) + R] - I[t * (w + 1) + R] - I[B * (w + 1) + l] + I[t * (w + 1) + l]), (R - l) * (B - t)];
    };
  }
  // Quanto cada lugar parece um ponto: miolo mais claro que a volta
  function relief(im, mean, p) {
    const { w, h } = im, a = Math.round(0.3 * p), b = Math.round(0.42 * p), c = Math.round(0.56 * p), D = new Float32Array(w * h);
    for (let y = Math.round(0.075 * h); y < 0.935 * h; y++) for (let x = Math.round((LEFT - 0.02) * h); x < w; x++) { const [i, n] = mean(x, y, a), [u, m] = mean(x, y, c), [v, k] = mean(x, y, b); D[y * w + x] = i / n - (u - v) / (m - k); }
    return D;
  }
  function peaks(D, w, h, p, min) {
    const out = [], r = Math.round(0.4 * p);
    for (let y = r; y < h - r; y++) for (let x = r; x < w - r; x++) {
      const v = D[y * w + x]; if (v < min) continue;
      let top = true;
      for (let j = -r; top && j <= r; j++) for (let i = -r; i <= r; i++) { const u = D[(y + j) * w + x + i]; if (u > v || (u === v && (j < 0 || (!j && i < 0)))) { top = false; break; } }
      if (top) out.push([x, y]);
    }
    return out;
  }
  // Todos os tabuleiros ficam na mesma grade. Acha o tamanho da casa e o encaixe pelos pontos acesos.
  function lattice(im) {
    const mean = integral(im.L, im.w, im.h);
    const tryCell = (k) => {
      const D = relief(im, mean, k); let best = null;
      for (const min of [28, 15]) {
        const pts = peaks(D, im.w, im.h, k, min); if (pts.length < 12) continue;
        const wave = (d, p) => { let s = 0, t = 0; for (const q of pts) { const z = (2 * Math.PI * q[d]) / p; s += Math.cos(z); t += Math.sin(z); } return { n: Math.hypot(s, t) / pts.length, at: ((((Math.atan2(t, s) / (2 * Math.PI)) * p) % p) + p) % p }; };
        let top = null;
        for (let p = 0.9 * k; p < 1.11 * k; p += 0.02) { const a = wave(0, p), b = wave(1, p), n = Math.min(a.n, b.n); if (!top || n > top.n) top = { n, p, ox: a.at, oy: b.at, D, mean }; }
        if (!best || top.n > best.n + 0.02) best = top;
      }
      return best;
    };
    let best = null;
    for (const k of [22.6, 18.5, 27.5, 15.2, 33.5]) {
      const x = tryCell(k); if (x && (!best || x.n > best.n + 0.02)) best = x;
      if (best && best.n > 0.6) break;
    }
    // O tamanho certo pode estar logo depois da borda da faixa testada
    for (let i = 0; best && best.n < 0.95 && i < 2; i++) { const x = tryCell(best.p); if (!x || x.n < best.n + 0.02) break; best = x; }
    return best && best.n > 0.4 ? best : null;
  }

  const turn = (i, r) => { let x = i % N, y = (i / N) | 0; while (r--) [x, y] = [N - 1 - y, x]; return [x, y]; };

  // boards: [{ key, lay }] com o desenho de 441 casas. Devolve os que aparecem na imagem, com os pontos acesos.
  function read(image, boards) {
    const im = shrink(image), lat = lattice(im); if (!lat) return [];
    const { w, h } = im, { D } = lat;
    const at = (x, y) => (!visible(w, h, x, y) ? NaN : Math.min(24, Math.max(-4, D[Math.round(y) * w + Math.round(x)])));
    const fit = (cells, X, Y, p) => { // média nos pontos menos média nas casas vazias
      let a = 0, n = 0, b = 0, m = 0, all = 0;
      for (const c of cells) { const v = at(X + c.x * p, Y + c.y * p); all += c.on; if (v !== v) continue; if (c.on) { a += v; n++; } else { b += v; m++; } }
      return n < 0.6 * all || !m ? -1 : a / n - b / m;
    };
    const cols = Math.ceil(w / lat.p), rows = Math.ceil(h / lat.p), hits = [];
    for (const { key, lay } of boards) for (let rot = 0; rot < 4; rot++) {
      const cells = [...lay].map((k, i) => { const [x, y] = turn(i, rot); return { i, k, x, y, on: k !== "." }; });
      // Casas vazias longe dos pontos não ajudam a distinguir
      const near = cells.filter((c) => c.on || cells.some((d) => d.on && Math.abs(d.x - c.x) <= 1 && Math.abs(d.y - c.y) <= 1));
      let top = null;
      for (let j = -10; j < rows; j++) for (let i = -10; i < cols; i++) { const X = lat.ox + i * lat.p, Y = lat.oy + j * lat.p, s = fit(near, X, Y, lat.p); if (!top || s > top.s) top = { s, X, Y, p: lat.p }; }
      if (top.s > 0) hits.push({ key, rot, cells, near, ...top });
    }
    hits.sort((a, b) => b.s - a.s);
    const found = [];
    for (const x of hits) {
      if (x.s < 8.5 || found.some((f) => f.key === x.key || (Math.abs(f.X - x.X) < 19 * x.p && Math.abs(f.Y - x.Y) < 19 * x.p))) continue;
      // Precisa ganhar com folga de qualquer outro desenho no mesmo lugar
      const rival = hits.find((y) => y !== x && Math.abs(y.X - x.X) < 12 * x.p && Math.abs(y.Y - x.Y) < 12 * x.p);
      if (rival && x.s < 1.25 * rival.s) continue;
      // Ajuste fino do encaixe
      let top = x;
      for (let p = x.p * 0.99; p <= x.p * 1.0101; p += x.p * 0.0025) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const X = x.X + dx - 10 * (p - x.p), Y = x.Y + dy - 10 * (p - x.p), v = fit(x.near, X, Y, p); if (v > top.s) top = { ...x, s: v, X, Y, p }; }
      found.push(top);
    }
    const seen = found.map((f) => {
      const r = f.p * 0.3, light = new Map(), odd = new Set(), pos = new Map(f.cells.map((c) => [c.y * N + c.x, c]));
      const lum = (x, y, q) => { const [v, n] = lat.mean(Math.round(x), Math.round(y), q); return v / n; };
      // Casas vazias e cantos são escuros. Onde não são, há algo por cima (a descrição de um ponto, por exemplo).
      const inside = f.cells.filter((c) => visible(w, h, f.X + c.x * f.p, f.Y + c.y * f.p));
      for (const c of inside) {
        const X = f.X + c.x * f.p, Y = f.Y + c.y * f.p;
        c.mid = lum(X, Y, Math.round(r)); c.corner = Math.max(...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => lum(X + a * f.p * 0.5, Y + b * f.p * 0.5, 1)));
        c.at = at(X, Y);
      }
      const empty = inside.filter((c) => !c.on).map((c) => c.mid).sort((a, b) => a - b), dark = Math.max(5, empty[Math.floor(0.35 * empty.length)] || 0);
      for (const c of inside) if (c.on ? c.at < 3 || c.corner > 3.4 * dark : c.mid > 2.1 * dark) odd.add(c.y * N + c.x);
      const covered = (c) => { let n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (pos.has((c.y + j) * N + c.x + i) && c.x + i >= 0 && c.x + i < N && odd.has((c.y + j) * N + c.x + i)) n++; return odd.has(c.y * N + c.x) || n >= 2; };
      for (const c of f.cells) {
        if (!c.on) continue;
        const X = f.X + c.x * f.p, Y = f.Y + c.y * f.p;
        if (!visible(w, h, X, Y) || covered(c)) continue; // fora da tela ou coberto por uma descrição
        const v = [];
        for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) v.push(im.L[Math.round(Y + y) * w + Math.round(X + x)]);
        v.sort((a, b) => a - b); light.set(c.i, v[Math.floor(0.88 * v.length)]);
      }
      f.odd = odd.size;
      return { ...f, light };
    });
    // Aceso ou apagado: o primeiro salto de brilho, dos apagados para os acesos
    const all = seen.flatMap((f) => [...f.light.values()]).sort((a, b) => a - b); let cut = 0;
    for (let i = Math.floor(all.length * 0.05); !cut && i < all.length - 1; i++) if (all[i] > 25 && all[i + 1] / all[i] > 1.14) cut = (all[i] + all[i + 1]) / 2;
    const middle = (l) => l[l.length >> 1];
    if (!cut || middle(all.filter((v) => v > cut)) < 1.4 * middle(all.filter((v) => v <= cut))) return []; // nada comprado à vista
    return seen.map((f) => {
      const on = new Set([...f.light].filter(([, v]) => v > cut).map(([i]) => i)), off = [...f.light.keys()].filter((i) => !on.has(i)), total = f.cells.filter((c) => c.on).length;
      return { key: f.key, rot: f.rot, score: f.s, odd: f.odd, on: [...on].sort((a, b) => a - b), off, whole: f.light.size === total, sure: linked(f.cells, on, f.light) };
    });
  }
  // No jogo, cada ponto comprado encosta em outro. Ponto solto quer dizer leitura errada.
  function linked(cells, on, light) {
    if (!on.size) return true;
    const left = new Set(on), groups = [];
    while (left.size) {
      const q = [left.values().next().value]; let door = false; left.delete(q[0]);
      for (let n = 0; n < q.length; n++) {
        const i = q[n], x = i % N, y = (i / N) | 0; if (/[gx]/.test(cells[i].k)) door = true;
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const X = x + a, Y = y + b, j = Y * N + X; if (X < 0 || Y < 0 || X >= N || Y >= N) continue;
          if (left.delete(j)) q.push(j); else if (cells[j].on && !light.has(j)) door = true; // pode continuar na parte coberta
        }
      }
      groups.push(door);
    }
    return groups.every(Boolean);
  }

  root.BOARDS = { shrink, lattice, read, turn, N };
  if (typeof module !== "undefined") module.exports = root.BOARDS;
})(typeof window !== "undefined" ? window : globalThis);
