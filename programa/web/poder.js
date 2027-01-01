"use strict";
// O que o aspecto ou o único faz, com os números do jogo no lugar de cada "#".
const POWER = (() => {
  // n: um valor por "#", na ordem: [do mais fraco, ao mais forte], [fixo] ou 0 quando depende do personagem ou não dá para saber
  const num = (v) => (Array.isArray(v) && v.length ? v.map((x) => x.toLocaleString("pt-BR", { maximumFractionDigits: 2 })).join(" a ") : "X");
  const tidy = (d) => String(d || "").replace(/#%#%/g, "#%").replace(/\s*\n\s*/g, " ").trim();
  // Pedaços do texto: os números que mudam de item para item vêm marcados para a tela destacar
  // pv: os números que a peça mostra e o catálogo não tem
  // pw: os números lidos na peça, com a faixa que o jogo mostrou. plain: peça comum, em que vale a faixa do catálogo quando o jogo não mostrou
  function parts(d, n, pw, plain, pv) {
    const t = tidy(d).split("#"), use = Array.isArray(n) && n.length === t.length - 1 ? n : [];
    const span = (e, c) => (e.length === 3 ? e.slice(1) : plain && c?.length === 2 && e[0] >= Math.min(...c) && e[0] <= Math.max(...c) ? c : null);
    const own = (i, u) => { const e = pw?.[i], r = e && span(e, use[i]); return e ? { n: num([e[0]]) + u, v: true, own: true, ...(r && { r: `de ${num(r)}${u}` }) } : pv && Number.isFinite(pv[i]) && !use[i] ? { n: num([pv[i]]) + u, v: true, own: true } : null; };
    return t.flatMap((s, i) => (i ? [own(i - 1, s[0] === "%" ? "%" : "") || { n: num(use[i - 1]) + (s[0] === "%" ? "%" : ""), x: !use[i - 1], v: !use[i - 1] || use[i - 1].length > 1 }, s[0] === "%" ? s.slice(1) : s] : [s])).filter((s) => s !== "");
  }
  const text = (d, n) => parts(d, n).map((p) => p.n || p).join("");
  // Peças em que o jogo aumenta a força do aspecto
  const more = (slot, type) => (slot === "amulet" ? "No colar" : /duas mãos|arma de haste|cajado|bastão|\barco\b|\bbesta\b(?! de mão)|glaive/i.test(type || "") ? "Em arma de duas mãos" : "");
  return { parts, text, more };
})();
if (typeof module !== "undefined") module.exports = POWER;
