"use strict";
// Ícones de linha do menu e das abas, desenhados em 24 por 24.
const ICONS = {
  jour: "M5 21V4M5 4.500h13l-2.500 4 2.500 4H5M9 16.500l2 2 4-4", war: "M4 6l6 6M4 4v3.500L13 16l-2.500 2.500 2 2 3-3 3.500 3.500M20 4v3.500L16 11.500M20 4h-3.500L13 7.500M9 13.500l-2 2.500-3 3.500", pit: "M4 20h16M6 20V9l6-5 6 5v11M9.500 20v-6a2.500 2.500 0 0 1 5 0v6",
  now: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM15.6 8.4l-2.2 5-5 2.2 2.2-5Z", char: "M5 20v-8a7 7 0 0 1 14 0v8l-4-2v-4h-2v6h-2v-6H9v4Z", events: "M12 3c1 4 5.5 5.500 5.500 10.500a5.500 5.500 0 0 1-11 0c0-2.500 1.300-3.800 2.300-4.800 0 2 .8 3 1.900 3C11.700 9 10.500 6.500 12 3Z",
  map: "M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2ZM9 4v14M15 6v14", uniq: "M4 19h16M4.500 16 3 7l5 4 4-6 4 6 5-4-1.500 9Z", obol: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM9.500 9.500h5v5h-5Z", guides: "M12 6.500C10 4.500 7 4 3.500 4v14c3.500 0 6.500.5 8.500 2.500 2-2 5-2.500 8.500-2.500V4C17 4 14 4.500 12 6.500ZM12 6.500v14",
  help: "M8 5h11v11.500a3 3 0 0 1-3 3H5.500a2.500 2.500 0 0 0 2.500-2.500V6.500a2 2 0 0 0-4 0V9h4M11.500 9.500h4M11.500 13.500h4", city: "M3 20h18M5 20V11l3.500-3 3.500 3v9M12 20V9l3.500-5L19 9v11M8 20v-4h1.500v4M15 12h1M15 16h1", chat: "M4 5h16v11H10.500L6 20v-4H4Z",
  gear: "M8 4c1 2 7 2 8 0l4 3.500-2.500 3.500V20h-11v-9L4 7.500ZM12 9v11", bag: "M6 9h12l1.500 11h-15ZM9 9V7a3 3 0 0 1 6 0v2M5 14h14M12 13v2.500", skills: "M13 3 6 13.500h5L10 21l8-11h-5Z", mech: "M12 3l7 9-7 9-7-9ZM12 8.500l2.800 3.500-2.800 3.500L9.200 12Z",
  paragon: "M10 3.500h4v4h-4ZM3.500 10h4v4h-4ZM16.500 10h4v4h-4ZM10 16.500h4v4h-4ZM12 7.500v9M7.500 12h9", merc: "M9 11a3.200 3.200 0 1 0 0-6.400A3.200 3.200 0 0 0 9 11ZM3 20c0-4 2.500-6 6-6s6 2 6 6M15.500 4.800a3.200 3.200 0 0 1 0 6M17.500 14.400c2.300.8 3.500 2.700 3.500 5.600", codex: "M6.500 3H19v18H6.500A2.500 2.500 0 0 1 4 18.500v-13A2.500 2.500 0 0 1 6.500 3ZM4 18.500A2.500 2.500 0 0 1 6.500 16H19M12 5.500l1 2.500 2.500 1-2.500 1-1 2.500-1-2.500-2.500-1 2.500-1Z",
  trade: "M4 8.500h14.500L15 5M20 15.500H5.500L9 19", log: "M12 8v4.500l3 2M4.500 9A8 8 0 1 1 4 13M4 4.500V9h4.500", filters: "M4 5h16l-6 8v6.500L10 17v-4Z", notes: "M5 20C6.500 11 11 5 20 4c-.5 7.500-4.500 11.500-11.500 11.500M5 20l7-8.500",
  smith: "M4 9h9a6 6 0 0 0 6-3h1v5h-4a5 5 0 0 1-3 4v2h3v3H7v-3h3v-2a6 6 0 0 1-6-6Z", occult: "M12 3l1.800 5.200L19 10l-5.200 1.800L12 17l-1.800-5.200L5 10l5.200-1.800ZM18.500 15.500l.800 2.200 2.200.800-2.200.800-.800 2.200-.800-2.200-2.200-.800 2.200-.800Z", jewel: "M7 5h10l4 5-9 10L3 10ZM3 10h18M9 10l3 10 3-10M9 10l3-5 3 5", swap: "M5 9a7.500 7.500 0 0 1 13-2.500V3M18 6.500h-3.500M19 15a7.500 7.500 0 0 1-13 2.500V21M6 17.500h3.500",
  bell: "M6 17V11a6 6 0 0 1 12 0v6l1.500 2h-15ZM10 21h4M12 5V3",
  cmp: "M4 4.500h6.500v15H4ZM13.500 4.500H20v15h-6.500ZM6 9h2.500M6 12.500h2.500M15.500 9H18M15.500 12.500H18",
  back: "M14.500 5 7.500 12l7 7", again: "M19 12a7 7 0 1 1-2.100-5M19 3.500V7.500h-4",
  hunt: "M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13ZM15.200 15.200 20.500 20.500", flag: "M6 21V4M6 4.500h12l-3 4 3 4H6",
  watch: "M2 12s3.800-6.500 10-6.500S22 12 22 12s-3.800 6.500-10 6.500S2 12 2 12ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z", paste: "M8.500 5H6v15.500h12V5h-2.500M9 3.500h6V7H9ZM9 12h6M9 16h4", picture: "M4 5h16v14H4ZM4 16l5-5 4 4 2.500-2.500L20 17M15 9h.5", import: "M12 4v11M8 11l4 4 4-4M5 20h14", plus: "M12 5v14M5 12h14", more: "M6 12h.01M12 12h.01M18 12h.01", go: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6", close: "M6 6l12 12M18 6 6 18",
};
const icon = (k, size = 22) => svg("svg", { class: "ico", viewBox: "0 0 24 24", width: size, height: size, "aria-hidden": "true" }, svg("path", { d: ICONS[k] || ICONS.more }));
// Medalhão com o desenho do tipo de passo
const STEP_ICON = { town: "city", point: "skills", mech: "mech", board: "paragon", boss: "events", legion: "events", hell: "events", lair: "uniq", key: "uniq", obol: "obol", read: "watch", stage: "flag", build: "guides", swap: "swap", salvage: "smith", junk: "smith", quality: "smith", imprint: "occult", enchant: "occult", temper: "smith", plug: "jewel", empty: "watch", hunt: "hunt", better: "hunt",
  "j-season": "jour", "j-smith": "smith", "j-tree": "notes", "j-gear": "gear", "j-merc": "merc", "j-war": "war", "j-hell": "events", "j-city": "city", "j-cube": "mech", "j-pit": "pit", "j-nmd": "pit", "j-lair": "uniq", "j-horde": "events", "j-boss": "events", "j-board": "paragon", "j-cap": "flag" };
