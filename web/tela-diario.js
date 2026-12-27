"use strict";
// Meu diário: prêmios de chefe abertos, chaves e a taxa da própria pessoa. Aba da tela Únicos por chefe.
const KEY_NAME = { lair: ["Chave de Covil", "Chaves de Covil"], great: ["Chave de Covil Superior", "Chaves de Covil Superior"], belial: ["Chave de Covil Superior de Belial", "Chaves de Covil Superior de Belial"], astaroth: ["Sigilo de Recrudescimento", "Sigilos de Recrudescimento"], bartuc: ["Bússola das Hordas Infernais", "Bússolas das Hordas Infernais"], moo: ["Costelinha", "Costelinhas"] };
const bossByKey = (k) => uqBosses().find((b) => b.k === k);
const keyOfBoss = (b) => (b.k === "belial" ? "belial" : b.key);
const uniqueById = (id) => cat.uniques.find((x) => x.i.includes(id));
// Contador de uma chave: a pessoa acerta aqui, e cada prêmio aberto desconta
function keyBox(k, small) {
  const n = DIARY.have(me, k), put = (v) => { DIARY.setKeys(me, k, v); changed(); };
  return h("div", { className: "kbox" }, h("span", { className: "grow" + (small ? " small" : "") }, KEY_NAME[k][1]), h("button", { "aria-label": "Tirar uma: " + KEY_NAME[k][0], disabled: !n, onclick: () => put(n - 1) }, "−"),
    h("input", { type: "number", min: 0, max: 9999, value: n, "aria-label": KEY_NAME[k][1], onchange: (e) => put(+e.target.value) }), h("button", { "aria-label": "Somar uma: " + KEY_NAME[k][0], onclick: () => put(n + 1) }, "+"));
}
// Pergunta o que caiu e guarda
function prizeDialog(b) {
  const who = me; if (!who) return toast("Crie um personagem em Meu personagem para usar o diário.");
  const got = new Set(), key = keyOfBoss(b), fits = (x) => x.c & (1 << who.cls), miss = missingUniques(who), real = cat.uniques.filter((x) => x.c), recent = (x) => [...Object.values(who.gear), ...who.bag, ...who.inbox].some((it) => it.name === x.p && it.at > Date.now() - 9e5);
  const order = (l) => l.sort((p, q) => recent(q) - recent(p) || miss.includes(q) - miss.includes(p) || !!fits(q) - !!fits(p) || p.p.localeCompare(q.p, "pt-BR"));
  const mine = order(real.filter((x) => UNIQ.has(b.u, x))), myth = b.m || b === BELIAL ? order(real.filter((x) => UNIQ.from(x).kind === "mythic")) : [];
  const box = h("div", { className: "stack" }), q = h("input", { type: "search", placeholder: "Outro único: nome", "aria-label": "Procurar outro único", oninput: () => draw2() });
  const chip = (x) => h("button", { type: "button", "aria-pressed": String(got.has(x.i[0])), title: x.d, onclick: () => { got.delete(x.i[0]) || got.add(x.i[0]); draw2(); } }, x.p, recent(x) ? h("span", { className: "small ok" }, " lido agora há pouco") : miss.includes(x) && h("span", { className: "small ok" }, " falta na build"));
  const save1 = h("button", { className: "primary", onclick: () => { DIARY.add(who, { boss: b.k, key, got: [...got] }); close(); save(who); draw(); toast(got.size ? `Anotado: ${listOf([...got].map((i) => uniqueById(i).p)).replace(" ou ", " e ")}` : "Anotado: nada da lista desta vez"); } });
  const draw2 = () => {
    const t = fold(q.value.trim()), own = mine.filter(fits), rest = mine.filter((x) => !fits(x)), other = t.length > 1 ? real.filter((x) => fold(x.p + " " + x.e).includes(t)).slice(0, 12) : [...got].map(uniqueById).filter((x) => !mine.includes(x) && !myth.includes(x));
    save1.textContent = got.size ? `Guardar com ${got.size === 1 ? "1 único" : got.size + " únicos"}` : "Não caiu nenhum único";
    box.replaceChildren(own.length ? h("div", { className: "chips" }, own.map(chip)) : "", myth.length ? h("details", { open: myth.some((x) => got.has(x.i[0])) }, h("summary", {}, "Míticos"), h("div", { className: "chips" }, myth.map(chip))) : "", rest.length ? h("details", { open: rest.some((x) => got.has(x.i[0])) }, h("summary", {}, "De outras classes"), h("div", { className: "chips" }, rest.map(chip))) : "", q, other.length ? h("div", { className: "chips" }, other.map(chip)) : "");
    if (t) q.focus();
  };
  draw2();
  const n = DIARY.have(who, key);
  dialog(h("div", { className: "stack" }, h("h2", {}, `Prêmio de ${b.p}`), h("p", { className: "dim" }, `Marque os únicos que caíram para ${who.name}. ` + (n ? `Desconto ${Math.min(n, DIARY.COST[key])} de ${n} ${KEY_NAME[key][n === 1 ? 0 : 1]}.` : "")), box, h("div", { className: "end" }, cancel(), save1)));
}
function drawDiary() {
  if (!me) return h("div", { className: "empty-state" }, h("p", {}, "O diário fica no personagem. Crie um em Meu personagem."), h("button", { className: "primary", onclick: () => showChar() }, "Meu personagem"));
  const hunt = me.hunt || [], st = DIARY.stats(hunt), used = DIARY.spent(hunt), miss = missingUniques(me);
  const all = hunt.length, name = (k) => bossByKey(k)?.p || k, uses = Object.entries(used).map(([k, n]) => `${n} ${KEY_NAME[k][n === 1 ? 0 : 1]}`);
  const wait = miss.map((x) => ({ x, src: UNIQ.from(x) })).filter((o) => o.src.bosses.length).map((o) => ({ ...o, t: DIARY.tries(hunt, o.src.bosses.map((b) => b.k), o.x.i[0]) })).filter((o) => o.t.n);
  return h("div", { className: "ogrid" }, h("section", { className: "stack" }, h("h3", {}, "Minhas chaves"), h("p", { className: "small dim" }, "O programa não lê as chaves do jogo. Acerte o número aqui, e cada prêmio que você anotar desconta sozinho."), Object.keys(KEY_NAME).map((k) => keyBox(k)),
      h("h3", { style: "margin-top:10px" }, "Abri um prêmio"), h("div", { className: "chips" }, uqBosses().map((b) => h("button", { onclick: () => prizeDialog(b) }, b.p)))),
    h("section", { className: "stack" }, !all ? h("div", { className: "empty-state" }, h("p", {}, "Nenhum prêmio anotado. Depois de vencer um chefe e abrir o prêmio, clique no nome dele ao lado.")) : [
      h("p", {}, h("b", {}, all === 1 ? "1 prêmio aberto" : all + " prêmios abertos"), uses.length ? `. Gastou ${listOf(uses).replace(" ou ", " e ")}.` : "."),
      h("table", { className: "otab" }, h("thead", {}, h("tr", {}, ["Chefe", "Prêmios", "Com algum único", "O que caiu"].map((t) => h("th", {}, t)))), h("tbody", {}, st.map((s) => h("tr", {}, h("td", {}, h("button", { className: "link", onclick: () => { uqTab = ""; uqBoss = s.b; uqQ = ""; draw(); } }, name(s.b))), h("td", {}, s.n), h("td", {}, DIARY.rate(s.hit, s.n)), h("td", { className: "small" }, Object.entries(s.items).sort((a, b) => b[1] - a[1]).map(([i, n]) => (uniqueById(i)?.p || i) + (n > 1 ? ` (${n})` : "")).join(", ") || "Nada ainda"))))),
      st.some((s) => s.n < DIARY.FEW) && h("p", { className: "small dim" }, `A porcentagem aparece a partir de ${DIARY.FEW} prêmios do mesmo chefe. Com menos que isso, a sorte de um dia muda tudo.`),
      wait.length > 0 && h("div", {}, h("h3", {}, "O que falta na build"), wait.map((o) => h("p", { className: "small" }, h("b", {}, o.x.p), o.t.hit ? `: caiu em ${DIARY.rate(o.t.hit, o.t.n)} prêmios.`.replace(/( \(.*\)) prêmios/, " prêmios$1") : `: ainda não veio em ${o.t.n === 1 ? "1 prêmio" : o.t.n + " prêmios"} de ${listOf(o.src.bosses.map((b) => b.p)).replace(" ou ", " e ")}.`))),
      h("h3", {}, "Últimos prêmios"), h("table", {}, h("tbody", {}, hunt.slice(-15).reverse().map((e) => h("tr", {}, h("td", { className: "dim small", style: "white-space:nowrap" }, when(e.at)), h("td", {}, name(e.b)), h("td", { className: "small" }, e.got.length ? e.got.map((i) => uniqueById(i)?.p || i).join(", ") : h("span", { className: "dim" }, "Nenhum único")),
        h("td", { style: "text-align:right" }, h("button", { className: "quiet small", "aria-label": `Apagar o prêmio de ${name(e.b)}`, onclick: () => { DIARY.remove(me, e.id); changed(); toast("Apagado" + (e.paid ? ", e as chaves voltaram" : "")); } }, "Apagar"))))))]));
}
