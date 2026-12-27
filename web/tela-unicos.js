"use strict";
// Tela Únicos por chefe: o que cada chefe pode dar para a classe, e onde estão os que faltam na build.
let uq = (() => { try { const o = JSON.parse(localStorage.unicos || "{}"); return { cls: Number.isInteger(o.cls) ? o.cls : null, slot: String(o.slot || "") }; } catch { return { cls: null, slot: "" }; } })(), uqBoss = "", uqQ = "", uqOpen = "", uqMyth = false, uqTab = "";
const saveUq = () => { localStorage.unicos = JSON.stringify(uq); };
const UQ_SLOT = { helm: "Elmo", chest: "Peitoral", gloves: "Luvas", pants: "Calças", boots: "Botas", weapon: "Arma", offhand: "Escudo, foco ou totem", amulet: "Amuleto", ring: "Anel" };
// Entrada de cada chefe e de onde ela vem, como o jogo descreve. "Superior" é o nome em português de duas chaves diferentes
const UQ_KEY = {
  lair: ["1 Chave de Covil", "Vem de Planos de Guerra, Dádivas Torturadas na Maré Infernal, chefes do mundo, eventos de Legião, Árvore dos Lamentos e Cidade Subterrânea, no Suplício."],
  great: ["1 Chave de Covil Superior", "Vem de Planos de Guerra e dos covis de Varshan, Grigoire, Lorde Zir, Fera no Gelo e Urivar, no Suplício."],
  astaroth: ["1 Sigilo de Recrudescimento", "O sigilo abre uma série de masmorras, e Astaroth espera no fim. Não tem covil no mapa."],
  bartuc: ["1 Bússola das Hordas Infernais e 666 de Éter Ardente", "Junte o Éter dentro das Hordas Infernais para enfrentar Bartuc. Não tem covil no mapa."],
  moo: ["5 Costelinhas", "Vêm do Rei Vaca, na fase secreta das vacas. Ofereça as cinco no Altar of the Heifer. Só o D4Guides lista este chefe."],
};
const BELIAL = { k: "belial", p: "Belial", lair: "Boss_Kehj_Belial", u: [] };
const uqBosses = () => [...LOOT.bosses, BELIAL];
const uqImg = (x) => (x.g ? picture("d4-tools/images/webp/" + x.g, "thumb") : "");
const uqType = (x) => cat.icons.find((o) => o.t === (x.t === "FocusBookOffHand" ? "Focus" : x.t))?.p || "";
const uqNames = (c) => (c === 255 ? "Todas as classes" : listOf(CLASSES.filter((_, i) => c & (1 << i))).replace(" ou ", " e "));
const uqHave = (x) => !!me && [...Object.values(me.gear), ...me.bag].some((it) => it.name === x.p && it.cat !== "charm");
// Únicos pedidos pela etapa da build. Amuleto de talismã fica fora: é outra peça, com o mesmo nome
function uqWants() {
  const c = me && (uq.cls < 0 || me.cls === uq.cls) ? me : null, b = c ? target().b : cur && (uq.cls < 0 || cur.cls === uq.cls) ? cur : null, v = b && (c ? target().v : b.variants[b.active] || b.variants[0]);
  if (!v) return null;
  const list = [];
  for (const [s, g] of Object.entries(v.gear)) {
    const x = !/^charm/.test(s) && byName(cat.uniques, g.name); if (!x || list.some((o) => o.x === x)) continue;
    list.push({ x, have: !!g.own || (!!c && uqHave(x)) });
  }
  return { name: b.name, stage: b.variants.length > 1 ? v.name : "", list, miss: list.filter((o) => !o.have).map((o) => o.x) };
}
function showUniques(what) {
  uqTab = "";
  if (uq.cls === null) uq.cls = me?.cls ?? cur?.cls ?? -1;
  if (what) { uqBoss = uqBosses().find((b) => b.lair === what || b.k === what)?.k || ""; uqQ = ""; uq.slot = ""; }
  goTool("uniq");
}
function uqCard(x, { boss, all, want }) {
  const id = x.i[0], open = uqOpen === id, src = UNIQ.from(x), myth = src.kind === "mythic";
  const go = (b) => h("button", { className: "link", onclick: () => { uqBoss = b.k; uqQ = ""; drawUniques(); $("#main").scrollTop = 0; } }, b.p);
  const where = myth ? "Sai de qualquer chefe da lista, menos Muufisto" : src.kind === "shared" ? "Sem chefe próprio" : !src.kind ? "Nenhum dos dois sites diz de onde vem" : null;
  return h("div", { className: "uqc" + (open ? " open" : "") + (myth ? " myth" : "") + (want ? " want" : "") },
    h("button", { className: "uqb", "aria-expanded": String(open), onclick: () => { uqOpen = open ? "" : id; drawUniques(); } }, uqImg(x),
      h("span", { className: "grow" }, h("b", {}, x.p), h("span", { className: "small dim" }, [uqType(x), all && uqNames(x.c)].filter(Boolean).join(", ")), h("span", { className: "small uqd" }, x.d.replace(/#%#%/g, "#%").replaceAll("#", "…")), open && x.e !== x.p && h("span", { className: "small dim" }, "Em inglês: " + x.e))),
    (all || want || uqHave(x) || (boss && !UNIQ.sure(boss, x))) && h("div", { className: "uqf small" },
      want && h("span", { className: "uqw" }, "Falta na sua build"), uqHave(x) && h("span", { className: "ok" }, "✓ Você tem"),
      all && (where ? h("span", { className: "dim" }, where) : h("span", {}, "Chefe: ", src.bosses.map((b, i) => [i > 0 && ", ", go(b)]))),
      boss && !UNIQ.sure(boss, x) && h("span", { className: "warn" }, "Só um dos dois sites lista este item aqui")));
}
function uqHead(b, mine) {
  const spot = b.lair && allSpots().find((p) => p.id === "lair:" + b.lair), key = UQ_KEY[b.key];
  return h("div", { className: "uqh" }, h("div", { className: "row" }, h("h3", { className: "grow" }, b.p), spot && h("button", { onclick: () => showMap(spot.id) }, "Ver no mapa"), h("button", { onclick: () => prizeDialog(b) }, "Abri o prêmio")),
    me && (() => { const s = DIARY.stats(me.hunt).find((x) => x.b === b.k), k = keyOfBoss(b), n = DIARY.have(me, k); return (s || n > 0) && h("p", { className: "small ok" }, [s && `Seu diário: ${s.n === 1 ? "1 prêmio aberto" : s.n + " prêmios abertos"}, ${s.hit} com algum único.`, n > 0 && `Você tem ${n} ${KEY_NAME[k][n === 1 ? 0 : 1]}.`].filter(Boolean).join(" ")); })(),
    b === BELIAL ? [h("p", {}, "Belial não tem lista própria. Depois de vencer, você escolhe a lista de outro chefe para o prêmio dele. Segundo o OP.GG, a chance de mítico é bem maior que nos outros."), h("p", { className: "small dim" }, "Ele às vezes aparece quando você abre o butim de um chefe de covil, e só dá o tesouro para quem abriu. A chave dele também se chama Chave de Covil Superior em português, mas é outra: em inglês é Superior Lair Key, e a comum é Greater Lair Key.")]
      : [h("p", {}, "Para abrir o prêmio: ", h("b", {}, key[0]), "."), h("p", { className: "small dim" }, key[1] + (spot ? ` O covil fica em ${regionName(spot.r)}, na entrada ${spot.e}.` : "")),
        b.tr && h("p", { className: "small" }, "Troféu: ", h("b", {}, b.tr.p), ". Cinco iguais, no Cubo Horádrico, viram um item da lista deste chefe.", h("span", { className: "dim" }, ` Vem mais de: ${b.tr.o.join(", ")}. Às vezes de: ${b.tr.s.join(", ")}.`)),
        mine > 0 && h("p", { className: "small dim" }, uq.cls < 0 ? `${mine} únicos na lista.` : `${mine} ${mine === 1 ? "único serve" : "únicos servem"} para ${CLASSES[uq.cls]}, de ${b.u.length} na lista.`)]);
}
function drawUniques() {
  if (uq.cls === null) uq.cls = me?.cls ?? cur?.cls ?? -1;
  const tabs = h("div", { className: "tabs", role: "tablist" }, [["", "O que cada chefe dá"], ["diary", "Meu diário"]].map(([k, t]) => h("button", { role: "tab", "aria-selected": String(uqTab === k), onclick: () => { uqTab = k; drawUniques(); } }, t)));
  if (uqTab) { const m = $("#main"), top = m.scrollTop; m.replaceChildren(h("div", { className: "head" }, h("div", { className: "grow" }, h("h2", { className: "gt" }, "Meu diário"), h("p", { className: "dim" }, me ? `Prêmios de chefe e chaves de ${me.name}` : "Prêmios de chefe e chaves"))), tabs, drawDiary()); m.scrollTop = top; return; }
  const m = $("#main"), top = m.scrollTop, typing = document.activeElement?.id === "uqq", cls = uq.cls, fits = (x) => cls < 0 || x.c & (1 << cls), real = cat.uniques.filter((x) => x.c && UNIQ.from(x).kind);
  const wants = uqWants(), miss = wants?.miss || [], q = fold(uqQ.trim()), part = (x) => !uq.slot || UNIQ.slotOf(x) === uq.slot, order = Object.keys(UQ_SLOT);
  const sort = (l) => [...l].sort((a, b) => miss.includes(b) - miss.includes(a) || order.indexOf(UNIQ.slotOf(a)) - order.indexOf(UNIQ.slotOf(b)) || a.p.localeCompare(b.p, "pt-BR"));
  const boss = !q && uqBosses().find((b) => b.k === uqBoss), group = (title, l, o = {}) => l.length > 0 && [h("h4", { className: "uqt" }, title, h("span", { className: "small dim" }, String(l.length))), h("div", { className: "uqg" }, sort(l).map((x) => uqCard(x, { ...o, want: miss.includes(x) })))];
  const list = boss ? real.filter((x) => UNIQ.has(boss.u, x) && fits(x)) : [], seen = list.filter(part), one = (x) => (x.c & (x.c - 1)) === 0, myth = real.filter((x) => UNIQ.from(x).kind === "mythic" && fits(x) && part(x));
  let body;
  if (q) {
    // A busca olha todas as classes e também os itens sem chefe
    const l = cat.uniques.filter((x) => x.c && part(x) && fold(x.p + " " + x.e).includes(q)), more = cat.uniques.filter((x) => x.c && part(x) && !l.includes(x) && q.length > 3 && fold(x.d).includes(q));
    body = l.length + more.length ? [group("Pelo nome", l, { all: true }), group("Pelo efeito", more.slice(0, 24), { all: true })] : h("p", { className: "dim" }, "Nenhum único com esse texto.");
  } else if (boss) {
    body = [uqHead(boss, list.length), ...(cls >= 0 ? [group("Só para " + CLASSES[cls], seen.filter(one), { boss }), group("De mais de uma classe", seen.filter((x) => !one(x)), { boss })]
      : [...CLASSES.map((n, i) => group(n, seen.filter((x) => x.c === 1 << i), { boss })), group("De mais de uma classe", seen.filter((x) => !one(x)), { boss })]),
      boss.u.length > 0 && !seen.length && h("p", { className: "dim" }, uq.slot ? "Este chefe não tem essa peça para a classe escolhida." : "Este chefe não tem único para a classe escolhida."),
      (boss.m || boss === BELIAL) && myth.length > 0 && h("details", { open: uqMyth, ontoggle: (e) => { uqMyth = e.target.open; } }, h("summary", {}, `Míticos (${myth.length}): os mesmos em todos os chefes`), h("div", { className: "uqg" }, sort(myth).map((x) => uqCard(x, { want: miss.includes(x) }))))];
  } else {
    const l = real.filter((x) => fits(x) && part(x)), k = (n) => l.filter((x) => UNIQ.from(x).kind === n);
    body = [...order.map((s) => group(UQ_SLOT[s], k("boss").filter((x) => UNIQ.slotOf(x) === s), { all: true })), group("Míticos", k("mythic"), { all: true }),
      k("shared").length > 0 && h("p", { className: "small dim", style: "margin-top:18px" }, "Nos próximos, os sites discordam. O OP.GG diz que saem de qualquer chefe da lista. O D4Guides diz que nenhum chefe dá de propósito: caem de sorte em qualquer lugar ou saem de receita no Cubo Horádrico."), group("Sem chefe próprio", k("shared"), { all: true })];
  }
  const ranks = UNIQ.rank(miss, real, cls), mythMiss = miss.filter((x) => UNIQ.from(x).kind === "mythic"), loose = miss.filter((x) => UNIQ.from(x).kind !== "mythic" && UNIQ.from(x).kind !== "boss"), pick = (k) => { uqBoss = k; uqQ = ""; drawUniques(); m.scrollTop = 0; };
  const row = (k, name, l) => { const n = l && l.filter(fits).length, w = l ? l.filter((x) => miss.includes(x)).length : 0; return h("button", { "aria-pressed": String(!q && uqBoss === k), onclick: () => pick(k) }, h("span", { className: "grow" }, name), w > 0 && h("span", { className: "uqw small" }, w === 1 ? "1 que falta" : `${w} que faltam`), l && h("span", { className: "small dim" }, String(n))); };
  m.replaceChildren(h("div", { className: "head" }, h("div", { className: "grow" }, h("h2", { className: "gt" }, "Únicos por chefe"), h("p", { className: "dim" }, "O que cada chefe pode dar para a sua classe")), h("button", { onclick: () => showMap("lair") }, "Ver os covis no mapa")), tabs,
    h("div", { className: "ogrid" }, h("section", { className: "stack" },
      h("div", { className: "row" }, field("Classe", h("select", { onchange: (e) => { uq.cls = +e.target.value; saveUq(); drawUniques(); } }, h("option", { value: -1, selected: cls < 0 }, "Todas"), CLASSES.map((n, i) => h("option", { value: i, selected: i === cls }, n)))),
        field("Peça", h("select", { onchange: (e) => { uq.slot = e.target.value; saveUq(); drawUniques(); } }, h("option", { value: "" }, "Todas"), Object.entries(UQ_SLOT).map(([k, n]) => h("option", { value: k, selected: k === uq.slot }, n))))),
      field("Procurar um único", h("input", { id: "uqq", type: "search", value: uqQ, placeholder: "Nome ou efeito", oninput: (e) => { uqQ = e.target.value; drawUniques(); } })),
      wants && wants.list.length > 0 && h("div", { className: "uqm" }, h("b", {}, miss.length ? "Faltam na sua build" : "Sua build não precisa de mais nenhum único"), h("p", { className: "small dim" }, wants.name + (wants.stage ? ", etapa " + wants.stage : "")),
        ranks.map((r) => h("p", {}, h("button", { className: "link", onclick: () => pick(r.b.k) }, r.b.p), ": ", r.hits.map((x) => x.p).join(", "))),
        mythMiss.length > 0 && h("p", {}, "Qualquer chefe da lista: ", mythMiss.map((x) => x.p + " (mítico)").join(", ")), loose.length > 0 && h("p", {}, "Sem chefe próprio: ", loose.map((x) => x.p).join(", "))),
      h("div", { className: "uql", role: "group", "aria-label": "Chefes" }, row("", "Todos os chefes", real), LOOT.bosses.map((b) => row(b.k, b.p, real.filter((x) => UNIQ.has(b.u, x)))), row("belial", "Belial"))),
    h("section", {}, body,
      h("div", { className: "small dim stack", style: "gap:4px;margin-top:22px" }, h("p", {}, "Listas da temporada 16, do OP.GG e do D4Guides, comparadas uma com a outra. Uma temporada nova pede uma versão nova do programa."), h("p", {}, "Nenhum dos dois publica a chance de cada item, por isso não há porcentagem aqui. O número ao lado do chefe é quantos únicos da lista dele servem para a classe."), h("p", {}, "O Corrupted Reaper, perto de Zarbinzet, ficou de fora: a lista dele ainda não foi confirmada.")))));
  m.scrollTop = top;
  if (typing) { const i = $("#uqq"); i.focus(); i.setSelectionRange(uqQ.length, uqQ.length); }
}
