"use strict";
// Primeira abertura: três passos para quem ainda não tem nada no programa. Aparece em "O que fazer agora".
// localStorage.inicio: "1" enquanto a pessoa está nos passos; startPick: ela saiu daqui para escolher a build
let startPick = false;
// Quem já segue uma build e já mostrou alguma peça não precisa mais dos passos
const starting = () => localStorage.inicio === "1" && !(me?.build && (watching || Object.keys(me.gear).length));
function endStart() { delete localStorage.inicio; startPick = false; if (tool === "now") draw(); }
// Chamado ao abrir o programa. Devolve true quando não há nada salvo e os passos devem aparecer
function firstTime() { if (!chars.length && !builds.length) localStorage.inicio = "1"; iaMe(); if (!starting()) return false; goTool("now"); return true; }
// Build nova vinda dos passos: o personagem já segue ela e a tela volta para cá
function startBuild(b) {
  if (!startPick || !starting() || !me) return;
  // Depois do aviso de build salva, que vem logo em seguida
  if (b.cls !== me.cls) return queueMicrotask(() => toast(`Essa build é de ${CLASSES[b.cls]}, e o seu personagem é ${CLASSES[me.cls]}. Escolha uma da mesma classe.`, 8000));
  startPick = false; me.build = b.id; me.variant = ""; save(me); goTool("now");
}
function startGuides(view) { startPick = true; gf.cls = String(me.cls); gview = view; guidesTop = 0; showGuides(); }
function drawStart() {
  const m = $("#main"), b = me && builds.find((x) => x.id === me.build), at = !me ? 1 : !b ? 2 : 3;
  const step = (n, title, done, ...body) => h("li", { className: "sstep" + (n === at ? " now" : n < at ? " ok" : "") }, h("span", { className: "num", "aria-hidden": "true" }, n < at ? "✓" : n), h("div", { className: "grow stack" }, h("h3", {}, title), n < at ? h("p", { className: "small dim" }, done) : n === at ? body : []));
  const make = (c) => { newChar(name.value.trim() || "Meu personagem", c); const o = builds.find((x) => x.cls === c); if (o) { me.build = o.id; save(me); } draw(); };
  const name = h("input", { maxLength: 60, placeholder: "Nome do personagem (pode deixar vazio)", "aria-label": "Nome do personagem" });
  m.replaceChildren(h("div", { className: "head" }, h("div", { className: "grow" }, h("h2", { className: "gt" }, "Primeiros passos"), h("p", { className: "dim" }, "Três coisas e o programa já diz o que fazer no jogo"))),
    h("ol", { className: "ssteps" },
      step(1, "Qual é a sua classe?", me && `${me.name}, ${CLASSES[me.cls]}`, name, h("div", { className: "sclass" }, CLASSES.map((c, i) => h("button", { onclick: () => make(i) }, classIcon(i), h("span", {}, c))))),
      step(2, "Escolha a build que vai seguir", b && b.name, h("p", { className: "small dim" }, me && `Abra um guia de ${CLASSES[me.cls]} e clique em Salvar nas minhas builds.`),
        h("div", { className: "row" }, h("button", { className: "primary", onclick: () => startGuides("leveling") }, "Estou subindo de nível"), h("button", { onclick: () => startGuides("endgame") }, "Já estou no nível máximo"), h("button", { onclick: () => { startPick = true; importDialog(); } }, "Tenho um link"))),
      step(3, "Deixe o programa ver o jogo", "", h("p", { className: "small dim" }, "Ele lê só o que aparece na tela, como um print. Não mexe no jogo nem na memória dele."),
        h("ul", { className: "small" }, h("li", {}, "Abra o inventário no jogo e pare o mouse em cada peça que você usa."), h("li", {}, "Abra as habilidades e pare o mouse nas que você comprou."), h("li", {}, "Abra o mapa, para marcar teletransportes e fortalezas.")),
        h("div", { className: "row" }, h("button", { className: "primary", onclick: () => { endStart(); if (!watching) toggleWatch(); } }, "Acompanhar o jogo"), h("button", { onclick: endStart }, "Depois")))),
    me ? h("button", { className: "link", style: "margin-top:14px", onclick: endStart }, "Pular os passos") : h("button", { className: "link", style: "margin-top:14px", onclick: backupDialog }, "Já usei o programa antes: restaurar um backup"));
}
