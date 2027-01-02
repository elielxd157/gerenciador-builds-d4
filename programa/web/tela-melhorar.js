"use strict";
// Telas de melhorar o que já se tem: defesa, maximização e nível dos glifos.
let gearTab = "";
const GEAR_TABS = [["", "Peças"], ["def", "Defesa"], ["max", "Maximizar"]];
const gearTabs = () => h("div", { className: "seg geartabs" }, GEAR_TABS.map(([k, t]) => h("button", { "aria-pressed": String(gearTab === k), onclick: () => { gearTab = k; draw(); } }, t)));

// ---------- defesa ----------
const DEF_GEM = { fire: "Ruby", cold: "Sapphire", light: "Topaz", poison: "Emerald", shadow: "Amethyst" };
const gemTexts = (it, slot) => (it.socks ? it.sockets.filter((n) => n !== CHAR.EMPTY).map((n) => sockEffect(sockOf(n), slot)).filter(Boolean) : []);
const defOf = (it, slot) => DEFENSE.piece(it, gemTexts(it, slot));
const sheetOf = (who) => (who.sheet?.at && Object.keys(who.sheet).length > 3 ? who.sheet : null);
// O que dá para fazer: [{ rank, t, d }], começando pelo que ajuda a defesa e a build ao mesmo tempo
function defenseTips(who, mine, want, weak) {
  const out = [], lacks = new Map(), of = (k) => DEFENSE.NAME[k], key = (k) => (k === "all" || weak.includes(k) ? 3 : k === "life" ? 2 : 1);
  for (const [s, w] of Object.entries(want)) {
    const it = mine[s]; if (!it) continue;
    const c = CHAR.compare(it, w);
    for (const r of c.rows) if (!r.mine && (r.want.k === "t" || ((r.want.k || "e") === "e" && c.short))) { const l = DEFENSE.line(r.want.t.replace("#", "1")); if (l) lacks.set(l.k, [...new Set([...(lacks.get(l.k) || []), SLOTS[s]])]); }
  }
  for (const [k, l] of lacks) out.push({ rank: 30 + key(k), t: `Procure ${of(k)} em ${names2(l)}`, d: `A build já pede este afixo ${l.length > 1 ? "nestas peças, e as suas" : "nesta peça, e a sua"} ainda não ${l.length > 1 ? "têm" : "tem"}. Ajuda a defesa e a build ao mesmo tempo.` });
  const k0 = weak[0], gem = k0 && cat.gems.find((g) => g.k === DEF_GEM[k0]);
  if (gem) for (const [s, it] of Object.entries(mine)) {
    if (!it?.socks || !/^(amulet|ring)/.test(s)) continue;
    for (const r of sockRows(it, want[s] || null)) {
      if (r.want || (!r.hole && !r.has?.gem) || (r.has && (r.has.k === gem.k || r.has.k === "Diamond"))) continue;
      const best = gem.l[r.has ? r.has.grade : 0], n = r.has ? (best.v[2] ?? 0) : 0;
      out.push({ rank: 25, t: r.has ? `${SLOTS[s]}: troque ${r.has.p} por ${best.p}` : `${SLOTS[s]}: ponha ${gem.l[0].p.split(" ")[0]} no engaste vazio`, d: `${r.has ? `Dá ${nf(n)} de ${of(k0)}. Tire a atual no Joalheiro` : `Dá ${of(k0)}. Quanto melhor a gema, mais ela dá`}. A build não pede gema certa aqui.` });
    }
  }
  for (const it of who.bag) {
    if (it.sale || it.gone || it.unsure) continue;
    let best = null; const has = (p, k) => p[k] + p.all;
    for (const s of CHAR.slotsOf(it.cat)) {
      const old = mine[s], w = want[s]; if (!old) continue;
      const now = w && CHAR.compare(old, w), then = w && CHAR.compare(it, w); if (w && (then.score < now.score || CHAR.versus(old, now, it, then).way === "down")) continue;
      if (!w && CHAR.isUnique(old)) continue;
      const a = defOf(old, s), b = defOf(it, s), k = weak.find((x) => has(b, x) > has(a, x)), up = k ? [k, has(b, k) - has(a, k)] : b.life > a.life && b.armor >= a.armor ? ["life", b.life - a.life] : null; if (!up) continue;
      const down = ["armor", "life"].filter((x) => x !== up[0] && b[x] < a[x]).map((x) => `${nf(a[x] - b[x])} de ${of(x)}`);
      if (!best || up[1] > best.n) best = { rank: k ? 28 : 15, n: up[1], t: `Compare ${called(it)}, do inventário, em ${SLOTS[s]}`, d: `Tem ${nf(up[1])} a mais de ${of(up[0])} e não perde nada do que a build pede.${down.length ? ` Mas tira ${names2(down)}.` : ""}` };
    }
    if (best) out.push(best);
  }
  return out.sort((a, b) => b.rank - a.rank).slice(0, 6);
}
let sheetBusy = false;
// Print da tela de atributos. other: o que fazer quando o print não é dela
function readSheet(files, other) {
  const f = [...files].find((x) => !x.type || x.type.startsWith("image/")), who = me; if (!f || !who || sheetBusy) return;
  sheetBusy = true; say("Lendo o print…");
  queue = queue.then(async () => {
    let got = null; try { got = DEFENSE.sheet(DEFENSE.pair(await PRINT.placed(f))); } catch (e) { console.error(e); }
    sheetBusy = false;
    if (got) { who.sheet = { ...got, at: Date.now() }; save(who); say("Li a tela de atributos. Confira se os números batem com o jogo."); } else if (other) return void other([f]);
    else say("Não achei os números de defesa neste print. Abra a lista completa de atributos do personagem no jogo e recorte só ela.", true);
    if (charOn) draw();
  });
}
function defenseView(b, v) {
  const want = v ? v.gear : {}, mine = v ? CHAR.align(me.gear, want) : me.gear, rows = Object.keys(SLOTS).filter((s) => mine[s] && !/^(charm|seal)/.test(s)).map((s) => ({ s, it: mine[s], p: defOf(mine[s], s) }));
  const charms = Object.keys(SLOTS).filter((s) => mine[s] && /^(charm|seal)/.test(s)).map((s) => defOf(mine[s], s)), sum = DEFENSE.total([...rows.map((r) => r.p), ...charms]), sheet = sheetOf(me), res = DEFENSE.resists(sum, sheet), few = rows.length < 6 && !res.game;
  const weak = few ? [] : res.weak, tips = rows.length ? defenseTips(me, mine, want, weak) : [], pct = (k) => (sum.pct[k] && !res.game ? ` +${nf(sum.pct[k])}%` : "");
  const orb = (k, label, sub) => h("div", { className: "orb orb-" + k }, h("i", { "aria-hidden": "true" }), h("b", {}, sheet?.[k] >= 0 ? nf(sheet[k]) : nf(sum[k]) + pct(k)), h("span", {}, label), h("small", { className: "dim" }, sub));
  const from = (k) => (sheet?.[k] >= 0 ? `no jogo; ${nf(sum[k])} das peças` : "das peças");
  return h("section", { className: "stack defense" },
    !rows.length ? h("p", { className: "dim" }, "Ainda não li o que você usa. Ligue Acompanhar o jogo e pare o mouse em cada peça.") : h("div", { className: "defgrid" },
      h("div", { className: "panel" }, h("h3", { className: "bar-title" }, "Resistências", h("span", { className: "small dim" }, res.game ? "na tela do jogo" : "soma das peças")),
        h("div", { className: "resists" }, res.list.map((x) => h("div", { className: `res res-${x.k}` + (weak.includes(x.k) ? " weak" : "") }, h("span", {}, x.name), h("div", { className: "bar" }, h("i", { style: `width:${res.top ? Math.round((x.n / res.top) * 100) : 0}%` })), h("b", {}, nf(x.n)), weak.length === 1 && weak[0] === x.k && h("small", {}, "mais fraca")))),
        h("p", { className: "small dim pad" }, few ? `Li ${rows.length} ${rows.length === 1 ? "peça" : "peças"}. Com o resto eu digo qual resistência está fraca.` : weak.length ? `${weak.length === 1 ? "Fica" : "As marcadas ficam"} bem atrás. Cada resistência reduz só o dano do tipo dela.` : res.top ? "Estão parecidas. Nenhuma fica bem atrás das outras." : "Nenhuma peça lida dá resistência.")),
      h("div", { className: "panel" }, h("h3", { className: "bar-title" }, "Armadura e vida"), h("div", { className: "orbs" }, orb("armor", "Armadura", from("armor")), orb("life", "Vida", from("life"))),
        h("p", { className: "small dim pad" }, "A armadura reduz todo tipo de dano. ", sheet ? `Tela do jogo lida ${sawText(sheet.at).replace("Visto ", "")}.` : "O total no jogo é maior: soma também o nível, os atributos e a Excelência."))),
    rows.length > 0 && h("div", {}, h("h3", { className: "sec" }, "Onde melhorar"), tips.length ? h("ul", { className: "tips" }, tips.map((x) => h("li", {}, h("b", {}, x.t), h("p", { className: "small dim" }, x.d)))) : h("p", { className: "dim" }, "Com o que li, não achei nada simples para melhorar.")),
    h("div", { className: "read" }, h("div", { className: "row" }, h("b", { className: "grow" }, "Números da tela do jogo"), sheet && h("button", { className: "quiet", onclick: () => { delete me.sheet; say(""); changed(); } }, "Esquecer")),
      h("p", { className: "small dim" }, "No jogo, abra os atributos do personagem com a lista completa, aperte Win+Shift+S, recorte a lista e aperte Ctrl+V aqui. Ainda não testei esta leitura com um print de verdade: confira os números.")),
    rows.length > 0 && h("details", {}, h("summary", {}, "O que cada peça dá"), h("table", { className: "nums" }, h("thead", {}, h("tr", {}, ["Peça", "Armadura", "Vida", "Todas", ...DEFENSE.ELEMENTS.map((e) => e[1])].map((t) => h("th", {}, t)))),
      h("tbody", {}, rows.map(({ s, p }) => h("tr", {}, h("td", {}, SLOTS[s]), ["armor", "life", "all", ...DEFENSE.ELEMENTS.map((e) => e[0])].map((k) => h("td", { className: p[k] ? "" : "dim" }, p[k] || p.pct[k] ? [p[k] && nf(p[k]), p.pct[k] && `+${nf(p.pct[k])}%`].filter(Boolean).join(" ") : "–"))))))));
}

