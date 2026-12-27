"use strict";
// Mapa interativo: os lugares fixos do jogo, com filtro, busca e o que a pessoa já fez. Pontos em pontos-dados.js.
const MAPCAT = {
  wp: { n: "Teletransportes", one: "Teletransporte", t: "#8fd0ff", m: "wp" },
  altar: { n: "Altares de Lilith e similares", one: "Altar de Lilith", t: "#ff7d6b", m: "altar", done: true },
  camp: { n: "Fortalezas", one: "Fortaleza", t: "#ffb35c", m: "camp", done: true },
  lair: { n: "Covis de chefe", one: "Covil de chefe", t: "#f0c75e", m: "lair" },
  shop: { n: "Provedor de Curiosidades", one: "Provedor de Curiosidades", t: "#7be0c3", m: "shop" },
  act: { n: "Fosso, Cidade Subterrânea e treino", one: "Atividade", t: "#b9a4ff", m: "under" },
  dgn: { n: "Masmorras", one: "Masmorra", t: "#d9d2c5", m: "dgn", done: true, off: true, far: true },
  cellar: { n: "Porões", one: "Porão", t: "#b98d62", m: "cellar", done: true, off: true, far: true },
  arena: { n: "Arenas de chefe mundial", one: "Arena de chefe mundial", t: "#f6e27a", m: "arena", off: true },
  legion: { n: "Lugares da Legião", one: "Lugar da Legião", t: "#cf9dff", m: "legion", off: true },
};
const mapPrefs = (() => { let p = {}; try { p = JSON.parse(localStorage.mapa || "{}"); } catch { /* preferências estragadas: volta ao padrão */ } return { on: { ...Object.fromEntries(Object.entries(MAPCAT).map(([k, c]) => [k, !c.off])), ...p.on }, hide: !!p.hide }; })();
const saveMapPrefs = () => { localStorage.mapa = JSON.stringify(mapPrefs); };
const MARKS = "mapafeito";
let mapDone = new Set(), mapPick = "", mapQ = "", mapBig = false, mapBack = null, spots = null;
const setMarks = (l) => { mapDone = new Set((Array.isArray(l) ? l : []).filter((x) => typeof x === "string" && x.length < 90)); };
const saveMarks = () => call("/api/marks/" + MARKS, { method: "PUT", body: JSON.stringify({ id: MARKS, feito: [...mapDone] }) }).catch((e) => toast("Não salvei: " + e.message));
// O que Lilith é no continente, Akarat é em Nahantu e as Crônicas são em Skovos
const altarName = (r) => (r === "nahantu" ? "Princípio de Akarat" : r === "skovos" ? "Crônica da Criação" : "Altar de Lilith");
const ALTAR_EN = { nahantu: "Tenet of Akarat", skovos: "Chronicle of Creation" };
// As cidades que no jogo têm o castelo dentro do teletransporte; as vilas usam o triângulo
const CASTLES = new Set(["Kyovashad", "Cerrigar", "Ked Bardu", "Gea Kul", "Zarbinzet", "Kurast Bazaar", "Temis"]);
// Desenho de cada lugar no mapa: cidade, Fosso, treino e os "altares" das outras regiões têm o seu
const spotArt = (p) => (p.c === "wp" && CASTLES.has(p.n) ? "city" : p.c === "altar" && p.r in ALTAR_EN ? "relic" : p.c === "act" ? (/Undercity/.test(p.i) ? "under" : /Training/.test(p.i) ? "train" : "pit") : MAPCAT[p.c].m);
const spotName = (p) => p.n || altarName(p.r);
function allSpots() {
  if (spots) return spots;
  const arenas = Object.entries(SANCTUARY.boss).map(([r, [x, y]]) => ({ c: "arena", id: "arena:" + r, x, y, r, n: EVENTS.REGIONS[r].arena, s: [] }));
  const legions = [...EVENTS.SITES.flat(), ...EVENTS.SITES_X].filter((s, i, l) => l.findIndex((o) => o[0] === s[0]) === i && SANCTUARY.legion[s[0]]).map((s) => ({ c: "legion", id: "legion:" + s[0], x: SANCTUARY.legion[s[0]][0], y: SANCTUARY.legion[s[0]][1], r: s[1], n: sitePlace(s), a: s[2] ? s[0] : "", s: [] }));
  spots = [...POINTS, ...arenas, ...legions];
  for (const p of spots) p.q = fold([spotName(p), p.e, p.a, p.g, MAPCAT[p.c].one, regionName(p.r), ...p.s, p.c === "altar" && p.r === "nahantu" ? "tenet preceito" : "", p.c === "altar" && p.r === "skovos" ? "chronicle" : ""].join(" "));
  return spots;
}
function spotLines(p) {
  const l = [MAPCAT[p.c].one === spotName(p) || p.c === "altar" ? regionName(p.r) : `${MAPCAT[p.c].one}, ${regionName(p.r)}`];
  if (p.c === "lair" && !p.g) l.push(`Entrada: ${p.e}. Abre no Suplício 1.`);
  else if (p.i === "S15_Tristram") l.push("Leva a Diablo, Baal e Mefisto. Abre no Suplício 10.");
  else if (p.c === "lair") l.push(`Entrada: ${p.e}. Abre no Suplício 10, depois da campanha de Skovos.`);
  else if (p.e || (p.c === "altar" && p.r in ALTAR_EN)) l.push("Em inglês: " + (p.e || ALTAR_EN[p.r]));
  if (p.a && p.a !== p.n) l.push((p.c === "legion" ? "Evento: " : "Área: ") + p.a);
  if (p.g && p.c !== "lair") l.push("Prêmio: " + p.g);
  if (p.s.length) l.push("Tem " + p.s.join(", "));
  return l;
}
const mapShown = (p) => p.id === mapPick || (mapPrefs.on[p.c] && !(mapPrefs.hide && mapDone.has(p.id)));
const mapRoot = () => document.querySelector(".gmap");
function goSpot(p, close) { mapPick = p.id; drawMap(); mapRoot()?.focusOn(p.x, p.y, close || 5); if (innerWidth <= 1080) mapRoot()?.scrollIntoView({ block: "center" }); }
// Outras telas abrem o mapa já em um tipo de lugar ou em um ponto
function showMap(what) {
  const p = what && allSpots().find((x) => x.id === what);
  if (p) mapPrefs.on[p.c] = true; else if (MAPCAT[what]) for (const k of Object.keys(MAPCAT)) mapPrefs.on[k] = k === what;
  mapPick = p?.id || ""; mapQ = ""; mapBig = false; goTool("map"); if (what) saveMapPrefs();
  if (p) mapRoot()?.focusOn(p.x, p.y, 5); else if (what) mapRoot()?.fit([0, 0, SANCTUARY.w, SANCTUARY.h]);
}
function mark(p) { if (!mapDone.delete(p.id)) mapDone.add(p.id); saveMarks(); drawMap(); }
function nextSpot(p) { let best = null, d = Infinity; for (const o of allSpots()) if (o.c === p.c && o !== p && !mapDone.has(o.id)) { const q = Math.hypot(o.x - p.x, o.y - p.y); if (q < d) { d = q; best = o; } } return best; }

