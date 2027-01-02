// Lê o texto de um print do jogo, neste computador, sem enviar a imagem para lugar nenhum.
(function (root) {
  "use strict";
  // Mais de um leitor ao mesmo tempo quando o processador tem folga: uns leem, os outros conferem
  const cores = navigator.hardwareConcurrency || 2;
  let size = cores >= 12 ? 4 : cores >= 8 ? 3 : cores >= 4 ? 2 : 1, made = 0, spare = 0, nap = 0, wait = 2e4;
  const idle = [], line = [];
  // Cada leitor ocupa uns 50 MB. Os parados são dispensados; chamar outro leva 1/4 de segundo. spare: quantos ficam sempre prontos
  const rest = () => { while (idle.length && made > spare) { idle.shift().terminate(); made--; } };
  const later = (ms) => { clearTimeout(nap); nap = setTimeout(rest, ms); };
  const back = (w) => { const n = line.shift(); if (n) return n.ok(w); idle.push(w); later(wait); };
  const hire = () => {
    made++;
    Tesseract.createWorker("por", 1, {
      workerPath: "ocr/worker.min.js", corePath: "ocr/tesseract-core-simd-lstm.wasm.js", langPath: new URL("ocr", location.href).href,
      gzip: true, cacheMethod: "none", workerBlobURL: false,
    }).then(back, (e) => { made--; size = Math.max(1, made); if (!made) line.splice(0).forEach((n) => n.no(e)); });
  };
  const engine = () => new Promise((ok, no) => { if (idle.length) return ok(idle.pop()); line.push({ ok, no }); if (made < size) hire(); });
  const warm = () => { while (made < size) hire(); };
  // Ligou o acompanhamento: deixa os leitores prontos antes da primeira leitura. Desligou: dispensa todos
  const ready = (on, ms = on ? 12e4 : 2e4) => { spare = on ? Math.min(2, size) : 0; wait = ms; if (on) warm(); later(on ? ms : 3000); };
  // A mesma imagem lida há pouco não é lida de novo: o mouse que volta à mesma peça, a equipada aberta ao lado para comparar
  const known = new Map();
  function keyOf(c, psm) {
    const d = new Uint32Array(c.getContext("2d").getImageData(0, 0, c.width, c.height).data.buffer); let a = 0x811c9dc5, b = 0x1000193;
    for (let i = 0; i < d.length; i++) { a = Math.imul(a ^ d[i], 0x9e3779b1); a ^= a >>> 15; b = Math.imul(b ^ d[i], 0x85ebca6b); b ^= b >>> 13; }
    return [psm, c.width, c.height, a >>> 0, b >>> 0].join();
  }
  function recognize(canvas, psm) {
    const k = keyOf(canvas, psm); let r = known.get(k); if (r) known.delete(k); else { r = scanText(canvas, psm); r.catch(() => known.delete(k)); }
    known.set(k, r); if (known.size > 120) known.delete(known.keys().next().value);
    return r;
  }

  // Texto claro em fundo escuro vira texto escuro em fundo claro, com altura boa para leitura.
  // red: olha só o vermelho. O nome da peça tem muito, e o brilho verde ou azul do alto da descrição quase nenhum
  function canvasOf(img, box, scale, low = 50, dark = false, red = false) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(box.w * scale)); c.height = Math.max(1, Math.round(box.h * scale));
    const g = c.getContext("2d", { willReadFrequently: true });
    g.imageSmoothingQuality = "high";
    g.drawImage(img, box.x, box.y, box.w, box.h, 0, 0, c.width, c.height);
    if (dark && !low) return c; // como está
    const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
    if (dark) { // letra escura em faixa cinza: estica o contraste entre o fundo e a letra
      const v = new Uint8Array(p.length / 4), n = new Uint32Array(256); for (let i = 0; i < v.length; i++) n[v[i] = Math.max(p[i * 4], p[i * 4 + 1], p[i * 4 + 2])]++;
      const at = (q) => { let s = 0, i = 0; while (i < 255 && (s += n[i]) < q * v.length) i++; return i; }, a = at(0.03), b = Math.max(a + 30, at(0.7));
      for (let i = 0; i < v.length; i++) p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = Math.min(255, Math.max(0, ((v[i] - a) * 255) / (b - a)));
      g.putImageData(d, 0, 0); return c;
    }
    for (let i = 0; i < p.length; i += 4) {
      const v = 255 - Math.min(255, Math.max(0, ((red ? p[i] : Math.max(p[i], p[i + 1], p[i + 2])) - low) * (low > 50 ? 2.4 : 1.5)));
      p[i] = p[i + 1] = p[i + 2] = v;
    }
    g.putImageData(d, 0, 0);
    return c;
  }
  // Área só das palavras: um risco da moldura lido como letra solta aumenta a linha e desloca o que se mede a partir dela
  function core(ws) {
    const w = ws.filter((t) => /\p{L}{2,}/u.test(t.text)); if (!w.length || w.length === ws.length) return null;
    return { x0: Math.min(...w.map((t) => t.bbox.x0)), x1: Math.max(...w.map((t) => t.bbox.x1)), y0: Math.min(...w.map((t) => t.bbox.y0)), y1: Math.max(...w.map((t) => t.bbox.y1)), n: w.map((t) => t.text).join(" ").length };
  }
  // O número é laranja? É a cor do afixo com o bônus final da maximização; os outros são azuis ou brancos
  function goldIn(img, box) {
    const c = canvasOf(img, box, 1, 0, true), p = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let gold = 0, all = 0;
    for (let i = 0; i < p.length; i += 4) { const v = Math.max(p[i], p[i + 1], p[i + 2]); if (v < 130) continue; all++; if (p[i] > p[i + 2] + 60 && p[i] > p[i + 1] * 1.15) gold++; }
    return all > 15 && gold > 0.7 * all;
  }
  // Há letra azul nesta faixa cinza? Área mínima do tamanho de meio algarismo
  function blueIn(img, box, u) {
    const c = canvasOf(img, box, 1, 0, true), p = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0;
    for (let i = 0; i < p.length; i += 4) if (p[i + 2] > 140 && p[i + 2] - (p[i] + p[i + 1]) / 2 > 30) n++;
    return n > 0.08 * u * u;
  }
  async function scanText(canvas, psm) {
    const w = await engine(); let data;
    try { await w.setParameters({ tessedit_pageseg_mode: String(psm) }); ({ data } = await w.recognize(canvas)); } finally { back(w); }
    return data.lines.filter((l) => l.confidence > 25 && l.text.trim()).map((l) => {
      // x: onde começa o texto de verdade, sem os riscos da borda que viram letras soltas
      const ws = l.words || []; let i = ws.findIndex((t) => /\p{L}{3,}|\d{2,}/u.test(t.text));
      while (i > 0 && /^(\d|de)$/.test(ws[i - 1].text)) i--; // "5 de Poder do Item"
      return { text: l.text.trim(), sure: l.confidence, x: i < 0 ? l.bbox.x0 : ws[i].bbox.x0, ...l.bbox, ws: ws.slice(0, 4).map((t) => ({ t: t.text, x: t.bbox.x0, end: t.bbox.x1 })), core: core(ws) };
    });
  }
  const POWER = /\d.{0,6}(item ?power|(de ?)?poder ?d[eo] ?(item|objeto))|(item ?power|poder ?d[eo] ?(item|objeto))\W{0,4}\d/;

  const spots = async (img) => recognize(canvasOf(img, { x: 0, y: 0, w: img.width, h: img.height }, Math.min(2, Math.max(1, 1440 / img.height))), 11), board = async (img) => (await spots(img)).map((l) => l.text);

  // Todos os textos de uma tela
  const texts = async (blob) => board(await createImageBitmap(blob));
  // O mesmo, com o lugar de cada texto
  const placed = async (blob) => spots(await createImageBitmap(blob));

  // Descrição de item a partir da linha do poder. O cabeçalho (nome, tipo e poder) é lido à parte, sem o
  // desenho da peça que fica à direita dele. S é a altura da tela, estimada quando o print é um recorte.
  // Até onde ler: o fundo escuro da descrição acaba, e logo abaixo ficam as ações (Equipar, Desequipar). O resto da tela não interessa
  // O brilho, e não a cor mais forte: o fundo de alguns únicos é roxo
  function bottomOf(img, x0, y, S) {
    const H = img.height, q = 4, k = (1080 / S) / q, w = Math.min(img.width - x0, 0.29 * S), c = canvasOf(img, { x: x0, y, w, h: H - y }, k, 0, true), p = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let run = 0;
    for (let j = 0; j < c.height; j++) {
      let n = 0; for (let i = 0; i < c.width; i++) { const o = (j * c.width + i) * 4; if (p[o] * 0.3 + p[o + 1] * 0.59 + p[o + 2] * 0.11 < 66) n++; }
      run = n < c.width * 0.5 ? run + 1 : 0;
      if (run * q > 56) return Math.min(H, y + (j + 1 - run) / k + 0.17 * S);
    }
    return H;
  }
  const upper = (t) => { const l = t.match(/\p{L}/gu) || []; return l.length > 2 && l.filter((c) => c !== c.toLowerCase()).length > l.length * 0.55; };
  const readerOf = (img) => (box, scale) => async (k = 1) => (await recognize(canvasOf(img, box, scale * k), 6)).map((l) => l.text);
  async function itemAt(img, p, s, eq, mine) {
    const x0 = p.x / s, W = img.width, H = img.height, guess = (124 * (p.x1 - p.x)) / s / Math.max(8, p.text.length), cut = H < 0.75 * guess || W <= H * 1.1;
    const S = cut ? Math.min((W - x0) / 0.35, guess * 1.15) : H, x = Math.max(0, x0 - 0.008 * S), k0 = Math.min(3, Math.max(1, 1900 / S));
    const py = p.y0 / s, top = Math.max(0, py - 0.19 * S), low = Math.min(H, p.y1 / s + 0.004 * S);
    // O começo do nome pode se perder no brilho do desenho, lá no alto: confere a faixa logo acima
    const topLine = async (l, pitch, k, ls) => {
      const y1 = l.y0 - 0.12 * pitch, y0 = Math.max(0, l.y0 - 1.25 * pitch), z = k0 * k; if (y1 - y0 < 0.6 * pitch || ls.some((a) => a.y1 > y0 && a.y0 < y1 && (CHAR.wornBand(a.text) || /\p{L}{4}/u.test(a.text)))) return "";
      const r = (await recognize(canvasOf(img, { x, y: top + y0 / z, w: Math.min(W - x, 0.243 * S), h: (y1 - y0) / z }, z, 150, false, true), 7))[0];
      // Com pouca certeza, só vale se todas as palavras forem do jogo
      const real = (t) => { const w = CHAR.tidyWords(t, index()); return w.n > 0 && !w.odd && CHAR.fold(t).startsWith(CHAR.fold(w.name)); };
      return r && (r.sure > 75 || (r.sure > 30 && real(r.text))) && upper(r.text) && Math.abs(r.x - l.x) < 0.4 * pitch && /^[\p{Lu}'’ -]{3,}$/u.test(r.text) ? r.text.toUpperCase() : "";
    };
    const head = async (k) => {
      const ls = await recognize(canvasOf(img, { x, y: top, w: Math.min(W - x, 0.243 * S), h: low - top }, k0 * k), 6), out = [];
      let i = ls.findLastIndex((l) => POWER.test(CHAR.fold(l.text))), y = i < 0 ? 0 : ls[i].y0, named = null, pitch = 0; if (i < 0) return null;
      out.unshift(ls[i].text);
      // Sobe linha a linha: primeiro o tipo, depois o nome em maiúsculas; para na faixa EQUIPADO ou em um vão
      for (i--; i >= 0; i--) {
        const l = ls[i], up = upper(l.text), gap = y - l.y1;
        if (CHAR.wornBand(l.text) || gap > 0.03 * S * k0 * k || (named && !up) || l.x > 0.06 * S * k0 * k) { if (/[\p{L}]{3}/u.test(l.text)) break; continue; }
        if (!/[\p{L}]{3}/u.test(l.text)) continue;
        if (up) { if (named) pitch = named.y0 - l.y0; named = l; }
        out.unshift(up ? l.text.toUpperCase() : l.text); y = l.y0;
      }
      const above = named && await topLine(named, pitch || 0.045 * S * k0 * k, k, ls); if (above) { out.unshift(above); y -= pitch; }
      return { lines: named ? out : null, top: top + y / (k0 * k), eq: ls.some((l) => l.y1 < y && CHAR.wornBand(l.text)) };
    };
    const got = new Map(), box = { x, y: low, w: Math.min(W - x, 0.34 * S), h: Math.max(1, bottomOf(img, x0, low, S) - low) };
    // Cada linha do texto ganha na frente o sinal do ícone que o jogo desenha nela
    const u = S / 1080, icon = (y) => MARK.of(canvasOf(img, { x: x0 - 3 * u, y: y - 13 * u, w: 24 * u, h: 26 * u }, 2 / u, 0, true).getContext("2d").getImageData(0, 0, 48, 52));
    const body = async (k) => (await recognize(canvasOf(img, box, k0 * k), 6)).map((l) => {
      // Texto encostado na margem é da própria peça e não tem ícone; o ícone pode ter sido lido como uma letra solta, e a borda também
      const at = (v) => v / (k0 * k) + x - x0, n = l.ws.findIndex((w) => at(w.end) > 3 * u), f = l.ws[n], next = l.ws[n + 1]?.t || "";
      const edge = f && at(f.x) < 12 * u && ((f.t.match(/[\p{L}\d]/gu) || []).length > 1 || (/^\d$/.test(f.t) && !/^[+x\d]/.test(next)));
      const m = l.text.length > 3 && !edge && icon(low + (l.y0 + l.y1) / 2 / (k0 * k)), v = m && l.ws.find((w, j) => /\d/.test(w.t) && !(/^\W*\d{1,2}[:;.]?$/.test(w.t) && /^[+x×]\s?\d/.test(l.ws[j + 1]?.t || "")));
      return (m ? CHAR.MARKS[m] + (v && goldIn(img, { x: x + v.x / (k0 * k), y: low + l.y0 / (k0 * k), w: (v.end - v.x) / (k0 * k), h: (l.y1 - l.y0) / (k0 * k) }) ? CHAR.HOT : "") + " " : "") + l.text;
    });
    // O texto e o cabeçalho são lidos ao mesmo tempo. O cabeçalho sai antes e diz se a peça já é conhecida;
    // só a peça nova precisa da segunda leitura, que confere: com leitores de sobra, ela já começa
    const text = body(1); text.catch(() => {});
    const first = await head(1), fresh = !!first?.lines && !mine?.(first.lines);
    const again = size > 2 && fresh ? [head(0.82), body(0.82)] : null; again?.forEach((x) => x.catch(() => {}));
    const item = {
      x0: x, wide: 0.36 * S, eq: false, at: "",
      // Cada tamanho é lido uma vez só. O rodapé também diz se está no corpo: "Desequipar"
      read: (k = 1) => {
        if (!got.has(k)) got.set(k, (async () => {
          const [h, b] = await Promise.all(k === 1 ? [first, text] : (k === 0.82 && again) || [head(k), body(k)]); if (!h?.lines) return [];
          const foot = b.map((l) => CHAR.fold(l)); if (foot.some((l) => /\b(desequipar|unequip)\b/.test(l))) item.eq = true;
          else if (!item.eq && foot.some((l) => /\b(largar|equipar|marcar como lixo|drop|equip|mark as junk)\b/.test(l))) item.loose = true;
          return [...h.lines, ...b];
        })());
        return got.get(k);
      },
    };
    // Faixa EQUIPADO: letra escura em fundo claro, logo acima do nome
    if (first?.lines && !first.eq) {
      const y = Math.max(0, first.top - 0.085 * S), h = first.top - 0.012 * S - y;
      if (h > 8) first.eq = (await recognize(canvasOf(img, { x, y, w: Math.min(W - x, 0.33 * S), h }, Math.min(3, 1700 / S), 50, true), 6)).some((l) => CHAR.wornBand(l.text));
    }
    // Adianta a segunda leitura, que confere a primeira
    if (fresh) item.read(0.82).catch(() => {});
    item.eq ||= !!first?.eq || eq.some((e) => e.y1 < p.y0 && e.x0 - p.x0 > -0.06 * S * s && e.x0 - p.x0 < 0.25 * S * s);
    return item;
  }

  // Aba vermelha do inventário aberto à direita: "charm" no Talismã, "amulet" no Equipamento, "" se não der para ver
  function tabOf(img) {
    const H = img.height, W = img.width; if (H < 600 || W < 0.4 * H) return "";
    const k = 1080 / H, w = Math.round(0.33 * 1080), y0 = 0.625, h = Math.round(0.065 * 1080), c = canvasOf(img, { x: W - w / k, y: y0 * H, w: w / k, h: h / k }, k, 0, true), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data, cols = [];
    for (let x = 0; x < c.width; x++) { let n = 0; for (let y = 0; y < c.height; y++) { const o = (y * c.width + x) * 4; if (d[o] > 105 && d[o] > 2.6 * Math.max(d[o + 1], d[o + 2])) n++; } cols.push(n); }
    // Largura de uma aba: 45 pontos. Fora dela não pode haver quase nada vermelho
    let best = [0, 0]; const all = cols.reduce((a, b) => a + b, 0); for (let x = 0; x + 48 <= cols.length; x++) { const n = cols.slice(x, x + 48).reduce((a, b) => a + b, 0); if (n > best[0]) best = [n, x]; }
    if (best[0] < 250 || best[0] < all * 0.85) return "";
    let sum = 0; for (let x = best[1]; x < best[1] + 48; x++) sum += cols[x] * x;
    const far = (c.width - sum / best[0]) / 1080; return far > 0.165 && far < 0.21 ? "charm" : far > 0.214 && far < 0.26 ? "amulet" : "";
  }

  // Tem cara de descrição: fundo escuro com letra clara
  function panelLike(img, box) {
    const c = canvasOf(img, box, 270 / img.height, 0, true), p = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let dark = 0, light = 0;
    for (let i = 0; i < p.length; i += 4) { const v = Math.max(p[i], p[i + 1], p[i + 2]); if (v < 70) dark++; else if (v > 105) light++; }
    const n = p.length / 4; return dark > 0.5 * n && light > 0.02 * n && light < 0.35 * n;
  }
  // Moldura do quadrado apontado, no painel da direita; em pontos da imagem. Só vale quando a imagem chega à borda
  // direita da tela: um print da tela inteira ou, no acompanhamento (mouse), o recorte em volta do mouse perto dela
  function frameOf(img, mouse) {
    const W = img.width, H = img.height, r = W / H, w = 690; if (H < 600 || (mouse ? mouse.right > 0.9 * H || W < (w * H) / 1080 : r < 1.4)) return null;
    const u = !mouse && r > 1.76 && r < 1.95 ? W / 1920 : H / 1080, c = canvasOf(img, { x: W - w * u, y: 0, w: w * u, h: H }, 1 / u, 0, true), d = c.getContext("2d").getImageData(0, 0, c.width, c.height), f = PLACE.frame(d);
    if (!f) return null;
    const right = w - f.x - f.w / 2, y = f.y + f.h / 2;
    return PLACE.of(right, y, "") || PLACE.of(right, y, "charm") ? { x: W - (w - f.x) * u, right, y, look: BAG.look(d, f.x + f.w / 2, y) } : null; // outro quadrado da tela, como o de habilidades
  }
  // O lado direito da tela, para ler os espaços do inventário. null quando o inventário não aparece, ou quando
  // o mouse está em cima de uma peça: a descrição aberta tapa os espaços
  async function bagOf(blob) {
    const img = await createImageBitmap(blob), W = img.width, H = img.height, tab = tabOf(img), r = W / H; if (!tab) { img.close?.(); return null; }
    // Num print cortado a altura engana: a largura é que diz o tamanho
    const u = r > 1.76 && r < 1.95 ? W / 1920 : H / 1080, w = Math.min(690, Math.floor(W / u)), c = canvasOf(img, { x: W - w * u, y: 0, w: w * u, h: H }, 1 / u, 0, true), d = c.getContext("2d").getImageData(0, 0, c.width, c.height); img.close?.();
    return PLACE.frame(d) ? null : { tab, cells: BAG.read(d) };
  }
  // Diz de cada descrição se a peça está no corpo (eq, com o espaço em at) ou no inventário (at "bag")
  function locate(img, items, hint, f) {
    const tab = tabOf(img), H = img.height, m = hint?.mouse;
    const open = !!tab, mouse = m && open ? PLACE.of((m.right * 1080) / H, (m.y * 1080) / H, tab) : "";
    let at = f ? PLACE.of(f.right, f.y, tab) : mouse;
    if (f && mouse && (mouse === "bag") !== (at === "bag")) at = ""; // moldura e mouse discordam: não arrisca
    // Com duas descrições abertas, a do quadrado apontado é a que encosta nele; a outra é a da comparação
    const near = !f || items.length < 2 ? items : [[...items].sort((a, b) => Math.abs(f.x - a.x0 - a.wide) - Math.abs(f.x - b.x0 - b.wide))[0]];
    // Longe do painel da direita: a peça pode ser do baú, que abre à esquerda. Sem o mouse, vale não haver moldura no painel
    const far = m ? (m.right * 1080) / H > 690 : !f;
    for (const i of items) {
      i.far = far; i.tab = at === "amulet" ? "amulet" : /^(charm|seal)/.test(at) ? "charm" : tab;
      if (near.includes(i) && (near.length === 1 || i.eq === (at !== "bag"))) { i.at = at; if (f && at === "bag") i.look = f.look; }
    }
  }
  // O texto lido pode corrigir o lugar: vale o que o jogo escreveu
  function settled(i) {
    if (i.at === "bag") { if (i.eq) i.at = ""; }
    else if (i.at && !i.eq) { if (i.loose) i.at = ""; else i.eq = true; }
    return i;
  }

  // Descrição de habilidade ou aprimoramento: um retângulo de fundo marrom-escuro, sempre da mesma largura, sobre a
  // pedra arroxeada da árvore. Achar pela cor leva centésimos de segundo; procurar o texto na tela toda, mais de um segundo
  function tipOf({ data: d, width: W, height: H }) {
    const u = H / 1080, q = Math.max(2, Math.round(4 * u)), g = Math.floor(W / q), n = Math.floor(H / q), B = new Uint8Array(g * n), C = new Uint8Array(g * n), seen = new Uint8Array(g * n), WIDE = Math.round((415 * u) / q);
    for (let y = 0; y < n; y++) for (let x = 0; x < g; x++) {
      let c = 0, k = 0;
      for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) { const o = ((y * q + j) * W + x * q + i) * 4, hi = Math.max(d[o], d[o + 1], d[o + 2]); if (hi > 72 || hi < 18 || hi - Math.min(d[o], d[o + 1], d[o + 2]) > 15) continue; k++; c += d[o] - d[o + 2]; }
      if (k >= q * q * 0.6 && c > 2.2 * k && c < 11 * k) B[y * g + x] = 1;
    }
    // Fecha os vãos que o texto abre e junta os pedaços vizinhos
    for (let y = 1; y < n - 1; y++) for (let x = 2; x < g - 2; x++) { let c = 0; for (let j = -1; j <= 1; j++) for (let i = -2; i <= 2; i++) c += B[(y + j) * g + x + i]; if (c >= 6) C[y * g + x] = 1; }
    let best = null;
    for (let i = 0; i < g * n; i++) {
      if (!C[i] || seen[i]) continue;
      const st = [i]; seen[i] = 1; let x0 = g, x1 = 0, y0 = n, y1 = 0;
      while (st.length) { const p = st.pop(), x = p % g, y = (p - x) / g; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); for (const r of [p - 1, p + 1, p - g, p + g]) if (C[r] && !seen[r]) { seen[r] = 1; st.push(r); } }
      if (x1 - x0 < WIDE * 0.94 || y1 - y0 < (110 * u) / q) continue;
      // Encostou em outra coisa marrom: fica com a faixa da largura certa que tem mais fundo
      const col = new Int32Array(x1 - x0 + 2); for (let x = x0; x <= x1; x++) { let c = 0; for (let y = y0; y <= y1; y++) c += C[y * g + x]; col[x - x0 + 1] = col[x - x0] + c; }
      const w = Math.min(WIDE, x1 - x0 + 1); let a = 0, at = 0; for (let x = 0; x + w < col.length; x++) if (col[x + w] - col[x] > a) { a = col[x + w] - col[x]; at = x; }
      // Alto e fundo: onde a faixa é quase toda fundo
      const full = (y) => { let c = 0; for (let x = x0 + at; x < x0 + at + w; x++) c += C[y * g + x]; return c > w * 0.55; }; let t = y0, b = y1; while (t < b && !full(t)) t++; while (b > t && !full(b)) b--;
      const fill = a / (w * (y1 - y0 + 1)); if (b - t < (110 * u) / q || fill < 0.55) continue;
      if (!best || a > best.a) best = { a, x: (x0 + at) * q, y: t * q, w: w * q, h: (b - t + 1) * q, u };
    }
    return best;
  }
  let tipsWork = false; // as cores da árvore saem como esperado neste computador
  const trust = () => { tipsWork = true; };

  // Acha as descrições de item na imagem; a do item sob o mouse vem primeiro.
  // Cada uma tem eq (o jogo diz EQUIPADO) e read(k), que lê o texto; k muda o tamanho para conferir.
  // hint: onde o programa já viu a descrição (panel) e o mouse; a leitura começa por ali.
  // mine: diz, pelo cabeçalho, se a peça já está anotada; nesse caso a segunda leitura só acontece se algo mudou
  async function find(blob, isSkill, isMod, hint, mine) {
    warm(); // os leitores dispensados voltam enquanto o primeiro procura a descrição
    const img = await createImageBitmap(blob), H = img.height, reader = readerOf(img);
    const tall = !hint?.mouse && img.width <= H * 1.1, whole = { eq: false, read: reader({ x: 0, y: 0, w: img.width, h: H }, Math.min(2.5, Math.max(1, 900 / img.width))) };
    const s = Math.min(1, 1080 / H), f0 = tall ? null : frameOf(img, hint?.mouse);
    const scan = async (x, y, w, h) => (await recognize(canvasOf(img, { x, y, w, h }, s), 11)).map((l) => ({ ...l, x: l.x + x * s, x0: l.x0 + x * s, x1: l.x1 + x * s, y0: l.y0 + y * s, y1: l.y1 + y * s, core: l.core && { ...l.core, x0: l.core.x0 + x * s, x1: l.core.x1 + x * s, y0: l.core.y0 + y * s, y1: l.core.y1 + y * s } }));
    const good = (l) => POWER.test(CHAR.fold(l.text)) || isSkill?.(l.text) || isMod?.(l.text);
    // A descrição abre encostada à esquerda do quadrado apontado. Sem a moldura, vale onde o programa viu o painel
    const b = f0 ? { x: f0.x - 0.42 * H, w: 0.42 * H, y: 0, h: H } : hint?.panel && { x: hint.panel.x - 0.24 * H, w: hint.panel.w + 0.48 * H, y: Math.max(0, hint.panel.y - 0.16 * H), h: H };
    let ls = null, tip = null;
    // Descrição da árvore de habilidades: o nome fica sempre à mesma distância do alto
    if (isSkill && !tall && H >= 600 && (!hint || hint.tree)) {
      const c = canvasOf(img, { x: 0, y: 0, w: img.width, h: H }, 1, 0, true), t = tipOf(c.getContext("2d").getImageData(0, 0, c.width, c.height));
      if (t) { const l = await scan(t.x, t.y + Math.round(26 * t.u), t.w, Math.round(82 * t.u)); if (l.some((x) => isSkill(x.text) || isMod?.(x.text))) { ls = l; tip = t; tipsWork = true; } }
      // Na tela da árvore, sem descrição aberta, não há mais o que ler
      if (!tip && hint?.tree && tipsWork) return [];
    }
    const look = (y0, y1) => { const x = Math.max(0, Math.floor(b.x)), y = Math.max(0, Math.floor(y0)); return scan(x, y, Math.min(img.width - x, Math.ceil(b.w)), Math.min(H, Math.ceil(y1)) - y); };
    // Área alta: em duas metades ao mesmo tempo, com uma sobra para nenhuma linha ficar cortada
    const halves = async (part, y, h) => { const m = y + h / 2, e = 0.03 * H, [p, q] = await Promise.all([part(y, m + e), part(m - e, y + h)]); return [...p.filter((l) => (l.y0 + l.y1) / 2 < m * s), ...q.filter((l) => (l.y0 + l.y1) / 2 >= m * s)]; };
    // Item: a linha do poder fica perto do alto da descrição. Se não estiver ali, procura na coluna toda
    if (!ls && b && hint?.panel) { const t = hint.panel.y, l = await look(t - 0.1 * H, t + 0.2 * H); if (l.some((x) => POWER.test(CHAR.fold(x.text)))) ls = l; }
    if (b && !ls) { ls = await halves(look, b.y, b.h); if (!ls.some(good)) ls = null; }
    const part = !!ls; ls ||= tall ? await scan(0, 0, img.width, H) : await halves((y0, y1) => scan(0, Math.max(0, Math.floor(y0)), img.width, Math.min(H, Math.ceil(y1)) - Math.max(0, Math.floor(y0))), 0, H);
    const eq = ls.filter((l) => l.text.length < 24 && CHAR.wornBand(l.text));
    // Descrição de habilidade: o nome fica centralizado no alto e o grau vem logo abaixo, em uma faixa
    // cinza com textura. A faixa é lida sozinha e com mais contraste; as medidas partem da altura do nome.
    const skills = !isSkill ? [] : ls.filter((l) => isSkill(l.text)).slice(0, 4).map((l) => {
      const p = l.core ? { ...l, ...l.core } : l, u = Math.min(p.y1 - p.y0, (1.9 * (p.x1 - p.x0)) / (p.n || p.text.length)) / s, x = Math.max(0, (p.x0 + p.x1) / 2 / s - 8 * u), y = Math.min(H - 1, p.y0 / s + 1.35 * u), box = { x, y, w: Math.min(img.width - x, 16 * u), h: Math.min(H - y, 2.2 * u) };
      const cx = (p.x0 + p.x1) / 2 / s;
      // cover: área que a descrição tapa, com folga
      return { skill: true, name: p.text, cover: { x0: cx - 11 * u, x1: cx + 11 * u, y0: p.y0 / s - 5.5 * u, y1: H }, read: async (k = 1) => {
        // Logo abaixo da faixa o jogo põe quantos graus vêm de itens, e nesse caso o número fica azul
        const by = Math.min(H - 1, p.y0 / s + 3.2 * u), more = recognize(canvasOf(img, { x: box.x, y: by, w: box.w, h: Math.min(H - by, 2.2 * u) }, Math.min(4, 44 / u) * k, 80), 6).then((l) => l.map((t) => t.text));
        for (const low of [130, 100, 160]) { const l = (await recognize(canvasOf(img, box, Math.min(4, 44 / u) * k, low), 6)).map((t) => t.text); if (l.some((t) => /\d ?\/ ?\d/.test(t))) return Object.assign([p.text, ...l, ...(await more)], { blue: blueIn(img, box, u) }); }
        await more;
        // Outro formato: texto alinhado à esquerda, sem faixa
        const lx = Math.max(0, p.x0 / s - 0.012 * H), ly = Math.max(0, p.y0 / s - 0.012 * H);
        return reader({ x: lx, y: ly, w: Math.min(img.width - lx, 0.3 * H), h: Math.min(H - ly, 0.17 * H) }, Math.min(2.5, Math.max(1, 2160 / H)))(k);
      } };
    });
    // Descrição de aprimoramento: nome centralizado no alto, texto, e no rodapé as ações (Devolução quando comprado)
    const mods = []; for (const p of !isMod ? [] : ls.filter((l) => !isSkill?.(l.text) && isMod(l.text))) {
      const u = Math.min(p.y1 - p.y0, (1.9 * (p.x1 - p.x0)) / p.text.length) / s, cx = (p.x0 + p.x1) / 2 / s, x = Math.max(0, cx - 11 * u), y = Math.max(0, p.y0 / s - 0.5 * u);
      // A palavra pode se repetir dentro da mesma descrição: vale só a de cima
      if (mods.length > 3 || [...skills, ...mods].some((m) => cx > m.cover.x0 && cx < m.cover.x1 && p.y0 / s < m.cover.y1)) continue;
      // A janelinha termina na última linha alinhada à esquerda dela
      let end = p.y1 / s; for (const l of [...ls].sort((a, b) => a.y0 - b.y0)) { const lx = l.x / s - (cx - 10.6 * u); if (l.y0 / s > end - u && l.y0 / s - end < 5 * u && lx > 0 && lx < 5 * u && l.text.length > 7) end = Math.max(end, l.y1 / s); }
      // Com o retângulo achado pela cor, a área coberta é ele, a moldura e a explicação da palavra sublinhada, logo abaixo
      const box = tip && { x0: tip.x - 15 * tip.u, x1: tip.x + tip.w + 15 * tip.u, y0: tip.y - 57 * tip.u, y1: tip.y + tip.h + 125 * tip.u };
      mods.push({ mod: true, name: p.text, cover: box || { x0: cx - 11 * u, x1: cx + 11 * u, y0: p.y0 / s - 5.5 * u, y1: end + 1.5 * u }, whole: !tall && H >= 600,
        read: reader(tip ? { x: tip.x, y, w: tip.w, h: Math.min(H, tip.y + tip.h + 8 * tip.u) - y } : { x, y, w: Math.min(img.width - x, 22 * u), h: Math.min(H - y, 24 * u) }, Math.min(4, (tip ? 34 : 40) / u)) });
    }
    const isPower = (l) => POWER.test(CHAR.fold(l.text)), power = ls.filter(isPower);
    // O número saiu ilegível nesta primeira olhada: o nome do campo basta para achar a descrição, que depois é lida maior
    if (!power.length) power.push(...ls.filter((l) => /poder ?d[eo] ?(item|objeto) ?: ?\S{2,6}$/.test(CHAR.fold(l.text))));
    // Leu só um pedaço da tela: ao lado pode estar a descrição da peça equipada, aberta para comparar
    if (part && power.length === 1) {
      const p = power[0], x0 = p.x / s - 0.012 * H, y = Math.max(0, p.y0 / s - 0.2 * H), h = Math.min(H - y, 0.5 * H);
      const sides = [[x0 - 0.4 * H, x0 - 0.01 * H], !f0 && [x0 + 0.36 * H, x0 + 0.76 * H]].filter(Boolean).map(([a, c]) => [Math.max(0, a), Math.min(img.width, c)]).filter(([a, c]) => c - a > 0.3 * H && panelLike(img, { x: a, y, w: c - a, h }));
      for (const l of await Promise.all(sides.map(([a, c]) => scan(a, y, c - a, h)))) power.push(...l.filter((q) => isPower(q) && !power.some((o) => Math.abs(o.x0 - q.x0) < 0.1 * H * s)));
    }
    const items = await Promise.all(power.map((p) => itemAt(img, p, s, eq, mine)));
    items.sort((a, b) => a.eq - b.eq);
    if (items.length) {
      locate(img, items, hint, f0);
      for (const i of items) { const r = i.read; i.read = async (k) => { const l = await r(k); settled(i); return l; }; }
    }
    return items.concat(tall ? [whole] : [], skills, mods);
  }
  // kind "item": lê a descrição principal. "board": lê tudo.
  async function read(blob, kind) {
    if (kind === "board") return board(await createImageBitmap(blob));
    const [first] = await find(blob);
    return first && !first.skill && !first.mod ? first.read() : [];
  }
  // Pontos da imagem, para reconhecer os tabuleiros e a árvore; max limita a altura
  // right: só a parte da direita, com esta largura contada em alturas da tela
  async function pixels(blob, max = Infinity, right = Infinity) {
    const img = await createImageBitmap(blob), c = document.createElement("canvas"), w = Math.min(img.width, Math.round(img.height * right)), left = img.width - w;
    const k = Math.min(1, max / img.height); c.width = Math.round(w * k); c.height = Math.round(img.height * k);
    const g = c.getContext("2d", { willReadFrequently: true }); g.imageSmoothingQuality = "high"; g.drawImage(img, left, 0, w, img.height, 0, 0, c.width, c.height);
    return Object.assign(g.getImageData(0, 0, c.width, c.height), { k, left });
  }
  root.PRINT = { read, texts, placed, find, pixels, ready, trust, bagOf };
})(window);