// ---------- maximização ----------
// A peça também serve nas etapas seguintes da build? null quando não há etapa seguinte com equipamento
function servesLater(b, v, it, slot) {
  const l = b.variants.slice(b.variants.indexOf(v) + 1).filter((x) => Object.keys(x.gear).length); if (!l.length) return null;
  const fam = CHAR.slotsOf(it.cat).length ? CHAR.slotsOf(it.cat) : [slot];
  return l.every((x) => fam.some((s) => { const w = x.gear[s], c = w && CHAR.compare(it, w); return c && (!c.special || c.name) && c.short <= 1; }));
}
function qualityRows(who) {
  const { b, v } = target(who); if (!v || !Object.keys(v.gear).length) return null;
  const mine = CHAR.align(who.gear, v.gear), steps = CHAR.plan(who.gear, looseOf(who, v.gear), v.gear), list = [];
  for (const [slot, w] of Object.entries(v.gear)) {
    const it = mine[slot]; if (!it || /^(charm|seal)/.test(slot)) continue;
    const c = CHAR.compare(it, w), mineSteps = steps.filter((s) => s.slot === slot), has = (k) => mineSteps.find((s) => s.kind === k), better = has("better");
    list.push({ slot, it, w, c, hits: c.hits, all: c.all, power: c.special ? c.name : null, temper: !!has("temper"), done: CHAR.complete(c), stays: !has("swap") && !has("hunt") && !(better && better.short > 1), swap: has("swap"), later: servesLater(b, v, it, slot), q: it.q || 0, qmax: it.qmax || 0, ga: c.rows.filter((r) => r.mine?.ga).length });
  }
  return QUALITY.rank(list);
}
const WAIT_TEXT = {
  swap: (p) => (p.swap ? `Você tem ${called(p.swap.item)} no inventário, que serve melhor aqui.` : CHAR.isUnique(p.w) && !p.c.name ? `A build pede ${p.w.name} neste espaço.` : `Tem ${p.hits} de ${p.all} do que a build pede. Vale mais procurar outra.`),
  power: (p) => `Imprima antes ${p.w.name.replace("Aspecto: ", "o aspecto ")}.`, temper: (p) => `Tempere antes. Falta: ${names(p.c.rows.filter((r) => !r.mine && r.want.k === "t").map((r) => r.want))}.`,
  lack: () => "Falta 1 afixo da build. Encante antes, se der.", stage: () => "Em uma etapa seguinte a build usa outra coisa neste espaço.",
};
function qualityView() {
  const r = qualityRows(me); if (!r) return h("section", {}, h("p", { className: "dim" }, "Escolha acima uma build com equipamento para eu dizer a ordem."));
  const set = (p) => h("label", { className: "qual small" }, "Qualidade ", h("input", { type: "number", min: 0, max: 40, value: p.it.q || "", placeholder: "0", "aria-label": "Qualidade de " + called(p.it), onchange: (e) => { const n = Math.max(0, Math.min(p.it.qmax || QUALITY.TOP, Math.round(+e.target.value || 0))); if (n) p.it.q = n; else delete p.it.q; changed(); } }), ` de ${p.it.qmax || QUALITY.TOP}`);
  const row = (p, i, text) => h("li", { className: "qrow" + (i === 0 ? " first" : "") }, i >= 0 && h("i", { className: "qn" }, i + 1), h("span", { className: "qpic" }, itemIcon(p.it, p.slot)), h("div", { className: "grow" }, h("b", { className: "r-" + p.it.rarity }, called(p.it)), h("p", { className: "small dim" }, text)), set(p));
  const why = (p) => [SLOTS[p.slot] + ".", p.all ? `Tem ${p.hits} de ${p.all} do que a build pede` + (p.ga ? `, com ${p.ga} ${p.ga === 1 ? "afixo maior" : "afixos maiores"}` : "") + "." : "", /^(weapon|ranged)/.test(p.slot) ? "Na arma, a qualidade também aumenta o dano dela." : "", p.later ? "Continua servindo nas próximas etapas." : ""].filter(Boolean).join(" ");
  const low = !me.level || me.level < 70;
  return h("section", { className: "stack quality" },
    h("p", {}, "A maximização, no Ferreiro, aumenta a qualidade da peça até 25. Com ela sobem o atributo da peça e todos os afixos, então rende mais na peça que fica e que tem mais afixos da build."),
    low && h("p", { className: "warn" }, me.level ? `Você está no nível ${me.level}. Até o 70 as peças mudam o tempo todo: guarde os materiais caros por enquanto.` : "Isto vale do nível 70 em diante. Antes, as peças mudam o tempo todo: guarde os materiais caros."),
    h("div", { className: "panel" }, h("h3", { className: "bar-title" }, "Gaste nesta ordem"), r.go.length ? h("ol", { className: "qlist" }, r.go.map((p, i) => row(p, i, why(p)))) : h("p", { className: "dim pad" }, "Nenhuma peça está pronta para receber os materiais ainda.")),
    r.wait.length > 0 && h("div", { className: "panel" }, h("h3", { className: "bar-title" }, "Não gaste ainda"), h("ul", { className: "qlist" }, r.wait.map((p) => row(p, -1, `${SLOTS[p.slot]}. ${WAIT_TEXT[p.why](p)}`)))),
    r.full.length > 0 && h("div", { className: "panel" }, h("h3", { className: "bar-title" }, "Já no máximo"), h("ul", { className: "qlist" }, r.full.map((p) => row(p, -1, SLOTS[p.slot] + ".")))),
    h("p", { className: "small dim" }, "Quando a descrição da peça mostra a qualidade, eu tento ler sozinho. Se sair errado, acerte o número aqui."));
}

