"use strict";
// Os sinais que o jogo põe na frente de cada linha de um item, desenhados em 24 por 24 a partir de prints do jogo.
const GMARK = (() => {
  const at = (r, deg) => { const a = (deg - 90) * Math.PI / 180; return [12 + r * Math.cos(a), 12 + r * Math.sin(a)].map((n) => +n.toFixed(2)).join(" "); };
  const path = (list) => "M" + list.join("L") + "Z", star = (n, R, r, off = 0) => path(Array.from({ length: n * 2 }, (_, i) => at(i % 2 ? r : R, off + (i * 180) / n)));
  const burst = star(8, 10.8, 6.1, 22.5), eight = [...Array(8).keys()], square = (r) => path([0, 90, 180, 270].map((d) => at(r, d)));
  // Cada desenho é uma lista de camadas: [caminho, classe]
  return {
    star: [[burst, "a"], [burst, "b"], [burst, "c"], [square(4.4), "d"]],
    starcap: [[burst, "a"], ...eight.map((i) => [path([at(10.6, 22.5 + 45 * i), at(7, 38 + 45 * i), at(5.6, 22.5 + 45 * i), at(7, 7 + 45 * i)]), i % 2 ? "b" : "c"]), ...[45, 135, 225, 315].map((d) => [path([at(6.1, d), at(4.9, d + 17), at(3.7, d), at(4.9, d - 17)]), "d"]), [square(5), "e"]],
    affix: [["M12 5.600 18.200 12 12 18.400 5.800 12ZM12 10.300 10.400 12 12 13.700 13.600 12Z", "a"]],
    reroll: [["M5.400 10.500A7 6 0 0 1 16.200 7.200", "a"], ["M18.600 13.500A7 6 0 0 1 7.800 16.800", "a"], ["M14.300 10.200 20.800 11.600 18.600 5.300Z", "b"], ["M9.700 13.800 3.200 12.400 5.400 18.700Z", "b"]],
    cap: [[square(6.6), "a"], ["M5 5h4.200L5 9.200ZM19 5v4.200L14.800 5ZM5 19v-4.200L9.200 19ZM19 19h-4.200l4.200-4.200Z", "a"]],
    power: [[star(5, 8, 4.1), "a"]],
    unique: [[path(eight.flatMap((i) => [at(i % 2 ? 6.4 : 10.2, 45 * i), at(3, 45 * i + 22.5)])), "a"]],
    temper: [["M4 8h9.500c2.500 0 4-.8 5-2h1.500v4.500h-3.500c-1.800 0-3 1.300-3 3.200v1.300h2.500v3H7v-3h2.500v-1.600C7 12.600 4.600 10.800 4 8Z", "a"]],
    own: [["M8 8h8v8H8Z", "a"]],
  };
})();
// O sinal de um afixo, na ordem do jogo: a têmpera maior usa a mesma estrela do afixo maior; o encantado mostra as setas mesmo com o bônus final
const markKind = (a) => (a.k === "t" ? (a.ga ? ["star", "Têmpera maior"] : ["temper", "Têmpera"]) : a.re ? ["reroll", "Afixo encantado no Ocultista"] : a.ga ? (a.cap ? ["starcap", "Afixo maior, com o bônus final da maximização"] : ["star", "Afixo maior"]) : a.cap ? ["cap", "Afixo com o bônus final da maximização"] : a.k === "i" ? ["own", "Da própria peça"] : ["affix", "Afixo"]);
const gmark = ([kind, label], size = 18) => h("i", { className: "gm gm-" + kind, role: "img", "aria-label": label, title: label }, svg("svg", { viewBox: "0 0 24 24", width: size, height: size, "aria-hidden": "true" }, GMARK[kind].map(([d, c]) => svg("path", { d, class: c, "fill-rule": "evenodd" }))));
// Ao lado do nome, como no jogo: uma estrela para cada afixo ou têmpera maior
const nameStars = (g) => { const n = (g.affixes || []).filter((a) => a.ga).length; return n > 0 && h("span", { className: "gstars", role: "img", "aria-label": n === 1 ? "1 maior" : `${n} maiores`, title: n === 1 ? "1 afixo ou têmpera maior" : `${n} afixos ou têmperas maiores` }, Array.from({ length: n }, () => gmark(["star", ""], 22))); };
// A cor do número, como no jogo: laranja no que ganhou o bônus final, lilás no que só a qualidade aumentou.
// A build não diz onde cai o bônus final: nela, laranja é a têmpera que o guia pede maior
const numHue = (a, it) => (it ? (a.cap ? "cap" : it.q > 0 && a.k !== "i" ? "qual" : "") : a.k === "t" && a.ga ? "cap" : "");
// O texto do afixo com o número pintado. O sinal da frente (+ ou x) fica branco. Com mais de um número, vale o que o jogo sorteia
function affixText(a, it) {
  const hue = numHue(a, it), l = hue ? [...a.t.matchAll(/\d[\d.,]*%?/g)] : [], val = (m) => +m[0].replace(/%|[.,]$|\.(?=\d{3})/g, "").replace(",", "."), m = (a.r && l.find((x) => val(x) === a.r[2])) || l[0];
  return m ? [a.t.slice(0, m.index), h("b", { className: "n-" + hue }, m[0]), a.t.slice(m.index + m[0].length)] : a.t;
}
