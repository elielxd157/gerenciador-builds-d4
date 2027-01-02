"use strict";
// Tela "Meu personagem": o que você tem no jogo, comparado com uma build salva.
// Usa as funções de app.js, que carrega depois deste arquivo.
let me = null, ctab = "help", ix = null, busy = 0, listening = null, readMsg = "", readErr = false;
const index = () => (ix ||= CHAR.prepare(cat));

function newChar(name, cls) {
  const c = { id: uid(), name, cls, build: "", variant: "", gear: {}, bag: [], inbox: [], paragon: {}, updated: Date.now() };
  chars.push(c); me = c; localStorage.char = c.id; save(c);
}
function showChar() {
  guidesOn = eventsOn = false; tool = ""; charOn = true; preview = null;
  me ||= chars.find((c) => c.id === localStorage.char) || chars[0] || null;
  draw(); $("#main").scrollTop = 0;
}
const target = (who = me) => {
  const b = builds.find((x) => x.id === who.build) || null;
  return { b, v: b && (b.variants.find((x) => x.id === who.variant) || b.variants[b.active] || b.variants[0]) };
};
const changed = () => { save(me); draw(); };

function charDialog(c) {
  const n = h("input", { value: c ? c.name : "", required: true, maxLength: 60, placeholder: "Nome do personagem" });
  const k = h("select", {}, CLASSES.map((x, i) => h("option", { value: i, selected: i === (c ? c.cls : cur ? cur.cls : 0) }, x)));
  form(c ? "Editar personagem" : "Novo personagem", () => {
    if (c) { c.name = n.value.trim() || c.name; c.cls = +k.value; save(c); } else {
      newChar(n.value.trim() || "Meu personagem", +k.value); delete localStorage.inicio; // quem cria por aqui segue pela lista normal, sem os primeiros passos
      const b = cur && cur.cls === me.cls ? cur : builds.find((x) => x.cls === me.cls);
      if (b) me.build = b.id;
    }
    draw();
  }, [field("Nome", n), field("Classe", k)]);
}

function drawChar() {
  const m = $("#main");
  if (!me) return m.replaceChildren(h("div", { className: "empty-state" }, h("h2", {}, "Meu personagem"),
    h("p", { className: "dim" }, "Guarde aqui os itens que você tem no jogo, lidos de prints ou pelo leitor de tela, e veja o que falta para a sua build."),
    h("div", {}, h("button", { className: "primary", onclick: () => charDialog(null) }, "Criar personagem"), " ", h("button", { onclick: backupDialog }, "Restaurar um backup"))));
  const { b, v } = target();
  // Fixa a etapa do personagem: abrir outra etapa na tela da build não muda a comparação
  if (v && me.variant !== v.id) { me.variant = v.id; save(me); }
  const tabs = [["help", "Assistente"], ["city", "Cidade"], ["chat", "Conversar"], ["gear", "Equipado"], ["bag", "Inventário", me.bag.length || undefined], ["skills", "Habilidades"], ["mech", mechOf(me.cls)?.p || "Classe"], ["paragon", "Excelência"], ["merc", "Mercenários"], ["codex", "Códice"], ["trade", "Comércio"], ["log", "Histórico"]];
  const file = h("input", { type: "file", accept: "image/*", multiple: true, hidden: true, onchange: (e) => { takePrints([...e.target.files]); e.target.value = ""; } }), items = me.inbox.length + me.bag.length + Object.keys(me.gear).length;
  m.replaceChildren(
    h("div", { className: "head chead" }, classIcon(me.cls), h("div", { className: "who" },
      chars.length > 1 ? h("select", { className: "gt", "aria-label": "Personagem", onchange: (e) => { me = chars.find((c) => c.id === e.target.value); localStorage.char = me.id; draw(); } }, chars.map((c) => h("option", { value: c.id, selected: c === me }, c.name))) : h("h2", { className: "gt" }, me.name),
      h("p", { className: "small dim" }, CLASSES[me.cls] + (me.level ? `, nível ${me.level}` : ""))),
      h("div", { className: "row follow" }, h("label", {}, h("span", { className: "small dim" }, "Build que sigo"), h("select", { "aria-label": "Comparar com", onchange: (e) => { me.build = e.target.value; me.variant = ""; changed(); } },
        h("option", { value: "" }, "Nenhuma build"), builds.filter((x) => x.cls === me.cls || x === b).map((x) => h("option", { value: x.id, selected: x === b }, x.name)))),
        b && b.variants.length > 1 && h("label", {}, h("span", { className: "small dim" }, "Etapa"), h("select", { "aria-label": "Variante", onchange: (e) => { me.variant = e.target.value; changed(); } }, b.variants.map((x) => h("option", { value: x.id, selected: x === v }, x.name)))),
        b && h("button", { className: "quiet ibtn", title: "Abrir a build", "aria-label": "Abrir a build", onclick: () => open(b) }, icon("go", 20))),
      h("div", { className: "row acts" }, h("button", { title: "Recorte a descrição no jogo com Win+Shift+S e clique aqui, ou aperte Ctrl+V", onclick: () => clip(takePrints) }, icon("paste", 18), "Colar print"), h("button", { className: "ibtn", title: "Abrir prints", "aria-label": "Abrir prints", onclick: () => file.click() }, icon("picture", 20)), file,
        moreMenu("Mais opções do personagem", h("button", { onclick: () => charDialog(me) }, "Editar personagem"), h("button", { onclick: () => charDialog(null) }, "Novo personagem"), h("button", { onclick: noticeDialog }, "Avisos por cima do jogo"), h("button", { onclick: backupDialog }, "Backup"),
          listening ? h("button", { onclick: () => { stopListening(); say(""); draw(); } }, "Parar de ouvir") : h("button", { onclick: startListening }, "Ouvir o jogo pelo NVDA"), h("button", { onclick: nvdaHelp }, "Como preparar o NVDA"),
          h("button", { className: "danger", onclick: () => confirmDialog(`Excluir "${me.name}"?`, "Os itens guardados deste personagem somem do computador. As builds continuam.", "Excluir personagem", removeChar) }, "Excluir personagem")))),
    h("div", { className: "stick" }, tabBar(tabs, ctab, (k) => { ctab = k; draw(); }), readLine()),
    // Só explica até a pessoa ler o primeiro item
    !items && !["trade", "chat", "merc", "codex", "log"].includes(ctab) ? startBox() : "", ["paragon", "trade", "chat", "log", "merc", "codex", "city"].includes(ctab) || !me.inbox.length || (cleaning && ctab === "bag") ? "" : inboxView(v),
    { help: assistant, city: cityView, chat: chatView, gear: myGear, bag: myBag, skills: mySkills, mech: (b, v) => mechView(b, v, me), paragon: myParagon, merc: (b, v) => mercView(b, v, me), codex: codexView, trade: tradeView, log: logView }[ctab](b, v));
}
async function removeChar() {
  const c = me;
  clearTimeout(timers.get(c.id)?.t); timers.delete(c.id);
  try { await call("/api/chars/" + c.id, { method: "DELETE" }); } catch (e) { return toast(e.message); }
  chars = chars.filter((x) => x !== c); me = chars[0] || null; if (!me) { stopListening(); stopWatching(); } draw();
}