// ---------- glifos ----------
function glyphRows(who, st) {
  const lay = (bd) => { for (const [i, n] of MAP.cells(bd, cat)) if (n.k === "s") return i; return -1; };
  return GLYPH.rank(st.boards.filter((bd) => bd.g).map((bd) => { const sock = lay(bd), mine = who.paragon[bd.id || bd.n] || []; return { name: bd.g, en: bd.gen, bd, sock, pts: bd.nodes, goal: bd.gl || 0, level: who.glyphs?.[bd.g] || 0, open: sock < 0 ? mine.length > 0 : mine.includes(sock) }; }));
}
function setGlyph(who, name, n) { who.glyphs = { ...who.glyphs, [name]: n }; if (!n) delete who.glyphs[name]; }
const glyphSay = (r) => `do nível ${r.level || 1} ao ${r.next}` + (r.gain > 0 ? `. O alcance cresce e pega mais ${r.gain} ${r.gain === 1 ? "ponto" : "pontos"} da sua build` : GLYPH.STEPS.includes(r.next) ? ". O alcance cresce" : "");
function glyphBox(b, st) {
  const { rows, order } = glyphRows(me, st); if (!rows.length) return null;
  const top = order[0], none = !rows.some((r) => r.open);
  const line = (r) => h("li", { className: "glyph" + (r === top ? " first" : "") }, h("i", { className: "gpic", "aria-hidden": "true" }), h("div", { className: "grow" }, h("b", {}, r.name), h("p", { className: "small dim" }, [`${r.bd.n}.`, !r.open ? "Falta comprar a casa do glifo." : !r.next ? "No nível que a build pede." : `Alcance ${GLYPH.reach(r.level)}${GLYPH.STEPS.some((s) => s > r.level) ? `, cresce no nível ${GLYPH.STEPS.find((s) => s > r.level)}` : ""}.`].join(" "))),
    h("label", { className: "qual small" }, "Nível ", h("input", { type: "number", min: 0, max: GLYPH.TOP, value: r.level || "", placeholder: "0", "aria-label": "Nível do glifo " + r.name, onchange: (e) => { setGlyph(me, r.name, Math.max(0, Math.min(GLYPH.TOP, Math.round(+e.target.value || 0)))); changed(); } }), r.goal ? ` de ${r.goal}` : ""));
  return h("div", { className: "panel glyphs" }, h("h3", { className: "bar-title" }, "Glifos", h("span", { className: "small dim" }, "sobem no fim do Fosso")),
    h("p", { className: "pad" }, none ? "Compre as casas dos glifos nos tabuleiros. Depois anote aqui o nível de cada um, e eu digo qual subir." : top ? [h("b", {}, `Suba primeiro ${top.name}`), `, ${glyphSay(top)}.`] : "Todos já estão no nível que a build pede."),
    h("ul", { className: "qlist" }, rows.map(line)));
}
// Print ou tela do jogo com o nome e o nível de um glifo
function glyphNews(who, lines) {
  const out = []; for (const { glyph, level } of GLYPH.read(lines, cat.glyphs)) { const old = who.glyphs?.[glyph.p]; if (old === level) continue; setGlyph(who, glyph.p, level); out.push(`${glyph.p}, nível ${level}`); }
  return out.length ? `Glifo: ${out.join("; ")}.` : "";
}
// Print colado em Excelência: tabuleiros, e também o nível de um glifo que apareça escrito
async function pasteBoards(blob) {
  const who = me; await lookBoards(blob, true); const t = glyphNews(who, await PRINT.texts(blob));
  if (t) { const more = readErr ? "" : readMsg; keep(who); say([more, t].filter(Boolean).join(" ")); }
}
