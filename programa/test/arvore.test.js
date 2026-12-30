const test = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const TREE = require("../web/arvore.js"), cat = JSON.parse(fs.readFileSync(path.join(__dirname, "../web/catalog.json"), "utf8"));
const T = cat.trees[0], hub = T.n.find((n) => n.k === "h" && !n.q), idx = (e) => cat.skills.findIndex((s) => s.e === e);
// Desenha o começo da árvore do Mago como no jogo, com as habilidades de `bought` compradas
function scene(bought, hover, s, ox, oy, wall) {
  const W = 900, H = 700, data = new Uint8ClampedArray(W * H * 4), put = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < W && y < H) data.set([...c, 255], (y * W + x) * 4); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) put(x, y, [40, 39, 44]);
  const P = (n) => [ox + (n.x - hub.x) * s, oy + (n.y - hub.y) * s], box = ([x, y], r, c, hole = -1) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (Math.max(Math.abs(i), Math.abs(j)) > hole) put(x + i, y + j, c); };
  for (const [a, b] of T.l) { const [p, q] = [T.n[a], T.n[b]], k = [p, q].find((n) => n.k === "s"); if (!k || ![p, q].some((n) => n.k === "h")) continue;
    const [x1, y1] = P(p), [x2, y2] = P(q), len = Math.hypot(x2 - x1, y2 - y1); for (let t = 0; t < len; t += 0.4) for (let w = -3; w <= 3; w += 0.5) put(x1 + ((x2 - x1) * t - (y2 - y1) * w) / len, y1 + ((y2 - y1) * t + (x2 - x1) * w) / len, bought.includes(k.s) ? [170, 5, 5] : [80, 80, 84]); }
  for (const n of T.n) if (n.k === "s") { box(P(n), Math.round(25 * s), [35, 36, 31]); box(P(n), Math.round(18 * s), [20, 60, 120]); if (n.s === hover) box(P(n), Math.round(25.3 * s), [250, 250, 250], Math.round(25.3 * s) - 4); }
  if (wall) for (let y = wall[1]; y < wall[3]; y++) for (let x = wall[0]; x < wall[2]; x++) put(x, y, [15, 14, 13]);
  return { data, width: W, height: H };
}
test("árvore na tela: separa compradas e devolvidas, em dois tamanhos", () => {
  const ice = idx("Frost Bolt"), fire = idx("Fire Bolt");
  for (const s of [1, 1.15]) {
    const a = TREE.read(scene([ice, fire], ice, s, 500, 300), T, ice); assert.ok(a.on.includes(ice) && a.on.includes(fire)); assert.ok(!a.off.includes(fire));
    const b = TREE.read(scene([fire], fire, s, 500, 300), T, fire); assert.ok(b.on.includes(fire) && b.off.includes(ice));
  }
});
test("árvore na tela: não conclui nada do que está coberto", () => {
  const ice = idx("Frost Bolt"), fire = idx("Fire Bolt"), r = TREE.read(scene([ice, fire], fire, 1, 500, 300, [380, 150, 495, 262]), T, fire);
  assert.ok(!r || !r.off.includes(ice));
  assert.equal(TREE.read(scene([], -1, 1, 500, 300), T, ice), null); // sem o quadro do mouse
});
// PNG com paleta, sem entrelaçar: recortes de prints reais, só com o painel da direita
function png(name) {
  const b = fs.readFileSync(path.join(__dirname, "amostras", name)), parts = {}; let at = 8;
  while (at < b.length) { const n = b.readUInt32BE(at), k = b.toString("latin1", at + 4, at + 8); parts[k] = Buffer.concat([parts[k] || Buffer.alloc(0), b.subarray(at + 8, at + 8 + n)]); at += 12 + n; }
  const width = parts.IHDR.readUInt32BE(0), height = parts.IHDR.readUInt32BE(4); assert.deepEqual([parts.IHDR[8], parts.IHDR[9]], [8, 3]);
  const raw = require("node:zlib").inflateSync(parts.IDAT), w1 = width + 1, data = new Uint8ClampedArray(width * height * 4), px = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const f = raw[y * w1], l = x ? px[y * width + x - 1] : 0, u = y ? px[(y - 1) * width + x] : 0, c = x && y ? px[(y - 1) * width + x - 1] : 0, p = l + u - c, [dl, du, dc] = [l, u, c].map((v) => Math.abs(p - v));
    const v = px[y * width + x] = raw[y * w1 + 1 + x] + [0, l, u, (l + u) >> 1, dl <= du && dl <= dc ? l : du <= dc ? u : c][f]; data.set([...parts.PLTE.subarray((v & 255) * 3, (v & 255) * 3 + 3), 255], (y * width + x) * 4);
  }
  return { width, height, data };
}
test("árvore inteira em prints reais: vê o que está comprado sem saber onde está o mouse", () => {
  const show = (r) => [r.on.map((i) => cat.skills[i].e), r.mods.on.map((n) => cat.skills[n.s].e + "/" + n.e).sort()], off = (r) => r.off.map((i) => cat.skills[i].e);
  const a = TREE.read(png("arvore_comprado.png"), T); assert.ok(a);
  assert.deepEqual(show(a), [["Arc Lash"], ["Arc Lash/Ferocity", "Arc Lash/Inescapable Reach", "Arc Lash/Resource Generation"]]);
  // 1/15 com a ligação branca: o ponto vem de um item, não foi comprado
  for (const s of ["Frost Bolt", "Fire Bolt"]) assert.ok(off(a).includes(s), s);
  const b = TREE.read(png("arvore_devolvido.png"), T); assert.ok(b);
  assert.deepEqual(b.mods.on, []); assert.ok(b.on.includes(idx("Arc Lash"))); assert.ok(!off(b).includes("Arc Lash"));
});
test("árvore inteira: sem árvore na imagem, não responde", () => {
  const W = 700, H = 1080, data = new Uint8ClampedArray(W * H * 4); let seed = 3; for (let i = 0; i < W * H; i++) { seed = (seed * 16807) % 2147483647; const v = 30 + (seed % 60); data.set([v + (seed % 7) * 12, v, v, 255], i * 4); }
  assert.equal(TREE.read({ width: W, height: H, data }, T), null);
});
// Árvore de cada classe em volta de um centro, com as cores do jogo e os aprimoramentos de `bought` comprados
function wholeScene(tree, hub, bought, W = 700, H = 1080) {
  const d = new Uint8ClampedArray(W * H * 4), P = (n) => [350 + n.x - hub.x, 560 + n.y - hub.y], put = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < W && y < H) d.set([...c, 255], (y * W + x) * 4); };
  let seed = 9; for (let i = 0; i < W * H; i++) { seed = (seed * 16807) % 2147483647; const v = (seed % 10) - 5; d.set([44 + v, 42 + v, 48 + v, 255], i * 4); }
  const own = new Set([...bought].map((m) => m.s)), area = (n, r, c) => { const [x, y] = P(n); for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const v = c(i, j); if (v) put(x + i, y + j, v); } };
  for (const l of tree.l) {
    const ns = [tree.n[l[0]], tree.n[l[1]]], m = ns.find((n) => n.k === "m"), s = ns.find((n) => n.k === "s"), h = ns.some((n) => n.k === "h"); if (!m && !(h && s)) continue;
    const [x1, y1] = P(ns[0]), [x2, y2] = P(ns[1]), len = Math.hypot(x2 - x1, y2 - y1), c = (m ? bought.has(m) : own.has(s.s)) ? [170, 8, 8] : [82, 82, 86], w = m ? 1.6 : 2.5;
    for (let t = 0; t <= len; t += 0.4) for (let k = -w; k <= w; k += 0.5) put(x1 + ((x2 - x1) * t - (y2 - y1) * k) / len, y1 + ((y2 - y1) * t + (x2 - x1) * k) / len, c);
  }
  for (const n of tree.n) {
    if (n.k === "s") area(n, 25, (i, j) => (Math.max(Math.abs(i), Math.abs(j)) > 18 ? [35, 36, 31] : [20, 60, 120]));
    if (n.k === "m") area(n, 14, (i, j) => Math.hypot(i, j) < 14 && [90, 80, 60]);
    if (n.k === "h") area(n, 50, (i, j) => Math.abs(i) + Math.abs(j) <= 50 && (Math.abs(i) + Math.abs(j) > 30 ? [180, 10, 12] : [60, 70, 70]));
  }
  return { width: W, height: H, data: d };
}
test("árvore inteira: nas 8 classes, vê os aprimoramentos comprados e nenhum a mais", () => {
  cat.trees.forEach((tree, c) => {
    const hub = tree.n.find((n) => n.k === "h" && !n.q), first = new Map(); // o primeiro de cada passagem que só leva a aprimoramentos dela
    tree.n.forEach((g, gi) => { if (g.k !== ".") return; const kids = tree.l.filter((l) => l[0] === gi || l[1] === gi).map((l) => tree.n[l[0] === gi ? l[1] : l[0]]).filter((n) => n.k === "m" && tree.l.filter((l) => l.slice(0, 2).includes(tree.n.indexOf(n))).length === 1); if (kids.length) first.set(gi, kids[0]); });
    const bought = new Set(first.values()), r = TREE.read(wholeScene(tree, hub, bought), tree); assert.ok(r, "classe " + c);
    assert.deepEqual(r.mods.on.filter((n) => !bought.has(n)).map((n) => n.p), [], "a mais, classe " + c); assert.ok(r.mods.on.length >= 6, `classe ${c}: só ${r.mods.on.length}`);
    assert.ok(!r.off.some((s) => [...bought].some((m) => m.s === s)), "comprada lida como não comprada, classe " + c);
  });
});
