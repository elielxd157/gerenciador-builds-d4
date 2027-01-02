"use strict";
// Metas da sessão: poucas coisas de cada vez, e só contam como feitas quando a leitura do jogo mostra.
const SESSION_GAP = 6 * 36e5;
const pointNow = (b, v, who) => { const p = b?.paths?.length && v ? nextPoint(b, v, who) : null; return p ? { path: p.path, i: p.i, wait: p.wait, x: p.x } : b?.paths?.length && v ? { path: pathOf(b, v, who).name, i: Infinity } : null; };
const nodesOf = (who, v) => (k) => { const bd = v.paragon.at(-1)?.boards.find((x) => (x.id || x.n) === k), m = new Set(who.paragon[k] || []); return bd ? bd.nodes.filter((i) => m.has(i)).length : 0; };
function boardNow(who, v) {
  if (!Object.values(who.paragon || {}).some((l) => l.length)) return null; // ainda não começou a excelência
  const have = nodesOf(who, v), bd = v.paragon.at(-1)?.boards.find((x) => have(x.id || x.n) < x.nodes.length); if (!bd) return null;
  const k = bd.id || bd.n, n = Math.min(5, bd.nodes.length - have(k)); return { board: k, name: bd.n, target: have(k) + n, n };
}
function goalText(g) {
  if (g.kind === "point") return ["Pegue o próximo ponto de habilidade", pointText(g.x) + "."];
  if (g.kind === "board") return [g.n === 1 ? "Coloque 1 ponto de excelência" : `Coloque ${g.n} pontos de excelência`, `No tabuleiro ${g.name}.`];
  if (g.kind === "read") return ["Mostre o que você usa", `Pare o mouse dentro do jogo em: ${g.slots.map((s) => SLOTS[s]).join(", ")}.`];
  const [t, d, done] = stepText(g.step), src = ["hunt", "imprint"].includes(g.kind) && stepSource(me, g.step);
  return [t, src ? d + " " + src.t : d, done];
}
// Atualiza as metas deste personagem. Devolve as que acabaram de ser cumpridas, ou null se nada mudou
function sessionSync(who) {
  const { b, v } = target(who), now = Date.now(); if (!v) return null;
  const was = JSON.stringify(who.session || null); let s = who.session;
  if (!s || s.stage !== v.id || now - s.last > SESSION_GAP) s = who.session = { at: now, stage: v.id, pct: CHAR.fit(Object.values(who.gear), v.gear).pct, seen: Object.keys(who.gear), goals: [], skip: [], done: [] };
  // Peça lida pela primeira vez já estava em uso: entra na conta do começo
  for (const k of Object.keys(who.gear)) if (!s.seen.includes(k)) { const rest = Object.entries(who.gear).filter(([x]) => x !== k && s.seen.includes(x)).map(([, x]) => x); s.pct += CHAR.fit([...rest, who.gear[k]], v.gear).pct - CHAR.fit(rest, v.gear).pct; s.seen.push(k); }
  const point = pointNow(b, v, who), all = CHAR.goals(who.gear, looseOf(who, v.gear), v.gear, { point: point && point.i !== Infinity && !point.wait ? point : null, board: boardNow(who, v), n: 99 });
  const hit = [], keep = [];
  for (const g of s.goals) {
    if (CHAR.goalDone(g, who.gear, v.gear, { point, nodes: nodesOf(who, v) })) { hit.push(g); s.done.push({ t: g.t, at: now }); continue; }
    if (g.kind === "read") { keep.push(g); continue; }
    const same = all.find((x) => x.key === g.key); if (!same) continue; // deixou de fazer sentido: sai sem contar como feita
    const [t, d] = goalText(same); keep.push({ ...g, t, d, pct: same.pct, to: same.to });
  }
  const has = new Set([...s.skip, ...keep.map((g) => g.key)]);
  for (const g of all) { if (keep.length >= 3) break; if (has.has(g.key) || (g.kind === "read" && keep.some((x) => x.kind === "read"))) continue; const [t, d] = goalText(g), { step, x, ...rest } = g; keep.push({ ...rest, t, d }); }
  const place = (g) => { const i = all.findIndex((x) => x.key === g.key); return i < 0 ? 98 : i; };
  s.goals = keep.sort((a, b) => place(a) - place(b)); if (s.done.length > 40) s.done.splice(0, s.done.length - 40);
  const changedNow = JSON.stringify({ ...s, last: undefined }) !== JSON.stringify({ ...JSON.parse(was), last: undefined });
  s.last = now; return changedNow ? hit : null;
}
// As metas de agora, com o botão de cada uma. Devolve também o que ficou de fora delas, para a tela não repetir
function goalsBox(v, steps) {
  if (sessionSync(me)) persist(me);
  const s = me.session; if (!s) return { el: null, kinds: new Set(), rest: steps };
  const pct = CHAR.fit(Object.values(me.gear), v.gear).pct, all = CHAR.goals(me.gear, looseOf(me, v.gear), v.gear, { n: 99 }), used = s.goals.map((g) => all.find((x) => x.key === g.key)?.step).filter(Boolean);
  const same = (a, b) => a.kind === b.kind && a.slot === b.slot && a.item === b.item, rest = steps.filter((x) => !used.some((y) => same(x, y)));
  const go = (k) => () => { ctab = k; if (k === "skills") myPath = true; draw(); };
  const card = (g, i) => {
    const step = all.find((x) => x.key === g.key)?.step, real = step && (steps.find((x) => same(x, step)) || step), [t, d, done] = real ? stepText(real) : [g.t, g.d];
    return h("li", { className: "step" + (i ? "" : " first") }, disc(g.kind), h("div", { className: "grow" }, h("h3", {}, t), h("p", { className: "small dim" }, d), real && sourceLine(stepSource(me, real))),
      h("div", { className: "acts" }, g.pct > 0 && h("span", { className: "gain", title: "Quanto isso aproxima seu equipamento da build" }, `+${g.pct}%`),
        done ? h("button", { className: i ? "" : "primary", onclick: () => stepDone(real) }, done) : g.kind === "point" ? h("button", { onclick: go("skills") }, "Ver progressão") : g.kind === "board" ? h("button", { onclick: go("paragon") }, "Ver tabuleiros") : g.kind === "read" ? h("button", { onclick: go("gear") }, "Ver equipamento") : null,
        h("button", { className: "quiet small ibtn", title: "Trocar esta meta por outra", "aria-label": "Trocar a meta: " + g.t, onclick: () => { s.skip.push(g.key); s.goals = s.goals.filter((x) => x !== g); changed(); } }, icon("again", 18))));
  };
  const up = pct - s.pct;
  const el = h("section", { className: "goals" }, h("div", { className: "ready" }, h("b", { className: "pct" }, pct + "%"), h("div", { className: "grow" }, h("p", {}, `pronto para ${target(me).b.name}, ${v.name}`, up > 0 && h("span", { className: "gain" }, ` +${up}% nesta sessão`)), h("div", { className: "bar" }, h("i", { style: `width:${pct}%` })))),
    stageBox(me),
    h("div", { className: "row ghead" }, h("h3", { className: "sec grow" }, "Metas da sessão", h("span", { className: "small dim stage" }, `desde ${dayOf(s.at) === dayOf(Date.now()) ? "as " + hourOf(s.at) : when(s.at)}`)),
      helpMark("As três coisas que mais aproximam você da build. Cada uma conta como feita quando eu leio a mudança no jogo.", "Imprimir, encantar ou temperar costuma prender o item à conta. Se preferir vender, faça isso antes."), h("button", { className: "quiet small", onclick: () => { me.session = null; changed(); } }, "Nova sessão")),
    s.goals.length > 0 ? h("ol", { className: "steps" }, s.goals.map(card)) : h("p", { className: "dim" }, s.skip.length ? "Você trocou todas as metas. Comece uma nova sessão para vê-las de novo." : "Nenhuma meta agora: tudo o que li já está como a build pede."),
    s.done.length > 0 && h("ul", { className: "done" }, s.done.slice(-6).reverse().map((d) => h("li", {}, "✓ " + d.t, h("span", { className: "small dim" }, " às " + hourOf(d.at))))));
  return { el, rest, kinds: new Set(s.goals.map((g) => g.kind)) };
}
