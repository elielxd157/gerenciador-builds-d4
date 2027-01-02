"use strict";
// O quadro pequeno no canto do jogo: o próximo ponto, o próximo evento, a meta e a parada da rota, um embaixo do outro.
// É um aviso fixo só, com uma linha para cada assunto. A pessoa escolhe quais aparecem em Avisos e alarmes.
const FRAME_LABEL = { point: "Ponto", board: "Excelência", event: "Evento", goal: "Meta", route: "Rota" };
// Quantos pontos faltam, no desenho da build, do que a pessoa já tem até o próximo nó que vale: mágico, raro, lendário, encaixe ou portão
// start: a casa de onde o primeiro tabuleiro começa, que já vem comprada
function paragonAhead(nodes, have, kindOf, start) {
  const want = new Set(nodes), mine = nodes.filter((i) => have.has(i)), from = mine.length ? mine : start === undefined ? [] : [start], seen = new Set(from);
  let edge = from, n = 0;
  while (edge.length) {
    const next = []; n++;
    for (const i of edge) for (const j of [i % 21 ? i - 1 : -1, i % 21 < 20 ? i + 1 : -1, i - 21, i + 21]) { if (!want.has(j) || seen.has(j)) continue; seen.add(j); next.push(j); }
    const hit = next.find((j) => !/^[nx]$/.test(kindOf(j))); if (hit !== undefined) return { i: hit, n };
    edge = next;
  }
  return null;
}
function boardRow(who, v) {
  const all = v.paragon.at(-1)?.boards || [], g = boardNow(who, v);
  // No último nível sem ter visto os tabuleiros: não dá para dizer onde gastar
  if (!g) return who.level >= 70 && all.length && !Object.values(who.paragon || {}).some((l) => l.length) ? "Abra a tela de Excelência no jogo para eu ver os seus pontos" : "";
  const bd = all.find((x) => (x.id || x.n) === g.board), cells = MAP.cells(bd, cat), have = new Set(who.paragon[g.board] || []), start = [...cells].find(([, n]) => n.k === "x")?.[0];
  if (!have.size && start === undefined) return `Encaixe o tabuleiro ${bd.n}`;
  const a = paragonAhead(bd.nodes, have, (i) => cells.get(i)?.k, start), x = a && cells.get(a.i), name = x && (x.k === "s" ? bd.g ? "o encaixe do glifo " + bd.g : "o encaixe de glifo" : x.k === "g" ? "o portão" : x.p || "o nó de " + (x.d?.[0] || "").replace(/^\+?([\d,.]+%?) de /, (_, n) => (/%/.test(n) ? `+${n} de ` : `${n} de `)));
  return `${bd.n}: ${!a ? "termine os nós da build" : `${a.n === 1 ? "1 ponto" : a.n + " pontos"} até ${name}`}`;
}
// A primeira meta que não seja gastar ponto, que já tem linha própria
function frameGoal(who) {
  const g = who.session?.goals.find((x) => !/^(point|board)$/.test(x.kind)); if (g?.kind !== "read") return g?.t;
  return `Pare o mouse em: ${g.slots.slice(0, 3).map((s) => SLOTS[s]).join(", ")}${g.slots.length > 3 ? ` e mais ${g.slots.length - 3}` : ""}`;
}
function frameRows() {
  const p = noticePrefs, out = [], add = (k, t, c) => { if (t) out.push({ k: FRAME_LABEL[k], t, c }); }, { b, v } = me ? target(me) : {};
  if (!p.on) return out;
  for (const t of routeLines()) add("route", t, "warn");
  if (p.frame.point && v) {
    const x = nextPoint(b, v, me), board = !x || x.wait ? boardRow(me, v) : "";
    if (x && !x.wait) add("point", pointText(x.x), "ia"); else if (board) add("board", board, "ia"); else if (x?.x.q) add("point", `No nível ${x.x.q}: ${pointText(x.x)}`, "ia");
  }
  for (const e of stripLines()) add("event", e.t, TONE[e.k]);
  if (p.frame.goal && v) add("goal", frameGoal(me), "good");
  return out;
}
let frameSaid = "";
function frameNow() {
  const rows = frameRows(), p = noticePrefs, said = rows.length ? JSON.stringify([rows, p.corner, p.size]) : "";
  if (said !== frameSaid) { frameSaid = said; quietly(call("/api/notice", { method: "POST", body: JSON.stringify({ id: "quadro", title: "", text: "", rows, secs: 0, corner: p.corner, size: p.size }) })); }
  keysSet();
}
// Ao subir de nível, diz na hora onde vai o ponto
function levelTell(who, n) {
  const { b, v } = target(who), x = v && nextPoint(b, v, who); if (!noticePrefs.level || !x || x.wait) return;
  quietly(notice("nivel", `Nível ${n}`, `Próximo ponto: ${pointText(x.x)}.`, "ia", { secs: 14 }));
}
// O mesmo quadro desenhado na tela de escolhas, para ver como fica
const framePreview = () => { const l = frameRows(); return h("div", { className: "fprev", "aria-label": "Como o quadro está agora" }, l.length ? l.map((r) => h("div", { className: "frow t-" + (r.c || "") }, h("b", {}, r.k), h("span", {}, r.t))) : h("p", { className: "small dim" }, "Nada para mostrar agora.")); };
