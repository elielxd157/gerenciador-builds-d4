"use strict";
const { CLASSES, SLOTS, uid, normalize, toText } = D4;
const $ = (s) => document.querySelector(s);
// Cria elementos sempre com texto puro: conteúdo importado nunca vira HTML.
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== "list") e[k] = v;
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  e.append(...kids.flat(9).filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}
const HDR = { "X-D4-Builds": "1" };
let cat = null, builds = [], chars = [], cur = null, tab = "gear", missing = false, step = {};
const english = { get on() { return localStorage.en === "1"; }, set on(v) { localStorage.en = v ? "1" : "0"; } };

let toastT;
function toast(msg, ms = 3000) { const t = $("#toast"); t.textContent = msg; t.className = "on"; clearTimeout(toastT); toastT = setTimeout(() => (t.className = ""), ms); }

async function call(path, opt = {}) {
  let r;
  try { r = await fetch(path, { ...opt, headers: HDR }); }
  catch { throw new Error("O programa foi fechado. Abra o Gerenciador de Builds D4 de novo."); }
  if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.error || "Erro " + r.status); }
  return r;
}
const pageText = async (url) => (await call("/api/fetch?url=" + encodeURIComponent(url))).text();

// ---------- salvar ----------
const timers = new Map();
async function write(b) {
  timers.delete(b.id);
  try { await call(`/api/${chars.includes(b) ? "chars" : "builds"}/${b.id}`, { method: "PUT", body: JSON.stringify(b), keepalive: JSON.stringify(b).length < 60000 }); }
  catch (e) { toast("Não salvei: " + e.message); }
}
function save(b = cur) {
  if (b === preview) return; // prévia só vai para o disco quando a pessoa salva
  b.updated = Date.now();
  if (chars.includes(b)) { track(b); stageTell(b); jourSync(b); for (const g of sessionSync(b) || []) if (noticePrefs.goal) quietly(notice("meta", "Meta cumprida", g.t, "good")); if (b === me) frameNow(); }
  persist(b);
}
function persist(b) {
  clearTimeout(timers.get(b.id)?.t);
  timers.set(b.id, { b, t: setTimeout(() => write(b), 80) });
  drawList();
}
function flush() { for (const { b, t } of [...timers.values()]) { clearTimeout(t); write(b); } }
addEventListener("pagehide", flush);
addEventListener("visibilitychange", () => document.hidden && flush());

function add(b) { builds.push(b); open(b); save(b); startBuild(b); }
let guidesOn = false, charOn = false, preview = null;
// Telas de consulta: "now", "map", "uniq", "obol" ou "cmp"
let tool = "";
const TOOLS = { now: ["#bNow", () => drawNow()], map: ["#bMap", () => drawMap()], uniq: ["#bUniq", () => drawUniques()], obol: ["#bObol", () => drawObol()], cmp: ["#bCmp", () => drawCompare()], jour: ["#bJour", () => drawJour()], site: ["#bSite", () => drawSite()] };
function goTool(k) { guidesOn = charOn = eventsOn = false; preview = null; tool = k; draw(); $("#main").scrollTop = 0; }
function open(b) { cur = b; guidesOn = charOn = eventsOn = false; tool = ""; if (b !== preview) preview = null; if (b && b !== preview && closedSites.has(b.source)) toggleSite(b.source); tab = "gear"; step = {}; if (b && !preview) localStorage.last = b.id; fillLists(); draw(); }
const variant = () => cur.variants[cur.active] || cur.variants[0];
function progress(v) { const g = Object.values(v.gear); return { have: g.filter((x) => x.own).length, all: g.length }; }

// ---------- lista ----------
const fold = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const closedSites = new Set(JSON.parse(localStorage.closedSites || "[]"));
function toggleSite(src) {
  if (!closedSites.delete(src)) closedSites.add(src);
  localStorage.closedSites = JSON.stringify([...closedSites]);
}
function drawList() {
  drawOver();
  queueMicrotask(drawWatch); // depois de a tela nova estar pronta
  $("#bChar").setAttribute("aria-current", charOn); $("#bGuides").setAttribute("aria-current", guidesOn); $("#bEvents").setAttribute("aria-current", eventsOn); for (const [k, [b]] of Object.entries(TOOLS)) $(b).setAttribute("aria-current", tool === k);
  const q = fold($("#q").value);
  const rows = builds.filter((b) => fold(b.name + " " + CLASSES[b.cls] + " " + b.source).includes(q)).sort((a, b) => b.updated - a.updated);
  const row = (b) => {
    const p = progress(b.variants[b.active] || b.variants[0]);
    return h("button", { "aria-current": String(b === cur && !guidesOn && !charOn && !eventsOn && !tool), onclick: () => open(b) },
      h("b", {}, b.name), h("span", { className: "small dim" }, `${CLASSES[b.cls]}, ${p.have} de ${p.all} itens`),
      h("div", { className: "bar" }, h("i", { style: `width:${p.all ? (100 * p.have) / p.all : 0}%` })));
  };
  // Uma seção por site de origem; as criadas à mão ficam por último.
  const groups = new Map();
  for (const b of rows) groups.set(b.source, [...(groups.get(b.source) || []), b]);
  const names = [...groups.keys()].sort((a, b) => !a - !b || a.localeCompare(b, "pt"));
  $("#list").replaceChildren(...names.map((src) => {
    const list = groups.get(src);
    return h("details", { className: "site", open: !!q || !closedSites.has(src) },
      h("summary", { onclick: () => { if (!q) toggleSite(src); } }, src || "Criadas por mim", h("span", { className: "dim" }, ` (${list.length})`)),
      list.map(row));
  }));
  $("#q").hidden = builds.length < 5 && !$("#q").value;
  if (!rows.length && builds.length) $("#list").append(h("p", { className: "dim small" }, "Nenhuma build com esse nome."));
}

