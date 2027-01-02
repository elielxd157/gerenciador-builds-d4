"use strict";
// Diablo.trade dentro do programa: o site fica à direita, em uma página própria do Windows por cima do espaço #sitehole.
// À esquerda, o que a build pede e a comparação do anúncio em que o mouse parou.
const SITE_NAP = 5 * 6e4; // sem ninguém mexer, o site descansa para não pesar no jogo
const site = { can: null, url: "", cards: new Map(), on: 0, beat: 0, nap: false, put: "", pick: null, go: "", fail: false, seen: 0, pt: false };
const sitePost = (b) => call("/api/site", { method: "POST", body: JSON.stringify(b) });
const sameWant = (a, b) => a && b && a.slot === b.slot && (a.want.en || a.want.name) === (b.want.en || b.want.name);

// O site aparece só quando a tela dele está aberta e nada precisa ficar por cima
function siteSync() {
  const el = $("#sitehole"), live = el && tool === "site" && !$("#dlg").open && !site.nap && !document.hidden;
  if (!live) { if (site.put) { site.put = ""; quietly(sitePost({ do: "hide" })); } return; }
  const r = el.getBoundingClientRect(), k = devicePixelRatio, top = Math.max(0, r.top), at = { x: Math.round(r.left * k), y: Math.round(top * k), w: Math.round(r.width * k), h: Math.round((Math.min(innerHeight, r.bottom) - top) * k) };
  const put = JSON.stringify(at); if (at.h < 40 || at.w < 40 || (put === site.put && !site.go)) return;
  const url = site.go; site.put = put; site.go = ""; sitePost({ do: "show", ...at, ...(url && { url }) }).catch((e) => { site.put = ""; site.fail = true; console.error(e); draw(); });
}
const siteEye = new ResizeObserver(() => siteSync());
const siteWake = () => { site.beat = Date.now(); if (site.nap) { site.nap = false; draw(); } };
function siteStart() {
  addEventListener("resize", siteSync); addEventListener("visibilitychange", siteSync); $("#main").addEventListener("scroll", siteSync, { passive: true });
  new MutationObserver(siteSync).observe($("#dlg"), { attributes: true, attributeFilter: ["open"] });
  for (const e of ["pointermove", "keydown"]) addEventListener(e, () => { if (tool === "site") siteWake(); }, { passive: true });
  setInterval(() => { if (tool !== "site" && !site.put) return; if (tool === "site" && !site.nap && Date.now() - site.beat > SITE_NAP) { site.nap = true; draw(); } siteSync(); }, 1000);
}

// O que a página contou. É texto de fora: nada daqui vira HTML nem endereço sem conferir
function siteSays(raw) {
  let m; try { m = JSON.parse(raw); } catch { return; }
  if (m.k === "on") return void (site.beat = Date.now());
  if (m.k === "new") { site.cards.clear(); site.on = site.seen = 0; return sitePane(); } // página nova: os anúncios de antes não estão mais lá
  if (m.k === "fail") { site.fail = true; site.put = ""; return draw(); }
  if (m.k === "at" && typeof m.u === "string") { const was = site.url; site.url = m.u.slice(0, 2000); if (was !== site.url && tool === "site") siteBar(); return; }
  if (m.k === "cards" && Array.isArray(m.l)) {
    const was = [site.seen > 0, site.pt].join(); site.seen = +m.n || 0; site.pt = !!m.pt;
    const list = m.l.slice(0, 80).filter((c) => Number.isInteger(c?.i) && Array.isArray(c.r));
    for (const c of list) {
      const rows = c.r.slice(0, 60).filter((r) => Array.isArray(r) && typeof r[0] === "string").map(([t, g]) => [t.slice(0, 300), g ? 1 : 0]);
      let it = null; try { it = LISTING.read(rows, index()); } catch (e) { console.error(e); }
      site.cards.delete(c.i); site.cards.set(c.i, { rows, it, u: LISTING.isOurs(c.u) ? c.u : "" });
    }
    sawPrices(list.map((c) => site.cards.get(c.i)?.it).filter(Boolean));
    while (site.cards.size > 400) site.cards.delete(site.cards.keys().next().value);
    siteMarks(list.map((c) => c.i)); if (list.some((c) => c.i === site.on) || was !== [site.seen > 0, site.pt].join()) sitePane(); return;
  }
  if (m.k === "over" && site.cards.has(m.i) && m.i !== site.on) { site.on = m.i; site.beat = Date.now(); sitePane(); }
}
// Uma palavra sobre o anúncio, para a etiqueta e para o quadro ao lado
function siteJudge(it) {
  if (!me || !it) return null;
  const { v } = target(), gear = v && Object.keys(v.gear).length ? v.gear : null, a = CHAR.advise(it, me.gear, gear, otherStages(me, v)), t = adviceText(a), few = a.then?.all > 0 && !CHAR.isUnique(it) && a.then.hits * 2 < a.then.all; const lost = it.offer.lost, unsure = lost && { word: "Confira este", c: "look", text: `Não reconheci ${lost > 1 ? lost + " afixos" : "1 afixo"} deste anúncio. Confira no site.` };
  if (!t) return unsure && gear ? unsure : gear && a.then && !a.then.hits ? { word: "Não melhora", c: "none", text: `${SLOTS[a.slot]}: nenhum afixo da build.` } : null;
  const at = SLOTS[a.slot] || "", n = a.then?.all ? ` · ${a.then.hits} de ${a.then.all}` : "", x = site.pick && trade().buy.find((y) => sameWant(y, site.pick)), dear = x?.max > 0 && it.offer.ask > x.max ? " · acima do seu limite" : "";
  const [word, c] = a.kind === "better" ? ["Melhora: " + at + n, "good"] : a.kind === "first" ? (few ? [at + n, "look"] : ["Serve: " + at + n, "good"]) : a.kind === "other" ? ["Serve em outra etapa", "look"] : a.kind === "look" && !/^(unique|ga|power)$/.test(a.why) ? ["Compare" + (at ? ": " + at : ""), "look"] : ["Não melhora", "none"];
  if (c === "none" && unsure) return unsure;
  return { word: word + (c === "none" ? "" : dear), c, text: a.kind === "better" || a.kind === "first" || c !== "none" || a.kind === "sell" ? t[1] : "Não melhora as suas builds." };
}
function siteMarks(ids = [...site.cards.keys()]) {
  const list = ids.flatMap((i) => { const j = siteJudge(site.cards.get(i)?.it); return j ? [{ i, t: j.word, c: j.c }] : []; });
  if (list.length && site.put) quietly(sitePost({ do: "mark", list }));
}

