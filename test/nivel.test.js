"use strict";
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const LEVEL = require("../web/nivel.js"), DIGITS = require("../web/nivel-dados.js");
const RAW = JSON.parse(fs.readFileSync(path.join(__dirname, "amostras/nivel.json"), "utf8"));
// Recortes de prints reais, 61 por 61 pontos, com o losango no meio
const crop = (k) => { const b = Buffer.from(RAW[k], "base64"), data = new Uint8ClampedArray(61 * 61 * 4); for (let i = 0; i < 61 * 61; i++) { data[i * 4] = b[i * 3]; data[i * 4 + 1] = b[i * 3 + 1]; data[i * 4 + 2] = b[i * 3 + 2]; data[i * 4 + 3] = 255; } return { width: 61, height: 61, data }; };
const shade = (img, f) => ({ ...img, data: img.data.map((v, i) => (i % 4 === 3 ? 255 : v * f)) });

test("lê o nível nos prints reais e recusa o que não é o losango", () => {
  for (const n of [1, 7, 11, 20, 29]) { assert.equal(LEVEL.look(crop(n), 1), n); assert.equal(LEVEL.look(shade(crop(n), 0.93), 1), n, "um pouco mais escuro"); }
  const f = LEVEL.find(crop(29), 1); assert.ok(f.n === 29 && Math.abs(f.x - 30) < 4 && Math.abs(f.y - 30) < 5, "diz também onde está o losango");
  assert.equal(LEVEL.look(crop("mapa"), 1), null);
  assert.equal(LEVEL.look({ width: 61, height: 61, data: new Uint8ClampedArray(61 * 61 * 4) }, 1), null);
  assert.equal(LEVEL.look({ width: 400, height: 300, data: new Uint8ClampedArray(400 * 300 * 4) }), null, "print pequeno");
});

test("desenhado no losango, nenhum nível é lido como outro", () => {
  let seed = 7, ok = 0, all = 0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, base = crop(1);
  for (let v = 1; v <= 70; v++) for (let k = 0; k < 2; k++) {
    const im = { width: 61, height: 61, data: Uint8ClampedArray.from(base.data) }, d = im.data;
    for (let y = 22; y < 39; y++) for (let x = 25; x < 36; x++) for (let c = 0; c < 3; c++) d[(y * 61 + x) * 4 + c] = base.data[(y * 61 + x + (x < 31 ? -5 : 5)) * 4 + c]; // apaga o número
    const t = [...String(v)].map((n) => DIGITS[n].at(-1)), H = 10.4, ws = t.map((m) => m.w * H), tot = ws.reduce((a, b) => a + b, 0) + 1.6 * (t.length - 1), y0 = 30.5 - H / 2 + rnd() - 0.5; let x0 = 30.5 - tot / 2 + rnd() - 0.5;
    t.forEach((m, i) => { for (let y = 20; y < 41; y++) for (let x = 14; x < 47; x++) { let s = 0; for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { const u = ((x + (a + 0.5) / 4 - x0) / ws[i]) * LEVEL.GW, w = ((y + (b + 0.5) / 4 - y0) / H) * LEVEL.GH; if (u >= 0 && w >= 0 && u < LEVEL.GW && w < LEVEL.GH) s += m.g[Math.floor(w) * LEVEL.GW + Math.floor(u)]; } s /= 16; for (let c = 0; c < 3; c++) { const j = (y * 61 + x) * 4 + c; d[j] = d[j] * (1 - s) + 246 * s; } } x0 += ws[i] + 1.6; });
    for (let i = 0; i < d.length; i++) if (i % 4 < 3) d[i] += (rnd() - 0.5) * k * 16;
    const r = LEVEL.look(im, 1); all++; if (r === v) ok++; else assert.equal(r, null, `${v} lido como ${r}`);
  }
  assert.ok(ok > all * 0.6, `${ok} de ${all}`);
});

test("nível só sobe sozinho, e a correção da pessoa vale", () => {
  assert.deepEqual(LEVEL.judge({}, 20), { kind: "up", n: 20 });
  assert.deepEqual(LEVEL.judge({ level: 20 }, 20), { kind: "same", n: 20 });
  assert.deepEqual(LEVEL.judge({ level: 20 }, 7), { kind: "low", n: 7 });
  assert.deepEqual(LEVEL.judge({ level: 23, levelFix: { 28: 23 } }, 28), { kind: "same", n: 23 });
  assert.equal(LEVEL.judge({ level: 0, paragon: { x: [3] } }, 45).kind, "", "com excelência não é mais nível");
  assert.equal(LEVEL.judge({ level: 5 }, null).kind, "");
});