// ---------- tela principal ----------
function draw() {
  drawList();
  const m = $("#main"), top = m.scrollTop;
  if (guidesOn) return drawGuides();
  if (eventsOn) return drawEvents();
  if (tool) return TOOLS[tool][1]();
  if (charOn) { drawChar(); m.scrollTop = top; return; }
  if (!cur) {
    return m.replaceChildren(h("div", { className: "empty-state" }, h("h2", {}, "Nenhuma build aberta"),
      h("p", { className: "dim" }, "Escolha um guia do Maxroll ou cole um link para trazer equipamento, habilidades, excelência e filtros de loot. Depois vá marcando o que você já conseguiu no jogo."),
      h("div", { className: "row" }, h("button", { className: "primary", onclick: () => showGuides() }, "Ver guias do Maxroll"), h("button", { onclick: importDialog }, "Importar build"), h("button", { onclick: newDialog }, "Criar vazia"))));
  }
  const b = cur, v = variant();
  const tabs = [["gear", "Equipamento"], ["skills", "Habilidades"], ["mech", mechOf(b.cls)?.p || "Classe"], ["paragon", "Excelência"], ["merc", "Mercenários"], ["filters", "Filtros de loot"], ["notes", "Notas"]];
  const pv = b === preview;
  m.replaceChildren(
    pv ? h("div", { className: "preview" }, h("button", { onclick: showGuides }, "Voltar aos guias"), h("span", { className: "grow" }, "Prévia. Esta build ainda não está salva."), builds.length > 0 && h("button", { onclick: () => showCompare(b) }, "Comparar"),
      h("button", { className: "primary", onclick: () => { preview = null; add(b); toast("Build salva"); } }, "Salvar nas minhas builds")) : "",
    h("div", { className: "head" },
      h("div", { className: "grow" },
        h("input", { className: "title", value: b.name, "aria-label": "Nome da build", onchange: (e) => { b.name = e.target.value.trim() || "Sem nome"; save(); } }),
        h("div", { className: "row small dim" },
          h("select", { "aria-label": "Classe", onchange: (e) => { b.cls = +e.target.value; fillLists(); save(); } }, CLASSES.map((c, i) => h("option", { value: i, selected: i === b.cls }, c))),
          b.season && "Temporada " + b.season, b.url && h("a", { href: b.url, target: "_blank", rel: "noopener noreferrer" }, "Abrir guia no " + (b.source || "site")), !pv && b.got && "Trazida em " + new Date(b.got).toLocaleDateString("pt-BR"))),
      h("div", { className: "row" },
        h("label", { className: "row pickv" }, h("span", { className: "small dim" }, "Variante"), h("select", { onchange: (e) => { b.active = +e.target.value; step = {}; save(); draw(); } }, b.variants.map((x, i) => h("option", { value: i, selected: x === v }, x.name)))),
        !pv && renewButtons(b),
        moreMenu("Mais opções da build", (b.variants.length > 1 || builds.length > 1) && h("button", { onclick: () => showCompare(b) }, "Comparar com outra"), h("button", { onclick: exportDialog }, "Exportar"),
          !pv && h("button", { onclick: () => { const c = normalize(structuredClone(b)); c.name += " (cópia)"; add(c); toast("Cópia criada"); } }, "Duplicar"),
          h("button", { onclick: () => promptDialog("Renomear variante", v.name, (n) => { v.name = n; save(); draw(); }) }, "Renomear variante"),
          h("button", { onclick: () => { const c = structuredClone(v); c.id = uid(); c.name += " (cópia)"; b.variants.push(c); b.active = b.variants.length - 1; save(); draw(); } }, "Duplicar variante"),
          b.variants.length > 1 && h("button", { onclick: () => confirmDialog(`Excluir a variante "${v.name}"?`, "As outras variantes continuam na build.", "Excluir variante", () => { b.variants.splice(b.active, 1); b.active = 0; save(); draw(); }) }, "Excluir variante"),
          !pv && h("button", { className: "danger", onclick: () => confirmDialog(`Excluir "${b.name}"?`, "A build e o seu progresso somem do computador. Não dá para desfazer.", "Excluir build", removeBuild) }, "Excluir a build")))),
    tabBar(tabs, tab, (k) => { tab = k; draw(); }),
    { gear: gearView, skills: skillsView, mech: mechView, paragon: paragonView, merc: mercView, filters: filtersView, notes: notesView }[tab](b, v));
  m.scrollTop = top;
}
async function removeBuild() {
  const b = cur;
  clearTimeout(timers.get(b.id)?.t); timers.delete(b.id);
  try { await call("/api/builds/" + b.id, { method: "DELETE" }); } catch (e) { return toast(e.message); }
  builds = builds.filter((x) => x !== b); open(builds[0] || null);
}
const enName = (pt, en) => english.on && en && en !== pt && h("div", { className: "small dim" }, en);
const enToggle = () => h("label", {}, h("input", { type: "checkbox", checked: english.on, onchange: (e) => { english.on = e.target.checked; draw(); } }), "Mostrar nomes em inglês");

// ---------- imagens ----------
// Vêm do Maxroll na primeira vez e ficam guardadas no computador. Sem imagem, o espaço some.
const CLASS_ICONS = ["wordpress/UPDATED-SORC-COLORED-ICON", "wordpress/NEW_Druid_colored_Icon", "wordpress/NEW_Barbarian_colored_Icon", "wordpress/NEW_Rogue_colored_Icon", "wordpress/NEW_Necromancer_colored_Icon", ...["spiritborn", "paladin", "warlock"].map((c) => `images/icons/d4/d4-tier-list-icons/${c}-tier-list-icon`)];
const picture = (path, cls) => h("img", { className: cls, src: `/img/${path}.webp`, alt: "", loading: "lazy", onerror: (e) => e.target.remove() });
const classIcon = (c) => (CLASS_ICONS[c] ? picture(CLASS_ICONS[c], "class-icon") : "");
const itemIcon = (g, slot) => { const n = CHAR.imageOf(g, slot, cat); return n ? picture("d4-tools/images/webp/" + n, "thumb") : ""; };