// ---------- o que procurar ----------
function siteWants(v) {
  if (!me || !v) return [];
  const buy = trade().buy.filter((x) => ofStage(x, v)), key = (x) => x.slot + (x.want.en || x.want.name), have = new Set(buy.map(key));
  const more = CHAR.plan(me.gear, looseOf(me, v.gear), v.gear).filter((s) => ["hunt", "better", "empty"].includes(s.kind) && s.want.rarity !== "mythic" && !have.has(key(s))).map((s) => ({ slot: s.slot, want: s.want }));
  const order = Object.keys(SLOTS); return [...buy, ...more].sort((a, b) => order.indexOf(a.slot) - order.indexOf(b.slot));
}
const wantTitle = (w) => (CHAR.isUnique(w) ? w.name : w.rarity === "common" ? `${w.type || "Item"}, raro ou lendário` : "Item lendário");
// Abre o site já na busca deste item: a que a pessoa guardou ou a que o programa sabe montar
function siteFind(x) { site.pick = { slot: x.slot, want: x.want }; siteOpen(x.link || LISTING.searchLink(x.want, x.slot)); }
function siteOpen(url) {
  if (!LISTING.isOurs(url)) return;
  if (site.can === false || site.fail) return quietly(call("/api/open?url=" + encodeURIComponent(url), { method: "POST" }));
  site.go = url; site.beat = Date.now(); site.nap = false; if (tool === "site") { draw(); siteSync(); } else goTool("site");
}
// Guarda a busca filtrada no site para este item. Se ele ainda não estava na lista de compras, entra agora
function siteKeep() {
  const p = site.pick; if (!p || !LISTING.isSearch(site.url)) return;
  let x = trade().buy.find((y) => sameWant(y, p)); if (!x) { wantToBuy(p.slot, p.want); x = trade().buy.at(-1); }
  x.link = LISTING.clean(site.url); changed(); toast(`Busca guardada em ${SLOTS[p.slot]}. Da próxima vez ela abre pronta.`);
}

// Para relatar um problema: quantos anúncios a página tem, quantos foram lidos e as linhas de um deles, sem quem vende
function siteFault() {
  const l = [...site.cards.values()], c = l.find((x) => !x.it && LISTING.sample(x.rows).length) || site.cards.get(site.on) || l[0];
  return [`Anúncios: ${site.seen} na página, ${l.filter((x) => x.it).length} lidos de ${l.length}`, ...(c ? [c.it ? "Um anúncio:" : "Um que não li:", ...LISTING.sample(c.rows)] : [])];
}

