"use strict";
// Tela Eventos: Maré Infernal, chefe mundial e Legião, com relógio e lugar. O mapa está em mapa-eventos.js.
// evLast: o último alarme que saiu, para a tecla do jogo abrir direto nele
let evLast = null;
let eventsOn = false, evClock = null, evHours = 6;
let evSeen = (() => { try { return EVENTS.prune(JSON.parse(localStorage.eventosVistos || "{}"), Date.now()); } catch { return {}; } })();
const evTold = (() => { try { return JSON.parse(localStorage.eventosAvisados || "[]"); } catch { return []; } })();
const TONE = { hell: "hell", hellx: "hell", boss: "boss", legion: "legion" };
const regionName = (r) => EVENTS.REGIONS[r].n;
const either = (l) => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " ou " + l.at(-1));
const clock = (t) => new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const dayClock = (t) => (dayOf(t) === dayOf(Date.now()) ? "" : dayOf(t) + " ") + clock(t);

// Onde será, em uma frase. A arena do chefe só o jogo sabe, e mostra 1 hora antes
function whereText(k, start, d, now = Date.now()) {
  if (k === "boss") return d.sure ? `Em ${regionName(d.regions[0])}, arena ${EVENTS.REGIONS[d.regions[0]].arena}, como está no mapa do jogo.` : start - now <= 36e5 ? "Abra o mapa do jogo: a arena já está marcada nele." : `O mapa do jogo mostra a arena a partir das ${clock(start - 36e5)}.`;
  if (k === "legion") return d.sure ? `Em ${sitePlace(d.sites[0])}, ${regionName(d.regions[0])}, como está no mapa do jogo.` : `Será em um destes: ${either(d.sites.map(([s, r]) => `${s} (${regionName(r)})`))}.`;
  return d.sure ? `Em ${regionName(d.regions[0])}, como está no mapa do jogo.` : d.guess ? `Em ${regionName(d.regions[0])}, por previsão.` : `Em ${either(d.regions.map(regionName))}. O mapa do jogo mostra qual.`;
}
const extraText = (d) => `${siteText(d.extra)}, ${regionName(d.extra[1])}`;
// A segunda Legião, da expansão, só entra na frase quando foi vista no jogo
const legionToo = (k, d) => (k === "legion" && d.extraSure ? ` Na expansão: ${extraText(d)}.` : "");
const evTitle = (k, d) => (k === "boss" ? `Chefe mundial: ${d.boss}` : k === "hellx" ? "Maré Infernal, Nahantu ou Skovos" : EVENTS.KINDS[k].n);
function evNotice({ k, start }, now = Date.now()) {
  const d = EVENTS.detail(k, start, evSeen), min = Math.round((start - now) / 6e4);
  const when = min >= 1 ? `em ${min >= 60 ? "1 hora" : min + " min"}` : "começou agora";
  const guess = k === "boss" && !d.bossSure ? "Chefe por previsão. " : "", second = k === "boss" && d.second ? " Há um segundo chefe em Nahantu ou Skovos." : "";
  return [`${evTitle(k, d)} ${when}`, guess + whereText(k, start, d, now) + second + legionToo(k, d)];
}
// Contagem no canto da tela: os três próximos, ou só o que tem alarme e está chegando
const evWanted = (k, start) => k !== "boss" || !noticePrefs.boss || noticePrefs.boss.includes(EVENTS.detail(k, start, evSeen).boss);
let evGame = true;
// Linhas de evento do quadro: { k, t }
function stripLines() {
  const mode = noticePrefs.on && evGame ? noticePrefs.strip : "", now = Date.now(), sure = (r) => (r ? ", " + r : "");
  const line = (k, s) => { const d = EVENTS.detail(k, s.start, evSeen), left = Math.ceil(((s.on ? s.end : s.start) - now) / 6e4), t = left >= 60 ? `${Math.floor(left / 60)} h ${String(left % 60).padStart(2, "0")}` : left + " min", hell = k === "hell" || k === "hellx";
    return hell ? `Maré${k === "hell" ? ": " + regionName(d.regions[0]) : " da expansão" + sure(d.sure && regionName(d.regions[0]))}, ${s.on ? "acaba" : "começa"} em ${t}` : k === "boss" ? `${d.boss}: ${s.on ? "agora" : "em " + t}${sure(d.sure && regionName(d.regions[0]))}` : `Legião: ${s.on ? "agora" : "em " + t}${d.sure || d.extraSure ? ", " + [d.sure && d.sites[0], d.extraSure && d.extra].filter(Boolean).map(sitePlace).join(" e ") : ""}`; };
  const soon = () => Object.keys(EVENTS.KINDS).map((k) => { const l = noticePrefs.lead[k], start = EVENTS.next(k, now), was = EVENTS.last(k, now), one = (t) => noticePrefs.once.includes(k + t), far = (t) => Math.max(0, ...(evWanted(k, t) ? l : []), ...(one(t) ? [10] : []));
    // Começou há pouco: fica mais dois minutos, para dar tempo de olhar
    return far(was) && now - was < 12e4 ? { k, s: { on: k === "boss" || k === "legion", start: was, end: was } } : far(start) && start - now <= far(start) * 6e4 ? { k, s: { on: false, start } } : null; })
    .filter(Boolean).sort((a, b) => a.s.start - b.s.start).map(({ k, s }) => ({ k, t: s.start <= now && !s.on ? line(k, { on: false, start: now }).replace("começa em 0 min", "começou agora") : line(k, s) }));
  const all = () => ["hell", "boss", "legion"].map((k) => ({ k, t: line(k, EVENTS.status(k, now)) })); if (mode === "all") return all(); if (!mode) return [];
  const l = soon(); if (l.length || mode !== "next") return l;
  // Nada chegando: o que começa primeiro entre os que têm alarme ligado
  const on = Object.keys(noticePrefs.lead).filter((k) => noticePrefs.lead[k].length), k = (on.length ? on : ["hell", "boss", "legion"]).sort((a, b) => EVENTS.next(a, now) - EVENTS.next(b, now))[0];
  return [{ k, t: line(k, { on: false, start: EVENTS.next(k, now) }) }];
}
// Toca, fala e mostra um alarme. Com o programa na frente, o som sai do mesmo jeito
async function evAlarm(x, now) {
  const [t, d] = evNotice(x, now), p = noticePrefs, k = keyPrefs.win; evLast = { k: x.k, at: now };
  const own = await playSound(p.sound, p.vol); if (p.voice) setTimeout(() => sayAloud(t.replace(":", ",")), p.sound ? 1800 : 0);
  await notice("ev-" + x.k, t, d + (k && !document.hasFocus() ? ` ${k} mostra no mapa.` : ""), TONE[x.k], { secs: 16, sound: !own });
}
// Roda sempre, com qualquer tela aberta
async function evTick() {
  const p = noticePrefs; if (p.when !== "game") evGame = true; else try { evGame = (await (await call("/api/jogo")).json()).open; } catch { evGame = true; }
  // Daqui até guardar o que já saiu, nada espera: duas voltas juntas não repetem o alarme
  const now = Date.now(), list = EVENTS.due(now, p.lead, evTold, p.once);
  for (const x of list) evTold.push(...x.keys);
  if (list.length) { if (evTold.length > 60) evTold.splice(0, evTold.length - 60); localStorage.eventosAvisados = JSON.stringify(evTold); }
  // Um som de cada vez, quando dois eventos caem na mesma hora
  if (p.on && evGame) (async () => { for (const x of list.filter((q) => p.once.includes(q.k + q.start) || evWanted(q.k, q.start))) { await evAlarm(x, now); if (list.length > 1) await new Promise((r) => setTimeout(r, 2500)); } })().catch((e) => console.error(e));
  const old = p.once.filter((x) => +x.replace(/\D+/, "") > now - 6e5); if (old.length !== p.once.length) { p.once = old; saveNotice(); }
  frameNow();
  const s = EVENTS.status("boss", now), b = $("#bEvents small"); if (b) b.textContent = s.on ? "Chefe mundial agora" : "Chefe em " + EVENTS.span(Math.ceil((s.start - now) / 6e4) * 6e4).replace(" 00 s", "");
}
// O sino de um evento da lista: avisa 10 minutos antes e na hora, mesmo com os alarmes desse tipo desligados
function evBell(x) {
  const id = x.k + x.start, on = noticePrefs.once.includes(id), t = on ? "Tirar o alarme deste evento" : "Avisar deste evento, 10 min antes e na hora";
  return h("button", { className: "bell", "aria-pressed": String(on), title: t, "aria-label": t, onclick: () => { noticePrefs.once = on ? noticePrefs.once.filter((q) => q !== id) : [...noticePrefs.once, id]; saveNotice(); frameNow(); drawEvents(); } }, icon("bell", 18));
}
function markSeen(k, start, v) {
  const m = (evSeen[k] ||= {}); if (!v) delete m[start]; else m[start] = v;
  evSeen = EVENTS.prune(evSeen, Date.now()); localStorage.eventosVistos = JSON.stringify(evSeen); frameNow(); if (eventsOn) drawEvents();
}
// Os dois lugares da Legião, o comum e o da expansão, são guardados juntos
function seeLegion(start, part) {
  const old = EVENTS.legionSeen(evSeen.legion?.[start]), v = { ...old, ...part }; if (v.site === old.site && v.extra === old.extra) return;
  markSeen("legion", start, v.site || v.extra ? v : null);
}
// Mapa do jogo lido na tela ou em um print: marca a arena do chefe, a região da Maré, o altar e os lugares da Legião
let mapRef = null, mapZoom = [0.327];
async function lookMap(blob, pasted) {
  mapRef ||= (async () => { const img = await PRINT.pixels(await (await fetch("mapa.webp")).blob(), 1205); return { img, sums: MAPEYE.sums(img), unit: SANCTUARY.w / img.width }; })().catch((e) => { mapRef = null; throw e; });
  const img = await PRINT.pixels(blob), ref = await mapRef, r = MAPEYE.read(img, ref, SANCTUARY, mapZoom), pre = pasted ? "" : "Acompanhando. ";
  if (!r) return say(pasted ? "Não reconheci o mapa. O print precisa ser da tela inteira do jogo, com o mapa de Santuário aberto." : pre + "Vi o mapa do jogo, mas não reconheci esta parte. Afaste um pouco o zoom.", !!pasted);
  mapZoom = [r.zoom, 0.327]; const now = Date.now(), got = [], at = (k) => EVENTS.status(k, now), base = (x) => !EVENTS.REGIONS[x].x;
  const b = at("boss"), main = r.boss.find(base), far = r.boss.find((x) => !base(x)), two = EVENTS.detail("boss", b.start, evSeen).second;
  if (r.boss.length && (b.on || b.start - now <= 75 * 6e4)) {
    const old = evSeen.boss?.[b.start], v = { ...old, ...(main ? { region: main } : !two && { region: far }), ...(two && far && { second: far }) }; if (JSON.stringify(v) !== JSON.stringify(old || {})) markSeen("boss", b.start, v);
    got.push("chefe em " + r.boss.map((x) => `${regionName(x)}, arena ${EVENTS.REGIONS[x].arena}`).join(" e "));
  }
  for (const [k, l] of [["hell", r.hell.filter(base)], ["hellx", r.hell.filter((x) => !base(x))]]) {
    const s = at(k), x = l[0]; if (!s.on || l.length !== 1) continue;
    if (r.altar[x]) (evSeen.altar ||= {})[k + s.start] = r.altar[x];
    if (evSeen[k]?.[s.start] !== x || r.altar[x]) markSeen(k, s.start, x);
    got.push("Maré em " + regionName(x));
  }
  const lg = EVENTS.legionOf(r.legion, now, !pasted), places = r.legion.map((n) => [...EVENTS.SITES.flat(), ...EVENTS.SITES_X].find((x) => x[0] === n)).map((x) => `${sitePlace(x)}, ${regionName(x[1])}`).join(" e em ");
  if (lg?.now) { seeLegion(lg.start, lg.v); got.push(`Legião das ${clock(lg.start)} em ${places}`); }
  else if (lg) got.push(`Legião das ${clock(lg.start)}, que já começou, em ${places}. Não mudei a próxima`);
  else if (r.legion.length) got.push(`Legião em ${places}. Não sei de qual horário é, então não guardei`);
  got.push(...learnMap(MAPEYE.places(img, ref, r.t, POINTS.filter((p) => p.c === "wp" || p.c === "camp"))));
  say(pre + (got.length ? `Mapa do jogo: ${got.join("; ")}.` : "Mapa do jogo: nenhum chefe, Maré nem Legião na parte que aparece."));
}
addEventListener("paste", (e) => {
  const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith("image/")); if (!eventsOn || $("#dlg").open || !f) return;
  e.preventDefault(); say("Lendo o print…"); queue = queue.then(() => lookMap(f, true)).catch((x) => { console.error(x); say("Não consegui ler esta imagem.", true); });
});
function showEvents() { evBig = false; evPick = ""; guidesOn = charOn = false; tool = ""; preview = null; eventsOn = true; draw(); $("#main").scrollTop = 0; }

