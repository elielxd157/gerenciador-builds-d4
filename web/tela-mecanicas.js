"use strict";
// Tela das escolhas próprias da classe: encantamentos do Mago, juramento do Paladino, bênçãos do Druida...
const mechOf = (cls) => cat.mechs?.[cls];
const mechName = (o) => (english.on && o.e ? o.e : o.p);
// Em cada classe, como se fala de pôr uma escolha
const MECH_VERB = ["Encante", "Ative a bênção", "Escolha a técnica", "Escolha a especialização", "Escolha no Livro dos Mortos", "Escolha", "Escolha o juramento", "Escolha"];
const mechWants = (b, v, cls) => (v && b?.cls === cls ? v.mech?.w || [] : []);
const mechStatus = (b, v, who) => MECH.status(mechOf(who.cls), mechWants(b, v, who.cls), who.mech || [], who.level || 0);
const mechIcon = (o) => h("span", { className: "medal-i" }, h("b", { ariaHidden: "true" }, mechName(o)[0]), o.g && picture("d4-tools/images/webp/" + o.g, ""));
const mechSets = (who, ids) => { who.mech = ids; delete who.mechAt; changed(); };
// Espaços do grupo, como no jogo: um círculo para cada escolha, com cadeado no que ainda não abriu
function mechSlots(m, s, who) {
  const g = s.g, lv = who?.level || 0, l = [];
  const put = (o, state, note) => l.push(h("li", { className: "medal " + state }, o ? mechIcon(o) : h("span", { className: "medal-i" }, h("b", {}, state === "lock" ? "🔒" : "")), h("b", { className: "medal-n" }, o ? mechName(o) : state === "lock" ? "Fechado" : who ? "Não marcado" : "Livre"), h("small", {}, note)));
  if (!who) { for (const o of s.want) { const q = MECH.level(o, g, l.length); put(o, "on", q ? `Abre no nível ${q}` : ""); } }
  else {
    for (const o of s.own) put(o, s.want.includes(o) ? "have" : s.want.length ? "extra" : "have", !s.want.length || s.want.includes(o) ? "Você usa" : "Você usa, e a build não pede");
    s.go.forEach((o, i) => put(o, "lack", s.drop[i] ? `Falta: ponha no lugar de ${mechName(s.drop[i])}` : "Falta pôr"));
    for (const { o, q } of s.wait) put(o, "later", q ? `Abre no nível ${q}` : "Falta");
  }
  while (l.length < g.n) { const q = g.q?.[l.length]; who && lv && q > lv ? put(null, "lock", `Abre no nível ${q}`) : put(null, "none", who ? "Clique abaixo no que você usa" : "A build não diz"); }
  return h("ul", { className: "medals" }, l);
}
const mechOdd = (s) => s.odd.length > 0 && h("p", { className: "small warn" }, s.odd.length === 1 ? "O guia traz mais 1 escolha que ainda não sei ler. Confira no guia." : `O guia traz mais ${s.odd.length} escolhas que ainda não sei ler. Confira no guia.`);
// Resumo no alto das Habilidades
function mechStrip(b, v, who) {
  const cls = who ? who.cls : b.cls, m = mechOf(cls); if (!m) return "";
  const s = who ? mechStatus(b, v, who) : MECH.status(m, mechWants(b, v, cls)), all = () => { if (who) ctab = "mech"; else tab = "mech"; draw(); };
  const some = s.groups.filter((g) => g.want.length || g.own.length);
  return h("div", { className: "panel mstrip" }, h("div", { className: "bar-title" }, h("span", {}, m.p), h("button", { className: "link", onclick: all }, "Ver todas as opções")),
    some.length ? h("div", { className: "mgroups" }, some.map((g) => h("div", {}, m.g.length > 1 && h("div", { className: "small dim" }, g.g.p), mechSlots(m, g, who)))) : h("p", { className: "dim", style: "padding:12px 16px" }, who ? "Ainda não sei o que você usa, e a build não diz." : "Esta build não diz o que escolher."));
}
function mechView(b, v, who) {
  const cls = who ? who.cls : b.cls, m = mechOf(cls); if (!m) return h("p", { className: "dim" }, "Sem dados desta classe.");
  const ids = mechWants(b, v, cls), s = who ? mechStatus(b, v, who) : MECH.status(m, ids);
  const flip = (o) => { if (who) return mechSets(who, MECH.toggle(m, who.mech || [], MECH.id(o))); (v.mech ||= { w: [], a: [] }).w = MECH.toggle(m, v.mech.w, MECH.id(o)); save(b); draw(); };
  const card = (o, g) => {
    const want = g.want.includes(o), own = g.own.includes(o), on = who ? own : want, q = MECH.level(o, {}, 0);
    const note = who ? (want && own ? "Você usa, como a build pede" : own ? (g.want.length ? "Você usa, e a build não pede" : "Você usa") : want ? "A build pede e falta" : "") : want ? "A build usa" : "";
    return h("li", {}, h("button", { className: "mopt" + (on ? " on" : "") + (who && want && !own ? " lack" : ""), "aria-pressed": String(on), onclick: () => flip(o) }, mechIcon(o),
      h("span", { className: "grow" }, h("b", {}, mechName(o)), q > 1 && h("span", { className: "small dim" }, ` nível ${q}`), note && h("small", { className: "mnote" }, note), o.d.split("\n").map((t) => h("small", {}, t)))));
  };
  const group = (g) => {
    const first = (o) => g.want.includes(o) || g.own.includes(o), list = g.g.o, by = g.g.t ? g.g.t.map((t, k) => [t, list.filter((o) => (o.t || 0) === k)]) : list.some((o) => o.u) ? m.g[0].o.map((p) => [mechName(p), list.filter((o) => o.u === MECH.id(p))]) : [["", list]];
    return h("section", { className: "panel" }, h("div", { className: "bar-title" }, m.g.length > 1 ? g.g.p : "Todas as opções"), by.map(([t, l]) => h("div", {}, t && h("h4", { className: "msub" }, t), h("ul", { className: "mopts" }, [...l].sort((x, y) => first(y) - first(x)).map((o) => card(o, g))))));
  };
  const need = !ids.length && v && b?.cls === cls, arms = b?.cls === cls ? v?.mech?.a || [] : [];
  return h("section", { className: "stack" },
    h("div", { className: "panel mtop" }, h("h3", { className: "gt" }, m.p), h("p", { className: "small dim" }, m.d), h("div", { className: "mgroups" }, s.groups.map((g) => h("div", {}, m.g.length > 1 && h("div", { className: "small dim" }, g.g.p), mechSlots(m, g, who)))),
      who && s.total > 0 && h("p", { className: "small " + (s.have === s.total ? "better" : "dim") }, s.have === s.total ? "Você já usa tudo o que esta etapa pede." : `Você usa ${s.have} de ${s.total} que esta etapa pede.`)),
    need && (canRefresh(b) ? refreshBox(b, `Esta build ainda não traz: ${m.p}`) : h("p", { className: "dim" }, who ? "A build que você segue não diz o que escolher aqui." : "Esta build não diz o que escolher aqui. Clique nas opções abaixo para anotar.")),
    !v && who && h("p", { className: "dim" }, "Escolha uma build acima para ver o que ela pede."), mechOdd(s),
    arms.length > 0 && h("div", { className: "panel" }, h("div", { className: "bar-title" }, "Arma de cada habilidade"), h("ul", { className: "marms" }, arms.map((x) => h("li", {}, x.n, h("b", {}, MECH.ARSENAL[x.t]))))),
    h("div", { className: "tools", style: "margin:0" }, h("p", { className: "small dim grow" }, who ? (cls ? "Clique no que você usa no jogo para marcar." : "Com o programa acompanhando, abra as Habilidades no jogo e eu leio os dois círculos sozinho. Se eu não ler algum, clique nele aqui.") : "Clique em uma opção para mudar o que a build pede.", m.g.some((g) => g.o.some((o) => o.d.includes("…"))) && " Onde aparece …, o número depende do seu personagem e só o jogo mostra."), enToggle()),
    s.groups.map(group));
}
// O que falta escolher agora, para o Assistente e O que fazer agora. sure: já sei o que a pessoa usa
function mechTodo(b, v, who) {
  const m = v && mechOf(who.cls); if (!m) return null;
  const s = mechStatus(b, v, who), l = s.groups.flatMap((g) => g.go.map((o, i) => ({ o, g: g.g, drop: g.drop[i] }))); if (!l.length) return null;
  const say1 = ({ o, g, drop }) => `${m.g.length > 1 ? g.p + ": " : ""}${mechName(o)}${drop ? `, no lugar de ${mechName(drop)}` : ""}`;
  return { m, l, sure: !!who.mech?.length, title: l.length === 1 ? `${MECH_VERB[who.cls]}: ${say1(l[0])}` : `${m.p}: ${l.length} escolhas para fazer`, text: l.length === 1 ? l[0].o.d.split("\n")[0] : l.map(say1).join("; ") + ".",
    done: () => { let ids = who.mech || []; for (const x of l) { if (x.drop) ids = ids.filter((y) => y !== MECH.id(x.drop)); if (!MECH.wanted(m, ids).list.some((y) => y.o === x.o)) ids = MECH.toggle(m, ids, MECH.id(x.o)); } mechSets(who, ids); } };
}

