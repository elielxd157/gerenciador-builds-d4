"use strict";
// Quanto vale: guarda o preço dos anúncios que a pessoa viu no diablo.trade e acha os parecidos com um item. Só as contas.
(function (root, make) { if (typeof module === "object" && module.exports) module.exports = make(require("./personagem.js")); else root.WORTH = make(root.CHAR); })(typeof self !== "undefined" ? self : globalThis, function (CHAR) {
  const DAY = 864e5, KEEP = 21 * DAY, MOST = 1500, NEED = 3;
  // O afixo sem o número; em inglês quando se sabe, porque o site e o jogo escrevem diferente em português
  const keyOf = (a) => CHAR.fold(a.en ? CHAR.bareEn(a) : a.t.replace(/[+x]?\s*\d[\d.,]*\s*%?/g, " ")).replace(/[^a-z]+/g, " ").trim(), own = (it) => it.affixes.filter((a) => (a.k || "e") === "e");
  // O que fica guardado de um item: nada de quem vende
  const brief = (it) => ({ c: it.cat, r: it.rarity, ...(CHAR.isUnique(it) && { n: CHAR.fold(it.en || it.name) }), p: it.power || 0, g: own(it).filter((a) => a.ga).length, a: own(it).map(keyOf).sort() });
  const sign = (it) => JSON.stringify([it.cat, CHAR.fold(it.en || it.orig || it.name), it.power || 0, it.affixes.map((a) => CHAR.fold(a.t)).sort()]);
  const hash = (s) => { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31) ^ c; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
  const okRow = (x) => !!x && typeof x.s === "string" && typeof x.c === "string" && x.v > 0 && x.t > 0 && Array.isArray(x.a) && x.a.every((k) => typeof k === "string");
  // Um anúncio com preço entra uma vez só; visto de novo, vale o preço de agora. Devolve se algo mudou
  function add(list, it, now = Date.now()) {
    const v = it?.offer?.ask; if (!(v > 0) || it.offer.lost || !it.affixes.length) return false;
    const s = hash(sign(it)), old = list.find((x) => x.s === s);
    if (old) { const change = old.v !== v || now - old.t > DAY; if (change) Object.assign(old, { v, t: now }); return change; }
    list.push({ s, ...brief(it), v, t: now }); return true;
  }
  const trim = (list, now = Date.now()) => list.filter((x) => now - x.t < KEEP).sort((a, b) => a.t - b.t).slice(-MOST);
  function close(x, b) {
    if (x.c !== b.c || x.g !== b.g || Math.abs(x.p - b.p) > 50) return false;
    if (b.n) return x.n === b.n;
    if (x.n || (x.r === "legendary") !== (b.r === "legendary")) return false;
    const all = Math.max(x.a.length, b.a.length), hit = b.a.filter((k) => x.a.includes(k)).length; return hit >= 2 && hit >= all - 1;
  }
  // Devolve { n, lo, hi, mid }: quantos parecidos e entre quanto e quanto pedem. ok: dá para confiar na faixa
  function find(list, it, now = Date.now()) {
    const b = brief(it), me = it.offer && hash(sign(it)); if (!b.a.length) return { n: 0, ok: false };
    const l = list.filter((x) => now - x.t < KEEP && x.s !== me && close(x, b)).map((x) => x.v).sort((x, y) => x - y), n = l.length; if (n < NEED) return { n, ok: false };
    // Com muitos, as pontas não contam: sempre há quem peça um preço sem sentido
    const cut = n >= 5 ? Math.max(1, Math.floor(n / 5)) : 0, m = l.slice(cut, n - cut); return { n, ok: true, lo: m[0], hi: m.at(-1), mid: l[n >> 1] };
  }
  return { add, trim, find, okRow, keyOf, NEED, KEEP, MOST };
});
