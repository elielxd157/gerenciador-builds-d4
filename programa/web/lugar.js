// Onde está o item apontado: em um espaço do corpo, no Talismã ou no inventário.
// O jogo desenha uma moldura branca no quadrado apontado. Medidas em pontos de uma tela de 1080 linhas,
// contadas da borda direita e do alto, porque o painel do personagem fica sempre encostado à direita.
(function (root) {
  "use strict";
  const DOLL = { helm: [418, 122], chest: [418, 216], gloves: [418, 311], pants: [418, 405], boots: [418, 500], amulet: [53, 223], ring1: [53, 317], ring2: [53, 411], weapon1: [414, 603], offhand: [59, 603] };
  const WHEEL = { charm1: [345, 222], charm2: [209, 301], charm3: [209, 452], charm4: [345, 524], charm5: [477, 452], charm6: [477, 301], seal: [342, 378] };
  // "bag", o nome do espaço, ou "" quando não é nenhum deles. tab: aba aberta ("charm" é a do Talismã)
  function of(right, y, tab) {
    if (y > 700 && y < 985) return right > 25 && right < 660 ? "bag" : "";
    let best = "", far = 1;
    for (const [s, [r, t]] of Object.entries(tab === "charm" ? WHEEL : DOLL)) { const d = Math.max(Math.abs(r - right) / 40, Math.abs(t - y) / 45); if (d < far) { far = d; best = s; } }
    return best;
  }
  // Acha a moldura: um retângulo branco fechado do tamanho de um quadrado. d: pontos do lado direito da tela
  function frame(d) {
    const W = d.width, H = d.height, p = d.data, on = (x, y) => { if (x < 0 || y < 0 || x >= W || y >= H) return false; const o = (y * W + x) * 4; return Math.min(p[o], p[o + 1], p[o + 2]) > 120; };
    const row = (y, a, b) => { let n = 0; for (let x = a; x <= b; x++) if (on(x, y) || on(x, y + 1) || on(x, y - 1)) n++; return n / (b - a + 1); };
    const col = (x, a, b) => { let n = 0; for (let y = a; y <= b; y++) if (on(x, y) || on(x + 1, y) || on(x - 1, y)) n++; return n / (b - a + 1); };
    for (let y = 0; y < H - 70; y++) for (let x = 0, a = -1, gap = 0; x <= W; x++) {
      if (x < W && on(x, y)) { if (a < 0) a = x; gap = 0; continue; }
      if (a < 0 || (++gap <= 2 && x < W)) continue;
      const b = x - gap, w = b - a; const from = a; a = -1; gap = 0;
      if (w < 44 || w > 90) continue;
      // Ícones do jogo (favorito, estrela, gemas) tapam pedaços da moldura: cada lado precisa aparecer em boa parte
      let best = null;
      for (let h = 120; h >= 68; h--) {
        const left = col(from + 1, y, y + h); if (left < 0.6) continue;
        for (let c = b - 1; c <= Math.min(b + 12, from + 90); c++) {
          const right = col(c, y, y + h); if (right < 0.6) continue;
          const low = row(y + h, from, c), top = row(y, from, c), k = c - from, sum = ((left + right) * h + (low + top) * k) / (2 * (h + k));
          if (low >= 0.6 && top >= 0.6 && sum > 0.85 && (!best || sum > best.sum)) best = { x: from, y, w: k + 1, h, sum };
        }
      }
      if (best) return best;
    }
    return null;
  }
  root.PLACE = { of, frame };
  if (typeof module !== "undefined") module.exports = root.PLACE;
})(typeof window !== "undefined" ? window : globalThis);
