"use strict";
// Teclas que valem com o jogo na frente: abrir o programa por cima dele, perguntar à IA e andar na rota do mapa.
// O programa por cima do jogo é esta mesma janela, estreita e com um menu curto no lugar da barra do lado.
const KEYS = ["F6", "F7", "F8", "F9", "F10"];
const keyPrefs = (() => { const d = { win: "F8", route: "F7", told: 0 }; try { return { ...d, ...JSON.parse(localStorage.teclas || "{}") }; } catch { return d; } })();
const saveKeys = () => { localStorage.teclas = JSON.stringify(keyPrefs); };
const over = { on: false, k: "", hear: false, hint: false };
const keyPost = (what, k = "") => call(`/api/tecla/${what}?k=${k}`, { method: "POST" });
const routeOver = () => !!mapRoute && noticePrefs.on && noticePrefs.route;
// A tecla da rota só fica reservada enquanto há uma rota
let keyAsked = "";
function keysSet() {
  const want = [keyPrefs.win, routeOver() ? keyPrefs.route : ""]; if (want.join() !== keyAsked) { keyAsked = want.join(); quietly(keyPost("janela", want[0])); quietly(keyPost("rota", want[1])); }
  const b = $("#bKeys"); if (b) b.textContent = "Teclas no jogo" + (keyPrefs.win ? `: ${keyPrefs.win} abre aqui` : "");
}
async function keysHear() {
  if (over.hear) return; over.hear = true;
  for (let now = "?ja=1"; ; now = "") {
    let r; try { r = await (await call("/api/tecla/ouvir" + now)).json(); } catch { await new Promise((ok) => setTimeout(ok, 3000)); continue; }
    try { if (r.over !== over.on) overGame(r.over); if (r.k === "feito" || r.k === "pular") routeKey(r.k); } catch (e) { console.error(e); }
  }
}
// ---------- por cima do jogo ----------
function overGame(on) {
  over.on = on; document.body.classList.toggle("over", on); $("#over").replaceChildren(...(on ? overMenu() : [])); if (!on) return;
  // Um alarme de evento acabou de sair: abre já no lugar dele
  if (evLast && Date.now() - evLast.at < 120e3) { const x = evLast; evLast = null; showEvents(); return evSee(x.k); }
  if (mapRoute && over.k !== "route") { over.k = "route"; return showMap(); }
  draw(); $("#main").scrollTop = 0;
}
function overMenu() {
  const b = (k, t, at, go) => h("button", { "aria-current": String(at), title: t, onclick: () => { $("#side").classList.remove("show"); go(); } }, icon(k, 20), h("span", {}, t));
  const build = builds.find((x) => x.id === me?.build) || cur, on = !guidesOn && !charOn && !eventsOn && !tool;
  return [b("now", "Agora", tool === "now", () => goTool("now")), b("char", "Personagem", charOn, showChar), b("map", "Mapa", tool === "map", () => showMap()), b("events", "Eventos", eventsOn, showEvents),
    build && b("gear", "Build", on && tab !== "filters", () => { if (cur !== build || !on) open(build); tab = "gear"; draw(); }), build && b("filters", "Filtro", on && tab === "filters", () => { if (cur !== build || !on) open(build); tab = "filters"; draw(); }),
    h("button", { title: "Mostrar o menu inteiro", onclick: () => $("#side").classList.toggle("show") }, icon("more", 20), h("span", {}, "Mais")),
    h("button", { className: "back", onclick: () => quietly(keyPost("voltar")) }, `Voltar ao jogo${keyPrefs.win ? ` (${keyPrefs.win})` : ""}`)];
}
const drawOver = () => { if (over.on) $("#over").replaceChildren(...overMenu()); };
// ---------- rota ----------
let routeSaid = "";
function routeNow() {
  const [a] = routeOver() ? routeLeft() : []; let title = "", text = "";
  if (a) {
    const n = mapRoute.order.length, k = keyPrefs.route; title = `Parada ${n - routeLeft().length + 1} de ${n}: ${spotName(a)}`;
    text = [routeText(ROTA.leg(spotBy(mapRoute.at), a, wayGates())), spotLines(a).find((x) => x.startsWith("Área")), k && `${k}: feito. Shift+${k}: pular.`].filter(Boolean).join("\n");
  }
  const now = title && title + text + noticePrefs.corner; if (now !== routeSaid) { routeSaid = now; quietly(call("/api/notice", { method: "POST", body: JSON.stringify({ id: "rota", title, text, tone: "good", secs: 0, corner: noticePrefs.corner }) })); }
  keysSet();
}
function routeKey(k) {
  const [a] = routeLeft(); if (!a) return;
  if (k === "feito") mark(a); else if (routeLeft().length > 1) skipStop(); else return;
  if (!mapRoute) quietly(notice("rotafim", "Rota terminada", "Não falta mais nada nela.", "good", { secs: 8, sound: true })); else routeNow();
}
// ---------- escolher as teclas ----------
function keysDialog() {
  const all = { win: "Abrir este programa por cima do jogo", ask: "Perguntar à IA", route: "Marcar a parada da rota como feita" }, val = (k) => (k === "ask" ? iaPrefs.key : keyPrefs[k]);
  const set = (k, v) => {
    // Uma tecla faz uma coisa só: quem a usava fica com a que esta soltou
    const was = val(k), put = (q, x) => { if (q === "ask") { iaPrefs.key = x; saveIa(); iaKey(); } else keyPrefs[q] = x; };
    for (const q of Object.keys(all)) if (q !== k && v && val(q) === v) put(q, was);
    put(k, v); saveKeys(); keyAsked = ""; routeNow(); drawOver(); keysDialog();
  };
  dialog(h("div", { className: "stack" }, h("h2", {}, "Teclas no jogo"), h("p", { className: "small dim" }, "Só valem com o Diablo IV na frente. O jogo precisa estar em janela ou em tela cheia sem borda."),
    Object.entries(all).map(([k, t]) => h("label", { className: "row" }, h("span", { className: "grow" }, t), h("select", { "aria-label": t, onchange: (e) => set(k, e.target.value) }, [...KEYS, ""].map((x) => h("option", { value: x, selected: x === val(k) }, x || "Nenhuma"))))),
    h("ul", { className: "small dim" }, h("li", {}, "O programa abre do lado direito do jogo. Arraste ou mude o tamanho, e ele abre assim da próxima vez."), h("li", {}, "A mesma tecla volta para o jogo. Fechar a janelinha no X também só volta para o jogo."), h("li", {}, "O jogo não pausa: abra em um lugar seguro."), h("li", {}, "A tecla da rota aparece quando você traça uma rota no Mapa. Com Shift, ela pula a parada.")),
    h("div", { className: "end" }, h("button", { className: "primary", onclick: close }, "Pronto"))));
}
// Nas primeiras vezes que acompanha o jogo, conta que a tecla existe
function keysHint() { if (!keyPrefs.win || keyPrefs.told >= 3 || !noticePrefs.on || over.hint) return; over.hint = true; keyPrefs.told++; saveKeys(); quietly(notice("tecla", `${keyPrefs.win} abre o programa aqui`, "A mesma tecla volta para o jogo.", "", { secs: 12, force: true })); }
