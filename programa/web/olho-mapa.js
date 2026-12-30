"use strict";
// Reconhece o mapa do jogo em uma imagem da tela: encaixa a imagem no mapa do programa
// e olha, nos lugares conhecidos, o ícone do chefe mundial e as áreas vermelhas da Maré.
(function (root) {
  const BG = 101; // brilho do fundo em volta do mapa
  // Parte da tela sem painéis: [esquerda, topo, direita, base]
  const VIEW = [0.27, 0.17, 0.93, 0.92];
  // Soma acumulada do brilho: média de qualquer retângulo sem percorrer os pontos
  function sums({ data, width: w, height: h }) {
    const s = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) for (let x = 0, r = 0; x < w; x++) { const o = (y * w + x) * 4; r += data[o] * 0.3 + data[o + 1] * 0.59 + data[o + 2] * 0.11; s[(y + 1) * (w + 1) + x + 1] = s[y * (w + 1) + x + 1] + r; }
    return { s, w, h };
  }
  const mean = (m, x0, y0, x1, y1) => {
    if (x1 <= 0 || y1 <= 0 || x0 >= m.w || y0 >= m.h) return BG;
    const a = Math.max(0, Math.round(x0)), b = Math.max(0, Math.round(y0)), c = Math.min(m.w, Math.max(a + 1, Math.round(x1))), d = Math.min(m.h, Math.max(b + 1, Math.round(y1))), W = m.w + 1;
    return c <= a || d <= b ? BG : (m.s[d * W + c] - m.s[b * W + c] - m.s[d * W + a] + m.s[b * W + a]) / ((c - a) * (d - b));
  };
  // Semelhança de -1 a 1 entre duas listas de brilho
  function alike(a, b) {
    let n = a.length, sa = 0, sb = 0, aa = 0, bb = 0, ab = 0;
    for (let i = 0; i < n; i++) { const p = a[i], q = b[i]; sa += p; sb += q; aa += p * p; bb += q * q; ab += p * q; }
    const u = aa - (sa * sa) / n, v = bb - (sb * sb) / n; return u > 1 && v > 1 ? (ab - (sa * sb) / n) / Math.sqrt(u * v) : 0;
  }
  // Encaixe: ponto da tela = s * ponto do mapa + (x, y). map: { img, unit } com unit = medidas do mapa por ponto da imagem
  function fit(scr, map, unit, first) {
    const W = scr.w, H = scr.h, f = H / 1080, X0 = VIEW[0] * W, Y0 = VIEW[1] * H, vw = (VIEW[2] - VIEW[0]) * W, vh = (VIEW[3] - VIEW[1]) * H, c = vh / 36;
    const grid = (step) => { const pts = []; for (let y = Y0 + step / 2; y < Y0 + vh; y += step) for (let x = X0 + step / 2; x < X0 + vw; x += step) pts.push(x, y); return pts; };
    const look = (pts, r) => { const v = new Float32Array(pts.length / 2); for (let i = 0; i < v.length; i++) v[i] = mean(scr, pts[2 * i] - r, pts[2 * i + 1] - r, pts[2 * i] + r, pts[2 * i + 1] + r); return v; };
    const at = (pts, t, r) => { const v = new Float32Array(pts.length / 2), k = 1 / (t.s * unit), q = r * k; for (let i = 0; i < v.length; i++) { const x = (pts[2 * i] - t.x) * k, y = (pts[2 * i + 1] - t.y) * k; v[i] = mean(map, x - q, y - q, x + q, y + q); } return v; };
    const nx = Math.floor(vw / c), ny = Math.floor(vh / c), rough = look(grid(c), c / 2), cols = Math.round(rough.length / ny) || nx;
    // Procura grossa: a tela em quadradinhos, deslizando sobre o mapa na mesma medida
    const scan = (s) => {
      const u = c / (s * unit), pad = 14, gw = Math.ceil(map.w / u) + 2 * pad, gh = Math.ceil(map.h / u) + 2 * pad, g = new Float32Array(gw * gh), rows = Math.floor(rough.length / cols), out = [];
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) g[y * gw + x] = mean(map, (x - pad) * u, (y - pad) * u, (x - pad + 1) * u, (y - pad + 1) * u);
      const T = []; for (let y = 0; y < rows; y += 2) for (let x = y % 4 ? 1 : 0; x < cols; x += 2) T.push(x, y, rough[y * cols + x]);
      const n = T.length / 3; let sa = 0, aa = 0; for (let i = 0; i < n; i++) { sa += T[3 * i + 2]; aa += T[3 * i + 2] ** 2; } const va = aa - (sa * sa) / n;
      const O = new Int32Array(n), V = new Float32Array(n); for (let i = 0; i < n; i++) { O[i] = T[3 * i + 1] * gw + T[3 * i]; V[i] = T[3 * i + 2]; }
      for (let y = 0; y + rows <= gh; y++) for (let x = 0; x + cols <= gw; x++) {
        const o = y * gw + x; let sb = 0, bb = 0, ab = 0; for (let i = 0; i < n; i++) { const q = g[o + O[i]]; sb += q; bb += q * q; ab += q * V[i]; }
        const vb = bb - (sb * sb) / n; if (vb < n * 9) continue; const r = (ab - (sa * sb) / n) / Math.sqrt(va * vb);
        if (r > 0.35) out.push({ s, r, x: X0 - (x - pad) * c, y: Y0 - (y - pad) * c });
      }
      return out.sort((a, b) => b.r - a.r).slice(0, 4);
    };
    const fine = (t) => {
      let best = t;
      for (const [r, step] of [[c / 2, c], [c / 4, c * 0.75], [2.5 * f, c / 2]]) {
        const pts = grid(step), want = look(pts, r), score = (q) => alike(want, at(pts, q, r)); best = { ...best, r: score(best) };
        for (let d = r; d > 0.2 * f; d /= 2) for (let go = true, n = 0; go && n < 12; n++) {
          go = false;
          // Muda o tamanho em volta do meio da tela, para não arrastar a posição junto
          for (const [dx, dy, dz] of [[d, 0, 0], [-d, 0, 0], [0, d, 0], [0, -d, 0], [0, 0, 1], [0, 0, -1]]) {
            const z = 1 + (dz * d) / (vw / 2), q = { s: best.s * z, x: W / 2 - (W / 2 - best.x) * z + dx, y: H / 2 - (H / 2 - best.y) * z + dy }; q.r = score(q); if (q.r > best.r + 1e-5) { best = q; go = true; }
          }
        }
      }
      // Prova final: os caminhos, linha por linha, têm que bater. Telas parecidas só no geral não passam
      const pts = grid(9 * f), [a, b, p, q] = [look(pts, 3 * f), look(pts, 14 * f), at(pts, best, 3 * f), at(pts, best, 14 * f)];
      return { ...best, sure: alike(a.map((v, i) => v - b[i]), p.map((v, i) => v - q[i])) };
    };
    let best = null; const tried = new Set(), sizes = []; for (let s = 0.2; s < 1.7; s *= 1.05) sizes.push(s * f);
    for (const s of [...first.map((x) => x * f), ...sizes]) {
      if (tried.has(s)) continue; tried.add(s);
      for (const t of scan(s).slice(0, 2)) { if (t.r < 0.45) continue; const q = fine(t); if (!best || q.sure > best.sure) best = q; }
      if (best?.sure > 0.4) break;
    }
    return best;
  }
  // Desenho dos ícones no mapa do jogo, tirado de prints: 21 x 21 pontos, de 1,5 em 1,5 na tela de 1080 linhas, em 36 tons
  const code = (t) => [...t].map((c) => parseInt(c, 36));
  const BOSS = code("gcdgfffe4a92bffgfc8bf90007ca13a6502b80044ga1d56246965997667bb6fe0955a84441455555919ff474543526a144345b1cffc4730019uxl0000562ffga473ekaro7uj3w7491dfg26542fyo6sarv526768g819536vp7wzyaor145c266a739vnguyhywari157a9b652cybozv9tyres1558a37752dw3jyyyrlt335a42819537eydxytbwa245a6gf6760whrudt3rav92b2bgfd1e2900uy5ti012491effd3a43435tyh15345b1cff874545530l155554878ge286aa7963247a67b9b3fc1f701108b4b401101b4fe3359km939972befc858gffefhrqga0g39gfeefffg"), SKULL = code("8858b97a90b7183465549942215641648412401416a42bb508a43457a5b7c18740a45953433445644c2b77063422530055233625b8735321234pj133148135991532ah0l7cm0p9469029709430snmrpmrq354c137109430luvvwwnp04458137a444p8tvvvwhcj1345c3b4444t1leutfc0l134853168422jrcsl9ho322741a80944327oimi81520218db3544540sutn1649753ceb8443450d7f6260d7c23ea36343320110403e8865b407437533545309b564e840b7915874374098654b840303330397300b76558a95555986188111477557cbba99a6220502532dbcd");
  const LEGION = code("gefghijh3il1cigfijijkfdfehjb33lhh25fijkjikddged49hkedjke37ijhcf23581ekfd587fgm7431423hdbjhff9gy3effkchpb549khffea38d46ceffhd2fn2cjfe6jxzzzraaefn2djmg1if7pzyyyyyx7dfm1jpjddgd7yx9vyhoyp7ej2ohj8jgaizk2dw12yy2ej4ffncdg9jzbb69a5wz2dj3hkna1f2izh9ede4yy17l0b8ph17shyw78a5iyrrif43lo3k5t6qyxrjvzy7o8cn0b89mjeb5mxzzywa8c8fik225421hh858975dma24308jd6gb2bjjfcfkh55ihoblombnld513fgk23fb9fnjeniihjgkk96mcbmlkigoomoonllnmki1m1hmmmllkmllmkiikihi883gimjiihlj");
  // Caveira da fortaleza por conquistar (média de oito, no quanto cada ponto puxa para o vermelho) e o teletransporte ainda fechado
  const CAMP = code("677666667777776667666666666666666666666666766656776556657766666777867ba767786ca57766767c89fcbehggafe7b966767efdhfgosqneihgh966777eldhkosvtqjidlj9667669ihlsutpqsqmhnd7667766dpuvtldgqttqj85667667fswuoopompuuja6666668hrsmsxyxshntob6666667bhjityzyvhhkh8677666667fhswyxujfc65667666666ekpqwunjgb66777666666ehnuvvrjfa777776666659agtwvob976777766666656bptri86666777666666667feda76666777666666666676677677777666666666677777777777667766666677777777777"), SHUT = code("pmhghggjknikkmnifgfinpmfgiiinmfbcfmlgghjlknmghiimla5555iihifglnmlgkmld68ffg967flgfgmlkknk76hkl5elkb6ghfhlkmmm79libcgh8gmd5flkiloka7je65dji669le5hhekni6ic667i6ea66bm79fikng5ma86fd66m976lf6hmjnabi698k6bbcf65ih6jogi8gj66h9ezq6g66jj6glega7j5ah6hvw8al7eh6fhfgc5kgj8669976giig5igife5h7ljjjjjijkf8f6nhiig6hbjaa9aa99dd9f6mmikg59kmc766678mkb6ahknjfb95cjkjgfjkc68bggjhfeghe567gk7655bhhghlffffgffc9768abfffhhjnfffeffgggffdcddfmpoolfffffeffgedghkojnolih");
  // Quanto o ícone parece estar perto de (x, y), de -1 a 1. reach: folga em pontos; sizes: o ícone cresce com o mouse em cima; R: quanto do meio dele conta
  const darkest = (d, o) => Math.min(d[o], d[o + 1], d[o + 2]), redness = (d, o) => Math.max(0, d[o] - (d[o + 1] + d[o + 2]) / 2);
  function match({ data, width: w, height: h }, x, y, f, want, { reach = 3, sizes = [1], R = 102, see = darkest } = {}) {
    if (x < 20 * f || y < 20 * f || x > w - 20 * f || y > h - 20 * f) return 0;
    const low = (X, Y) => { X = Math.max(0, Math.min(w - 2, X)); Y = Math.max(0, Math.min(h - 2, Y)); const i = X | 0, j = Y | 0, a = X - i, b = Y - j, g = (o) => see(data, o), o = (j * w + i) * 4; return (g(o) * (1 - a) + g(o + 4) * a) * (1 - b) + (g(o + w * 4) * (1 - a) + g(o + w * 4 + 4) * a) * b; };
    const pts = []; for (let j = -10; j <= 10; j++) for (let i = -10; i <= 10; i++) if (i * i + j * j <= R) pts.push([i * 1.5, j * 1.5, want[(j + 10) * 21 + i + 10]]);
    const half = pts.filter((_, i) => i % 2), around = (P, cx, cy, r, step, zs) => {
      const T = P.map((p) => p[2]), all = []; for (const z of zs) for (let dy = -r; dy <= r; dy += step) for (let dx = -r; dx <= r; dx += step) all.push([alike(P.map(([i, j]) => low(x + (cx + dx + i * z) * f, y + (cy + dy + j * z) * f)), T), cx + dx, cy + dy, z]);
      return all.sort((a, b) => b[0] - a[0]);
    };
    if (reach <= 4) return around(pts, 0, 0, reach, 0.5, sizes)[0][0];
    // Folga grande: primeiro de 2 em 2 com metade dos pontos, depois fino em volta dos três melhores
    return Math.max(...around(half, 0, 0, reach, 2, [sizes[0], sizes.at(-1)]).slice(0, 3).map((b) => around(pts, b[1], b[2], 2, 0.5, sizes)[0][0]));
  }
  // Nos prints: o certo dá 0,93 ou mais e os outros ícones, 0,67 ou menos
  const icon = (img, x, y, f, want) => match(img, x, y, f, want) > 0.8;
  const tint = (d, o) => (d[o] - (d[o + 1] + d[o + 2]) / 2) / (d[o] + d[o + 1] + d[o + 2] + 1); // quanto a cor puxa para o vermelho
  const LEGION_FIT = (z) => ({ reach: Math.min(44, Math.round(100 * z)), sizes: [1, 1.12, 1.25], R: 60 });
  // img: a tela do jogo. ref: { img, sums, unit } do mapa do programa. D: mapa-dados.js
  // Devolve null se não for o mapa; senão a arena do chefe, as regiões com Maré, o altar e os lugares da Legião que o jogo mostra
  function read(img, ref, D, first = [0.327]) {
    const w = img.width, h = img.height, f = h / 1080, t = fit(sums(img), ref.sums, ref.unit, first); if (!t || t.sure < 0.4) return null;
    const on = ([x, y]) => [x * t.s + t.x, y * t.s + t.y], open = (x, y) => x > 0 && x < 0.94 * w && y > 0.12 * h && y < 0.92 * h;
    const boss = Object.keys(D.boss).filter((r) => { const [x, y] = on(D.boss[r]); return open(x, y) && icon(img, x, y, f, BOSS); }), hell = [], calm = [], altar = {};
    for (const [r, areas] of Object.entries(D.hell)) {
      let lit = 0, seen = 0;
      for (const [, pts] of areas) {
        const P = pts.split(" ").map((q) => q.split(",").map(Number)), xs = P.map((q) => q[0]), ys = P.map((q) => q[1]); let all = 0, n = 0, red = 0;
        for (let y = Math.min(...ys); y < Math.max(...ys); y += 14) for (let x = Math.min(...xs); x < Math.max(...xs); x += 14) {
          let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > y !== P[j][1] > y && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c;
          if (!c) continue; all++; const [X, Y] = on([x, y]); if (!open(X, Y)) continue; n++;
          const q = (Math.min(ref.img.height - 1, Math.round(y / ref.unit)) * ref.img.width + Math.min(ref.img.width - 1, Math.round(x / ref.unit))) * 4;
          if (tint(img.data, (Math.round(Y) * w + Math.round(X)) * 4) - tint(ref.img.data, q) > 0.12) red++;
        }
        if (all < 300 || n < all * 0.4) continue; // as áreas pequenas são fortalezas, cheias de ícones vermelhos
        seen++; if (red / n > 0.2) lit++;
      }
      if (lit && lit * 2 >= seen) { hell.push(r); const a = D.altar[r].find(([x, y]) => { const [X, Y] = on([x, y]); return open(X, Y) && icon(img, X, Y, f, SKULL); }); if (a) altar[r] = a[2]; } else if (seen) calm.push(r);
    }
    // O ícone da Legião fica perto do lugar da luta, não em cima (no print, a 27 e a 38 medidas do mapa). No print, o certo dá 0,87 e 0,97 e os outros lugares, 0,43 ou menos
    const legion = Object.keys(D.legion || {}).filter((n) => { const [x, y] = on(D.legion[n]); return open(x, y) && match(img, x, y, f, LEGION, LEGION_FIT(t.s / f)) > 0.75; });
    return { t, boss, hell, calm, altar, legion, zoom: t.s / f };
  }
  // Quanto do círculo em volta de (x, y) tem a cor que test aceita
  function share({ data: d, width: w, height: h }, x, y, r, test) {
    let n = 0, all = 0; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (i * i + j * j > r * r) continue; const X = Math.round(x + i), Y = Math.round(y + j); if (X < 0 || Y < 0 || X >= w || Y >= h) continue; all++; const o = (Y * w + X) * 4; if (test(d[o], d[o + 1], d[o + 2])) n++; }
    return all ? n / all : 0;
  }
  const CYAN = (r, g, b) => g > 150 && b > 160 && r < g - 35, SKULLRED = (r, g, b) => r > 190 && g < 130 && b < 130 && r > g * 1.7, DARK = (r, g, b) => r < 70 && g < 70 && b < 70;
  // O que o mapa do jogo mostra em cada lugar. spots: [{ id, c, x, y }], c "wp" ou "camp". Só entra o que dá para ver com clareza:
  // "free" teletransporte liberado, "shut" fechado, "held" fortaleza por conquistar, "bare" lugar à vista e sem a caveira
  function places(img, ref, t, spots) {
    const w = img.width, h = img.height, f = h / 1080, out = {}, scr = sums(img), k = 1 / (t.s * ref.unit);
    // O terreno em volta bate com o mapa? Se não, há um painel, uma janela ou outro ícone por cima
    const clear = (x, y) => { const a = [], b = [], r = 2.5 * f; for (let j = -40; j <= 40; j += 5) for (let i = -40; i <= 40; i += 5) { const q = Math.hypot(i, j); if (q < 19 || q > 40) continue; const X = x + i * f, Y = y + j * f; a.push(mean(scr, X - r, Y - r, X + r, Y + r)); b.push(mean(ref.sums, (X - r - t.x) * k, (Y - r - t.y) * k, (X + r - t.x) * k, (Y + r - t.y) * k)); } return alike(a, b); };
    for (const p of spots) {
      const x = p.x * t.s + t.x, y = p.y * t.s + t.y; if (x < 30 * f || y < 0.12 * h || x > 0.94 * w || y > 0.92 * h) continue;
      if (p.c === "wp") {
        const c = share(img, x, y, 11 * f, CYAN);
        if (c > 0.55) out[p.id] = "free"; else if (c < 0.05 && share(img, x, y, 11 * f, DARK) > 0.25 && match(img, x, y, f, SHUT, { R: 62 }) > 0.85) out[p.id] = "shut";
      } else {
        const m = match(img, x, y, f, CAMP, { reach: 14, R: 70, see: redness }), near = share(img, x, y, 16 * f, SKULLRED);
        if (m > 0.8 && near > 0.12) out[p.id] = "held"; else if (m < 0.6 && near < 0.01 && clear(x, y) > 0.5) out[p.id] = "bare";
      }
    }
    return out;
  }
  const api = { places, share, sums, fit, read, icon, match, BOSS, SKULL, LEGION, LEGION_FIT, CAMP, SHUT };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.MAPEYE = api;
})(typeof self !== "undefined" ? self : this);