// ---------- equipamento ----------
const GROUPS = [["Armadura", ["helm", "chest", "gloves", "pants", "boots"]], ["Armas", ["weapon1", "weapon2", "weapon3", "weapon4", "ranged", "offhand"]], ["Joias", ["amulet", "ring1", "ring2"]], ["Talismã", ["seal", "charm1", "charm2", "charm3", "charm4", "charm5", "charm6"]]];
// Itens separados por tipo, cada grupo com quantos já estão prontos.
function gearGroups(slots, card, ready) {
  return GROUPS.map(([name, all]) => [name, all.filter((s) => slots.includes(s))]).filter(([, l]) => l.length).map(([name, l]) =>
    h("section", { className: "grp" }, h("h2", {}, name, ready && h("span", { className: "small dim" }, ` ${l.filter(ready).length} de ${l.length}`)), h("div", { className: "gear" }, l.map(card))));
}
function gearView(b, v) {
  const p = progress(v);
  const show = Object.keys(SLOTS).filter((s) => v.gear[s] ? !(missing && v.gear[s].own) : !missing);
  return h("section", {},
    h("div", { className: "tools" }, h("span", {}, `Você tem ${p.have} de ${p.all} itens`),
      h("label", {}, h("input", { type: "checkbox", checked: missing, onchange: (e) => { missing = e.target.checked; draw(); } }), "Só o que falta"), enToggle()),
    setsPanel(v.gear, { build: true }),
    gearGroups(show.filter((s) => v.gear[s]), (s) => itemCard(v, s), missing ? null : (s) => v.gear[s].own),
    !missing && h("div", {}, h("h3", { className: "sec" }, "Espaços livres"),
      h("div", { className: "row" }, show.filter((s) => !v.gear[s]).map((s) => h("button", { onclick: () => itemDialog(v, s) }, "Adicionar: " + SLOTS[s])))),
    missing && p.have === p.all && p.all > 0 && h("p", { className: "dim" }, "Você já tem todos os itens desta variante."));
}
// O guia listava mais afixos do que cabem na peça: os outros ficam só na dica do mouse
const spareNote = (w) => w.spare?.length > 0 && h("span", { className: "more4", title: "Cabem 4 afixos em uma peça, então mostro os 4 que o guia põe primeiro. Ele também aceita: " + w.spare.map((a) => a.t).join("; ") }, "os 4 principais");
// O que a build pede de horádrico nesta peça, e os outros aspectos dela
// Linha dourada e verde, como no jogo. guess: os conjuntos que servem quando o guia não marcou a linha
const horaLine = (t) => h("li", { className: "plus" }, gmark(["power", "Horádrico"]), h("span", {}, horaText(t)));
const horaGuess = (sets) => sets.length > 0 && h("li", { className: "plus guess" }, gmark(["power", "Horádrico"]), h("span", {}, "+1 na contagem do conjunto " + sets.map((s) => s.p).join(" ou "), h("small", {}, sets.length > 1 ? "O guia não marcou qual. Estes são os conjuntos da build" : "O guia não marcou a linha. Este é o conjunto da build")));
const seasonLines = (w) => [(w.plus || []).map(horaLine), (w.more || []).map((t) => h("li", { className: "plus asp2" }, "Segundo aspecto: " + t))];
// Linhas de uma peça da build, separadas como no jogo: da peça, afixos e têmpera. row() desenha cada uma.
function affixGroups(w, row, guess = []) {
  const p = CHAR.parts(w), head = (icon, t, more) => h("li", { className: "sect" }, h("b", {}, icon + " " + t), more && h("span", { className: "small dim" }, " ", more));
  return [p.base.length && [head("▪", "Da própria peça"), p.base.map(row)],
    p.affixes.length && [head("◆", "Afixos", spareNote(w)), p.affixes.map(row)],
    p.temper.length && [head("⚒", "Têmpera", "feita no Ferreiro"), p.temper.map(row)],
    (w.plus?.length || w.more?.length || guess.length) && [head("✧", w.more?.length ? "Da temporada" : "Horádrico", !w.more?.length && "não ocupa lugar de afixo"), seasonLines(w), horaGuess(guess)]].filter(Boolean).flat(4);
}
function itemCard(v, s) {
  const g = v.gear[s];
  return h("article", { className: `item q-${g.rarity}` + (g.own ? " own" : "") },
    h("header", {}, sockIcon(itemIcon(g, s), (g.sockets || []).map((n) => ({ has: sockOf(n) }))),
      h("div", { className: "grow" }, h("div", { className: "small dim" }, SLOTS[s] + (g.type && g.type !== SLOTS[s] ? ", " + g.type : "")),
        h("h3", { className: "r-" + g.rarity }, g.name, nameStars(g)), enName(g.name, g.en))),
    h("ul", {}, affixGroups(g, (a) => h("li", { className: a.ok ? "ok" : "" }, h("label", {},
      h("input", { type: "checkbox", checked: a.ok, onchange: (e) => { a.ok = e.target.checked; e.target.closest("li").className = a.ok ? "ok" : ""; save(); } }),
      h("span", {}, a.ga && gmark(markKind(a)), affixText(a), enName(a.t, a.en)))), CONJ.jewelHint(g, s, v.gear))),
    sockLines(null, g, s, false),
    h("p", { className: "power" }, powerText(g, s)),
    h("div", { className: "end" }, h("label", { className: "own-l" }, h("input", { type: "checkbox", checked: g.own, onchange: (e) => { g.own = e.target.checked; save(); draw(); } }), "Tenho este item"), h("button", { className: "quiet small", onclick: () => itemDialog(v, s) }, "Editar")));
}

