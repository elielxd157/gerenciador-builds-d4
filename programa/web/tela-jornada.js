"use strict";
// Tela Jornada da temporada: os objetivos de cada classificação, o que já foi feito e o que dá pontos para a build.
const JOUR = "jornada", ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"];
let jourDone = new Set(), jourNo = new Set(), jourOpen = null;
// As marcas são da temporada: quando os dados mudam para outra, a lista começa do zero
function setJour(k) { const ok = k?.temporada === JORNADA.season, l = (x) => (ok && Array.isArray(x) ? x.filter((c) => typeof c === "string" && c.length < 90) : []); jourDone = new Set(l(k?.feito)); jourNo = new Set(l(k?.nao)); }
const saveJour = () => call("/api/marks/" + JOUR, { method: "PUT", body: JSON.stringify({ id: JOUR, temporada: JORNADA.season, feito: [...jourDone], nao: [...jourNo] }) }).catch((e) => toast("Não salvei: " + e.message));
const setsOf = (who) => (who ? CONJ.count(who.gear) : []);
// Depois de cada leitura, marca o que o personagem já mostra pronto
function jourSync(who) { const got = who && JOURNEY.learn(JORNADA, jourDone, jourNo, who, setsOf(who)); if (!got?.length) return; saveJour(); if (tool === "jour") drawJour(); }
const jourGives = (x) => [x.h && (x.h === 1 ? "1 ponto de habilidade" : x.h + " pontos de habilidade"), x.e && x.e + " pontos de excelência", x.m && "item mítico"].filter(Boolean);
const giveTags = (x) => jourGives(x).map((t) => h("span", { className: "jgive" + (/mítico/.test(t) ? " m" : "") }, "Dá " + t));
// Para onde ir ver cada assunto dentro do programa
function jourGo(x) {
  const boss = parts1(x).map((p) => p[2]).find((s) => s?.[0] === "boss");
  const go = boss ? ["Ver em Únicos por chefe", () => (me ? openBoss(me, boss[1]) : showUniques(boss[1]))] : { hell: ["Ver em Eventos", showEvents], boss: ["Ver em Eventos", showEvents], pit: ["Ver no mapa", () => showMap("act")], city: ["Ver no mapa", () => showMap("act")], gear: me && ["Ver equipamento", () => goTab("gear")] }[x.k];
  return go && h("button", { className: "quiet small", onclick: go[1] }, go[0]);
}
const parts1 = (x) => JOURNEY.parts(x), much = (n) => (n > 1 ? ` (${n.toLocaleString("pt-BR")})` : "");
const jourSet = (f) => { f(); saveJour(); drawJour(); };
function jourItem(x, sets) {
  const on = JOURNEY.isDone(jourDone, x), box = h("input", { type: "checkbox", checked: on, onchange: () => jourSet(() => JOURNEY.flip(jourDone, jourNo, x, !on)) });
  // Quanto a leitura já mostra de uma parte que ainda falta
  const saw = (p, k) => { if (!p[2] || !me || jourDone.has(k)) return null; const g = JOURNEY.seen(p[2], p[1], me, sets); return g.n > 0 && g.n < g.of ? h("span", { className: "small dim" }, ` já vi ${g.n} de ${g.of}`) : null; };
  return h("li", { className: "jitem" + (on ? " done" : "") }, disc("j-" + x.k), h("div", { className: "grow" }, h("label", { className: "own-l" }, box, h("span", {}, x.t + (x.l ? "" : much(x.n)), !x.l && saw(parts1(x)[0], x.i))),
    x.d && h("p", { className: "small dim" }, x.d), !on && x.l && h("ul", { className: "jparts" }, x.l.map((p, i) => { const k = JOURNEY.key(x, i); return h("li", {}, h("label", { className: "own-l" }, h("input", { type: "checkbox", checked: jourDone.has(k), onchange: () => jourSet(() => JOURNEY.flipPart(jourDone, jourNo, k)) }), h("span", {}, p[0] + much(p[1]), saw(p, k)))); }))),
    h("div", { className: "jside" }, !on && giveTags(x), !on && jourGo(x)));
}
function drawJour() {
  const m = $("#main"), top = m.scrollTop, J = JORNADA, sets = setsOf(me), now = JOURNEY.rankNow(J, jourDone), end = now >= J.ranks.length, open = jourOpen ?? Math.min(now, J.ranks.length - 1), r = J.ranks[open], ok = (q) => q.l.filter((x) => JOURNEY.isDone(jourDone, x)).length, pts = JOURNEY.points(J, jourDone);
  const rail = h("div", { className: "jrail", role: "tablist", "aria-label": "Classificações" }, J.ranks.map((q, i) => h("button", { role: "tab", "aria-selected": String(i === open), className: i < now ? "ok" : i === now ? "now" : "", title: `Classificação ${ROMAN[i]}`, onclick: () => { jourOpen = i; drawJour(); } }, h("b", {}, ROMAN[i]), h("small", {}, i < now && JOURNEY.full(jourDone, q) && ok(q) === q.l.length ? "✓" : `${ok(q)}/${q.l.length}`))));
  // Quem começa a usar no meio da temporada diz onde está, de uma vez
  const setNow = h("label", { className: "row small dim" }, "Estou na classificação", h("select", { "aria-label": "Classificação em que estou", onchange: (e) => jourSet(() => { J.ranks.forEach((q, i) => { if (!q.need) i < +e.target.value ? jourDone.add(q.cap.i) : jourDone.delete(q.cap.i); }); jourOpen = null; }) }, J.ranks.map((_, i) => h("option", { value: i, selected: i === Math.min(now, J.ranks.length - 1) }, ROMAN[i]))));
  const best = end ? [] : JOURNEY.best(J, jourDone, me || {}, sets), say1 = [pts.h && (pts.h === 1 ? "1 ponto de habilidade" : pts.h + " pontos de habilidade"), pts.e && pts.e + " pontos de excelência"].filter(Boolean);
  const cap = r.cap, closed = JOURNEY.full(jourDone, r), rest = [...r.l].sort((a, b) => JOURNEY.isDone(jourDone, a) - JOURNEY.isDone(jourDone, b));
  m.replaceChildren(...[h("div", { className: "head" }, h("div", { className: "grow" }, h("h2", { className: "gt" }, "Jornada da temporada"), h("p", { className: "dim" }, end ? "Você fechou todas as classificações." : `Temporada ${J.season}, classificação ${ROMAN[now]} de ${ROMAN[J.ranks.length - 1]}.`)), setNow),
    best.length > 0 && h("section", { className: "panel jbest" }, h("h3", { className: "bar-title" }, "O que mais ajuda a sua build agora"), say1.length > 0 && h("p", { className: "small dim" }, `Nas classificações abertas ainda há ${names2(say1)} para pegar.`), h("ul", { className: "jlist" }, best.map((o) => jourItem(o.x, sets)))),
    rail, h("section", {}, h("div", { className: "row jhead" }, h("h3", { className: "grow" }, `Classificação ${ROMAN[open]}`, h("span", { className: "small dim" }, ` ${ok(r)} de ${r.l.length} objetivos`)), ok(r) < r.l.length && h("button", { className: "quiet small", onclick: () => jourSet(() => r.l.forEach((x) => JOURNEY.flip(jourDone, jourNo, x, true))) }, "Já fiz todos")),
      h("div", { className: "jcap" + (closed ? " done" : "") }, disc("j-cap"), h("div", { className: "grow" }, r.need ? h("b", {}, cap.t) : h("label", { className: "own-l" }, h("input", { type: "checkbox", checked: closed, onchange: () => jourSet(() => { jourDone.has(cap.i) ? jourDone.delete(cap.i) : jourDone.add(cap.i); jourOpen = null; }) }), h("b", {}, cap.t)), h("p", { className: "small dim" }, [cap.d, open + 1 < J.ranks.length && `Abre a classificação ${ROMAN[open + 1]}`].filter(Boolean).join(". ") + (r.need ? `${ok(r)} de ${r.need} feitos.` : "."))), h("div", { className: "jside" }, !closed && giveTags(cap))),
      h("ul", { className: "jlist" }, rest.map((x) => jourItem(x, sets)))),
    h("p", { className: "small dim", style: "margin-top:16px" }, "Equipamento, glifos, qualidade e prêmios de chefe eu marco sozinho quando leio. O resto você marca aqui. O texto é tradução minha e pode ser diferente do que está no jogo.")].filter(Boolean));
  m.scrollTop = top;
}
function showJour() { jourOpen = null; jourSync(me); goTool("jour"); }
