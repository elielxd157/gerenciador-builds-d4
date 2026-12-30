"use strict";
// Mapa do jogo na tela Eventos, com o ponto exato de cada evento. Os pontos e as áreas vêm de mapa-dados.js.
let evOnly = "", evPick = "", evBig = false;
// O continente. Skovos fica à esquerda, fora desta vista, e aparece em "Ver tudo"
const EV_HOME = [2250, 40, 4000, 4480];
// Nomes das regiões fora da terra, nos mesmos lugares do mapa do jogo
const EV_REGION = { scosglen: [5560, 560], fractured: [5800, 2250, ["CIMEIRAS", "FRATURADAS"]], steppes: [3110, 1040], kehjistan: [2600, 2240], hawezar: [5790, 3170], nahantu: [3960, 4300], skovos: [1880, 3520] };
// Nomes escritos à esquerda do ponto, para não cobrir o vizinho
const EV_LEFT = new Set(["Carrowcrest Ruins", "Norgoi Vigil", "Temple of Rot", "Alcarnus", "Dilapidated Aqueducts", "Fields of Desecration", "Viz-jun", "Haunted Wreckage"]);
const evInk = (k) => (k === "boss" ? "#f0c75e" : k === "legion" ? "#cf9dff" : "#ff6a50");
const sitePlace = (s) => s[2] || s[0];
// Onde fica no mapa o nome de um lugar da Legião
const siteText = (s) => (s[2] ? `${s[0]}, em ${s[2]}` : s[0]);

// O que marcar para uma linha da página. how: "sure" visto no jogo, "guess" previsão de um lugar só, "maybe" um dos possíveis
function evMarks({ k, s, d }) {
  const how = d.sure ? "sure" : d.guess ? "guess" : "maybe", far = !s.on && s.start - Date.now() > 36e5;
  if (k === "boss") {
    const pin = (r, how, extra) => ({ id: `${k}:${r}`, k, r, how, far, extra, at: SANCTUARY.boss[r], name: EVENTS.REGIONS[r].arena, v: r,
      lines: [regionName(r), extra ? (how === "sure" ? "O segundo chefe nasce exatamente aqui." : "Uma das 2 arenas do segundo chefe, na expansão.") : how === "sure" ? `${d.boss} nasce exatamente aqui, às ${clock(s.start)}.` : `Uma das ${d.regions.length} arenas do chefe mundial. Ele nasce exatamente neste ponto, se for a escolhida.`] });
    return { pins: [...d.regions.map((r) => pin(r, how)), ...(d.second ? (d.secondAt ? [d.secondAt] : ["nahantu", "skovos"]).filter((r) => !d.regions.includes(r)).map((r) => pin(r, d.secondAt ? "sure" : "maybe", true)) : [])], areas: [] };
  }
  if (k === "legion") {
    const pin = (x, how, extra) => ({ id: `${k}:${x[0]}`, k, r: x[1], how, far, extra, at: SANCTUARY.legion[x[0]], name: sitePlace(x), v: x[0],
      lines: [regionName(x[1]), x[2] && `Evento: ${x[0]}`, extra && how !== "sure" ? "Legião da expansão, por previsão. A luta é neste ponto." : how === "sure" ? `A Legião é aqui, às ${clock(s.start)}.` : `Um dos ${d.sites.length} lugares desta Legião. A luta é neste ponto, se for o escolhido.`] });
    return { pins: [...d.sites.map((x) => pin(x, how)), pin(d.extra, d.extraSure ? "sure" : "guess", true)], areas: [] };
  }
  return { areas: d.regions.flatMap((r) => SANCTUARY.hell[r].map(([name, pts]) => ({ id: `${k}:${r}:${name}`, k, r, how, far, name, pts, v: r, lines: [regionName(r), how === "maybe" ? "Área que a Maré toma, se for nesta região." : "Área que a Maré Infernal toma nesta região."] }))),
    pins: d.regions.flatMap((r) => { const known = evSeen.altar?.[k + s.start], all = SANCTUARY.altar[r], one = all.filter((x) => x[2] === known);
      return (one.length ? one : all).map(([x, y, area]) => ({ id: `altar:${area}:${r}`, k, r, how: one.length ? "sure" : "maybe", far, altar: true, at: [x, y], name: "Altar da Donzela do Sangue", lines: [`${area}, ${regionName(r)}`, one.length ? "É este o altar desta Maré." : `Um dos ${all.length} lugares do altar nesta região. O mapa do jogo mostra a caveira no certo.`] })); }) };
}
// Retângulo que mostra só o que interessa, com folga
function evBox(marks) {
  const base = marks.pins.filter((p) => !p.extra), xy = [...(base.length ? base : marks.pins).map((p) => p.at), ...marks.areas.flatMap((a) => a.pts.split(" ").map((q) => q.split(",").map(Number)))];
  const x = xy.map((q) => q[0]), y = xy.map((q) => q[1]), a = Math.min(...x), b = Math.min(...y), w = Math.max(...x) - a, t = Math.max(...y) - b, W = Math.max(1100, w * 1.62), H = Math.max(1000, t * 1.25 + 200);
  return [a + w / 2 - W / 2, b + t / 2 - H / 2, W, H];
}
const evFit = (box) => { const r = $(".evmap"); if (r) r.fit(box); };
function evSee(k, box) { evOnly = k; evPick = ""; drawEvents(); const row = evRows.find((r) => r.k === k); evFit(box || (row ? evBox(evMarks(row)) : EV_HOME)); if (!evBig && innerWidth <= 1080) $(".evside").scrollIntoView({ block: "start" }); }
let evRows = [], evBack = null;
// Ampliar continua mostrando o que estava à vista; reduzir volta para a vista de antes
function evGrow(on) {
  const b = $(".evmap").viewBox.baseVal, now = [b.x, b.y, b.width, b.height];
  evBig = on; drawEvents(); evFit(on ? now : evBack || now); evBack = on ? now : null;
}