// ---------- habilidades ----------
let skillList = false, skillPath = false;
function skillsView(b, v) {
  const tree = cat.trees[b.cls], list = skillList || !tree, seg = (on, t) => h("button", { "aria-pressed": String(!skillPath && skillList === on), onclick: () => { skillList = on; skillPath = false; draw(); } }, t), pathSeg = h("button", { "aria-pressed": String(skillPath), onclick: () => { skillPath = true; draw(); } }, "Progressão");
  if (skillPath) return h("section", { className: "stack" }, h("div", { className: "tools", style: "margin:0" }, h("div", { className: "seg" }, tree && seg(false, "Árvore"), pathSeg, seg(true, "Lista")), h("label", {}, h("input", { type: "checkbox", checked: treeNames, onchange: (e) => { treeNames = e.target.checked; draw(); } }), "Mostrar nomes na árvore"), enToggle()), pathView(b, v));
  return h("section", { className: "stack" }, h("div", { className: "tools", style: "margin:0" }, tree && h("div", { className: "seg" }, seg(false, "Árvore"), pathSeg, seg(true, "Lista")), !list && h("label", {}, h("input", { type: "checkbox", checked: treeNames, onchange: (e) => { treeNames = e.target.checked; draw(); } }), "Mostrar nomes na árvore"), enToggle(), h("button", { onclick: () => skillDialog(v, -1) }, "Adicionar habilidade")),
    !v.skills.length && h("p", { className: "dim" }, "Nenhuma habilidade nesta variante."), mechStrip(b, v),
    !list && treeView(b, v),
    list && v.skills.length > 0 && h("table", {}, h("thead", {}, h("tr", {}, ["Habilidade", "Pontos", "Aprimoramentos", ""].map((t) => h("th", {}, t)))),
      h("tbody", {}, v.skills.map((s, i) => h("tr", {}, h("td", {}, h("b", {}, s.n), s.bar && h("span", { className: "small dim" }, " na barra"), enName(s.n, s.en)),
        h("td", {}, s.r || ""), h("td", {}, s.mods.join(", ")), h("td", {}, h("button", { className: "quiet small", onclick: () => skillDialog(v, i) }, "Editar")))))),
    v.extra.length > 0 && h("div", {}, v.extra.map((x) => h("p", {}, h("span", { className: "dim" }, x.k + ": "), x.v))));
}

// ---------- excelência ----------
function paragonView(b, v) {
  const n = v.paragon.length, i = Math.min(step.i ?? n - 1, n - 1), st = v.paragon[i];
  const edit = (k) => boardDialog(v, i, k);
  if (!st) return h("section", { className: "stack" }, h("p", { className: "dim" }, "Nenhum tabuleiro nesta variante."), h("div", {}, h("button", { onclick: () => { v.paragon.push({ name: "Principal", boards: [] }); boardDialog(v, 0, -1); } }, "Adicionar tabuleiro")));
  return h("section", {}, h("div", { className: "tools" },
    n > 1 && h("label", {}, "Etapa", h("select", { onchange: (e) => { step.i = +e.target.value; draw(); } }, v.paragon.map((s, k) => h("option", { value: k, selected: k === i }, s.name)))),
    h("span", {}, st.boards.reduce((a, x) => a + x.nodes.length, 0) + " pontos marcados"), enToggle(), h("button", { onclick: () => edit(-1) }, "Adicionar tabuleiro")),
    st.boards.length > 0 && boardsMap(b, st, "b" + v.id + i),
    h("div", { className: "boards" }, st.boards.map((bd, k) => h("div", { className: "item" }, h("h3", {}, `${k + 1}. ${bd.n}`), enName(bd.n, bd.en),
      h("p", { className: "small dim" }, [bd.g && "Glifo: " + bd.g + (english.on && bd.gen && bd.gen !== bd.g ? ` (${bd.gen})` : ""), bd.gl && "nível " + bd.gl, bd.rot ? `girado ${bd.rot * 90}°` : "sem girar", bd.nodes.length + " pontos"].filter(Boolean).join(", ")),
      h("div", { className: "end" }, h("button", { className: "quiet small", onclick: () => focusBoard("b" + v.id + i, st, k) }, "Ver no mapa"), h("button", { className: "quiet small", onclick: () => edit(k) }, "Editar"))))));
}

// ---------- notas ----------
async function copy(t, msg) {
  try { await navigator.clipboard.writeText(t); return toast(msg); } catch { /* tenta do jeito antigo */ }
  const x = h("textarea", { value: t, style: "position:fixed;opacity:0" });
  document.body.append(x); x.select();
  toast(document.execCommand("copy") ? msg : "Não consegui copiar."); x.remove();
}
function notesView(b) {
  return h("textarea", { rows: 18, value: b.notes, placeholder: "Rotação, metas, onde farmar…", "aria-label": "Notas", oninput: (e) => { b.notes = e.target.value; save(); } });
}

// ---------- guias do Maxroll ----------
let guides = null, guidesTop = 0, loadingGuide = false, gview = "endgame";
const tierLists = {}; // endgame e leveling
const gf = { q: "", cls: "", kind: "" };
async function showGuides(reload) {
  guidesOn = true; charOn = eventsOn = false; tool = ""; preview = null; if (reload === true) { if (gview === "all") guides = null; else delete tierLists[gview]; }
  drawList();
  const view = gview, ready = () => (view === "all" ? guides : tierLists[view]);
  if (!ready()) {
    const body = (el) => $("#main").replaceChildren(guidesHead(), el);
    body(h("p", { className: "dim", role: "status" }, view === "all" ? "Buscando os guias no Maxroll…" : "Buscando a tier list no Maxroll…"));
    try { if (view === "all") await loadGuides(); else tierLists[view] = view === "endgame" ? D4.parseTiers(await pageText(D4.TIERS_URL)) : await levelingTiers(); }
    catch (e) {
      if (guidesOn && gview === view) body(h("div", { className: "stack" }, h("p", { className: "err" }, e.message), h("div", {}, h("button", { onclick: () => showGuides(true) }, "Tentar de novo"))));
      return;
    }
  }
  if (guidesOn && gview === view) { drawGuides(); $("#main").scrollTop = guidesTop; }
}
const loadGuides = async () => (guides ||= D4.parseGuides(await pageText(D4.GUIDES_URL)));
async function levelingTiers() {
  const index = await pageText(D4.TIERS_INDEX).catch(() => "");
  for (const u of new Set([...D4.levelingLinks(index), D4.LEVELING_URL])) { try { return D4.parseTiers(await pageText(u)); } catch { /* não existe ou mudou: tenta a próxima */ } }
  return D4.levelingByClass(await loadGuides());
}
const guidesHead = () => h("div", {}, h("h2", { className: "gt" }, "Guias do Maxroll"),
  h("div", { className: "tabs", role: "tablist" }, [["endgame", "Tier list endgame"], ["leveling", "Tier list leveling"], ["all", "Todos os guias"]].map(([k, t]) => h("button", { role: "tab", "aria-selected": String(gview === k), onclick: () => { if (gview !== k) { gview = k; guidesTop = 0; showGuides(); } } }, t))));
