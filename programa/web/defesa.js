"use strict";
// Defesa: quanto de armadura, vida e resistência vem das peças lidas, e o que mostra a tela de atributos do jogo. Só contas.
(function (root) {
  const fold = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const ELEMENTS = [["fire", "Fogo", "a fogo", /\b(igneo|fogo|fire)\b/], ["cold", "Gelo", "a gelo", /\b(gelido|gelo|cold)\b/], ["light", "Eletricidade", "a eletricidade", /\b(eletrico|eletricidade|lightning)\b/], ["poison", "Veneno", "a veneno", /\b(venenoso|veneno|poison)\b/], ["shadow", "Sombra", "a sombra", /\b(sombrio|sombra|sombras|shadow)\b/]];
  const NAME = { armor: "armadura", life: "vida máxima", all: "resistência a todos os elementos", ...Object.fromEntries(ELEMENTS.map(([k, , t]) => [k, "resistência " + t])) };
  // "1.234", "1,234" e "7,5": o ponto seguido de três dígitos é milhar
  const num = (t) => { const s = t.replace(/[.,](?=\d{3}(\D|$))/g, ""); return parseFloat(s.replace(",", ".")); };
  // Uma linha de peça que conta sempre, sem condição: { k, n, pct } ou null. "Ao se ferir…" e "na forma de urso" ficam de fora
  function line(t) {
    const m = fold(t).replace(/\s*[[(].*$/, "").trim().match(/^[+x]?\s*(\d[\d.,]*)\s*(%)?\s+(?:de |da |to |of )?(.+?)[.]?$/); if (!m) return null;
    const n = num(m[1]), pct = !!m[2], w = m[3]; if (!Number.isFinite(n)) return null;
    const k = /^(armadura( total)?|(total )?armor)$/.test(w) ? "armor" : /^(vida maxima|maximum life)$/.test(w) ? "life" : /^(resistencia a todos os elementos|resistance to all elements|all resist(ance)?)$/.test(w) ? "all"
      : (ELEMENTS.find(([, , , r]) => r.test(w)) || [])[0]; if (!k) return null;
    if (!["armor", "life", "all"].includes(k) && !/^(resistencia( a)?( dano)? \S+|\S+ resistance)$/.test(w)) return null; // "dano ígneo" não é resistência
    return { k, n, pct };
  }
  // O que uma peça dá. gems: textos do efeito das gemas nela
  function piece(it, gems = []) {
    const out = { armor: 0, life: 0, all: 0, pct: {} }; for (const [k] of ELEMENTS) out[k] = 0;
    for (const t of [it.base, ...it.affixes.map((a) => a.t), ...gems]) { const l = t && line(t); if (!l) continue; if (l.pct) out.pct[l.k] = (out.pct[l.k] || 0) + l.n; else out[l.k] += l.n; }
    return out;
  }
  const helps = (p) => p.armor + p.life + p.all + ELEMENTS.reduce((n, [k]) => n + p[k], 0) + Object.keys(p.pct).length > 0;
  function total(list) {
    const out = { armor: 0, life: 0, all: 0, pct: {} }; for (const [k] of ELEMENTS) out[k] = 0;
    for (const p of list) { for (const k of ["armor", "life", "all", ...ELEMENTS.map((e) => e[0])]) out[k] += p[k]; for (const [k, n] of Object.entries(p.pct)) out.pct[k] = (out.pct[k] || 0) + n; }
    return out;
  }
  // Resistências lado a lado. sheet: números da tela do jogo, que valem mais que a soma das peças
  function resists(sum, sheet) {
    const from = sheet && ELEMENTS.filter(([k]) => sheet[k] >= 0).length >= 3 ? sheet : null, l = ELEMENTS.filter(([k]) => !from || from[k] >= 0).map(([k, name]) => ({ k, name, n: from ? from[k] : sum[k] + sum.all }));
    const top = Math.max(...l.map((x) => x.n)), low = Math.min(...l.map((x) => x.n));
    // Só chama de fraca a que fica bem atrás das outras: um ponto a menos não é problema
    const weak = top > 0 && low < top * 0.8 ? l.filter((x) => x.n <= low * 1.05) : [];
    return { game: !!from, top, list: l, weak: weak.length < l.length ? weak.map((x) => x.k) : [] };
  }
  // Print da tela de atributos: nome de um lado e número do outro, na mesma linha. Com menos de três achados não vale
  const MINUS = /\b(dano|damage|bonus|reducao|reduction|evoca|lacaio|summon|minion|regenera|por segundo|per second|ao (acertar|atingir|matar|se)|on (hit|kill)|sorte|lucky|porcentagem)\b/;
  function sheet(lines) {
    const out = {}, put = (k, n) => { if (!(k in out) && Number.isFinite(n) && n >= 0) out[k] = n; };
    for (const t of lines) {
      const f = fold(t).replace(/[|_•·*]+/g, " ").replace(/\s+/g, " ").trim(), m = f.match(/^\W*([a-z][a-z ]+?)\s*[:.…-]*\s*(\d[\d.,]*)\s*(%)?\W*$/); if (!m) continue;
      const w = m[1].trim(), n = num(m[2]), res = /\bresist/.test(w), clean = w.replace(/\bdano\b/, "");
      if (res) { const e = ELEMENTS.find(([, , , r]) => r.test(w)); if (e && !MINUS.test(clean)) put(e[0], n); }
      else if (/^(armadura|armor)$/.test(w) && !m[3]) put("armor", n);
      else if (/^(vida|vida maxima|maximum life|life)$/.test(w) && !m[3]) put("life", n);
    }
    return Object.keys(out).length >= 3 ? out : null;
  }
  // Na tela de atributos o número fica longe do nome, na mesma altura. l: [{ text, x0, x1, y0, y1 }]
  function pair(l) {
    const alone = (t) => /^\W*\d[\d.,]*\s*%?\W*$/.test(t.text), mid = (t) => (t.y0 + t.y1) / 2, used = new Set();
    return l.filter((t) => !alone(t)).map((t) => {
      if (/\d\s*%?\W*$/.test(t.text)) return t.text;
      // O texto mais perto à direita, na mesma linha: se não for um número, o nome fica sem valor
      const next = l.filter((o) => o !== t && o.x0 >= t.x1 - 2 && Math.abs(mid(o) - mid(t)) < Math.max(t.y1 - t.y0, o.y1 - o.y0) * 0.6).sort((a, b) => a.x0 - b.x0)[0];
      if (!next || !alone(next) || used.has(next)) return t.text;
      used.add(next); return t.text + " " + next.text;
    });
  }
  const api = { num, pair, ELEMENTS, NAME, line, piece, helps, total, resists, sheet };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.DEFENSE = api;
})(typeof self !== "undefined" ? self : globalThis);