function evRow(k, now) {
  const s = EVENTS.status(k, now), d = EVENTS.detail(k, s.start, evSeen), saw = evSeen[k]?.[s.start], live = h("b", { className: "evtime" });
  const upd = () => { const t = Date.now(), end = k === "hell" || k === "hellx" ? s.end : 0; live.textContent = s.on ? (end ? `acaba em ${EVENTS.span(end - t)}` : `começou há ${EVENTS.span(t - s.start)}`) : `em ${EVENTS.span(s.start - t)}`; return t < (s.on ? s.end : s.start); };
  upd();
  // O que a pessoa vê no mapa do jogo vale mais que a previsão
  const pick = (label, opts, val, set, mark) => h("select", { className: "tag" + (val ? " on" : ""), title: label, "aria-label": `${EVENTS.KINDS[k].n}: ${label}`, onchange: (e) => set(e.target.value) }, h("option", { value: "" }, mark), opts.map(([v, t]) => h("option", { value: v, selected: v === val }, t)));
  const regions = (l, arena) => l.map((r) => [r, regionName(r) + (arena ? `, ${EVENTS.REGIONS[r].arena}` : "")]);
  const see = k === "boss" ? (s.on || s.start - now <= 36e5) && [pick("No mapa do jogo o chefe é", EVENTS.BOSSES.map((b) => [b, b]), saw?.boss, (v) => markSeen(k, s.start, v || saw?.region ? { ...saw, boss: v || undefined } : null), "Vi outro chefe"), pick("e a arena fica em", regions(Object.keys(EVENTS.REGIONS), true), saw?.region, (v) => markSeen(k, s.start, v || saw?.boss ? { ...saw, region: v || undefined } : null), "Vi a arena")]
    : k === "legion" ? [["site", "No mapa do jogo está em", EVENTS.SITES.flat(), "Vi no jogo"], ["extra", "e na expansão em", EVENTS.SITES_X, "Vi na expansão"]].map(([f, label, l, mark]) => pick(label, l.map((x) => [x[0], `${siteText(x)}, ${regionName(x[1])}`]), EVENTS.legionSeen(saw)[f], (v) => seeLegion(s.start, { [f]: v || undefined }), mark))
      : s.on && pick("No mapa do jogo está em", regions(k === "hell" ? EVENTS.HELL : ["nahantu", "skovos"]), saw, (v) => markSeen(k, s.start, v), "Vi no jogo");
  const onMap = (ids) => h("button", { className: "link", onclick: () => evSee(k, evBox({ areas: [], pins: evMarks({ k, s, d }).pins.filter((p) => ids.includes(p.v)).map((p) => ({ ...p, extra: false })) })) }, "Ver no mapa");
  const more = k === "boss" ? [d.second && [d.secondAt ? `O segundo chefe está em ${regionName(d.secondAt)}, arena ${EVENTS.REGIONS[d.secondAt].arena}. ` : "Desta vez há um segundo chefe, em Nahantu ou Skovos (expansão). ", onMap(d.secondAt ? [d.secondAt] : ["nahantu", "skovos"])]] : k === "legion" ? [[`Na expansão: ${extraText(d)}${d.extraSure ? "" : ", por previsão"}. `, onMap([d.extra[0]])]] : [];
  return { s, d, k, upd, el: h("article", { className: `ev ev-${TONE[k]}` + (s.on ? " on" : "") }, h("div", { className: "row" }, h("h3", { className: "grow" }, evTitle(k, d)), live),
    h("p", { className: "small dim" }, s.on && (k === "hell" || k === "hellx") ? `Das ${clock(s.start)} às ${clock(s.end)}` : s.on ? `Começou às ${clock(s.start)}` : `Começa ${dayOf(s.start) === dayOf(now) ? "" : "em " + dayOf(s.start) + " "}às ${clock(s.start)}${k === "hell" || k === "hellx" ? " e acaba às " + clock(s.end) : ""}`),
    h("p", {}, k === "legion" && !d.sure ? either(d.sites.map((x) => x[0])) + "." : whereText(k, s.start, d, now).replace(", como está no mapa do jogo", "") + (k === "boss" && !d.bossSure ? " O nome é previsão." : "")), more.filter(Boolean).map((t) => h("p", { className: "small dim" }, ...t)), see && h("div", { className: "seen" }, see)) };
}
function drawEvents() {
  const m = $("#main"), now = Date.now(), rows = ["hell", "hellx", "boss", "legion"].map((k) => evRow(k, now)), top = m.scrollTop;
  const soon = EVENTS.coming(now, evHours).filter((x) => evHours <= 6 || x.k !== "legion");
  const first = !views.has("ev");
  m.replaceChildren(h("div", { className: "head" }, h("div", { className: "grow" }, h("h2", { className: "gt" }, "Eventos"), h("p", { className: "dim" }, "Horários do seu computador")), helpMark("Ligue Acompanhar o jogo e abra o mapa no jogo: eu marco aqui a arena do chefe, a região da Maré e a Legião. Também dá para colar um print do mapa com Ctrl+V.", "No mapa, ícone forte quer dizer que é ali, visto por você ou por previsão. Ícone apagado é um dos lugares possíveis. Espada em chamas é o altar da Donzela do Sangue: só um por região aparece no jogo.", `Os horários seguem as regras da temporada ${TEMPORADA.n} e são calculados aqui, sem internet, pelo relógio do Windows.`, "Regiões e chefes vêm da ordem que os jogadores observaram. A Blizzard não publica essa ordem e pode mudar em uma atualização: costuma acertar, mas às vezes erra. Os lugares estão com o nome em inglês."), h("button", { onclick: noticeDialog }, "Escolher alarmes")),
    h("p", { id: "readmsg", role: "status", className: "small " + (readErr ? "err" : "dim") }, readMsg),
    seasonNote(), h("div", { className: "evgrid" }, h("div", { className: "stack" }, rows.map((r) => r.el)),
      eventMap(rows)),
    h("div", { className: "row sec" }, h("h3", { className: "grow" }, "Próximos eventos"), h("select", { "aria-label": "Até quando", onchange: (e) => { evHours = +e.target.value; drawEvents(); } }, [[6, "Próximas 6 horas"], [12, "Próximas 12 horas, sem a Legião"], [24, "Próximas 24 horas, sem a Legião"]].map(([v, t]) => h("option", { value: v, selected: v === evHours }, t)))),
    h("table", { className: "evlist" }, h("tbody", {}, soon.map((x) => { const d = EVENTS.detail(x.k, x.start, evSeen); return h("tr", { className: "ev-" + TONE[x.k] }, h("td", {}, evBell(x)), h("td", {}, dayClock(x.start)), h("td", {}, evTitle(x.k, d)), h("td", { className: "small dim" }, x.k === "boss" ? (d.sure ? regionName(d.regions[0]) : d.second ? "e um segundo chefe na expansão" : "") : x.k === "legion" ? either(d.sites.map((q) => q[0])) : either(d.regions.map(regionName)))); }))));
  m.scrollTop = top; if (first) evFit(EV_HOME);
  clearInterval(evClock);
  evClock = setInterval(() => { if (!eventsOn) return clearInterval(evClock); if (rows.map((r) => r.upd()).includes(false) && !m.contains(document.activeElement?.closest?.("select"))) drawEvents(); }, 1000);
}
