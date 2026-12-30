"use strict";
// Tela Comparar builds: duas builds ou etapas lado a lado.
const cmp = { a: "", b: "", extra: null, all: false };
const cmpBuilds = () => [...builds, ...(cmp.extra && !builds.includes(cmp.extra) ? [cmp.extra] : [])];
function cmpGet(id) { const [b, v] = String(id).split("|"), x = cmpBuilds().find((q) => q.id === b); return x && { b: x, v: x.variants.find((q) => q.id === v) || x.variants[x.active] || x.variants[0] }; }
const cmpId = (b, v) => b.id + "|" + v.id;
// from: a build aberta, que vai do lado direito. Do esquerdo fica a que o personagem segue
function showCompare(from) {
  if (from && from === preview) cmp.extra = from;
  const own = me && target(me), first = own?.b || builds.find((x) => x !== from && (!from || x.cls === from.cls)) || builds[0], b = from || builds.find((x) => x !== first && x.cls === first?.cls);
  if (from || !cmpGet(cmp.a) || !cmpGet(cmp.b)) {
    const l = first && (first !== b || first.variants.length < 2 ? first : null);
    // A build aberta é a que a pessoa segue: compara a etapa de agora com a próxima
    if (b && !l) { const v = first === own?.b ? own.v : first.variants[0], i = first.variants.indexOf(v); cmp.a = cmpId(first, v); cmp.b = cmpId(first, first.variants[i + 1] || first.variants[i - 1]); }
    else if (first) { cmp.a = cmpId(first, first === own?.b ? own.v : first.variants[first.active] || first.variants[0]); const o = b || first; cmp.b = cmpId(o, (o === first && o.variants.find((x) => cmpId(o, x) !== cmp.a)) || o.variants[o.active] || o.variants[0]); }
  }
  goTool("cmp");
}
function drawCompare() {
  const m = $("#main"), top = m.scrollTop, head = h("div", { className: "head" }, h("div", { className: "grow" }, h("h2", { className: "gt" }, "Comparar builds"), h("p", { className: "dim" }, "O que muda de uma para a outra e quanto do que você tem já serve")));
  const A = cmpGet(cmp.a), B = cmpGet(cmp.b);
  if (!A || !B) return m.replaceChildren(head, h("div", { className: "stack sec" }, h("p", {}, builds.length ? "Escolha a segunda build." : "Você ainda não tem builds salvas."), !builds.length && h("div", { className: "row" }, h("button", { className: "primary", onclick: () => showGuides() }, "Ver guias do Maxroll"))), ...(builds.length ? [cmpPick("a", A), cmpPick("b", B)] : []));
  const fits = me && (me.cls === A.b.cls || me.cls === B.b.cls), items = fits ? [...Object.values(me.gear), ...me.bag] : null, d = COMPARE.diff(A.v, B.v, items), names = A.b === B.b ? [A.v.name, B.v.name] : [A.b.name, B.b.name];
  const card = (k, X, i) => {
    const f = d.fit?.[i], mineToo = me?.cls === X.b.cls, on = me?.build === X.b.id && target(me).v === X.v, un = X.b === cmp.extra && !builds.includes(X.b);
    return h("article", { className: "panel cmpc" }, cmpPick(k, X), h("p", { className: "small dim" }, [X.b.variants.length > 1 && "Etapa " + X.v.name, CLASSES[X.b.cls], X.b.season && "temporada " + X.b.season, X.b.source].filter(Boolean).join(", ")),
      f && mineToo && items.length > 0 ? [h("p", {}, h("b", { className: "big" }, f.ready.length), ` de ${f.all} peças já servem`), h("div", { className: "bar" }, h("i", { style: `width:${f.pct}%` })), h("p", { className: "small dim" }, `Seus itens cobrem ${f.pct}% do que ela pede.`),
        f.hunt.length > 0 && h("p", { className: "small" }, `${f.hunt.length === 1 ? "Único que falta" : "Únicos que faltam"}: `, f.hunt.map((g, n) => [n ? ", " : "", h("span", { className: "r-" + g.rarity }, g.name)]))]
        : me && !mineToo ? h("p", { className: "small dim" }, `É de ${CLASSES[X.b.cls]}, e ${me.name} é ${CLASSES[me.cls]}.`) : h("p", { className: "small dim" }, me ? "Ainda não li os itens do seu personagem." : "Com um personagem criado, aparece quantas das suas peças servem."),
      h("div", { className: "row" }, un ? h("button", { className: "primary", onclick: () => { cmp.extra = null; cmp[k] = cmpId(X.b, X.v); add(X.b); toast("Build salva"); goTool("cmp"); } }, "Salvar nas minhas builds")
        : on ? h("span", { className: "small dim" }, "É a que você segue") : mineToo && h("button", { onclick: () => { me.build = X.b.id; me.variant = X.v.id; save(me); toast(`${me.name} agora segue ${X.b.name}, etapa ${X.v.name}`); draw(); } }, "Seguir esta"), h("button", { className: "quiet", onclick: () => { if (un) preview = X.b; else X.b.active = X.b.variants.indexOf(X.v); open(X.b); } }, "Abrir")));
  };
  const MARK = { only: "Só em uma", other: "Outra peça", affix: "Muda em parte", same: "Igual" };
  const row = (title, kind, a, b) => (cmp.all || kind !== "same") && h("div", { className: "cmpr k-" + kind }, h("div", { className: "cmpt" }, h("b", {}, title), h("span", { className: "small dim" }, MARK[kind])), h("div", {}, a || h("span", { className: "dim" }, "Nada")), h("div", {}, b || h("span", { className: "dim" }, "Nada")));
  const own = (g) => items && [...items].some((it) => (g.rarity === "unique" || g.rarity === "mythic") && CHAR.fold(it.name) === CHAR.fold(g.name));
  const piece = (g, news) => g && h("div", {}, h("span", { className: "r-" + g.rarity }, g.name || g.type), own(g) && h("span", { className: "small ok" }, " você tem"), h("ul", {}, g.affixes.map((x) => h("li", { className: news.includes(x) ? "new" : "" }, x.t, x.k === "t" && h("span", { className: "dim" }, " (têmpera)")))), g.sockets?.length > 0 && h("p", { className: "small dim" }, "Engaste: " + g.sockets.join(", ")));
  const skill = (s, o) => s && h("div", {}, s.n, h("span", { className: !o || o.r !== s.r ? "new" : "dim" }, s.r ? ` ${s.r}` : ""), s.mods.length > 0 && h("ul", {}, s.mods.map((x) => h("li", { className: o && !o.mods.some((q) => CHAR.fold(q) === CHAR.fold(x)) ? "new" : "" }, x))));
  const board = (x, o) => x && h("div", {}, h("div", {}, x.g ? ["Glifo ", h("span", { className: o && CHAR.fold(o.g) !== CHAR.fold(x.g) ? "new" : "" }, x.g)] : "Sem glifo"), h("div", { className: "small " + (o && o.nodes.length !== x.nodes.length ? "new" : "dim") }, x.nodes.length + " pontos"));
  const part = (t, n, rows, none) => { const l = rows.filter(Boolean); return h("section", { className: "cmpp" }, h("h3", { className: "sec" }, t, h("span", { className: "small dim" }, n ? ` ${n} ${n === 1 ? "diferença" : "diferenças"}` : " igual nas duas")), l.length > 0 && h("div", { className: "cmpr cmph", "aria-hidden": "true" }, h("span", {}), h("b", {}, names[0]), h("b", {}, names[1])), l, !l.length && n > 0 && h("p", { className: "dim" }, none)); };
  const extra = (v) => v.extra.filter((x) => x.v && !/^(Mercenário|Reforço)$/.test(x.k)), merc = (v) => v.extra.filter((x) => /^(Mercenário|Reforço)$/.test(x.k)), keys = [...new Set([...extra(A.v), ...merc(A.v), ...extra(B.v), ...merc(B.v)].map((x) => x.k))], val = (v, k) => v.extra.filter((x) => x.k === k).map((x) => x.v).join(", ");
  const others = keys.map((k) => ({ k, a: val(A.v, k), b: val(B.v, k) })), moved = others.filter((x) => CHAR.fold(x.a) !== CHAR.fold(x.b)).length;
  m.replaceChildren(...[head, h("div", { className: "cmpa" }, card("a", A, 0), card("b", B, 1)),
    A.b.cls !== B.b.cls && h("p", { className: "note warn" }, "São de classes diferentes, então quase tudo muda."),
    h("div", { className: "tools" }, h("label", {}, h("input", { type: "checkbox", checked: !cmp.all, onchange: (e) => { cmp.all = !e.target.checked; draw(); } }), "Só o que muda"), h("button", { onclick: () => { [cmp.a, cmp.b] = [cmp.b, cmp.a]; draw(); } }, "Trocar os lados")),
    part("Itens", d.moved.gear, d.gear.map((x) => row(SLOTS[x.slot], x.kind, piece(x.a, x.kind === "affix" ? x.na : []), piece(x.b, x.kind === "affix" ? x.nb : [])))),
    part("Habilidades", d.moved.skills, d.skills.map((x) => row((x.a || x.b).n, x.kind, skill(x.a, x.b), skill(x.b, x.a)))),
    part("Excelência", d.moved.boards, d.boards.map((x) => row((x.a || x.b).n, x.kind, board(x.a, x.b), board(x.b, x.a)))), (d.points[0] > 0 || d.points[1] > 0) && h("p", { className: "small dim" }, `Pontos de excelência: ${d.points[0]} e ${d.points[1]}.`),
    others.length > 0 && part("Mercenários e classe", moved, others.map((x) => row(x.k, CHAR.fold(x.a) === CHAR.fold(x.b) ? "same" : x.a && x.b ? "affix" : "only", x.a, x.b))),
    h("p", { className: "small dim", style: "margin-top:16px" }, "Uma peça serve quando é o único pedido ou tem pelo menos metade dos afixos pedidos. O programa compara o que cada build pede; qual causa mais dano, só o guia e o jogo dizem.")].filter(Boolean));
  m.scrollTop = top;
}
function cmpPick(k, now) {
  return h("select", { className: "cmps", "aria-label": k === "a" ? "Primeira build" : "Segunda build", onchange: (e) => { cmp[k] = e.target.value; draw(); } }, !now && h("option", { value: "" }, "Escolha"),
    cmpBuilds().sort((x, y) => (y.cls === me?.cls) - (x.cls === me?.cls) || x.name.localeCompare(y.name, "pt")).map((b) => h("optgroup", { label: b.name + (builds.includes(b) ? "" : " (não salva)") }, b.variants.map((v) => h("option", { value: cmpId(b, v), selected: now?.v === v }, b.variants.length > 1 || now?.v !== v ? `${b.name}: ${v.name}` : b.name)))));
}