// ---------- leitura ----------
const sig = (x) => [x.orig, x.power, ...x.affixes.map((a) => a.t)].join("|");
const addRead = (lines, offer, tab) => addItem(CHAR.settle(CHAR.parseItem(lines, index()), tab), offer);
function addItem(it, offer) {
  if (!CHAR.readable(it)) return "none";
  if (offer) { offers.unshift(it); return "new"; } // anúncio de outra pessoa: não é item seu
  const had = [...me.inbox, ...me.bag, ...Object.values(me.gear)].find((x) => sig(x) === sig(it) || ((CHAR.twin(it) || it.plus) && CHAR.covers(x, it)));
  if (had) { const learned = !had.iconed && CHAR.learn(had, it); if ([CHAR.plug(had, it, index()), learned, CHAR.refine(had, it), CHAR.rolls(had, it, true)].some(Boolean)) { snaps.set(me.id, CHAR.snap(me)); save(me); } return "same"; }
  me.inbox.push(it); save(me); return "new";
}
// Tenta cada descrição do print, em até três tamanhos, até uma dar um item. "bad": viu um item, mas a leitura saiu torta
async function readItem(f, offer) {
  let bad = false;
  for (const p of await PRINT.find(f)) {
    if (offer) { for (const k of [1, 0.82]) { const r = addRead(await p.read(k), offer, p.tab); if (r !== "none") return r; } continue; }
    const first = CHAR.settle(CHAR.parseItem(await p.read(1), index()), p.tab);
    // Peça já anotada e bem lida não precisa da segunda leitura
    const known = CHAR.readable(first) && CHAR.trust(first, index()) > 1 && [...Object.values(me.gear), ...me.bag, ...me.inbox].some((x) => CHAR.covers(x, first)), s = known ? { it: first, sure: false } : await sureItem(p, first), t = CHAR.trust(s.it, index());
    if (!CHAR.readable(s.it)) continue;
    if (!t || (t < 2 && !s.sure)) { if (blurOf(me, s.it)) return "same"; bad = true; continue; }
    if (p.eq || p.at) { const l = await placeItem(me, p, s.it, "", s.sure); if (l) return { t: l }; } // dá para ver onde a peça está: vai direto para o lugar
    return addItem(s.it);
  }
  return bad ? "bad" : "none";
}
function say(t, err) { readMsg = t; readErr = !!err; const e = $("#readmsg"); if (e) { e.textContent = t; e.className = "small " + (err ? "err" : "dim"); } drawWatch(); }
let queue = Promise.resolve();
function readPrints(files) {
  const list = [...files].filter((f) => f.type.startsWith("image/"));
  if (!list.length) return say("Isso não é uma imagem.", true);
  busy += list.length;
  const offer = ctab === "trade";
  let left = list.length; let bagNote = ""; const notes = [], n = { new: 0, same: 0, none: 0, bad: 0 };
  say(`Lendo ${list.length === 1 ? "o print" : list.length + " prints"}…`);
  for (const f of list) queue = queue.then(async () => {
    try {
      const got = me ? await readItem(f, offer) : "none", s = got === "none" && me && !offer ? await skillPrint(me, f) : "", rg = me && !me.cls && !offer ? ENCH.search(await PRINT.pixels(f)) : null, lv = me && !offer ? await levelOf(f, false, rg && { x: rg.x + ENCH.LEVEL_AT.x * rg.k, y: rg.y + ENCH.LEVEL_AT.y * rg.k, k: rg.k }) : null, l = [lv ? setLevel(me, lv) : "", rg ? setEnchants(me, await enchantsOf(f, false, rg)) : ""].filter(Boolean).join(" ");
      const sack = got === "none" && !s && me && !offer && (await lookBag(f, true)); if (sack) { bagNote = readMsg; }
      if (s || got.t) notes.push(s || got.t); else if (sack) notes.push(bagNote); else if (!l || got !== "none") n[got]++;
      if (l) notes.push(l);
    } catch (e) { console.error(e); n.none++; }
    busy--; left--;
    if (left) return say(`Lendo prints, faltam ${left}…`);
    say([...notes, n.new && (n.new === 1 ? "1 item lido." : n.new + " itens lidos."), n.same && (n.same === 1 ? "1 item já estava aqui." : n.same + " itens já estavam aqui."),
      n.bad && (n.bad === 1 ? "Um item saiu torto na leitura e não foi guardado." : `${n.bad} itens saíram tortos na leitura e não foram guardados.`) + " Tire outro print com a descrição inteira, sem nada na frente dela.",
      n.none && (n.none === 1 ? "Não achei a descrição de um item ou habilidade em 1 print." : `Não achei a descrição de um item ou habilidade em ${n.none} prints.`) + " Só a tela do personagem não basta: pare o mouse em cima do item ou da habilidade e tire o print com a descrição aberta e inteira."].filter(Boolean).join(" "), n.none + n.bad > 0);
    if (charOn) draw();
  });
}
async function clip(use) {
  use = typeof use === "function" ? use : readPrints;
  try {
    for (const it of await navigator.clipboard.read()) { const t = it.types.find((x) => x.startsWith("image/")); if (t) return use([await it.getType(t)]); }
    say("Não há imagem copiada. No jogo, aperte Win+Shift+S e recorte a descrição do item ou da habilidade.", true);
  } catch { say("Clique nesta tela e aperte Ctrl+V para colar o print.", true); }
}
// Cada aba entende o seu tipo de print
function takePrints(f) {
  if (ctab === "codex") cxRead(f);
  else if (ctab === "gear" && gearTab === "def") readSheet(f, readPrints);
  else if (ctab === "paragon") { say("Lendo o print…"); queue = queue.then(() => pasteBoards(f[0])).catch((x) => { console.error(x); say("Não consegui ler esta imagem.", true); }); }
  else readPrints(f);
}
addEventListener("paste", (e) => {
  if (!charOn || !me || $("#dlg").open) return;
  const f = [...(e.clipboardData?.files || [])]; if (f.length) { e.preventDefault(); takePrints(f); }
});

