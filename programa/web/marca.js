// O ícone no começo da linha de um item diz o que ela é: losango cinza, afixo comum; estrela, afixo maior;
// desenho branco (folha, asa, machado, espadas, onda ou círculo), têmpera; outro colorido, afixo encantado ou aprimorado. A linha da própria peça não tem ícone.
// O tamanho muda com a fonte escolhida no jogo; a cor e o brilho, não.
// d: pontos em volta do ícone, no dobro do tamanho de uma tela de 1080 linhas.
(function (root) {
  "use strict";
  function of(d) {
    const W = d.width, H = d.height, p = d.data, on = new Uint8Array(W * H), seen = new Uint8Array(W * H);
    for (let i = 0; i < on.length; i++) on[i] = Math.max(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]) > 88;
    // Junta os pontos que se tocam, com folga de 3, e fica com o maior conjunto que passa pela altura do meio
    let best = null;
    for (let s = 0; s < on.length; s++) {
      if (!on[s] || seen[s]) continue;
      const q = [s], all = []; let x0 = W, x1 = 0, y0 = H, y1 = 0; seen[s] = 1;
      while (q.length) {
        const i = q.pop(), x = i % W, y = (i / W) | 0; all.push(i);
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) { const a = x + u, c = y + v, j = c * W + a; if (a >= 0 && c >= 0 && a < W && c < H && on[j] && !seen[j]) { seen[j] = 1; q.push(j); } }
      }
      if (all.length >= 25 && y0 < H * 0.62 && y1 > H * 0.38 && (!best || all.length > best.all.length)) best = { all, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    }
    if (!best || best.w < 9 || best.h < 9 || best.w > 40 || best.h > 44) return "";
    const px = best.all.map((i) => [p[i * 4], p[i * 4 + 1], p[i * 4 + 2]]), part = (f) => px.filter(f).length / px.length;
    const lows = px.map((c) => Math.min(...c)).sort((a, b) => a - b), bright = lows[Math.floor(lows.length * 0.9)];
    const color = part((c) => Math.max(...c) - Math.min(...c) > 45), warm = part((c) => c[0] - c[2] > 45);
    if (color < 0.15) {
      const top = px.filter((c) => Math.min(...c) >= bright), tint = top.reduce((n, c) => n + Math.max(...c) - Math.min(...c), 0) / top.length;
      // As espadas têm traço fino e saem menos claras, mas são bem mais altas que o losango
      return tint < 15 && ((bright > 188 && best.h >= 15) || (bright > 145 && best.h >= 23)) ? "t" : "e";
    }
    // Sobre o fundo roxo de um único, a estrela tem menos laranja em volta, mas o meio dela é quase branco
    return best.h >= 16 && ((warm > 0.3 && bright > 185) || (warm > 0.18 && bright > 225)) ? "g" : "c";
  }
  root.MARK = { of };
  if (typeof module !== "undefined") module.exports = root.MARK;
})(typeof window !== "undefined" ? window : globalThis);