const guidePick = (key, label, opts, fill) => h("select", { "aria-label": label, onchange: (e) => { gf[key] = e.target.value; fill(); } }, opts.map(([v, t]) => h("option", { value: v, selected: String(v) === gf[key] }, t)));
const classPick = (fill) => guidePick("cls", "Classe", [["", "Todas as classes"], ...CLASSES.map((c, i) => [i, c])], fill);
const guideSearch = (fill) => h("input", { type: "search", value: gf.q, placeholder: "Buscar guia, em inglês", "aria-label": "Buscar guia", oninput: (e) => { gf.q = e.target.value; fill(); } });
const guideReload = () => h("button", { className: "quiet", onclick: () => { guidesTop = 0; showGuides(true); } }, "Atualizar lista");
const plural = (n) => (n === 1 ? "1 guia" : n + " guias");
function drawGuides() {
  if (gview !== "all") return drawTiers();
  if (!guides) return;
  const list = h("div", { className: "guides" }), count = h("span", { className: "dim", role: "status" });
  const fill = () => {
    const q = fold(gf.q);
    const rows = guides.items.filter((g) => (gf.cls === "" || g.cls === +gf.cls) && (!gf.kind || g.kind === gf.kind) && fold(g.title + " " + g.text + " " + g.author + " " + (CLASSES[g.cls] || "")).includes(q));
    count.textContent = plural(rows.length);
    list.replaceChildren(...rows.map(guideRow));
    if (!rows.length) list.append(h("p", { className: "dim" }, "Nenhum guia com esses filtros."));
  };
  $("#main").replaceChildren(guidesHead(),
    h("div", { className: "tools" }, guideSearch(fill), classPick(fill), guidePick("kind", "Tipo", [["", "Endgame e leveling"], ["endgame", "Só endgame"], ["leveling", "Só leveling"]], fill), count, guideReload()),
    list,
    guides.total > guides.items.length && h("p", { className: "small dim", style: "margin-top:16px" }, `O Maxroll mostra aqui ${guides.items.length} dos ${guides.total} guias. Para os outros, copie o link no site e use Importar build.`) || "");
  fill();
}
// Baixa o guia e mostra como prévia
async function viewGuide(url, btn, msg) {
  if (loadingGuide) return;
  loadingGuide = true; btn.disabled = true; msg.className = "small dim"; const view = gview;
  try {
    const b = await D4.importMaxroll(url, pageText, cat, (t) => (msg.textContent = t));
    if (guidesOn && gview === view && msg.isConnected) { guidesTop = $("#main").scrollTop; preview = b; open(b); $("#main").scrollTop = 0; }
  } catch (e) { console.error(e); msg.textContent = e.message; msg.className = "small err"; }
  loadingGuide = false; btn.disabled = false;
}
function drawTiers() {
  const tiers = tierLists[gview]; if (!tiers) return;
  const list = h("div", { className: "tiers" }), count = h("span", { className: "dim", role: "status" });
  const fill = () => {
    const q = fold(gf.q); let n = 0;
    list.replaceChildren(...tiers.tiers.map((t) => {
      const rows = t.items.filter((x) => (gf.cls === "" || x.cls === +gf.cls) && fold(x.name + " " + (CLASSES[x.cls] || "")).includes(q)); n += rows.length;
      return rows.length > 0 && h("section", { className: "tier " + (tiers.byClass ? "by-class c" + t.cls : "t-" + t.name.toLowerCase().replace(/[^a-z]/g, "")) }, h("h3", { "aria-label": tiers.byClass ? t.name : "Tier " + t.name }, tiers.byClass ? classIcon(t.cls) : "", tiers.byClass ? h("span", { className: "small" }, t.name) : t.name), h("div", { className: "tier-row" }, rows.map(tierCard)));
    }).filter(Boolean));
    count.textContent = plural(n);
    if (!n) list.append(h("p", { className: "dim" }, "Nenhum guia da tier list com esses filtros."));
  };
  $("#main").replaceChildren(guidesHead(),
    h("div", { className: "tools" }, guideSearch(fill), classPick(fill), count, guideReload()),
    h("p", { className: "small dim", style: "margin-bottom:12px" }, tiers.byClass ? `O Maxroll não tem hoje uma tier list de leveling que eu consiga ler. Estes são os guias de leveling dele, separados por classe e sem nota.` :
      [gview === "endgame" ? "Endgame" : "Leveling", tiers.season, tiers.updated && "atualizada em " + tiers.updated.split("-").reverse().join("/")].filter(Boolean).join(", ") + ". Em cada faixa, as melhores vêm primeiro. A seta mostra quanto a build subiu ou desceu desde a última atualização. Clique em uma para ver."),
    list);
  fill();
}
function tierCard(x) {
  const mine = builds.find((b) => b.url === x.url), msg = h("span", { className: "small", role: "status" });
  const n = Math.abs(x.move), up = x.move > 0;
  const btn = h("button", { className: "tier-card c" + x.cls, onclick: () => { if (mine) { guidesTop = $("#main").scrollTop; open(mine); } else viewGuide(x.url, btn, msg); } },
    classIcon(x.cls), h("b", {}, x.name), h("span", { className: "small" }, h("span", { className: "cls" }, CLASSES[x.cls] || ""),
      n > 0 && h("span", { className: up ? "better" : "err", title: `${up ? "Subiu" : "Desceu"} desde a última atualização`, "aria-label": up ? "subiu" : "desceu" }, " " + (up ? "▲" : "▼").repeat(n)),
      x.fresh && h("span", { className: "ga" }, " Nova"), mine && h("span", { className: "better" }, " Salva")), msg);
  return btn;
}
function guideRow(g) {
  const mine = builds.find((b) => b.url === g.url), msg = h("p", { className: "small", role: "status" });
  const see = h("button", { className: mine ? "" : "primary", onclick: () => viewGuide(g.url, see, msg) }, mine ? "Ver versão atual" : "Ver build");
  const list = tierLists[g.kind], tier = !list?.byClass && list?.tiers.find((t) => t.items.some((x) => x.url === g.url));
  return h("article", { className: "item guide c" + g.cls }, classIcon(g.cls),
    h("div", { className: "grow" }, h("h3", {}, g.title),
      h("p", { className: "small dim" }, [CLASSES[g.cls], g.kind === "leveling" ? "Leveling" : "Endgame", tier && "tier " + tier.name, g.author && "por " + g.author, g.updated && "atualizado em " + new Date(g.updated).toLocaleDateString("pt-BR")].filter(Boolean).join(", ")),
      h("p", { className: "small ex" }, g.text), msg),
    h("div", { className: "row" }, mine && h("button", { className: "primary", onclick: () => { guidesTop = $("#main").scrollTop; open(mine); } }, "Abrir a minha"), see,
      h("a", { className: "small", href: g.url, target: "_blank", rel: "noopener noreferrer" }, "Ler no site")));
}