function stopListening() { if (listening) { clearTimeout(listening.t); listening = null; } }
async function startListening() {
  const st = listening = { t: 0, pos: -1, col: CHAR.collector(), quiet: 0, n: 0 };
  const take = (items) => { let hit = false; for (const l of items) if (me && addRead(l) === "new") { st.n++; hit = true; } if (hit) { say(`Ouvindo. ${st.n} ${st.n === 1 ? "item lido" : "itens lidos"}.`); if (charOn && !$("#dlg").open) draw(); } };
  const tick = async () => {
    if (listening !== st) return;
    try {
      const r = await (await call("/api/nvda?pos=" + st.pos + (st.pos < 0 ? "" : "&wait=700"))).json();
      if (listening !== st) return;
      if (!r.found) { stopListening(); say("Não achei o registro do NVDA. Ele precisa estar aberto. Veja o passo a passo em Como preparar.", true); if (charOn) draw(); return; }
      st.pos = r.pos;
      const ls = r.lines.flatMap(CHAR.speechText);
      take(st.col.push(ls));
      // O jogo terminou de falar: fecha o item mesmo sem a linha final de botões
      if (ls.length) st.quiet = 0; else if (++st.quiet === 3) take(st.col.flush());
    } catch (e) { if (listening !== st) return; stopListening(); say(e.message, true); if (charOn) draw(); return; }
    tick();
  };
  say("Ouvindo. No jogo, passe o mouse devagar pelos itens."); draw(); tick();
}
function nvdaHelp() {
  const step = (t) => h("li", {}, t);
  dialog(h("div", { className: "stack" }, h("h2", {}, "Preparar o leitor de tela"),
    h("p", { className: "dim" }, "O Diablo 4 lê os itens em voz alta para leitores de tela como o NVDA, que é gratuito. O NVDA anota o que fala em um arquivo, e este programa lê esse arquivo. Nada é instalado na pasta do jogo."),
    h("ol", {}, step("Instale o NVDA pelo site nvaccess.org e abra."),
      step("No NVDA, abra Preferências, Configurações, Geral. Em nível de registro, escolha entrada/saída."),
      step("Se não quiser ouvir a voz, vá em Fala e troque o sintetizador para sem fala. Não use o modo de fala desligado, porque ele também para o registro."),
      step("No Diablo 4, abra Opções, Acessibilidade. Ligue o leitor de tela e o leitor de tela de terceiros."),
      step("Em Opções, Jogabilidade, ligue as informações avançadas nas descrições. Assim o programa reconhece os afixos maiores."),
      step("Volte aqui, clique em Ouvir o jogo e passe o mouse pelos itens.")),
    h("p", {}, h("b", {}, "Cuidado: "), "nesse nível o NVDA também anota no arquivo as teclas que você digita, inclusive senhas. O arquivo fica só no seu computador e este programa usa apenas as falas. Quando terminar, volte o nível de registro para informação e feche o NVDA."),
    h("p", { className: "small dim" }, "Os nomes dos menus podem variar um pouco conforme a versão."),
    h("div", { className: "end" }, cancel("Fechar"))));
}
const readLine = () => h("p", { id: "readmsg", role: "status", className: "small " + (readErr ? "err" : "dim") }, readMsg);
function startBox() {
  const li = (a, t) => h("li", {}, h("b", {}, a), " " + t);
  return h("div", { className: "panel start" }, h("h3", { className: "bar-title" }, "Como eu leio o seu personagem"), h("ul", {},
    li("Acompanhar o jogo,", "no menu ao lado: leio da tela cada item e habilidade em que você parar o mouse, e a excelência quando você abrir os tabuleiros."),
    li("Print:", "pare o mouse no item, aperte Win+Shift+S, recorte a descrição e aperte Ctrl+V aqui. Também dá para arrastar o arquivo para esta tela.")));
}
// Print arrastado para a tela do personagem
for (const e of ["dragover", "dragleave", "drop"]) addEventListener(e, (x) => {
  if (!charOn || !me || $("#dlg").open || ![...(x.dataTransfer?.types || [])].includes("Files")) return;
  x.preventDefault(); $("#main").classList.toggle("over", e === "dragover");
  if (e === "drop") takePrints([...x.dataTransfer.files]);
});

// ---------- itens ----------
function equip(it, slot) {
  const old = me.gear[slot];
  if (old) me.bag.push(old);
  me.gear[slot] = it;
}
function verdict(it, v) {
  if (!v) return null;
  const gear = CHAR.align(me.gear, v.gear), s = CHAR.suggestions(it, gear, v.gear)[0];
  if (!s) return null;
  const txt = (c) => `${c.hits} de ${c.all} afixos` + (c.special ? (c.name ? " e o poder certo" : ", sem o poder da build") : "");
  if (!gear[s.slot]) return h("p", { className: "small dim" }, `Comparado com o que a build pede em ${SLOTS[s.slot]}: ${txt(s.then)}.`);
  if (s.by.ups.length || s.by.downs.length || s.by.way === "other") return h("p", { className: "small " + (s.by.way === "up" ? "better" : s.by.way === "down" ? "dim" : "warn") }, s.by.off ? `Tem mais da build que o equipado em ${SLOTS[s.slot]}, mas trocar desliga o bônus de ${s.by.off.need} do conjunto ${s.by.off.s.p}.` : s.by.way === "other" && s.then.score < s.now.score ? `Fica perto do equipado em ${SLOTS[s.slot]}: ${txt(s.then)}, e o atual tem ${txt(s.now)}. Mas traz outros afixos que o guia aceita. Compare os dois.` : s.by.way === "other" ? `Empata com o equipado em ${SLOTS[s.slot]}: ${txt(s.then)}. ${s.by.dark ? "Falta ler o número do poder de uma das duas. Compare no jogo." : "Os afixos não são os mesmos, compare os dois."}` : [`Mesmos afixos da build que o equipado em ${SLOTS[s.slot]}.`, s.by.ups.length && `Sobe: ${CHAR.rollList(s.by.ups)}.`, s.by.downs.length && `Desce: ${CHAR.rollList(s.by.downs)}.`, s.by.weak && `A peça é mais fraca: poder ${s.by.weak[0]}, e a sua tem ${s.by.weak[1]}.`].filter(Boolean).join(" "));
  const up = s.then.score > s.now.score;
  return h("p", { className: "small " + (up ? "better" : "dim") }, up ? `Mais perto da build que o equipado em ${SLOTS[s.slot]}: ${txt(s.then)}. O atual tem ${txt(s.now)}.` : `Não supera o equipado em ${SLOTS[s.slot]}: ${txt(s.then)}.`);
}
// Cabeçalho da descrição como no jogo: nome, tipo e poder à esquerda, desenho da peça à direita
const title = (it, slot, key) => h("header", {}, h("div", { className: "grow" }, h("h3", { className: "r-" + it.rarity }, called(it), nameStars(it)), h("div", {}, (it.type || slot) + (CHAR.twin(it) && it.cat === "charm" ? ", peça do Talismã" : "")), it.power > 0 && h("div", {}, "Poder do item: " + it.power),
  it.orig && called(it) !== it.name && h("div", { className: "small r-" + it.rarity }, it.name), it.orig && CHAR.fold(called(it)) !== CHAR.fold(it.orig) && h("div", { className: "small dim" }, it.orig)), sockIcon(itemIcon(it, key), sockRows(it, null)));
