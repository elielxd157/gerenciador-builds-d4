"use strict";
// Conjuntos do Talismã na tela: quantas peças contam, o que está ligado e o que falta. Serve para o personagem e para a build.
let setsOpen = new Set(), setsHow = false;
const horaText = (t) => CONJ.tidy(t);
// "+1 na contagem" e "Conjunto: efeito" em uma peça comum são o efeito horádrico dela
const isHora = (it, t) => !/^(seal|charm)/.test(it.cat || "") && !!CONJ.line(t);
const plusName = (it, t) => (isHora(it, t) ? "Horádrico" : "Bônus de conjunto");
// O que a linha horádrica de uma peça em uso está fazendo agora
function lineState(it, t) {
  const x = isHora(it, t) && CONJ.line(t), slot = x && me && Object.keys(me.gear).find((k) => me.gear[k] === it), c = slot && CONJ.count(me.gear).find((y) => y.s === x.s); if (!c) return "";
  if (x.n) return `. ${setCount(c)}`;
  return c.on ? ". Ligado" : `. Desligado: falta o bônus de ${c.bonus[0].need} do conjunto`;
}
const setCount = (c) => `O conjunto tem ${c.n}${c.next ? ` de ${c.next.need}` : ", com todos os bônus"}`;
const pieceWord = (n) => (n === 1 ? "1 peça" : `${n} peças`);
function setSay(c) {
  const on = c.bonus.filter((b) => b.on).map((b) => b.need), list = on.length > 1 ? on.slice(0, -1).join(", ") + " e " + on.at(-1) : on[0];
  return [on.length ? (on.length === 1 ? `Bônus de ${list} ligado.` : `Bônus de ${list} ligados.`) : "Nenhum bônus ligado.", c.next && `${c.next.left === 1 ? "Falta" : "Faltam"} ${pieceWord(c.next.left)} para o de ${c.next.need}.`].filter(Boolean).join(" ");
}
function setRow(c, { want, build }) {
  const top = c.bonus.at(-1)?.need || 0, key = (build ? "b" : "c") + c.s.n, jewel = c.jewels.length, other = !build && want && !want.some((w) => w.s === c.s);
  const from = [c.charms.length && `${c.charms.length} ${c.charms.length === 1 ? "amuleto" : "amuletos"}`, jewel && `${jewel} ${jewel === 1 ? "joia horádrica" : "joias horádricas"}`, c.less && "o Selo da Mente de Diamante pede 1 a menos"].filter(Boolean).join(", ");
  return h("details", { className: "setrow" + (c.on ? " on" : ""), open: setsOpen.has(key), ontoggle: (e) => { if (e.target.open) setsOpen.add(key); else setsOpen.delete(key); } },
    h("summary", {}, h("span", { className: "grow" }, h("b", { className: "r-set" }, c.s.p), h("small", {}, setSay(c), other && " A build não usa este conjunto.")),
      h("span", { className: "pips", role: "img", "aria-label": `${c.n} de ${top}` }, Array.from({ length: Math.max(top, c.n) }, (_, i) => h("i", { className: (i < c.n ? "on" : "") + (c.bonus.some((b) => b.need === i + 1) ? " key" : "") }))), h("span", { className: "num" }, `${c.n}/${top}`)),
    from && h("p", { className: "small dim" }, `Conta: ${from}.`, !build && c.next && jewel < 3 && " Para subir: outro amuleto do conjunto, ou anel e colar com o +1 dele."),
    h("ul", {}, c.bonus.map((b) => h("li", { className: b.on ? "on" : "" }, h("b", {}, b.need), h("span", {}, b.t.replace(/ • /g, "\n• ")))),
      c.lines.map((l) => h("li", { className: "hora" + (c.on ? " on" : "") }, h("b", {}, "✧"), h("span", {}, `${SLOTS[l.slot]}: ${l.t}`, h("small", {}, c.on ? "Horádrico, ligado" : "Horádrico, só liga com o primeiro bônus do conjunto"))))));
}
const howHora = () => h("details", { className: "sethow", open: setsHow, ontoggle: (e) => { setsHow = e.target.open; } }, h("summary", { className: "small" }, "O que é item horádrico e como conseguir"),
  h("ul", { className: "small" }, [
    "É um item lendário da temporada 16 com uma linha a mais, de um conjunto do Talismã. Ela não ocupa lugar de afixo.",
    "Anel e colar: +1 na contagem do conjunto. Com 1 amuleto do conjunto e 1 joia, o bônus de 2 já liga.",
    "Arma e armadura: um efeito do conjunto, que só funciona com o bônus de 2 ligado.",
    "Pode cair pronto, ou ser feito no Cubo Horádrico: um item lendário e 5 amuletos de conjunto. O conjunto sai por sorteio.",
    "Item único não pode ser horádrico."].map((t) => h("li", {}, t))));
// gear: o equipamento; want: o da build, para dizer o que ela usa e falta
function setsPanel(gear, { want, build } = {}) {
  const mine = CONJ.count(gear), asked = want && CONJ.count(want).filter((x) => x.n > 0 || x.lines.length), lack = (asked || []).filter((w) => !mine.some((c) => c.s === w.s));
  if (!mine.length && !lack.length) return null;
  return h("section", { className: "panel sets" }, h("h3", { className: "bar-title" }, "Conjuntos do Talismã", h("span", { className: "small dim" }, build ? "Como a build fica" : "Como está o seu")),
    mine.map((c) => setRow(c, { want: asked, build })),
    lack.map((w) => h("p", { className: "setlack" }, "A build usa ", h("b", { className: "r-set" }, w.s.p), w.n > 0 ? `, com ${pieceWord(w.n)}. Você ainda não tem nenhuma equipada.` : ".")), howHora());
}