// ---------- janelas ----------
function dialog(...kids) { const d = $("#dlg"); d.replaceChildren(...kids.filter(Boolean)); if (!d.open) d.showModal(); return d; }
const close = () => $("#dlg").close();
const cancel = (t = "Cancelar") => h("button", { type: "button", onclick: close }, t);
const field = (label, el) => h("label", { className: "field" }, h("span", { className: "small dim" }, label), el);
function form(title, onsave, body, extra) {
  dialog(h("form", { onsubmit: (e) => { e.preventDefault(); close(); onsave(); } }, h("h2", {}, title), body, h("div", { className: "end" }, extra, h("span", { className: "grow" }), cancel(), h("button", { className: "primary" }, "Salvar"))));
}
function confirmDialog(title, text, action, fn) {
  dialog(h("div", { className: "stack" }, h("h2", {}, title), h("p", {}, text), h("div", { className: "end" }, cancel(), h("button", { className: "primary", onclick: () => { close(); fn(); } }, action))));
}
function promptDialog(title, value, fn) {
  const i = h("input", { value, required: true, maxLength: 100 });
  form(title, () => fn(i.value.trim() || value), [field("Nome", i)]);
}
function newDialog() {
  const n = h("input", { required: true, placeholder: "Ex.: Mago de Orbe Congelado" }), c = h("select", {}, CLASSES.map((x, i) => h("option", { value: i }, x)));
  form("Criar build vazia", () => add(normalize({ name: n.value, cls: +c.value, variants: [{ name: "Principal" }] })), [field("Nome", n), field("Classe", c)]);
}