// Quanto o afixo está perto do máximo: "20 de 22"
const rollTag = (a, it) => {
  const r = CHAR.rollAt(a, it?.q), n = r && Math.round(r.n * 10) / 10, cap = a.cap && h("span", { className: "roll top", title: "Este afixo ganhou o bônus final da maximização: mais 50%" }, " bônus final");
  return [r && h("span", { className: "roll" + (r.top ? " top" : ""), title: `O jogo sorteia este número de ${nf(r.lo)} a ${nf(r.hi)}.${it?.q ? ` O seu saiu ${nf(n)}, e o resto vem da qualidade ${it.q}.` : ""}` }, r.top ? " no máximo" : ` ${it?.q ? "sorteou " : ""}${nf(n)} de ${nf(r.hi)}`), cap];
};
const nf = (n) => Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const tempTag = (a) => a.k === "t" && h("span", { className: "tmp" }, a.ga ? " têmpera maior" : " têmpera");
// Armadura ou resistência que a peça já traz: não é afixo e não conta para a build
const baseLine = (it) => [it.q > 0 && h("p", { className: "base qual1" }, `Qualidade ${it.q} (`, gmark(["cap", "Qualidade"], 16), `+${it.q})`), it.base && h("p", { className: "base" }, it.base)];
// Efeito horádrico ou bônus de um conjunto do Talismã que a peça traz: fica à parte, porque não é afixo
const plusLines = (it) => (it.plus || []).map((t) => h("li", { className: "plus" }, gmark(["power", plusName(it, t)]), h("span", {}, horaText(t), h("small", {}, `${plusName(it, t)}: não ocupa lugar de afixo`, lineState(it, t)))));
const affixList = (it) => [baseLine(it), it.affixes.length > 0 && h("ul", { className: "afs" }, it.affixes.map((a) => h("li", {}, gmark(markKind(a)), h("span", {}, affixText(a, it)), h("span", { className: "tags" }, rollTag(a, it), tempTag(a)))), plusLines(it))];
// O que a peça em uso tem de verdade, na ordem do jogo, e o que disso serve para a build
// O que o aspecto faz. Dois aspectos podem ter o mesmo nome em português: o texto ou o nome em inglês desempata
function aspectOf(g) {
  const l = cat.aspects.filter((x) => "Aspecto: " + x.p === g.name);
  return l.find((x) => x.d === g.desc || (g.en && x.e === g.en)) || l[0] || null;
}
function powerText(g, slot) {
  const x = aspectOf(g), l = POWER.parts(x ? x.d : g.desc, x?.n, g.pw, !POWER.more(slot, g.type), g.pv), more = l.some((p) => p.v && !p.x && !p.own) && POWER.more(slot, g.type);
  const num = (p) => [h("span", { className: p.v ? "pn-v" : "", ...(p.x && { title: "Este número muda de item para item ou depende do seu personagem" }) }, p.n), p.r && h("span", { className: "roll" }, ` (${p.r})`)];
  return l.length > 0 && [l.map((p) => (p.n ? num(p) : p)), more && h("small", {}, more + ", estes números costumam ser maiores.")];
}
function ownLines(it, c, w) {
  const n = it.affixes.length, count = (k) => it.affixes.filter((a) => (a.k === "t") === k).length, e = count(false), t = count(true);
  const head = h("li", { className: "sect" }, h("b", {}, "Sua peça tem"), n > 0 && h("span", { className: "small dim" }, " " + [e && `${e} ${e === 1 ? "afixo" : "afixos"}`, t && `${t} ${t === 1 ? "têmpera" : "têmperas"}`].filter(Boolean).join(" e ")));
  const does = powerText(it, it.cat), power = does && h("li", { className: "power" + (c?.name ? " good" : "") }, gmark([/^(unique|mythic)$/.test(it.rarity) ? "unique" : "power", "Poder da peça"]), h("span", {}, does, c?.special && h("small", {}, c.name ? "✓ É o que a build pede" : "Fora da build")));
  if (!n) return h("ul", { className: "mine" }, head, h("li", { className: "note" }, "Nenhum afixo lido. Se ela tiver algum, pare o mouse nela dentro do jogo para eu ler de novo."), power);
  return h("ul", { className: "mine" }, head, it.affixes.map((a) => {
    const r = c && c.rows.find((x) => x.mine === a);
    // A build quer o mesmo texto do outro jeito: na têmpera em vez de afixo, ou o contrário
    const other = c && !r && w.affixes.some((x) => (x.k === "t") !== (a.k === "t") && x.k !== "i" && CHAR.same(x, a));
    const note = !c ? "" : r ? (r.want.ga && !a.ga ? "Serve para a build, mas ela pede maior" : "Serve para a build") : other ? (a.k === "t" ? "A build pede este como afixo, não como têmpera" : "A build pede este na têmpera, feita no Ferreiro") : c.also.includes(a) ? "O guia também aceita, mas não é um dos 4 principais" : "Fora da build";
    return h("li", { className: r ? "good" : "" }, gmark(markKind(a)), h("span", {}, affixText(a, it), rollTag(a, it), tempTag(a), note && h("small", {}, (r ? "✓ " : "") + note)));
  }), plusLines(it), power);
}
// A linha horádrica que o guia pede e a peça não tem
const lackHora = (it, w) => (w.plus || []).filter((t) => !(it?.plus || []).some((x) => CONJ.sameLine(x, t)));
// O que a build pede nesta peça e ainda falta
function lackLines(it, c, w, slot, want) {
  const p = CHAR.parts(w), miss = (k) => c.rows.filter((r) => !r.mine && (r.want.k || "e") === k).map((r) => r.want), e = c.short ? miss("e") : [], t = miss("t"), b = miss("i");
  const group = (icon, name, more, list) => list.length > 0 && [h("li", { className: "sect" }, h("b", {}, icon + " " + name), more && h("span", { className: "small dim" }, " ", more)), list.map((a) => h("li", { className: "miss" }, h("i", {}, "–"), h("span", {}, a.ga && gmark(markKind(a), 16), affixText(a))))];
  const power = c.special && !c.name;
  // A linha horádrica que o guia pede; sem ela no guia, a que serve aos conjuntos da build, se a peça ainda não tem uma
  const mine = it?.plus || [], hora = lackHora(it, w), hint = CONJ.jewelHint(w, slot, want), guess = hint.some((s) => mine.some((x) => { const l = CONJ.line(x); return l?.n && l.s === s; })) ? [] : hint;
  const season = hora.length + guess.length > 0 && h("ul", {}, h("li", { className: "sect" }, h("b", {}, "✧ Horádrico"), h("span", { className: "small dim" }, " não ocupa lugar de afixo")), hora.map(horaLine), horaGuess(guess));
  // O atributo que já vem com o tipo da peça não conta como falta: só informa
  const born = b.length > 0 && h("p", { className: "small dim" }, "Na build, esta peça também vem com: " + b.map((a) => a.t).join("; ") + ".");
  if (it && !power && !e.length && !t.length && !hora.length) return h("section", { className: "lack" }, h("p", { className: "all-done" }, "✓ Já tem tudo o que a build pede nesta peça."), season, born);
  return h("section", { className: "lack" }, h("h4", {}, it ? "Falta para a build" : "A build pede", it && c.all > 0 && (power || c.hits < c.all || !hora.length) && h("span", { className: "small dim" }, ` tem ${c.hits} de ${c.all}`)),
    power && h("p", { className: "small" }, CHAR.isUnique(w) && "Item: ", h("span", { className: "r-" + w.rarity }, w.name)), power && h("p", { className: "power" }, powerText(w, slot)),
    e.length + t.length > 0 && h("ul", {}, group("◆", "Afixos", spareNote(w), e), group("⚒", "Têmpera", "feita no Ferreiro", t)), season, born);
}
function destination(it, v, take, bag) {
  const s = CHAR.slotsOf(it.cat), all = s.length ? s : Object.keys(SLOTS);
  const best = (v && CHAR.suggestions(it, me.gear, v.gear)[0]?.slot) || all.find((x) => !me.gear[x]) || all[0];
  const sel = h("select", { "aria-label": "Espaço" }, all.map((x) => h("option", { value: x, selected: x === best }, SLOTS[x])));
  return h("div", { className: "row dest" }, all.length > 1 && sel,
    h("button", { onclick: () => { take(); equip(it, all.length > 1 ? sel.value : all[0]); changed(); } }, bag ? "Equipar" : "Está equipado"),
    !bag && h("button", { onclick: () => { take(); me.bag.push(it); changed(); } }, "Está no inventário"), !bag && h("button", { onclick: () => toStash(me, [it]) }, "Está no baú"), bag && tryButton(it, v, me.bag));
}
// Colar ou peça do Talismã? O programa decide pelos bônus; aqui dá para corrigir
function twinPick(it) {
  if (!CHAR.twin(it)) return null;
  const set = (c) => () => { it.cat = c; it.byHand = true; delete it.unsure; delete it.img; changed(); };
  return h("div", { className: "twin" }, it.unsure && h("p", { className: "small" }, "O jogo chama os dois de Amuleto. Qual é este?"),
    h("div", { className: "seg" }, [["amulet", "Colar"], ["charm", "Talismã"]].map(([c, t]) => h("button", { "aria-pressed": String(!it.unsure && it.cat === c), onclick: set(c) }, t))));
}
function looseCard(list, it, v, bag) {
  const take = () => list.splice(list.indexOf(it), 1);
  return h("article", { className: "item q-" + it.rarity }, title(it), oddRead(it) && h("p", { className: "small err" }, "Leitura estranha. Confira ou descarte, e pare o mouse nela de novo no jogo."), affixList(it), sockLines(it, null, it.cat, true), h("p", { className: "power" }, powerText(it, it.cat)), !it.unsure && verdict(it, v), twinPick(it), !it.unsure && destination(it, v, take, bag),
    h("div", { className: "end" }, h("button", { className: "quiet small", onclick: () => editItem("Corrigir item", it, (g) => { list[list.indexOf(it)] = g; changed(); }, "Descartar", () => { take(); changed(); }) }, "Corrigir"),
      h("button", { className: "quiet small", onclick: () => { take(); changed(); } }, "Descartar")));
}
function inboxView(v) {
  return h("section", { className: "inbox" }, h("div", { className: "row" }, h("h3", { className: "grow" }, me.inbox.length === 1 ? "1 item lido, confira" : me.inbox.length + " itens lidos, confira"),
    me.inbox.some(oddRead) && h("button", { onclick: () => { const l = me.inbox.filter(oddRead); undoBag = { id: me.id, bag: [], inbox: l }; me.inbox = me.inbox.filter((x) => !l.includes(x)); changed(); toast(l.length === 1 ? "1 leitura estranha descartada" : l.length + " leituras estranhas descartadas"); } }, `Descartar leituras estranhas (${me.inbox.filter(oddRead).length})`),
    me.inbox.length > 1 && h("button", { onclick: () => { me.bag.push(...me.inbox.splice(0)); changed(); } }, "Todos no inventário"), me.inbox.length > 1 && h("button", { className: "quiet", onclick: () => confirmDialog("Descartar todas as leituras?", "Só os itens desta lista somem. Equipado e inventário continuam.", "Descartar todas", () => { me.inbox = []; changed(); }) }, "Descartar todos")),
    h("div", { className: "gear" }, me.inbox.map((it) => looseCard(me.inbox, it, v, false))));
}
function myGear(b, v) {
  if (gearTab) return h("section", {}, gearTabs(), gearTab === "def" ? defenseView(b, v) : qualityView());
  const want = v ? v.gear : {}, mine = v ? CHAR.align(me.gear, want) : me.gear;
  const slotCard = (s, tip) => {
    const it = mine[s], w = want[s], c = w && CHAR.compare(it, w), own = !tip && it && Object.keys(me.gear).find((k) => me.gear[k] === it);
    return h("article", { className: `item cmp q-${it ? it.rarity : "none"}` + (c && it && (!c.special || c.name) && c.hits === c.all && !lackHora(it, w).length ? " own" : "") },
      h("div", { className: "worn" }, h("span", {}, SLOTS[s]), it && h("b", {}, "Equipado")),
      it ? title(it, SLOTS[s], s) : h("h3", { className: "dim" }, "Nada lido ainda"),
      !it && !w && h("p", { className: "small dim" }, "Pare o mouse nesta peça dentro do jogo para eu ler."),
      it && [baseLine(it), ownLines(it, c, w)], c && lackLines(it, c, w, s, want), sockLines(it, w, s, true),
      own && h("div", { className: "end" }, h("button", { className: "quiet small", onclick: () => { me.bag.push(it); delete me.gear[own]; changed(); } }, "Mover para o inventário"),
        h("button", { className: "quiet small", onclick: () => editItem(SLOTS[own], it, (g) => { me.gear[own] = g; changed(); }, "Descartar", () => { delete me.gear[own]; changed(); }) }, "Corrigir")));
  };
  return h("section", {},
    h("div", { className: "row tools" }, gearTabs(), h("span", { className: "grow" }), v && h("button", { className: "quiet", onclick: () => markBuild(b, v, mine) }, "Marcar na build o que já tenho")),
    setsPanel(me.gear, { want }),
    dollView(v, mine, want, slotCard));
}
function markBuild(b, v, mine) {
  let n = 0;
  for (const [s, w] of Object.entries(v.gear)) {
    if (!mine[s]) continue;
    const c = CHAR.compare(mine[s], w);
    c.rows.forEach((r, i) => { w.affixes[i].ok = !!r.mine; });
    w.own = c.special ? c.name : c.hits === c.all; if (w.own) n++;
  }
  save(b); draw(); toast(n === 1 ? "1 item marcado na build" : n + " itens marcados na build");
}
function myBag(b, v) {
  if (stashTab && !cleaning) return stashView(b, v);
  if (!me.bag.length && !(cleaning && me.inbox.length)) return h("section", {}, h("div", { className: "row tools" }, bagTabs()), undoBag?.id === me.id && !(cleaning = null) && cleanBox(), h("p", { className: "dim" }, "Nenhum item guardado. Leia um item e escolha Está no inventário."));
  return h("section", {}, !cleaning && h("div", { className: "row tools" }, bagTabs()), cleanBox(), !cleaning && h("div", { className: "gear" }, me.bag.map((it) => looseCard(me.bag, it, v, true))));
}
// ---------- assistente ----------
const names = (l) => l.map((a) => a.t).join("; ");
const typed = (w, slot) => (/^(weapon|ranged|offhand)/.test(slot) && w.type ? ` Confira o tipo: a build usa ${w.type}.` : "");
const called = (it) => (it.name.startsWith("Aspecto: ") && it.orig ? it.orig : it.name);
const asks = (w) => (w.name.startsWith("Aspecto: ") ? "um item para receber o aspecto " + w.name.slice(9) : w.name);
function stepText(s) {
  const w = s.want, at = SLOTS[s.slot];
  switch (s.kind) {
    case "swap": return s.by?.ups.length ? [`Equipe ${called(s.item)}`, `Está ${whereIs(s.item)}. Tem os mesmos afixos da build que o atual em ${at}, com números maiores: ${CHAR.rollList(s.by.ups)}.${typed(target().v.gear[s.slot], s.slot)}`, "Já equipei"] : [`Equipe ${called(s.item)}`, `Está ${whereIs(s.item)} e serve em ${at}: ${s.then.hits} de ${s.then.all} afixos${s.then.name ? " e o poder certo" : ""}. ${s.old ? `O atual, ${called(s.old)}, tem ${s.now.hits}.` : "Não há item lido nesse espaço."}${typed(target().v.gear[s.slot], s.slot)}`, "Já equipei"];
    case "imprint": {
      const x = cxOf(w.name), has = cxHas(me, x), from = !has && x && cxDonor(me, x), n = w.name.replace(/^Aspecto: /, "");
      return [has ? `Você já pode imprimir o aspecto ${n}` : from ? `Desmanche ${called(from)} e imprima o aspecto ${n}` : `Imprima o aspecto ${n}`, `Em ${at}, no item ${called(s.item)}. Os afixos dele já servem. ${has ? "O aspecto está no seu Códice: faça no Ocultista." : from ? `${called(from)}, do seu inventário, tem esse aspecto: desmanche no Ferreiro para ele ir ao Códice, e depois vá ao Ocultista.` : "Faça no Ocultista, se você já tiver esse aspecto."}`, "Já imprimi"];
    }
    case "enchant": return [`Encante ${called(s.item)}`, `Em ${at}, troque "${s.out.t}" por "${s.miss.t}" no Ocultista. Só dá para trocar um afixo por item.`, "Já troquei"];
    case "temper": return [`Tempere ${called(s.item)}`, `Em ${at}, no Ferreiro. A build pede: ${names(s.miss)}.`, "Já temperei"];
    case "hunt": return [`Consiga ${w.name}`, `${{ mythic: "Único mítico", set: "Item de conjunto" }[w.rarity] || "Único"} para ${at}. Até lá, continue com ${called(s.item)}.`];
    case "better": return [`Procure algo melhor para ${at}`, `${called(s.item)} ${s.short === 1 ? "está quase como a build pede" : "está longe do que a build pede"}. ${s.miss.length > s.short ? s.short === 1 ? "Falta 1 destes afixos" : `Faltam ${s.short} destes afixos` : s.short === 1 ? "Falta" : "Afixos que faltam"}: ${names(s.miss)}.${typed(w, s.slot)}`];
    default: return [`${at}: ainda sem item`, `Leia o que você usa nesse espaço. Se não tiver nada, procure ${asks(w)}${w.affixes.length ? " com " + CHAR.wantText(w) : ""}.${typed(w, s.slot)}`];
  }
}
// Aplica no personagem o que a pessoa acabou de fazer no jogo.
function stepDone(s) {
  const it = s.item;
  if (s.kind !== "swap") it.bound = true;
  if (s.kind === "swap") {
    // Um anel ou arma pode estar guardado em outro espaço da mesma família
    const at = (s.old && Object.keys(me.gear).find((k) => me.gear[k] === s.old)) || (me.gear[s.slot] ? CHAR.slotsOf(it.cat).find((k) => !me.gear[k]) : s.slot) || s.slot;
    dropLoose(me, it); equip(it, at);
  } else if (s.kind === "imprint") cxPut(me, s.want.name), Object.assign(it, { name: s.want.name, en: s.want.en, desc: s.want.desc, rarity: "legendary" });
  else if (s.kind === "enchant") it.affixes[it.affixes.indexOf(s.out)] = { ...s.miss, ga: false, ok: false, re: true };
  else if (s.kind === "temper") it.affixes.push(...s.miss.map((a) => ({ ...a, ga: false, ok: false })));
  changed();
}
// Nomes de vários espaços em uma frase, sem repetir os amuletos do Talismã um por um
function slotNames(l) { const c = l.filter((s) => /^charm/.test(s)), r = c.length > 1 ? l.filter((s) => !c.includes(s)).map((s) => SLOTS[s]).concat(`${c.length} amuletos do Talismã`) : l.map((s) => SLOTS[s]); return r.length > 1 ? r.slice(0, -1).join(", ") + " e " + r.at(-1) : r[0]; }
function stepCard(s, first) {
  const [t, d, done] = stepText(s);
  return h("li", { className: "step" + (first ? " first" : "") }, disc(s.kind), h("div", { className: "grow" }, h("h3", {}, t), h("p", { className: "small dim" }, d), sourceLine(stepSource(me, s))),
    done && h("button", { className: first ? "primary" : "", onclick: () => stepDone(s) }, done));
}
function assistant(b, v) {
  const items = [...Object.values(me.gear), ...me.bag];
  const rank = builds.filter((x) => x.cls === me.cls).flatMap((x) => x.variants.map((y) => ({ x, y, pct: CHAR.fit(items, y.gear).pct }))).filter((r) => Object.keys(r.y.gear).length).sort((p, q) => q.pct - p.pct);
  const ranking = rank.length > 0 && h("div", {}, h("h3", { className: "sec" }, "Quais builds combinam com os seus itens"),
    h("p", { className: "small dim" }, "Conta o que está equipado e no inventário. O poder certo vale mais que um afixo."),
    h("table", {}, h("tbody", {}, rank.slice(0, 6).map((r) => h("tr", {}, h("td", {}, r.x.name, h("span", { className: "small dim" }, " " + r.y.name)), h("td", {}, r.pct + "%"),
      h("td", { style: "text-align:right" }, r.y === v ? h("span", { className: "small dim" }, "Seguindo") : h("button", { className: "quiet small", onclick: () => { me.build = r.x.id; me.variant = r.y.id; changed(); } }, "Seguir esta")))))));
  if (!v) return h("section", {}, h("p", {}, rank.length ? "Escolha abaixo qual build seguir. O assistente monta os próximos passos a partir dela." : `Importe uma build de ${CLASSES[me.cls]} para o assistente montar os próximos passos.`),
    !rank.length && h("div", { className: "row", style: "margin-top:12px" }, h("button", { className: "primary", onclick: () => showGuides() }, "Ver guias do Maxroll"), h("button", { onclick: importDialog }, "Importar build")), ranking);
  const np = nextPoint(b, v, me), nextSkill = np && h("div", { className: "read", id: "nextpt" }, h("div", { className: "row" }, h("span", { className: "grow" }, np.wait ? `Ponto de habilidade ao chegar no nível ${np.x.q}: ` : "Próximo ponto de habilidade: ", h("b", {}, pointText(np.x))), h("button", { onclick: () => { ctab = "skills"; myPath = true; draw(); } }, "Ver progressão")));
  if (!Object.keys(v.gear).length) return h("section", {}, nextSkill, mechBox(b, v), h("p", {}, "Esta variante não tem equipamento. Escolha outra variante ou build."), ranking);

  const steps = CHAR.plan(me.gear, looseOf(me, v.gear), v.gear), pct = CHAR.fit(Object.values(me.gear), v.gear).pct;
  const now = steps.filter((s) => s.rank >= 60), rest = steps.filter((s) => s.rank < 60), none = rest.filter((s) => s.kind === "empty");
  // Muitos espaços sem leitura viram um passo só
  const seek = none.length > 3 ? rest.filter((s) => s.kind !== "empty") : rest;
  const list = (title, l, off) => l.length > 0 && h("div", {}, h("h3", { className: "sec" }, title), h("ol", { className: "steps" }, l.map((s, i) => stepCard(s, off && !i))));

  me.skills ||= [];
  const id = (s) => s.en || s.n, left = v.skills.filter((s) => !me.skills.includes(id(s))).length;
  const skills = v.skills.length > 0 && h("details", { className: "sec", open: skillsOpen, ontoggle: (e) => { skillsOpen = e.target.open; } }, h("summary", {}, left ? `Habilidades: faltam ${left} de ${v.skills.length}` : "Habilidades: todas prontas"),
    h("ul", { className: "ticks" }, v.skills.map((s) => h("li", {}, h("label", {}, h("input", { type: "checkbox", checked: me.skills.includes(id(s)), onchange: (e) => { me.skills = me.skills.filter((x) => x !== id(s)); if (e.target.checked) me.skills.push(id(s)); changed(); } }),
      h("span", {}, s.n, h("span", { className: "small dim" }, [s.r && ` ${s.r} ${s.r === 1 ? "ponto" : "pontos"}`, me.ranks?.[s.en || s.n] && `você tem ${rankText(me, s.en || s.n)}`, s.mods.length && s.mods.join(", ")].filter(Boolean).join(", "))))))));
  const st = v.paragon.at(-1), bd = st?.boards.map((x, i) => ({ x, i, n: x.nodes.filter((k) => !(me.paragon[x.id || x.n] || []).includes(k)).length })).find((x) => x.n);
  const par = st?.boards.length > 0 && h("div", { className: "row sec" }, h("p", { className: "grow" }, bd ? `Excelência: siga no tabuleiro ${bd.i + 1}, ${bd.x.n}. ${bd.n === 1 ? "Falta 1 ponto" : `Faltam ${bd.n} pontos`}${bd.x.g ? ` e o glifo é ${bd.x.g}` : ""}.` : "Excelência: todos os pontos da build marcados."),
    h("button", { onclick: () => { ctab = "paragon"; draw(); } }, "Ver tabuleiros"));

  return h("section", {}, h("p", {}, `Seu equipamento está ${pct}% pronto para ${b.name}, ${v.name}.`), h("div", { className: "bar", style: "max-width:420px" }, h("i", { style: `width:${pct}%` })),
    stageBox(me),
    goalsBox(v),
    !steps.length && h("p", { className: "better", style: "margin-top:14px" }, "Seu equipamento já tem tudo o que esta variante pede. Veja abaixo se há outra para seguir."),
    none.length > 3 && h("div", { className: "row sec" }, h("p", { className: "grow" }, `Faltam ler ${none.length} espaços: ${slotNames(none.map((s) => s.slot))}. Leia o que você usa neles para eu sugerir melhor.`), h("button", { onclick: () => { ctab = "gear"; draw(); } }, "Ver o que a build pede")),
    list("Faça agora", now, true), list(now.length ? "Depois, procure no jogo" : "Procure no jogo", seek, false),
    now.length > 0 && h("p", { className: "small dim", style: "margin-top:8px" }, "Imprimir, encantar ou temperar costuma prender o item à conta. Se preferir vender, faça isso antes. Depois de mexer no item, leia de novo para guardar os valores certos."),
    nextSkill, mechBox(b, v), skills, par, ranking);
}
// Escolha da classe que falta, no Assistente
function mechBox(b, v) {
  const t = mechTodo(b, v, me); if (!t) return "";
  return h("div", { className: "read", id: "nextmech" }, h("div", { className: "row" }, h("span", { className: "grow" }, h("b", {}, t.title), h("span", { className: "small dim", style: "display:block" }, (t.sure ? "" : "Se já usa, marque. ") + t.text)), h("button", { onclick: t.done }, "Já uso"), h("button", { onclick: () => { ctab = "mech"; draw(); } }, "Ver " + t.m.p)));
}
let skillsOpen = false;

