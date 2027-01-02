"use strict";
// Tamanho da letra: o do programa, guardado neste computador, e o dos avisos por cima do jogo, guardado com os avisos.
const TEXT_SIZES = [[1, "Normal"], [1.15, "Grande"], [1.3, "Muito grande"]], OVER_SIZES = [[1, "Normal"], [1.2, "Grande"], [1.45, "Muito grande"]];
const textSize = () => TEXT_SIZES.find(([v]) => v === +localStorage.letra)?.[0] || 1;
const setText = () => document.documentElement.style.setProperty("--fs", textSize());
setText();
function textDialog() {
  const pick = (label, opts, now, set) => h("div", { className: "chips", role: "group", "aria-label": label }, opts.map(([v, t]) => h("button", { type: "button", "aria-pressed": String(v === now), onclick: () => { set(v); textDialog(); } }, t)));
  dialog(h("div", { className: "stack" }, h("h2", {}, "Tamanho da letra"),
    h("h3", {}, "No programa"), pick("No programa", TEXT_SIZES, textSize(), (v) => { localStorage.letra = v; setText(); }),
    h("h3", {}, "Por cima do jogo"), pick("Por cima do jogo", OVER_SIZES, noticePrefs.size, (v) => { noticePrefs.size = v; saveNotice(); frameNow(); quietly(notice("letra", "Letra deste tamanho", "É assim que os avisos vão aparecer.", "good", { secs: 6, force: true })); }),
    h("p", { className: "small dim" }, "O aviso de teste fica 6 segundos no canto da tela."),
    h("div", { className: "end" }, h("button", { className: "primary", onclick: close }, "Pronto"))));
}