function byName(list, name) { const f = fold(name.trim()); return list.find((x) => fold(x.p) === f || fold(x.e) === f); }
function itemDialog(v, s) {
  editItem(SLOTS[s], v.gear[s], (g) => { g.hand = true; if (D4.main4(g, s) && g.spare) toast("Cabem 4 afixos em uma peça. Guardei os 4 primeiros, com a vez para os maiores.", 6000); v.gear[s] = g; save(); draw(); }, "Tirar da build", () => { delete v.gear[s]; save(); draw(); });
}
function editItem(title, old, done, removeLabel, remove) {
  const g = structuredClone(old || { name: "", en: "", type: "", rarity: "legendary", desc: "", affixes: [], sockets: [], own: false });
  const name = h("input", { value: g.name, required: true, list: "dlNames", placeholder: "Único ou aspecto" });
  const rar = h("select", {}, [["common", "Comum ou raro"], ["legendary", "Lendário"], ["unique", "Único"], ["set", "Conjunto"], ["mythic", "Mítico"]].map(([k, t]) => h("option", { value: k, selected: k === g.rarity }, t)));
  name.addEventListener("change", () => { if (byName(cat.uniques, name.value)) { if (rar.value !== "mythic") rar.value = "unique"; } else if (name.value.startsWith("Aspecto: ")) rar.value = "legendary"; });
  const rows = h("div", { className: "stack", style: "gap:8px" });
  const addRow = (a = { t: "", en: "", k: "e", ga: false, ok: false }) => {
    const t = h("input", { value: a.t, list: "dlAffix", placeholder: "Afixo", "aria-label": "Afixo" });
    const k = h("select", { "aria-label": "Tipo" }, [["e", "Normal"], ["t", "Têmpera"], ["i", "Implícito"]].map(([x, l]) => h("option", { value: x, selected: x === a.k }, l)));
    const ga = h("input", { type: "checkbox", checked: a.ga });
    const r = h("div", { className: "afx" }, t, k, h("label", { className: "own-l" }, ga, "Maior"), h("button", { type: "button", className: "quiet", "aria-label": "Remover afixo", onclick: () => r.remove() }, "Remover"));
    r.read = () => { const x = t.value.trim(); return { t: x, en: x === a.t ? a.en : byName(cat.affixes, x)?.e || "", k: k.value, ga: ga.checked, ok: x === a.t && a.ok, ...(x === a.t && k.value === a.k && { ...(a.cap && { cap: true }), ...(a.re && { re: true }), ...(a.r && !ga.checked && { r: a.r }) }) }; };
    rows.append(r); return t;
  };
  g.affixes.forEach(addRow); if (!g.affixes.length) for (let i = 0; i < 4; i++) addRow();
  const sock = h("input", { value: g.sockets.join(", "), list: "dlSockets", placeholder: "Runas ou gemas, separadas por vírgula. Sem nada: vazio" });
  form(title, () => {
    const n = name.value.trim();
    if (n !== g.name) {
      const x = n.startsWith("Aspecto: ") ? byName(cat.aspects, n.slice(9)) : byName(cat.uniques, n);
      Object.assign(g, { name: n, en: x ? x.e : "", desc: x ? x.d : "", type: "", own: false });
    }
    const renamed = old && n !== old.name;
    g.rarity = rar.value; const plugs = sock.value.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 4); if (plugs.join() !== g.sockets.join()) { g.sockets = plugs; g.socks = true; } // escrito à mão vale como lido
    g.affixes = [...rows.children].map((r) => r.read()).filter((a) => a.t);
    if (renamed) for (const a of g.affixes) a.ok = false; // outro item: progresso recomeça
    if (old?.orig) { g.hand = true; if (renamed && !n.startsWith("Aspecto: ")) g.orig = n.toUpperCase(); } // peça lida e corrigida à mão: vale o que a pessoa escreveu
    done(g);
  }, [field("Item", name), field("Raridade", rar), h("div", { className: "field" }, h("span", { className: "small dim" }, "Afixos"), rows, h("div", {}, h("button", { type: "button", onclick: () => addRow().focus() }, "Adicionar afixo"))), field("Engastes", sock)],
  old && h("button", { type: "button", className: "quiet", onclick: () => { close(); remove(); } }, removeLabel));
}
function skillDialog(v, i) {
  const s = v.skills[i] || { n: "", en: "", r: 1, mods: [], bar: true };
  const n = h("input", { value: s.n, required: true, list: "dlSkills" }), r = h("input", { type: "number", min: 0, max: 99, value: s.r });
  const m = h("input", { value: s.mods.join(", "), placeholder: "Separados por vírgula" }), bar = h("input", { type: "checkbox", checked: s.bar });
  form(i < 0 ? "Adicionar habilidade" : "Editar habilidade", () => {
    const x = { n: n.value.trim(), en: n.value.trim() === s.n ? s.en : "", r: +r.value || 0, mods: m.value.split(",").map((y) => y.trim()).filter(Boolean), bar: bar.checked };
    if (i < 0) v.skills.push(x); else v.skills[i] = x; save(); draw();
  }, [field("Habilidade", n), field("Pontos", r), field("Aprimoramentos", m), h("label", { className: "own-l" }, bar, "Está na barra de habilidades")],
  i >= 0 && h("button", { type: "button", className: "quiet", onclick: () => { close(); v.skills.splice(i, 1); save(); draw(); } }, "Remover"));
}
function boardDialog(v, si, k) {
  const st = v.paragon[si], b = st.boards[k] || { id: "", n: "", en: "", g: "", gen: "", gl: 0, rot: 0, nodes: [] };
  const n = h("input", { value: b.n, required: true, list: "dlBoards" }), g = h("input", { value: b.g, list: "dlGlyphs" });
  const rot = h("select", {}, [0, 1, 2, 3].map((x) => h("option", { value: x, selected: x === b.rot }, x * 90 + "°")));
  form(k < 0 ? "Adicionar tabuleiro" : "Editar tabuleiro", () => {
    const bn = n.value.trim(), gn = g.value.trim(), same = bn === b.n;
    const x = { ...b, n: bn, g: gn, rot: +rot.value, en: same ? b.en : byName(cat.boards, bn)?.e || "", gen: gn === b.g ? b.gen : byName(cat.glyphs, gn)?.e || "" };
    if (!same) { x.id = ""; x.nodes = []; }
    if (k < 0) st.boards.push(x); else st.boards[k] = x; save(); draw();
  }, [field("Tabuleiro", n), field("Glifo", g), field("Rotação", rot), b.nodes.length > 0 && h("p", { className: "small dim" }, "Trocar o tabuleiro apaga os pontos marcados nele.")].filter(Boolean),
  k >= 0 && h("button", { type: "button", className: "quiet", onclick: () => { close(); st.boards.splice(k, 1); save(); draw(); } }, "Remover"));
}