// ---------- habilidades ----------
// Guarda o grau de uma habilidade e marca como pronta quando chega ao que a build pede
// r: pontos da pessoa. items: graus que vêm de itens, quando a descrição do jogo foi lida
const rankText = (who, e) => { const r = who.ranks?.[e] || 0, n = who.bonus?.[e] || 0; return `${r} ${r === 1 ? "ponto seu" : "pontos seus"}${n ? `, mais ${n} de itens` : ""}`; };
function setRank(who, s, r, items) {
  const old = who.ranks?.[s.e] || 0, fix = items > 0 && who.bonus?.[s.e] === undefined && old === r + items;
  const w = target(who).v?.skills.find((k) => k.en === s.e || [s.p, s.e].includes(k.n)), id = w && (w.en || w.n);
  who.ranks ||= {}; who.skills ||= [];
  if (fix) rewind(who, s.e, r); // a leitura antiga contava os itens como pontos
  who.ranks[s.e] = r; // 0: visto sem ponto
  if (items !== undefined) (who.bonus ||= {})[s.e] = items;
  if (!r) for (const m in who.mods?.[s.e] || {}) who.mods[s.e][m] = 0; // sem a habilidade, os aprimoramentos também saem
  if (w) { who.skills = who.skills.filter((k) => k !== id); if (r >= Math.max(1, w.r)) who.skills.push(id); }
  advance(who);
}
function rankDialog(who, s, want) {
  const r = h("input", { type: "number", min: 0, max: 99, value: who.ranks?.[s.e] || 0 });
  form(s.p, () => { setRank(who, s, Math.min(99, Math.max(0, Math.round(+r.value) || 0)), who.bonus?.[s.e] || 0); changed(); }, [field("Pontos seus, sem contar os de itens", r), want > 0 && h("p", { className: "small dim" }, `A build pede ${want}.`)].filter(Boolean));
}
// Lidas antes de o programa separar os graus dos itens: podem estar com pontos a mais
function oldRanks() {
  const l = cat.skills.filter((s) => s.c === me.cls && me.ranks?.[s.e] > 0 && me.bonus?.[s.e] === undefined).map((s) => s.p);
  return l.length > 0 && h("p", { className: "read small", id: "oldranks" }, h("b", {}, "Confira no jogo: "), `${l.join(", ")}. ${l.length === 1 ? "Foi lida" : "Foram lidas"} por uma versão que contava os graus vindos de itens como pontos seus. Com o programa acompanhando, pare o mouse em ${l.length === 1 ? "cima dela" : "cada uma"} uma vez para corrigir.`);
}
let myPath = false;
function mySkills(b, v) {
  const list = v?.skills || [], own = (s) => { const c = cat.skills.find((x) => x.c === me.cls && (x.e === s.en || [x.p, x.e].includes(s.n))); return (c && me.ranks?.[c.e]) || 0; };
  const ready = list.filter((s) => own(s) >= Math.max(1, s.r) || me.skills?.includes(s.en || s.n)).length;
  const seg = h("div", { className: "seg" }, [[false, "Minha árvore"], [true, "Progressão"]].map(([k, t]) => h("button", { "aria-pressed": String(myPath === k), onclick: () => { myPath = k; draw(); } }, t)));
  if (myPath) return h("section", { className: "stack" }, h("div", { className: "tools", style: "margin:0" }, seg, h("label", {}, h("input", { type: "checkbox", checked: treeNames, onchange: (e) => { treeNames = e.target.checked; draw(); } }), "Mostrar nomes na árvore"), enToggle()), oldRanks(), pathView(b, v, me));
  return h("section", { className: "stack" }, seg,
    h("div", { className: "tools", style: "margin:0" }, h("span", {}, list.length ? `Você tem ${ready} de ${list.length} habilidades da build no grau pedido` : "Escolha uma build acima para ver o que falta."),
      h("label", {}, h("input", { type: "checkbox", checked: treeNames, onchange: (e) => { treeNames = e.target.checked; draw(); } }), "Mostrar nomes na árvore"), enToggle()),
    mechStrip(b, v, me), oldRanks(),
    h("p", { className: "small dim" }, "Com o programa acompanhando, pare o mouse em cada habilidade dentro do jogo para eu guardar os seus pontos (os graus que vêm de itens ficam à parte), ou clique nela aqui para anotar. Os aprimoramentos e os pontos devolvidos eu vejo sozinho, com a árvore aberta no jogo. Laranja: falta para a build. Dourado: pronta. Vermelho: você tem e a build não usa. O mesmo vale para os aprimoramentos: tracejado é o que a build pede e falta."),
    treeView({ cls: me.cls }, v || { id: "", skills: [], extra: [] }, me));
}