// ---------- encantamentos lidos da tela do jogo ----------
let enchIcons = null, spellSaw = "";
const pixelsOf = (src, w, k, ...from) => { const c = document.createElement("canvas"); c.width = w; c.height = k; const g = c.getContext("2d", { willReadFrequently: true }); g.imageSmoothingQuality = "high"; g.drawImage(src, ...from, 0, 0, w, k); return g.getImageData(0, 0, w, k); };
// Os ícones vêm do mesmo lugar que os da tela. Os que não chegarem são pedidos de novo na próxima leitura
async function loadEnch() {
  enchIcons ||= new Map();
  await Promise.all(mechOf(0).g[0].o.filter((o) => !enchIcons.has(MECH.id(o))).map(async (o) => {
    const i = new Image(); i.src = `/img/d4-tools/images/webp/${o.g}.webp`;
    try { await i.decode(); enchIcons.set(MECH.id(o), ENCH.model(pixelsOf(i, 64, 64, 0, 0, i.naturalWidth, i.naturalHeight))); } catch { /* sem este ícone, a habilidade dele fica sem leitura */ }
  }));
  return [...enchIcons].map(([id, m]) => ({ id, m }));
}
// Devolve o código de cada um dos dois espaços, ou "" no que não deu para ter certeza. cropped: o recorte que o programa faz ao vivo. p: onde os círculos estão em um print
async function enchantsOf(blob, cropped, p) {
  const b = await createImageBitmap(blob), W = ENCH.AT.w * 2 + 1, H = ENCH.AT.h * 2 + 1;
  if (cropped) return ENCH.pair(pixelsOf(b, W, H, 0, 0, b.width, b.height), await loadEnch());
  return ENCH.pair(pixelsOf(b, W, H, p.x + 0.5 - (ENCH.AT.w + 0.5) * p.k, p.y + 0.5 - (ENCH.AT.h + 0.5) * p.k, W * p.k, H * p.k), await loadEnch());
}
function setEnchants(who, seen) {
  if (who.cls || !seen.some(Boolean)) return "";
  const m = mechOf(0), old = who.mech || [], r = MECH.place(m, old, seen, who.mechAt || []); who.mechAt = r.slots;
  if (r.ids.length === old.length && r.ids.every((x) => old.includes(x))) return "";
  who.mech = r.ids; keep(who); return `Encantamentos: ${r.ids.map((x) => mechName(MECH.find(m, x).o)).join(" e ")}.`;
}
// Ao vivo, só vale se duas imagens seguidas derem o mesmo
async function lookEnchants(blob) {
  const who = me; if (!who || who.cls) return;
  const seen = await enchantsOf(blob, true), k = who.id + seen.join("|"), was = spellSaw; spellSaw = k;
  const t = was === k ? setEnchants(who, seen) : ""; if (t) say("Acompanhando. " + t);
}
