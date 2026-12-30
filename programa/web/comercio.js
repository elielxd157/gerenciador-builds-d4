"use strict";
// Aba Comércio: o que comprar, o que vender e o histórico de trocas do personagem.
const TRADE = "https://diablo.trade/listings/items";
let offers = [];
const folds = { ideas: true, rest: true };
const trade = () => { const t = (me.trade ||= {}); t.buy ||= []; t.log ||= []; return t; };

// Cada pedido lembra a etapa da build de onde veio, para Leveling e Starter não se misturarem
function wantToBuy(slot, want) {
  const { b, v } = target();
  trade().buy.push({ id: uid(), slot, want: structuredClone(want), max: 0, ...(v && { stage: v.id, from: `${b.name}, ${v.name}` }) });
}
const ofStage = (x, v) => !v || x.stage === v.id || CHAR.fromStage(x, v.gear);
function stageName(x) {
  for (const b of builds) for (const v of b.variants) if (x.stage ? v.id === x.stage : CHAR.fromStage(x, v.gear)) return `${b.name}, ${v.name}`;
  return x.from || "etapa não identificada";
}

function goldInput(value, onset, label) {
  return h("input", { className: "price", value: value ? CHAR.goldText(value) : "", placeholder: "Ex.: 20 mi", "aria-label": label, onchange: (e) => {
    const t = e.target.value.trim(), n = t ? CHAR.gold(t) : 0;
    if (n === null) { toast("Escreva o ouro assim: 500 mil, 20 mi ou 1,5 bi"); e.target.value = value ? CHAR.goldText(value) : ""; return; }
    onset(value = n); e.target.value = n ? CHAR.goldText(n) : "";
  } });
}
function closeDeal(kind, name, price, fn) {
  const i = goldInput(price, (n) => (price = n), "Ouro");
  form(kind === "buy" ? "Registrar compra" : "Registrar venda", () => { trade().log.unshift({ kind, name, price: price || 0, at: Date.now() }); fn(); changed(); toast("Troca registrada"); },
    [h("p", {}, name), field("Por quanto ouro", i)]);
}
function tradeWarning(it) {
  const t = it.rarity === "mythic" ? "Únicos míticos não costumam ser trocáveis." : it.bound ? "Você já modificou este item, então ele deve estar preso à conta." : /ancestra/i.test(it.type) ? "Itens ancestrais podem estar presos à conta. Confira a descrição no jogo." : "";
  return t && h("p", { className: "small warn" }, t);
}