// ---------- excelência ----------
function myParagon(b, v) {
  const st = v && v.paragon.at(-1);
  const reader = h("p", { className: "small dim tip-line" }, "Com o programa acompanhando, abra a excelência no jogo e pare em cada tabuleiro por uns 3 segundos, sem descrição aberta por cima. Também dá para colar aqui um print da tela inteira com Ctrl+V.");
  if (!st || !st.boards.length) return h("section", {}, reader, h("p", { className: "dim" }, "Escolha acima uma build que tenha tabuleiros de excelência."));
  const total = st.boards.reduce((a, x) => a + x.nodes.length, 0), key = (bd) => bd.id || bd.n;
  const have = st.boards.reduce((a, bd) => { const m = new Set(me.paragon[key(bd)] || []); return a + bd.nodes.filter((i) => m.has(i)).length; }, 0);
  const extra = Object.keys(me.paragon).filter((k) => me.paragon[k].length && !st.boards.some((x) => key(x) === k)).map((k) => cat.boards.find((x) => x.i.includes(k))?.p || k);
  return h("section", {}, reader, h("p", { style: "margin-bottom:6px" }, `Você tem ${have} de ${total} pontos da build.`),
    h("p", { className: "small dim", style: "margin-bottom:14px" }, "Se algo saiu errado, clique no ponto para corrigir. Borda laranja tracejada: a build pede e falta. Borda vermelha: você tem e a build não usa."),
    extra.length > 0 && h("p", { className: "small dim", style: "margin-bottom:14px" }, `Você também tem pontos em ${extra.join(", ")}, que esta build não usa.`),
    glyphBox(b, st),
    boardsMap(b, st, "c" + me.id + v.id, (bd) => new Set(me.paragon[key(bd)] || []), (bd, i) => { const m = new Set(me.paragon[key(bd)] || []); m.has(i) ? m.delete(i) : m.add(i); me.paragon[key(bd)] = [...m]; changed(); }),
    h("div", { className: "boards" }, st.boards.map((bd, k) => {
      const mine = new Set(me.paragon[key(bd)] || []), set = (l) => { me.paragon[key(bd)] = l; changed(); };
      return h("div", { className: "item" }, h("h3", {}, `${k + 1}. ${bd.n}`), h("p", { className: "small dim" }, [bd.g && "Glifo: " + bd.g, `${bd.nodes.filter((i) => mine.has(i)).length} de ${bd.nodes.length} pontos`].filter(Boolean).join(", ")),
        h("div", { className: "end" }, h("button", { className: "quiet small", onclick: () => focusBoard("c" + me.id + v.id, st, k) }, "Ver no mapa"), h("button", { className: "quiet small", onclick: () => set([...bd.nodes]) }, "Tenho todos"), h("button", { className: "quiet small", onclick: () => set([]) }, "Limpar")));
    })));
}