const regionNames = () => Object.entries(EV_REGION).map(([r, [x, y, two]]) => svg("text", { class: "rg", style: `--x:${x}px;--y:${y}px` }, two ? two.map((t, i) => svg("tspan", { x: 0, dy: i ? "1.05em" : 0 }, t)) : regionName(r).toUpperCase()));
function eventMap(rows) {
  evRows = rows;
  const all = rows.filter((r) => !evOnly || r.k === evOnly).map(evMarks), areas = all.flatMap((m) => m.areas), pins = all.flatMap((m) => m.pins), rowOf = (k) => rows.find((r) => r.k === k);
  const cls = (m) => ` ${m.how}` + (m.far && !evOnly ? " far" : "") + (m.id === evPick ? " pick" : "");
  const act = (m) => ({ tabindex: 0, role: "button", "aria-label": [m.name, ...m.lines].filter(Boolean).join(". "), click: () => { evPick = evPick === m.id ? "" : m.id; drawEvents(); } });
  const pin = (m) => {
    const left = EV_LEFT.has(m.name), mark = MAPART.use(m.altar ? "maiden" : m.k === "boss" ? "arena" : "legion");
    return tip(svg("g", { class: (m.altar ? "pin alt" : "pin") + cls(m), style: `--t:${evInk(m.k)};--x:${m.at[0]}px;--y:${m.at[1]}px`, ...act(m) }, svg("circle", { r: 17, class: "hit" }), !m.altar && m.how === "sure" && svg("circle", { r: 15, class: "wave" }), mark,
      m.altar ? svg("text", { y: 26 }, "Altar") : svg("text", m.name === "Crisol" ? { y: -20, class: "u" } : { x: left ? -19 : 19, y: 5, class: left ? "l" : "" }, m.name + (m.extra && m.k === "boss" ? " (2º chefe)" : ""))), m.name, m.lines);
  };
  const box = mapView("ev", [0, 0, SANCTUARY.w, SANCTUARY.h], "Mapa do jogo com os eventos",
    svg("image", { href: "mapa.webp", x: 0, y: 0, width: SANCTUARY.w, height: SANCTUARY.h, preserveAspectRatio: "none", class: "art" }),
    regionNames(),
    areas.map((a) => tip(svg("polygon", { points: a.pts, class: "area" + cls(a), style: `--t:${evInk(a.k)}`, ...act(a) }), a.name, a.lines)),
    pins.filter((p) => p.altar).map(pin), pins.filter((p) => !p.altar && p.how === "maybe").map(pin), pins.filter((p) => !p.altar && p.how !== "maybe").map(pin));
  const root = box.querySelector("svg"); root.classList.add("evmap"); root.inside = true; root.onview = (u) => { root.classList.toggle("near", u < 2.6 || evOnly === "hell"); root.classList.toggle("wide", u > 8.8); };
  // Ponto ou área que a pessoa clicou: o que é e, se já dá para saber, "é aqui"
  const got = [...pins, ...areas].find((m) => m.id === evPick), r = got && rowOf(got.k), can = got && (!got.extra || got.k === "legion") && !got.altar && got.how !== "sure" && (got.k === "legion" || (got.k === "boss" ? r.s.on || r.s.start - Date.now() <= 36e5 : r.s.on));
  if (got) box.insertBefore(h("div", { className: "evinfo", style: `--t:${evInk(got.k)}` }, h("b", {}, got.name), got.lines.filter(Boolean).map((l) => h("div", { className: "small" }, l)),
    h("div", { className: "row" }, can && h("button", { className: "primary", onclick: () => { evPick = ""; if (got.k === "legion") return seeLegion(r.s.start, EVENTS.legionSeen(got.v)); markSeen(got.k, r.s.start, got.k === "boss" ? { ...evSeen.boss?.[r.s.start], region: got.v } : got.v); } }, got.k === "boss" ? "O chefe é aqui" : got.k === "legion" ? "A Legião é aqui" : "A Maré está nesta região"),
      h("button", { onclick: () => { evPick = ""; drawEvents(); } }, "Fechar"))), box.lastChild);
  box.querySelector(".zoom").append(h("button", { onclick: () => evGrow(!evBig) }, evBig ? "Reduzir" : "Ampliar"));
  box.lastChild.textContent = "Os pontos são os do próprio jogo. Ícone forte: é ali, visto por você ou por previsão. Ícone apagado: um dos lugares possíveis. Espada em chamas: altar da Donzela do Sangue; só um por região aparece no jogo. Clique em um ponto para saber mais.";
  const chip = (k, t) => h("button", { "aria-pressed": String(evOnly === k), onclick: () => evSee(k) }, t);
  return h("div", { className: "evside" + (evBig ? " big" : "") }, h("div", { className: "seg", role: "group", "aria-label": "O que mostrar no mapa" }, chip("", "Tudo"), chip("hell", "Maré"), chip("hellx", "Maré da expansão"), chip("boss", "Chefe"), chip("legion", "Legião")), box);
}
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && evBig && eventsOn) evGrow(false); });