// ---------- desenho ----------
function siteBar() {
  const el = $("#sitebar"); if (!el) return;
  const p = site.pick, saved = p && me && trade().buy.find((y) => sameWant(y, p))?.link, can = p && LISTING.isSearch(site.url) && LISTING.clean(site.url) !== saved, host = (() => { try { return new URL(site.url).host; } catch { return "diablo.trade"; } })();
  el.replaceChildren(...[h("button", { className: "ibtn quiet", title: "Voltar", "aria-label": "Voltar", onclick: () => quietly(sitePost({ do: "back" })) }, icon("back", 18)), h("button", { className: "ibtn quiet", title: "Recarregar", "aria-label": "Recarregar", onclick: () => quietly(sitePost({ do: "reload" })) }, icon("again", 18)),
    h("span", { className: "small dim grow" }, host), can && h("button", { className: "small", onclick: siteKeep }, `Guardar busca: ${SLOTS[p.slot]}`), h("button", { className: "ibtn quiet", title: "Abrir no navegador", "aria-label": "Abrir no navegador", onclick: () => quietly(call("/api/open?url=" + encodeURIComponent(LISTING.isOurs(site.url) ? site.url : LISTING.HOME), { method: "POST" })) }, icon("go", 18))].filter(Boolean));
}
function siteOffer(v) {
  const c = site.cards.get(site.on); if (!c) return h("p", { className: "small dim hint" }, site.seen > 0 && ![...site.cards.values()].some((x) => x.it) ? "Vi anúncios nesta página, mas não consegui ler nenhum. Clique em Relatar problema." : "Pare o mouse em um anúncio para comparar com o que você usa.");
  if (!c.it) return h("p", { className: "small dim hint" }, "Não consegui ler este anúncio. Recorte com Win+Shift+S e cole em Meu personagem, aba Comércio.");
  const it = c.it, j = siteJudge(it), o = it.offer;
  return h("article", { className: "item q-" + it.rarity }, j && h("p", { className: "sjudge " + j.c }, j.word), title(it), affixList(it), j?.text && h("p", { className: "small" }, j.text), worthJudge(it),
    h("div", { className: "row dest" }, h("span", { className: "grow" }, o.ask ? [h("span", { className: "small dim" }, "Preço "), h("b", {}, CHAR.goldText(o.ask))] : h("span", { className: "small dim" }, o.offers ? "Aceita propostas" : "Preço: veja no anúncio")),
      me && tryButton(it, v), me && h("button", { onclick: () => closeDeal("buy", called(it), o.ask, () => { const { offer, ...own } = structuredClone(it); me.bag.push(own); const x = trade().buy.find((y) => sameWant(y, site.pick)); if (x && CHAR.slotsOf(it.cat).includes(x.slot)) trade().buy = trade().buy.filter((y) => y !== x); }) }, "Comprei")));
}
function siteList(v) {
  if (!me || !v) return h("p", { className: "small dim hint" }, "Crie o seu personagem e escolha a build que você segue para ver o que procurar e comparar os anúncios. ", h("button", { className: "quiet small", onclick: showChar }, "Meu personagem"));
  const l = siteWants(v); if (!l.length) return h("p", { className: "small dim hint" }, "Você já tem tudo o que dá para comprar nesta etapa.");
  return h("div", { className: "swants" }, l.map((x) => {
    const on = sameWant(x, site.pick), w = x.want, p = CHAR.parts(w);
    return h("div", { className: "swant" + (on ? " on" : "") }, h("button", { "aria-pressed": String(!!on), title: "Buscar no site", onclick: () => siteFind(x) }, itemIcon(w, x.slot), h("span", { className: "grow" }, h("b", { className: "r-" + w.rarity }, CHAR.isUnique(w) ? w.name : SLOTS[x.slot]), h("small", {}, (CHAR.isUnique(w) ? SLOTS[x.slot] : wantTitle(w)) + (x.link ? ", busca guardada" : ""))), icon("hunt", 18)),
      on && !CHAR.isUnique(w) && p.affixes.length > 0 && h("div", { className: "sfil" }, h("small", { className: "dim" }, p.need < p.affixes.length ? `Filtre por ${p.need} destes:` : "Filtre por:"), p.affixes.map((a) => { const t = site.pt ? LISTING.barePt(a.t) : CHAR.bareEn(a); return h("button", { className: "small", title: a.t + ". Clique para copiar o nome como está no site", onclick: () => copy(t, "Copiado: " + t) }, t); })));
  }));
}
function sitePane() {
  const el = $("#sitepane"); if (!el) return; const { v } = me ? target() : {}, top = el.scrollTop;
  el.replaceChildren(h("div", { className: "sone" }, siteOffer(v)), h("h3", { className: "sec" }, "Procurar", v && h("span", { className: "small dim stage" }, v.name)), siteList(v)); el.scrollTop = top;
}
function drawSite() {
  if (site.can === null) { site.can = false; quietly(call("/api/site").then((r) => r.json()).then((j) => { site.can = !!j.ok; if (tool === "site") draw(); })); }
  site.beat ||= Date.now(); const off = !site.can || site.fail, hole = h("div", { id: "sitehole" }, off ? h("div", { className: "snote" }, h("p", {}, "Não consegui abrir o site aqui dentro."), h("button", { className: "primary", onclick: () => quietly(call("/api/open?url=" + encodeURIComponent(LISTING.HOME), { method: "POST" })) }, "Abrir no navegador"))
    : h("p", { className: "snote dim" }, site.nap ? "O site está descansando para não pesar no jogo. Passe o mouse aqui para voltar." : "Abrindo o diablo.trade…"));
  $("#main").replaceChildren(h("section", { className: "market" }, h("div", { id: "sitepane" }), h("div", { className: "sframe" }, h("div", { id: "sitebar", className: "row" }), hole)));
  sitePane(); siteBar(); siteEye.disconnect(); if (!off) { siteEye.observe(hole); siteSync(); siteMarks(); }
}