function importDialog() {
  const url = h("input", { type: "url", placeholder: "https://maxroll.gg/d4/build-guides/…", autocomplete: "off" });
  const text = h("textarea", { rows: 4, placeholder: "Cole aqui o código-fonte da página", spellcheck: false });
  const msg = h("p", { className: "small", role: "status" });
  const go = h("button", { className: "primary" }, "Importar");
  const file = h("input", { type: "file", accept: ".json,.html,.htm,.txt" });
  const mob = h("details", {}, h("summary", {}, "Importar do Mobalytics"), h("div", { className: "stack", style: "margin-top:10px" },
    h("p", { className: "small dim" }, "O Mobalytics bloqueia programas, então você traz a página pelo seu navegador:"),
    h("ol", { className: "small" }, ["Abra a build no Mobalytics.", "Aperte Ctrl+U para ver o código-fonte.", "Aperte Ctrl+A e Ctrl+C para copiar tudo.", "Cole abaixo e clique em Importar."].map((x) => h("li", {}, x))), text));
  const say = (t, err) => { msg.textContent = t; msg.className = "small " + (err ? "err" : "dim"); };
  const done = (b) => { close(); add(b); toast(`"${b.name}" importada`); };
  const fromText = (t, link) => {
    let j = null;
    try { j = JSON.parse(t); } catch { /* é HTML */ }
    return j && Array.isArray(j.variants) ? normalize(j) : D4.importMobalytics(t, cat, link);
  };
  file.addEventListener("change", async () => { try { done(fromText(await file.files[0].text(), "")); } catch (e) { say(e.message, true); file.value = ""; } });
  dialog(h("form", { noValidate: true, onsubmit: async (e) => {
    e.preventDefault();
    const link = url.value.trim();
    go.disabled = true;
    try {
      if (text.value.trim()) done(fromText(text.value, /mobalytics\.gg/.test(link) ? link : ""));
      else if (/^https:\/\/maxroll\.gg\/d4\//.test(link)) done(await D4.importMaxroll(link, pageText, cat, say));
      else if (/mobalytics\.gg/.test(link)) { mob.open = true; text.focus(); say("Para o Mobalytics, siga os passos acima.", true); }
      else say(link ? "Use um link do Maxroll (maxroll.gg/d4/…) ou siga os passos do Mobalytics." : "Cole o link da build.", true);
    } catch (err) { console.error(err); say(err.message, true); }
    go.disabled = false;
  } }, h("h2", {}, "Importar build"), field("Link do guia ou do planner do Maxroll", url), mob, field("Ou abra um arquivo exportado por este programa", file), msg, h("div", { className: "end" }, cancel(), go)));
  url.focus();
}
function exportDialog() {
  const b = cur;
  const down = (data, ext, type) => {
    const a = h("a", { href: URL.createObjectURL(new Blob([data], { type })), download: b.name.replace(/[\\/:*?"<>|]+/g, "-").slice(0, 80) + ext });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); close();
  };
  dialog(h("div", { className: "stack" }, h("h2", {}, "Exportar build"),
    h("p", { className: "dim" }, "O arquivo serve de backup e pode ser importado por outra pessoa com este programa. O texto serve para colar no Discord ou imprimir."),
    h("div", { className: "end" }, cancel("Fechar"), h("button", { onclick: () => { close(); copy(toText({ ...b, variants: [variant()] }), "Variante copiada como texto"); } }, "Copiar variante como texto"),
      h("button", { onclick: () => down(toText(b), ".txt", "text/plain") }, "Baixar texto"), h("button", { className: "primary", onclick: () => down(JSON.stringify(b), ".json", "application/json") }, "Baixar arquivo"))));
}

// ---------- sugestões ----------
function fillLists() {
  if (!cat) return;
  const bit = cur ? 1 << cur.cls : 255, mine = (l) => l.filter((x) => !x.c || x.c & bit);
  const put = (id, vals) => $(id).replaceChildren(...[...new Set(vals)].sort((a, b) => a.localeCompare(b, "pt")).map((v) => h("option", { value: v })));
  put("#dlNames", [...mine(cat.uniques).map((x) => x.p), ...mine(cat.aspects).map((x) => "Aspecto: " + x.p)]);
  put("#dlAffix", mine(cat.affixes).map((x) => x.p));
  put("#dlSkills", mine(cat.affixes).filter((x) => /^\+# para (?!habilidades|todas)/.test(x.p) && x.c !== 255).map((x) => x.p.slice(8)));
  put("#dlSockets", [...cat.runes.map((x) => x.p), ...cat.gems.flatMap((g) => g.l.map((x) => x.p))]);
  const code = ["Sorc", "Druid", "Barb", "Rogue", "Necro", "Spirit", "Paladin", "Warlock"][cur ? cur.cls : 0];
  put("#dlBoards", cat.boards.filter((x) => x.i[0].startsWith("Paragon_" + code)).map((x) => x.p));
  put("#dlGlyphs", cat.glyphs.map((x) => x.p));
}

// Links para os sites abrem no navegador padrão, não dentro do programa.
document.addEventListener("click", (e) => {
  const a = e.target.closest?.("a[target=_blank]");
  if (!a) return;
  e.preventDefault();
  call("/api/open?url=" + encodeURIComponent(a.href), { method: "POST" }).catch((x) => toast(x.message));
});
for (const b of document.querySelectorAll("#side [data-i]")) b.prepend(icon(b.dataset.i, 20)); $("#bWatch").onclick = toggleWatch;
$("#bImport").onclick = importDialog; $("#bGuides").onclick = () => showGuides(); $("#bChar").onclick = showChar; $("#bEvents").onclick = showEvents; $("#bMap").onclick = () => showMap(); $("#bNow").onclick = () => goTool("now"); $("#bSite").onclick = () => goTool("site"); siteStart(); $("#bUniq").onclick = () => showUniques(); $("#bObol").onclick = () => showObol(); $("#bJour").onclick = showJour; $("#bCmp").onclick = () => showCompare(); $("#bNew").onclick = newDialog; $("#q").oninput = drawList;
$("#ver").onclick = versionDialog; $("#bReport").onclick = reportDialog; $("#bKeys").onclick = keysDialog; $("#bText").onclick = textDialog; lookUpdate(true); window.addEventListener("focus", () => lookUpdate()); setInterval(() => lookUpdate(true), 18e5);
(async () => {
  try {
    let marks; [cat, builds, chars, marks] = await Promise.all([fetch("catalog.json").then((r) => r.json()), call("/api/builds").then((r) => r.json()), call("/api/chars").then((r) => r.json()), call("/api/marks").then((r) => r.json())]); { const k = marks.find((x) => x.id === MARKS); setMarks(k?.feito); setRead(k?.lido); setJour(marks.find((x) => x.id === JOUR)); setStash(marks.find((x) => x.id === STASHDOC)); setAsked(marks.find((x) => x.id === SEENDOC)); } chars.forEach((c) => { const asks4 = (c.trade?.buy || []).filter((x) => D4.main4(x.want, x.slot)).length; if (CHAR.recast(c, index()) || asks4) save(c); }); builds.forEach((b) => { if (D4.trim4(b)) persist(b); }); baseline(chars);
    evTick(); setInterval(evTick, 5000); keysHear(); quietly(lookData()); setInterval(() => quietly(lookData()), 36e5);
    // Atrás do jogo, nada fica se mexendo: desenhar à toa ocupa a placa de vídeo
    const still = (on) => () => document.documentElement.classList.toggle("still", on);
    window.addEventListener("blur", still(true)); window.addEventListener("focus", still(false)); quietly(iaBoot()); setTimeout(() => quietly(horaLater()), 4000);
    if (!firstTime()) open(builds.find((b) => b.id === localStorage.last) || builds.sort((a, b) => b.updated - a.updated)[0] || null);
  } catch (e) { $("#main").replaceChildren(h("p", { className: "err" }, e.message)); }
})();
