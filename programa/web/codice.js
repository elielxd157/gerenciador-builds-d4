"use strict";
// Aspectos que o personagem já tem no Códice do Poder. Só entra o que a pessoa marca, ou o que o jogo prova:
// um aspecto impresso em uma peça sai sempre do Códice.
let cxQ = "", cxShow = "";
const cxOf = (n) => (typeof n === "string" ? (n.startsWith("Aspecto: ") ? byName(cat.aspects, n.slice(9)) || null : null) : n || null);
const cxHas = (who, n) => { const x = cxOf(n); return !!x && (who.codex || []).some((id) => x.i.includes(id)); };
function cxPut(who, n, on = true) {
  const x = cxOf(n); if (!x || cxHas(who, x) === on) return false;
  who.codex = (who.codex || []).filter((id) => !x.i.includes(id)); if (on) who.codex.push(x.i[0]);
  if (!on && who.codexN) delete who.codexN[x.i[0]];
  return true;
}
// A força do aspecto de uma peça, na medida das peças comuns: no colar e na arma de duas mãos o jogo aumenta o número. null: não sei
function cxPow(it) {
  const x = it?.rarity === "legendary" && !isCharm(it) && cxOf(it.name), i = x && x.n ? x.n.findIndex((v) => v && v.length === 2) : -1, e = i >= 0 && it.pw?.[i]; if (!e) return null;
  const f = e.length === 3 && x.n[i][0] ? e[1] / x.n[i][0] : 0, k = [1, 1.5, 2].find((q) => Math.abs(f - q) < 0.04) || (POWER.more(it.cat, it.type) ? 0 : 1);
  return k ? Math.round((e[0] / k) * 100) / 100 : null;
}
const cxNum = (who, x) => (cxHas(who, x) && who.codexN?.[x.i[0]]) || null; // o número guardado no Códice, quando o programa viu a peça que foi para lá
const cxSay = (x, n) => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + (x.d.split("#")[x.n.findIndex((v) => v && v.length === 2) + 1]?.[0] === "%" ? "%" : "");
// Desmanchou ou imprimiu a peça: o Códice fica com o aspecto, sempre no número maior. Só diz o número quando já se sabia o de lá
function cxTake(who, it) {
  const x = cxOf(it.name), had = cxHas(who, x), was = cxNum(who, x), n = cxPow(it), put = cxPut(who, x);
  if (n && (!had || (was && n > was))) { who.codexN = { ...who.codexN, [x.i[0]]: n }; return true; }
  return put;
}
// Desmanchar esta peça melhora o Códice? "strong": sim, k é o número que a pessoa tem hoje; "ask": falta saber o número de hoje
function cxStrong(who, it) {
  const n = cxPow(it), x = n && cxOf(it.name); if (!x) return null;
  const worn = Object.values(who.gear).filter((o) => o.name === it.name && o !== it), on = worn.map(cxPow), saved = cxNum(who, x), best = Math.max(saved || 0, ...on.map((q) => q || 0));
  if ((!worn.length && !cxHas(who, x)) || best >= n) return null;
  return { kind: on.includes(null) || (cxHas(who, x) && !saved) ? "ask" : "strong", x, n, k: best, worn: worn[0] || null };
}
// O aspecto do item, quando ele ainda não está no Códice
const cxNew = (who, it) => { const x = it.rarity === "legendary" && !isCharm(it) && cxOf(it.name); return x && !cxHas(who, x) ? x : null; };
// Peça da lista de onde dá para tirar o aspecto: não vale a que está no corpo
const cxDonor = (who, x) => who.bag.find((it) => !it.sale && !it.gone && cxNew(who, it) === x) || null;
// A peça virou lendária, ou trocou de aspecto: a pessoa imprimiu, e então o aspecto está no Códice
const cxPrinted = (old, it) => !!old && it.rarity === "legendary" && !!cxOf(it.name) && (old.rarity === "rare" || (old.rarity === "legendary" && !!cxOf(old.name) && old.name !== it.name));
// Espaços em que alguma build da classe pede este aspecto
function cxAsked(who, x) {
  const { v } = target(who), name = "Aspecto: " + x.p, has = (g) => Object.entries(g).filter(([, w]) => w.name === name).map(([s]) => s), now = v ? has(v.gear) : [];
  return { now, any: now.length > 0 || builds.some((b) => b.cls === who.cls && b.variants.some((y) => has(y.gear).length)) };
}
// Conselho para a peça que não serve para usar mas traz um aspecto pedido: vender perderia o aspecto
function cxAdvice(who, it) {
  const s = cxStrong(who, it);
  if (s && cxAsked(who, s.x).any) return s.kind === "strong" ? ["Não venda: desmanche", `O aspecto ${s.x.p} desta peça é mais forte: ${cxSay(s.x, s.n)}, e o seu é ${cxSay(s.x, s.k)}. Desmanche no Ferreiro para o Códice guardar o número maior${s.worn ? " e imprima de novo na sua peça" : ""}.`, "good"]
    : ["Compare o aspecto antes de vender", `${s.x.p} com ${cxSay(s.x, s.n)}. ${s.worn && !cxPow(s.worn) ? `Ainda não li o número do seu: pare o mouse em ${called(s.worn)}, que está em uso.` : "Veja o número no Códice do jogo: se o de lá for menor, desmanche a peça em vez de vender."}`, "warn"];
  const x = cxNew(who, it); if (!x) return null;
  const a = cxAsked(who, x); if (!a.any || Object.values(who.gear).some((o) => o.name === it.name)) return null;
  return ["Não venda: desmanche", `A ${a.now.length ? "sua build" : "build de outra etapa"} pede o aspecto ${x.p}. ${who.codex?.length ? "Ele não está" : "Se ele ainda não está"} no seu Códice${who.codex?.length ? ". Desmanche" : ", desmanche"} no Ferreiro para guardar.`, "good"];
}
// Print da tela do Códice no jogo. O programa só mostra o que achou: a tela também lista os que a pessoa ainda não tem, então quem marca é ela
let cxSeen = null, cxBusy = false;
function cxRead(files) {
  const l = [...files].filter((f) => !f.type || f.type.startsWith("image/")), who = me; if (!l.length || !who || cxBusy) return;
  cxBusy = true; say(l.length > 1 ? `Lendo ${l.length} prints…` : "Lendo o print…"); draw();
  queue = queue.then(async () => {
    const asp = cat.aspects.filter((x) => x.c & (1 << who.cls)), got = new Set(cxSeen?.who === who.id ? cxSeen.list : []), old = got.size; let bad = 0, self = 0;
    for (const f of l) { try { const t = await PRINT.texts(f); if (t.some((x) => /gerenciador de builds/i.test(x))) self++; else for (const x of CODEXSCAN.find(t, asp)) got.add(x); } catch (e) { console.error(e); bad++; } }
    cxBusy = false; const list = [...got].filter((x) => !cxHas(who, x)), n = got.size - old;
    cxSeen = list.length ? { who: who.id, list, pick: new Set([...(cxSeen?.pick || [])].filter((x) => list.includes(x))) } : null;
    say(bad === l.length ? "Não consegui ler esta imagem." : self === l.length ? "Este print é deste programa. Preciso do print do jogo, com o Códice do Poder aberto." : list.length ? "" : got.size ? "Os aspectos deste print já estão marcados." : `Não achei nome de aspecto de ${CLASSES[who.cls]} neste print. Abra o Códice do Poder no jogo e tire o print da tela inteira.`, !got.size || self === l.length);
    if (!n && list.length && !self) say("Nenhum aspecto novo neste print.");
    if (charOn) draw();
  });
}
function cxScanBox() {
  const s = cxSeen?.who === me.id ? cxSeen : null;
  const n = () => s.pick.size, save1 = h("button", { className: "primary", onclick: () => { const c = n(); for (const x of s.pick) cxPut(me, x); cxSeen = null; changed(); toast(c === 1 ? "1 aspecto marcado" : `${c} aspectos marcados`); } }), upd = () => { save1.textContent = n() ? `Marcar ${n()} no Códice` : "Marcar no Códice"; save1.disabled = !n(); };
  const box = h("div", { className: "read", id: "cxscan" }, h("div", { className: "row" }, h("b", { className: "grow" }, "Ler do print do jogo")),
    !s && h("p", { className: "small dim" }, "Abra o Códice do Poder no jogo, aperte Win+Shift+S, recorte a tela inteira e aperte Ctrl+V aqui. Role a lista e repita para ler o resto."),
    s && h("div", { className: "stack" }, h("p", {}, `Achei ${s.list.length === 1 ? "1 aspecto que ainda não está marcado" : s.list.length + " aspectos que ainda não estão marcados"}. Escolha os que estão acesos no jogo: os apagados você ainda não tem.`),
      h("div", { className: "cxs" }, s.list.map((x) => h("label", { className: "cx" }, h("input", { type: "checkbox", checked: s.pick.has(x), onchange: (e) => { s.pick[e.target.checked ? "add" : "delete"](x); upd(); } }), h("div", {}, h("b", {}, x.p), h("p", { className: "small dim" }, POWER.text(x.d, x.n)))))),
      h("div", { className: "row" }, save1, h("button", { onclick: () => { s.pick = new Set(s.list); draw(); } }, "Escolher todos"), h("button", { className: "quiet", onclick: () => { cxSeen = null; draw(); } }, "Descartar"))));
  if (s) upd(); return box;
}
function codexView(b, v) {
  const asp = cat.aspects.filter((x) => x.c & (1 << me.cls)), have = asp.filter((x) => cxHas(me, x)).length, mark = (x, on) => { cxPut(me, x, on); changed(); };
  const line = (x, more) => h("label", { className: "cx" + (cxHas(me, x) ? " on" : "") }, h("input", { type: "checkbox", checked: cxHas(me, x), onchange: (e) => mark(x, e.target.checked) }), h("div", {}, h("b", {}, x.p), cxNum(me, x) && h("span", { className: "roll", title: "O maior número que o programa viu ir para o seu Códice" }, " " + cxSay(x, cxNum(me, x))), more && h("span", { className: "small dim" }, " " + more), h("div", { className: "small dim" }, POWER.text(x.d, x.n))));
  const want = new Map(); if (v) for (const [s, g] of Object.entries(v.gear)) { const x = cxOf(g.name); if (x) want.set(x, [...(want.get(x) || []), SLOTS[s]]); }
  const miss = [...want.keys()].filter((x) => !cxHas(me, x)).length;
  const loose = me.bag.map((it) => { const s = cxStrong(me, it); return { it, s, x: cxNew(me, it) || (s?.kind === "strong" && s.x) }; }).filter((r) => r.x && !r.it.sale), list = h("div", { className: "cxs" });
  function fill() {
    const q = fold(cxQ.trim()), l = asp.filter((x) => (!cxShow || cxHas(me, x) === (cxShow === "have")) && (!q || fold([x.p, x.e, x.d].join(" ")).includes(q))).sort((a, z) => a.p.localeCompare(z.p, "pt"));
    list.replaceChildren(...l.slice(0, 60).map((x) => line(x)), l.length > 60 ? h("p", { className: "small dim" }, `E mais ${l.length - 60}. Escreva parte do nome ou do efeito para achar.`) : l.length ? "" : h("p", { className: "small dim" }, "Nenhum aspecto com esse texto."));
  }
  fill();
  return h("section", { className: "stack codex" },
    h("p", { className: "dim" }, "Marque os aspectos que você já tem no Códice do Poder do jogo. Com isso o Assistente diz quais você já pode imprimir e não manda procurar o que você tem."),
    cxScanBox(),
    want.size > 0 && h("div", {}, h("h3", { className: "sec" }, miss ? `A sua build pede ${want.size}, e ${miss === 1 ? "falta 1" : "faltam " + miss}` : `A sua build pede ${want.size}, e você tem todos`), h("div", { className: "cxs" }, [...want].map(([x, s]) => line(x, "em " + names2(s))))),
    loose.length > 0 && h("div", {}, h("h3", { className: "sec" }, "No seu inventário, para desmanchar"), h("p", { className: "small dim" }, "Aspectos que ainda não estão no Códice, ou mais fortes que o seu. Desmanche a peça no Ferreiro e o aspecto dela vai para lá."),
      h("table", {}, h("tbody", {}, loose.map(({ it, x, s }) => h("tr", {}, h("td", {}, h("b", {}, x.p), cxAsked(me, x).now.length > 0 && h("span", { className: "small better" }, " a build pede"), s?.kind === "strong" && h("span", { className: "small" }, ` ${cxSay(x, s.n)}, e o seu é ${cxSay(x, s.k)}`)), h("td", { className: "small dim" }, called(it)),
        h("td", { style: "text-align:right" }, h("button", { onclick: () => { cxTake(me, it); me.bag.splice(me.bag.indexOf(it), 1); changed(); toast(`${x.p} está no Códice`); } }, "Já desmanchei"))))))),
    h("div", {}, h("h3", { className: "sec" }, `Todos os de ${CLASSES[me.cls]}: ${have} de ${asp.length}`),
      h("div", { className: "row" }, h("input", { type: "search", className: "grow", value: cxQ, placeholder: "Nome ou efeito do aspecto", "aria-label": "Buscar no Códice", oninput: (e) => { cxQ = e.target.value; fill(); } }),
        h("select", { "aria-label": "Mostrar", onchange: (e) => { cxShow = e.target.value; fill(); } }, [["", "Todos"], ["have", "Os que tenho"], ["miss", "Os que faltam"]].map(([k, t]) => h("option", { value: k, selected: cxShow === k }, t)))), list));
}
