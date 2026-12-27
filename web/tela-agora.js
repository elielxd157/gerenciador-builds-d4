"use strict";
// Tela "O que fazer agora": uma lista curta, com o motivo e o caminho de cada coisa.
let nowClock = null, nowKey = "";
const nowEvents = (t) => Object.fromEntries(["hell", "hellx", "boss", "legion"].map((k) => { const s = EVENTS.status(k, t); return [k, { ...s, d: EVENTS.detail(k, s.start, evSeen) }]; }));
// Aspectos que a etapa pede e o personagem não usa: a peça do Provedor onde eles saem mais
function obolPick(who, v) {
  if (!v) return null;
  const miss = []; for (const [s, g] of Object.entries(v.gear)) { const x = g.name.startsWith("Aspecto: ") && !g.own && byName(cat.aspects, g.name.slice(9)); if (x && !miss.includes(x) && !codexSource(who, x) && !Object.values(who.gear).some((it) => it.name === g.name)) miss.push(x); }
  const power = obol.cls === who.cls ? obol.power : 0, ok = miss.filter((x) => !CURIOS.why(x, who.cls, power)); if (!ok.length) return null;
  const l = CURIOS.rows(who.cls, ok.map(obolId), power).filter((r) => r.cheap), r = l[0]; if (!r) return null;
  return { r, slots: l.map((o) => SRC_KIND[o.slot]), names: r.hits.map((i) => aspectBy(i)?.p).filter(Boolean), ids: ok.map(obolId), total: ok.length };
}
function nowContext(who, t) {
  const { b, v } = target(who), np = v && nextPoint(b, v, who), plan = v ? CHAR.plan(who.gear, who.bag, v.gear) : [], top = v && bossRank(who)[0], gear = v && Object.keys(v.gear).length, bd = v && boardNow(who, v);
  return { now: t, level: who.level || 0, stage: stageNow(who), target: !!v, nothing: !!gear && !Object.keys(who.gear).length, point: np && !np.wait ? np.x : null, next: np?.wait ? np.x : null, steps: plan.filter((s) => s.rank >= 60), town: v ? cityShort(who) : null, empty: plan.filter((s) => s.kind === "empty").map((s) => s.slot), board: bd, mech: v && mechTodo(b, v, who),
    boss: top ? { b: top.b, gives: top.hits, key: top.b.key, cost: DIARY.COST[top.b.key], have: DIARY.have(who, top.b.key) } : null, obol: obolPick(who, v), ev: nowEvents(t) };
}
// Os cartões não têm relógio próprio: só minutos inteiros
const inMin = (ms) => { const n = Math.max(1, Math.ceil(ms / 6e4)); return n < 60 ? n + " min" : `${Math.floor(n / 60)} h ${String(n % 60).padStart(2, "0")} min`; };
const btn = (t, f, main) => h("button", { className: main ? "primary" : "", onclick: f }, t);
const names2 = (l) => listOf(l).replace(" ou ", " e ");
const goTab = (k) => { ctab = k; showChar(); };
function nowCard(x, c) {
  const e = c.ev, left = (k) => (e[k].on ? (k === "hell" ? "acaba em " : "") : "em ") + inMin((e[k].on ? e[k].end : e[k].start) - c.now), B = c.boss, key = B && KEY_NAME[B.key], events = () => btn("Ver em Eventos", showEvents);
  switch (x.kind) {
    case "build": return ["Escolha uma build para seguir", "Com ela, digo o próximo ponto, o que trocar e onde achar o que falta.", [btn("Meu personagem", () => goTab("help"), true), btn("Guias do Maxroll", () => showGuides())]];
    case "boss": return [`Vá para o chefe mundial${x.on ? "" : ", " + left("boss")}`, `${e.boss.d.boss}${e.boss.d.bossSure ? "" : ", por previsão"}. ${whereText("boss", e.boss.start, e.boss.d, c.now)}`, [events()]];
    case "legion": return [`Legião ${x.on ? "acontecendo agora" : left("legion")}`, whereText("legion", e.legion.start, e.legion.d, c.now) + legionToo("legion", e.legion.d), [events()]];
    case "read": return x.first ? ["Mostre o que você usa", "Ligue Acompanhar o jogo e pare o mouse em cada peça do corpo. Sem isso não sei o que trocar.", [btn("Ver equipamento", () => goTab("gear"))]] : [`Faltam ler ${x.slots.length === 1 ? "1 espaço" : x.slots.length + " espaços"}`, `Pare o mouse no jogo em: ${slotNames(x.slots)}.`, [btn("Ver equipamento", () => goTab("gear"))]];
    case "stage": return [stageTitle(x.stage), stageText(me, x.stage), [btn("Seguir " + x.stage.name, () => stageGo(me, x.stage), true), btn("Agora não", () => stageSkip(me, x.stage))]];
    case "point": return [`Ponto de habilidade: ${pointText(x.x)}`, "Se tiver ponto sobrando, é este o próximo do guia.", [btn("Ver progressão", () => { myPath = true; goTab("skills"); })]];
    case "step": { const [t, d, done] = stepText(x.step), src = stepSource(me, x.step); return [t, d + (src ? " " + src.t : ""), [done && btn(done, () => stepDone(x.step), true), ...(src?.go || []).map(([a, f]) => btn(a, f))]]; }
    case "town": return [`Vá à cidade: ${c.town.n} coisas em uma viagem só`, c.town.text + ".", [btn("Ver a lista", () => goTab("city"), true)]];
    case "mech": return [c.mech.title, (c.mech.sure ? "" : "Se já usa, marque. ") + c.mech.text, [btn("Já uso", () => { c.mech.done(); }, true), btn("Ver " + c.mech.m.p, () => goTab("mech"))]];
    case "board": return [x.board.n === 1 ? "Coloque 1 ponto de excelência" : `Coloque ${x.board.n} pontos de excelência`, `No tabuleiro ${x.board.name}.`, [btn("Ver tabuleiros", () => goTab("paragon"))]];
    case "lair": { const gives = `Pode dar ${names2(B.gives.map((o) => o.p))}, que ${B.gives.length > 1 ? "faltam" : "falta"} na build.`, spot = B.b.lair && allSpots().find((p) => p.id === "lair:" + B.b.lair), map = spot && btn("Ver no mapa", () => showMap(spot.id));
      return x.later ? [`Para depois: ${B.b.p}`, `${gives} Os covis abrem no Suplício 1.`, [btn("Ver " + B.b.p, () => openBoss(me, B.b.k))]] : [`Enfrente ${B.b.p}`, `${gives} Você tem ${B.have} ${key[B.have === 1 ? 0 : 1]}, e cada prêmio usa ${B.cost}.`, [btn("Abri o prêmio", () => prizeDialog(B.b), true), map]]; }
    case "key": { const how = UQ_KEY[B.key][1], then = `Depois, enfrente ${B.b.p}: pode dar ${names2(B.gives.map((o) => o.p))}.`, spare = `Você anotou ${B.have}. `;
      return x.from === "hell" && B.key === "lair" ? [`Junte chaves na Maré Infernal, ${left("hell")}`, `${whereText("hell", e.hell.start, e.hell.d, c.now)} No Suplício, as Dádivas Torturadas dão Chave de Covil. ${then}`, [events(), btn("Já tenho chaves", () => { uqTab = "diary"; goTool("uniq"); })]] : [`Consiga ${B.cost} ${key[B.cost === 1 ? 0 : 1]}`, `${spare}${how} ${then}`, [btn("Já tenho chaves", () => { uqTab = "diary"; goTool("uniq"); }), btn("Ver " + B.b.p, () => openBoss(me, B.b.k))]]; }
    case "hell": return [`Maré Infernal, ${left("hell")}`, whereText("hell", e.hell.start, e.hell.d, c.now), [events()]];
    case "obol": { const o = c.obol; return [`Gaste óbolos em ${listOf(o.slots)}`, `É onde ${o.names.length === 1 ? "sai mais barato o aspecto" : "saem mais barato os aspectos"} ${names2(o.names)}, que ${o.names.length === 1 ? "falta" : "faltam"} na build. ${obolText(o.r)[0].toUpperCase() + obolText(o.r).slice(1)}, a ${o.r.price} óbolos por item.`, [btn("Ver em Curiosidades", () => { obol.cls = me.cls; obol.want = o.ids; saveObol(); goTool("obol"); }), btn("Onde fica o Provedor", () => showMap("shop"))]]; }
  }
  return null;
}
function drawNow() {
  const m = $("#main"), top = m.scrollTop, t = Date.now(), who = me;
  clearInterval(nowClock);
  if (!who) return m.replaceChildren(h("div", { className: "head" }, h("div", { className: "grow" }, h("h2", { className: "gt" }, "O que fazer agora"))), h("div", { className: "empty-state" }, h("p", {}, "Crie um personagem para eu montar a lista do que fazer."), h("button", { className: "primary", onclick: () => showChar() }, "Meu personagem")));
  const c = nowContext(who, t), l = AGORA.list(c), main = l.filter((x) => !x.later).slice(0, 5), rest = l.filter((x) => !main.includes(x)), { b, v } = target(who);
  const card = (x, first) => { const [a, d, bs] = nowCard(x, c); return h("li", { className: "step now-" + x.kind + (first ? " first" : "") }, disc(x.kind === "step" ? x.step.kind : x.kind), h("div", { className: "grow" }, h("h3", {}, a), h("p", { className: "small dim" }, d), h("div", { className: "row", style: "margin-top:8px" }, bs.filter(Boolean)))); };
  const tick = h("div", { className: "stack", style: "gap:7px" }), ev = () => { const n = Date.now(), e = nowEvents(n); tick.replaceChildren(...["hell", "hellx", "boss", "legion"].map((k) => h("div", { className: `ev nowev ev-${TONE[k]}` + (e[k].on ? " on" : "") }, h("div", { className: "row" }, h("h3", { className: "grow" }, k === "boss" ? e[k].d.boss : EVENTS.KINDS[k].n), h("b", { className: "evtime" }, e[k].on ? (k[0] === "h" ? "acaba em " + EVENTS.span(e[k].end - n) : "agora") : "em " + EVENTS.span(e[k].start - n)))))); };
  ev();
  const used = [...new Set([c.boss?.key, "lair", "great", ...Object.keys(who.keys || {}).filter((k) => DIARY.have(who, k))].filter(Boolean))];
  m.replaceChildren(h("div", { className: "head" }, h("div", { className: "grow" }, h("h2", { className: "gt" }, "O que fazer agora"), h("p", { className: "dim" }, [who.name, who.level ? `nível ${who.level}` : "", v && `${b.name}${b.variants.length > 1 ? ", etapa " + v.name : ""}`].filter(Boolean).join(", ")))),
    h("p", { id: "readmsg", role: "status", className: "small " + (readErr ? "err" : "dim") }, readMsg),
    h("div", { className: "ogrid nowgrid" }, h("section", {}, main.length ? h("ol", { className: "steps" }, main.map((x, i) => card(x, !i))) : h("div", { className: "empty-state" }, h("p", {}, "Nada pendente: o que li já está como esta etapa pede. Se terminou a etapa, escolha a próxima em Meu personagem.")),
        c.next && h("p", { className: "small dim", style: "margin-top:12px" }, `Próximo ponto de habilidade no nível ${c.next.q}: ${pointText(c.next)}.`),
        rest.length > 0 && h("div", {}, h("h3", { className: "sec" }, "Pode esperar"), h("ol", { className: "steps" }, rest.map((x) => card(x))))),
      h("section", { className: "stack" }, h("div", { className: "row" }, h("h3", { className: "grow" }, "Eventos"), h("button", { className: "link", onclick: showEvents }, "Ver mapa e lista")), tick,
        h("div", { className: "row", style: "margin-top:10px" }, h("h3", { className: "grow" }, "Minhas chaves"), h("button", { className: "link", onclick: () => { uqTab = "diary"; goTool("uniq"); } }, "Meu diário")), used.map((k) => keyBox(k, true)), h("p", { className: "small dim" }, "Eu não leio as chaves do jogo. Acerte o número aqui."))));
  m.scrollTop = top;
  // Relógio a cada segundo; a lista se refaz só quando muda o que fazer
  nowKey = JSON.stringify(l.map((x) => [x.kind, x.rank]));
  nowClock = setInterval(() => {
    if (tool !== "now") return clearInterval(nowClock);
    ev(); const n = JSON.stringify(AGORA.list(nowContext(who, Date.now())).map((x) => [x.kind, x.rank]));
    if ((n !== nowKey || Date.now() - t > 6e4) && !typing() && !$("#dlg").open && !m.contains(document.activeElement)) drawNow();
  }, 1000);
}