const disc = (kind) => h("span", { className: "disc" }, icon(STEP_ICON[kind] || "now", 22));
// Menu "mais opções": guarda o que se usa pouco. Fecha ao escolher ou ao clicar fora
function moreMenu(label, ...kids) { return h("details", { className: "more" }, h("summary", { "aria-label": label, title: label }, icon("more")), h("div", { className: "pop", onclick: (e) => { if (e.target.closest("button")) e.currentTarget.parentNode.open = false; } }, kids)); }
addEventListener("pointerdown", (e) => { for (const d of document.querySelectorAll("details.more[open]")) if (!d.contains(e.target)) d.open = false; });
addEventListener("keydown", (e) => { if (e.key === "Escape") for (const d of document.querySelectorAll("details.more[open]")) { d.open = false; d.firstChild.focus(); } });
// Abas em uma linha só: desenho em cima, nome embaixo. n: contador no canto do desenho
const tabBar = (tabs, now, pick) => h("div", { className: "tabs itabs", role: "tablist" }, tabs.map(([k, t, n]) => h("button", { role: "tab", title: t, "aria-selected": String(now === k), onclick: () => pick(k) }, icon(k), h("span", {}, t), n !== undefined && h("small", {}, ` (${n})`))));
// Botão do menu ao lado, sempre à vista: acompanhar o jogo e o que foi lido por último
function drawWatch() {
  const b = $("#bWatch"), on = !!watching; b.setAttribute("aria-pressed", String(on)); b.querySelector("span").textContent = on ? "Parar de acompanhar" : "Acompanhar o jogo";
  // Onde a tela já mostra a mesma frase, não repete aqui
  const m = $("#wmsg"); m.textContent = on && !$("#readmsg") ? readMsg.replace(/^Acompanhando\. (?=.)/, "") : ""; m.classList.toggle("err", on && readErr);
}
function toggleWatch() {
  if (watching) { stopWatching(); say(""); drawUpdate(); mustUpdate(); return draw(); }
  // O mapa do jogo dá para ler sem personagem; itens e habilidades precisam de um dono
  if (!me && !eventsOn && tool !== "map") { showChar(); if (!me) return toast("Crie primeiro o personagem que vou acompanhar"); }
  startWatching(); if (upd) drawUpdate();
}