function tradeView(b, v) {
  const t = trade();
  const file = h("input", { type: "file", accept: "image/*", multiple: true, hidden: true, onchange: (e) => { readPrints(e.target.files); e.target.value = ""; } });
  const site = h("div", { className: "read", style: "margin-top:0" },
    h("div", { className: "row" }, h("b", { className: "grow" }, "Vale a pena comprar?"), h("button", { onclick: clip }, "Colar print do anúncio"), h("button", { onclick: () => file.click() }, "Abrir prints"), file,
      h("a", { href: TRADE, target: "_blank", rel: "noopener noreferrer" }, "Abrir diablo.trade")),
    h("p", { className: "small dim" }, "Achou um item no site? Recorte o anúncio com Win+Shift+S e aperte Ctrl+V aqui. O programa compara com o que você usa. O site abre no seu navegador. Para repetir uma busca, filtre no site e cole o link no item da lista."));

  // ---- comprar
  const key = (w) => w.en || w.name, now = t.buy.filter((x) => ofStage(x, v)), other = t.buy.filter((x) => !ofStage(x, v)), listed = new Set(now.map((x) => x.slot + key(x.want)));
  const ideas = v ? CHAR.plan(me.gear, me.bag, v.gear).filter((s) => ["hunt", "better", "empty"].includes(s.kind) && s.want.rarity !== "mythic" && !listed.has(s.slot + key(s.want))) : [];
  const wantName = (w) => (CHAR.isUnique(w) ? w.name : w.rarity === "common" ? `${w.type || "Item"}, raro ou lendário` : "Item lendário");
  const buyCard = (x) => {
    const drop = () => { t.buy = t.buy.filter((y) => y !== x); };
    return h("article", { className: "item q-" + x.want.rarity }, h("div", { className: "small dim" }, SLOTS[x.slot]), h("h3", { className: "r-" + x.want.rarity }, wantName(x.want)), !ofStage(x, v) && h("p", { className: "small warn" }, stageName(x)),
      h("ul", {}, affixGroups({ ...x.want, affixes: x.want.affixes.filter((a) => a.k !== "t") }, (a) => h("li", {}, a.t))),
      CHAR.parts(x.want).temper.length > 0 && h("p", { className: "small dim" }, "⚒ Não precisa vir no item. Você faz depois no Ferreiro: " + names(CHAR.parts(x.want).temper) + "."),
      h("label", { className: "row dest" }, h("span", { className: "small dim" }, "Pago até"), goldInput(x.max, (n) => { x.max = n; save(me); }, "Máximo de ouro")),
      h("label", { className: "row dest" }, h("span", { className: "small dim" }, "Busca"), h("input", { className: "price", type: "url", value: x.link || "", placeholder: "Cole o link da busca no site", "aria-label": "Link da busca", onchange: (e) => {
        const u = e.target.value.trim();
        if (u && !u.startsWith("https://diablo.trade/")) { toast("Use um link que comece com https://diablo.trade/"); e.target.value = x.link || ""; return; }
        x.link = u; changed();
      } }), x.link && h("a", { className: "small", href: x.link, target: "_blank", rel: "noopener noreferrer" }, "Abrir busca")),
      h("div", { className: "row dest" }, h("button", { onclick: () => copy(CHAR.buyAd(x.want, x.slot, x.max), "Anúncio copiado, em inglês") }, "Copiar anúncio"),
        CHAR.isUnique(x.want) && x.want.en && h("button", { onclick: () => copy(x.want.en, "Nome em inglês copiado") }, "Copiar nome"),
        h("button", { onclick: () => closeDeal("buy", `${wantName(x.want)}, ${SLOTS[x.slot]}`, x.max, drop) }, "Comprei"), h("button", { className: "quiet small", onclick: () => { drop(); changed(); } }, "Tirar")));
  };
  const buy = h("div", {}, h("h3", { className: "sec" }, "Quero comprar", v && h("span", { className: "small dim stage" }, `para ${v.name}`)),
    now.length ? h("div", { className: "gear" }, now.map(buyCard)) : h("p", { className: "dim" }, other.length ? "Nada na lista para esta etapa ainda." : "Nada na lista ainda."),
    other.length > 0 && h("details", { style: "margin-top:12px", open: folds.other, ontoggle: (e) => { folds.other = e.target.open; } }, h("summary", {}, `De outras etapas (${other.length})`),
      h("div", { className: "row", style: "margin:10px 0" }, h("p", { className: "small dim grow" }, "Pedidos que não são da etapa escolhida acima."), h("button", { className: "quiet small", onclick: () => confirmDialog("Tirar os pedidos de outras etapas?", "Só a lista de compras muda. Itens e builds continuam.", "Tirar pedidos", () => { t.buy = now; changed(); }) }, "Tirar todos")),
      h("div", { className: "gear" }, other.map(buyCard))),
    ideas.length > 0 && h("details", { style: "margin-top:12px", open: folds.ideas, ontoggle: (e) => { folds.ideas = e.target.open; } }, h("summary", {}, `Sugestões do Assistente (${ideas.length})`), h("table", {}, h("tbody", {}, ideas.map((s) => h("tr", {}, h("td", {}, wantName(s.want), h("span", { className: "small dim" }, " " + SLOTS[s.slot])),
      h("td", { style: "text-align:right" }, h("button", { className: "quiet small", onclick: () => { wantToBuy(s.slot, s.want); changed(); } }, "Quero comprar"))))))),
    !v && h("p", { className: "small dim", style: "margin-top:8px" }, "Escolha uma build acima para receber sugestões de compra."));

  // ---- vender
  const wants = builds.filter((x) => x.cls === me.cls).flatMap((x) => x.variants.map((y) => y.gear));
  const bag = me.bag.map((it) => { const way = CHAR.helps(it, me.gear, wants); return { it, way, keep: way === "up" }; }), out = bag.filter((x) => x.it.sale), rest = bag.filter((x) => !x.it.sale).sort((a, z) => ["", "look", "up"].indexOf(a.way) - ["", "look", "up"].indexOf(z.way));
  const sell = h("div", {}, h("h3", { className: "sec" }, "Quero vender"),
    out.length ? h("div", { className: "gear" }, out.map(({ it, keep }) => h("article", { className: "item q-" + it.rarity }, title(it), affixList(it), tradeWarning(it), keep && h("p", { className: "small warn" }, "Este item ajuda em uma das suas builds."),
      h("label", { className: "row dest" }, h("span", { className: "small dim" }, "Preço"), goldInput(it.price, (n) => { it.price = n; save(me); }, "Preço em ouro")),
      h("div", { className: "row dest" }, h("button", { onclick: () => copy(CHAR.sellAd(it, it.price), "Anúncio copiado, em inglês") }, "Copiar anúncio"),
        h("button", { onclick: () => closeDeal("sell", it.name, it.price, () => { me.bag = me.bag.filter((y) => y !== it); }) }, "Vendi"), h("button", { className: "quiet small", onclick: () => { delete it.sale; changed(); } }, "Não vender")))))
      : h("p", { className: "dim" }, "Nada à venda ainda."),
    rest.length ? h("details", { style: "margin-top:12px", open: folds.rest, ontoggle: (e) => { folds.rest = e.target.open; } }, h("summary", {}, `Itens do inventário (${rest.length})`), h("table", {}, h("tbody", {}, rest.map(({ it, keep, way }) => h("tr", {}, h("td", {}, called(it)),
      h("td", { className: "small dim" }, !wants.length ? "Sem build para comparar" : keep ? "Ajuda em uma build sua" : way ? "Empata com o seu: compare antes" : "Não melhora nenhuma build sua"), h("td", { style: "text-align:right" }, h("button", { className: "quiet small", onclick: () => { it.sale = true; changed(); } }, "Quero vender")))))))
      : !out.length && h("p", { className: "small dim" }, "Leia os itens do seu inventário para escolher o que vender."));

  // ---- histórico
  const sum = (k) => t.log.filter((x) => x.kind === k).reduce((a, x) => a + x.price, 0);
  const log = t.log.length > 0 && h("div", {}, h("h3", { className: "sec" }, "Histórico"), h("p", { className: "small dim" }, `Vendas: ${CHAR.goldText(sum("sell"))}. Compras: ${CHAR.goldText(sum("buy"))}.`),
    h("table", {}, h("tbody", {}, t.log.map((x) => h("tr", {}, h("td", {}, x.kind === "buy" ? "Compra" : "Venda"), h("td", {}, x.name), h("td", {}, CHAR.goldText(x.price)), h("td", { className: "small dim" }, new Date(x.at).toLocaleDateString("pt-BR")),
      h("td", { style: "text-align:right" }, h("button", { className: "quiet small", onclick: () => { t.log = t.log.filter((y) => y !== x); changed(); } }, "Apagar")))))));

  const offerCards = offers.length > 0 && h("div", { className: "inbox" }, h("h3", {}, "Anúncios lidos"), h("div", { className: "gear" }, offers.map((it) => {
    const drop = () => { offers = offers.filter((x) => x !== it); };
    return h("article", { className: "item q-" + it.rarity }, title(it), affixList(it), verdict(it, v), !v && h("p", { className: "small dim" }, "Escolha uma build acima para comparar."), tradeWarning(it),
      h("div", { className: "row dest" }, h("button", { onclick: () => closeDeal("buy", it.name, 0, () => { drop(); me.bag.push(it); }) }, "Comprei"), h("button", { className: "quiet small", onclick: () => { drop(); draw(); } }, "Dispensar")));
  })));
  return h("section", {}, site, offerCards, buy, sell, log, h("p", { className: "small dim", style: "margin-top:22px" }, "Troque só por ouro e itens do jogo. Comprar ou vender por dinheiro real viola as regras da Blizzard."));
}