function drawMap() {
  const m = $("#main"), all = allSpots(), first = !views.has("mapa"), region = Object.keys(EVENTS.REGIONS).filter((r) => EV_REGION[r]), top = m.scrollTop, typing = document.activeElement?.id === "mapq";
  const pin = (p) => { const c = MAPCAT[p.c], done = mapDone.has(p.id);
    return tip(svg("g", { class: `pin s-${p.c}` + (done ? " done" : "") + (p.id === mapPick ? " pick" : ""), style: `--t:${c.t};--x:${p.x}px;--y:${p.y}px`, tabindex: 0, role: "button", "aria-label": [spotName(p), ...spotLines(p), done && "Feito"].filter(Boolean).join(". "), click: () => { mapPick = mapPick === p.id ? "" : p.id; drawMap(); } },
      svg("circle", { r: 13, class: "hit" }), c.far && MAPART.use("dot", "speck"), MAPART.use(spotArt(p)), done && svg("path", { d: "M2.5 7.5L6.5 11.5 13 3.5", class: "tick" }), p.c !== "altar" && svg("text", { x: 17, y: 4 }, p.c === "shop" ? "Provedor" : spotName(p))), spotName(p), [...spotLines(p), done && "Feito"]); };
  const order = Object.keys(MAPCAT).reverse(), list = all.filter(mapShown).sort((a, b) => (a.id === mapPick) - (b.id === mapPick) || order.indexOf(a.c) - order.indexOf(b.c));
  const box = mapView("mapa", [0, 0, SANCTUARY.w, SANCTUARY.h], "Mapa interativo de Santuário",
    svg("image", { href: "mapa.webp", x: 0, y: 0, width: SANCTUARY.w, height: SANCTUARY.h, preserveAspectRatio: "none", class: "art" }), regionNames(), list.map(pin));
  const root = box.querySelector("svg"); root.classList.add("evmap", "gmap"); root.inside = true;
  root.onview = (u) => { root.classList.toggle("near", u < 1.9); root.classList.toggle("mid", u < 4); root.classList.toggle("wide", u > 8.8); };
  const got = all.find((p) => p.id === mapPick), next = got && MAPCAT[got.c].done && nextSpot(got);
  if (got) box.insertBefore(h("div", { className: "evinfo", style: `--t:${MAPCAT[got.c].t}` }, h("b", {}, spotName(got)), spotLines(got).map((l) => h("div", { className: "small" }, l)),
    h("div", { className: "row" }, MAPCAT[got.c].done && h("button", { className: mapDone.has(got.id) ? "" : "primary", onclick: () => mark(got) }, mapDone.has(got.id) ? "Desmarcar" : "Marcar como feito"),
      next && h("button", { onclick: () => { mapPrefs.on[next.c] = true; goSpot(next, views.get("mapa").z); } }, "Próximo mais perto"), got.c === "lair" && uqBosses().some((b) => b.lair === got.i) && h("button", { onclick: () => showUniques(got.i) }, "Ver únicos"), got.c === "shop" && h("button", { onclick: () => showObol() }, "O que comprar"), h("button", { onclick: () => { mapPick = ""; drawMap(); } }, "Fechar"))), box.lastChild);
  box.querySelector(".zoom").append(h("button", { onclick: () => mapGrow(!mapBig) }, mapBig ? "Reduzir" : "Ampliar"));
  box.lastChild.textContent = "Role a roda do mouse para aproximar e arraste para mover. De perto aparecem os nomes. Clique em um ponto para saber mais.";
  const cats = Object.entries(MAPCAT).map(([k, c]) => { const l = all.filter((p) => p.c === k), n = c.done ? l.filter((p) => mapDone.has(p.id)).length : 0;
    return h("label", { className: "mcat", style: `--t:${c.t}` }, h("input", { type: "checkbox", checked: mapPrefs.on[k], onchange: (e) => { mapPrefs.on[k] = e.target.checked; saveMapPrefs(); drawMap(); } }), MAPART.icon(c.m, 28), h("span", { className: "grow" }, c.n), h("span", { className: "small dim" }, c.done ? `${n} de ${l.length}` : l.length)); });
  const found = h("div", { className: "ofound" });
  const seek = () => { const q = fold(mapQ.trim()).split(/\s+/).filter(Boolean), l = q.length ? all.filter((p) => q.every((w) => p.q.includes(w))) : [];
    // Primeiro quem tem o texto no nome
    l.sort((a, b) => !fold(spotName(a)).includes(q[0]) - !fold(spotName(b)).includes(q[0]));
    found.replaceChildren(...l.slice(0, 10).map((p) => h("button", { onclick: () => goSpot(p) }, h("b", {}, spotName(p)), h("span", { className: "small dim" }, spotLines(p).slice(0, 2).join(". ")))), ...(q.length && !l.length ? [h("p", { className: "small dim" }, "Nada com esse texto. Tente o nome em inglês.")] : []), ...(l.length > 10 ? [h("p", { className: "small dim" }, `E mais ${l.length - 10}. Escreva mais para achar.`)] : [])); };
  seek();
  const count = (r, k) => { const l = all.filter((p) => p.c === k && p.r === r); return `${l.filter((p) => mapDone.has(p.id)).length}/${l.length}`; };
  m.replaceChildren(h("div", { className: "head" }, h("div", { className: "grow" }, h("h2", { className: "gt" }, "Mapa"), h("p", { className: "dim" }, "Os lugares fixos do jogo e o que você já fez"))),
    h("div", { className: "evgrid mgrid" }, h("div", { className: "stack" }, h("input", { id: "mapq", type: "search", value: mapQ, placeholder: "Cidade, masmorra, chefe, prêmio", "aria-label": "Buscar no mapa", oninput: (e) => { mapQ = e.target.value; seek(); } }), found,
      h("div", { className: "mcats" }, cats), h("label", { className: "row small" }, h("input", { type: "checkbox", checked: mapPrefs.hide, onchange: (e) => { mapPrefs.hide = e.target.checked; saveMapPrefs(); drawMap(); } }), "Esconder o que já fiz"),
      h("table", { className: "mreg" }, h("thead", {}, h("tr", {}, ["Região", "Altares", "Fortalezas", "Masmorras"].map((t) => h("th", {}, t)))), h("tbody", {}, region.map((r) => h("tr", {}, h("td", {}, h("button", { className: "link", onclick: () => { const [a, b, c, d] = SANCTUARY.box[r]; mapRoot().fit([a - 120, b - 120, c - a + 240, d - b + 240]); } }, regionName(r))), ["altar", "camp", "dgn"].map((k) => h("td", {}, count(r, k))))))),
      mapDone.size > 0 && h("button", { className: "link", style: "justify-self:start", onclick: () => confirmDialog("Apagar todas as marcas?", `Você marcou ${mapDone.size === 1 ? "1 lugar" : mapDone.size + " lugares"} como feito. Isso não muda nada no jogo.`, "Apagar marcas", () => { mapDone.clear(); saveMarks(); drawMap(); }) }, "Apagar todas as marcas"),
      h("p", { className: "small dim" }, "Os pontos vêm dos arquivos do jogo, versão 3.3.1. Os nomes ficam em inglês quando os arquivos não trazem o nome em português. O programa não sabe o que você já fez no jogo: marque aqui.")),
      h("div", { className: "evside" + (mapBig ? " big" : "") }, box)));
  m.scrollTop = top; if (first) root.fit(EV_HOME);
  if (typing) { const q = $("#mapq"); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
}
function mapGrow(on) { const b = mapRoot().viewBox.baseVal, now = [b.x, b.y, b.width, b.height]; mapBig = on; drawMap(); mapRoot().fit(on ? now : mapBack || now); mapBack = on ? now : null; }
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && mapBig && tool === "map") mapGrow(false); });
