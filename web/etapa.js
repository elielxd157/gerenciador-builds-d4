"use strict";
// Hora de mudar de etapa da build. O programa só avisa: quem troca é a pessoa.
const hasBoards = (v) => (v.paragon || []).some((s) => s.boards.length);
// O que sugerir agora, ou null. "Agora não" vale até os itens combinarem bem mais do que combinavam
function stageNow(who) {
  const { b, v } = target(who); if (!v || b.variants.length < 2) return null;
  // Antes do último nível, uma etapa que já conta com excelência ainda não serve
  const low = who.level && who.level < 70, s = CHAR.nextStage(who.gear, who.bag, b.variants.filter((x) => x === v || !low || !hasBoards(x) || hasBoards(v)), v.id), no = who.stageNo;
  return s && !(no?.id === s.id && s.pct - s.now < no.gap + 10) ? s : null;
}
const stageTitle = (s) => (s.why === "fit" ? `Seus itens já combinam mais com a etapa ${s.name}` : `Você está terminando a etapa ${s.from}`);
function stageText(who, s) {
  const { b, v } = target(who), x = b.variants.find((y) => y.id === s.id), names = (p, q) => p.skills.map((k) => k.n).filter((n) => !q.skills.some((k) => k.n === n)), add = names(x, v), out = names(v, x), and = (l) => listOf(l).replace(" ou ", " e ");
  return `${s.why === "fit" ? `Eles combinam ${s.pct}% com ela e ${s.now}% com a etapa ${s.from}, que você segue.` : `Seus itens combinam ${s.now}% com ela. A próxima é a etapa ${s.name}, e você já tem ${s.pct}% dela.`}`
    + (add.length ? ` Nas habilidades, ${add.length > 1 ? "entram" : "entra"} ${and(add)}${out.length ? ` e ${out.length > 1 ? "saem" : "sai"} ${and(out)}` : ""}.` : "");
}
function stageGo(who, s) { who.variant = s.id; delete who.stageNo; delete who.stageTold; save(who); draw(); toast(`Agora você segue a etapa ${s.name}. Para voltar, escolha a etapa em Meu personagem.`, 7000); }
function stageSkip(who, s) { who.stageNo = { id: s.id, gap: s.pct - s.now }; save(who); draw(); }
function stageBox(who) {
  const s = stageNow(who); if (!s) return "";
  return h("div", { className: "read", id: "nextstage", style: "margin-top:14px" }, h("b", {}, stageTitle(s)), h("p", { className: "small dim" }, stageText(who, s)),
    h("div", { className: "row", style: "margin-top:8px" }, h("button", { className: "primary", onclick: () => stageGo(who, s) }, "Seguir " + s.name), h("button", { onclick: () => stageSkip(who, s) }, "Agora não")));
}
// Por cima do jogo, uma vez para cada etapa
function stageTell(who) {
  if (!noticePrefs.on || !noticePrefs.stage) return;
  const s = stageNow(who); if (!s || who.stageTold === s.id) return;
  who.stageTold = s.id; quietly(notice("etapa", stageTitle(s), "Se quiser trocar, abra O que fazer agora no programa.", "good", { secs: 12 }));
}
