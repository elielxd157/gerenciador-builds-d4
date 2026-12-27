"use strict";
// Avisos por cima do jogo e o aviso de cada item lido. As escolhas ficam neste computador.
const NOTICE0 = { on: true, item: true, goal: true, stage: true, corner: "tl", sound: true, strip: false, lead: { hell: 5, hellx: null, boss: 15, legion: 5 } };
const noticePrefs = (() => { try { const p = JSON.parse(localStorage.avisos || "{}"); return { ...NOTICE0, ...p, lead: { ...NOTICE0.lead, ...p.lead } }; } catch { return structuredClone(NOTICE0); } })();
const saveNotice = () => { localStorage.avisos = JSON.stringify(noticePrefs); };
// Sem o programa na frente, vai por cima do jogo; com ele na frente, basta o aviso da própria tela
async function notice(id, title, text, tone, { secs = 9, sound = false, force = false } = {}) {
  if (!force && (!noticePrefs.on || document.hasFocus())) { if (secs && title && document.hasFocus()) toast(title + ". " + text, 7000); return; }
  await call("/api/notice", { method: "POST", body: JSON.stringify({ id, title, text, tone, secs, corner: noticePrefs.corner, sound: sound && noticePrefs.sound }) });
}
const quietly = (p) => p.catch((e) => console.error(e));

// Frases do aviso de um item, a partir do que CHAR.advise concluiu
function adviceText(a) {
  const at = SLOTS[a.slot] || "", hits = (c) => `${c.hits} de ${c.all} ${c.all === 1 ? "afixo" : "afixos"}`, now = a.worn ? ` O atual tem ${a.now.hits}.` : "";
  switch (a.kind) {
    case "better": if (a.by.ups.length) return ["Guardar: números maiores que o seu", `${at}: ${hits(a.then)} da build, como o atual. Sobe: ${CHAR.rollList(a.by.ups)}.`, "good"];
      return ["Guardar: melhor que o seu", `${at}: ${hits(a.then)} da build${a.then.name && !a.now.name ? " e o poder certo" : ""}.${now}`, "good"];
    case "first": return ["Guardar: serve para a build", `${at}: ${hits(a.then)}. Ainda não li o que você usa aí.`, "good"];
    case "other": return ["Guardar para outra etapa", `Não melhora a etapa de agora. Serve para ${a.build}.`, "warn"];
    case "look": return ["Olhe antes de vender", { unique: "É único. Não melhora as suas builds, mas pode ter valor.", ga: "Tem afixo maior. Não melhora as suas builds, mas pode ter valor.", power: `Tem poder ${a.power?.[0]} e o seu tem ${a.power?.[1]}. Nos afixos da build, não melhora.`,
      rolls: a.by?.weak ? `${at}: os números dos afixos são maiores, mas a peça tem poder ${a.by.weak[0]} e a sua tem ${a.by.weak[1]}.` : `${at}: os mesmos afixos da build. Sobe: ${CHAR.rollList(a.by?.ups || [])}. Desce: ${CHAR.rollList(a.by?.downs || [])}.`,
      aspect: `${at}: tem o mesmo ${a.uniq ? "poder" : "aspecto"} que o seu e os mesmos afixos da build, mas não li o número ${a.unread === "worn" ? "da peça que você usa: pare o mouse nela" : "desta: compare no jogo"}.`,
      swap: `${at}: ${hits(a.then || { hits: 0, all: 0 })} da build, o mesmo tanto que o seu, mas são outros afixos. Compare os dois.` }[a.why], "warn"];
    case "sell": return ["Pode vender", a.then ? a.worn && a.then.hits && a.by.way === "same" ? `${at}: igual ao seu no que a build pede.` : a.worn && a.by.downs.length ? `${at}: o mesmo da build, com números menores que os do seu. Desce: ${CHAR.rollList(a.by.downs)}.` : `${at}: ${hits(a.then)} da build.${now}` : "Não serve para nenhuma build salva.", "bad"];
  }
  return null;
}
// O que não serve para usar ainda pode trazer um aspecto pedido
const adviceFor = (who, it, a) => (a.kind === "sell" && cxAdvice(who, it)) || adviceText(a);
const otherStages = (who, v) => builds.filter((x) => x.cls === who.cls).flatMap((x) => x.variants.filter((y) => y !== v && Object.keys(y.gear).length).map((y) => ({ name: `${x.name}, ${y.name}`, gear: y.gear })));
// Depois de ler um item que não está em uso, diz o que fazer com ele
async function tellItem(who, p, it) {
  if (!noticePrefs.on || !noticePrefs.item || p.eq || Object.values(who.gear).some((x) => CHAR.covers(x, it))) return;
  const { v } = target(who), a = CHAR.advise(it, who.gear, v && Object.keys(v.gear).length ? v.gear : null, otherStages(who, v)), t = adviceFor(who, it, a); if (!t) return;
  // "Pode vender" só sai se duas leituras, em tamanhos diferentes, derem o mesmo item
  if (a.kind === "sell" && !(p.sure ?? CHAR.agree(it, CHAR.parseItem(await p.read(0.82), index())))) return notice("item", "Não li esse item direito", "Tire o mouse dele e pare de novo.", "bad", { secs: 5 });
  return notice("item", `${t[0]}`, `${called(it)}. ${t[1]}`, t[2], { secs: 9 });
}

const CORNERS = [["tl", "Em cima, à esquerda"], ["tr", "Em cima, à direita"], ["bl", "Embaixo, à esquerda"], ["br", "Embaixo, à direita"]];
const tick = (label, get, set) => h("label", { className: "own-l" }, h("input", { type: "checkbox", checked: get(), onchange: (e) => { set(e.target.checked); saveNotice(); } }), label);
function noticeDialog() {
  const p = noticePrefs, msg = h("p", { className: "small dim", role: "status" }), again = () => { if (eventsOn) drawEvents(); };
  const lead = (k, label) => h("label", { className: "row" }, h("span", { className: "grow" }, label), h("select", { "aria-label": "Aviso: " + label, onchange: (e) => { p.lead[k] = e.target.value === "" ? null : +e.target.value; saveNotice(); } },
    [["", "Não avisar"], [0, "Quando começar"], [5, "5 min antes"], [10, "10 min antes"], [15, "15 min antes"], [30, "30 min antes"], [60, "1 hora antes"]].filter(([m]) => m === "" || m < EVENTS.KINDS[k].every / 6e4).map(([m, t]) => h("option", { value: m, selected: String(p.lead[k] ?? "") === String(m) }, t))));
  dialog(h("div", { className: "stack" }, h("h2", {}, "Avisos por cima do jogo"),
    h("p", { className: "small dim" }, "Aparecem no canto da tela, sem receber cliques e sem mexer no jogo. O jogo precisa estar em janela ou em tela cheia sem borda. Com este programa na frente, o aviso sai aqui mesmo."),
    tick("Mostrar avisos por cima do jogo", () => p.on, (x) => { p.on = x; stripNow(); }),
    tick("Dizer se guardo ou vendo cada item lido", () => p.item, (x) => { p.item = x; }),
    tick("Avisar quando eu cumprir uma meta", () => p.goal, (x) => { p.goal = x; }),
    tick("Avisar quando meus itens combinarem mais com outra etapa da build", () => p.stage, (x) => { p.stage = x; }),
    tick("Deixar os próximos eventos sempre à vista", () => p.strip, (x) => { p.strip = x; stripNow(); }),
    tick("Tocar um som nos avisos de evento", () => p.sound, (x) => { p.sound = x; }),
    field("Lugar na tela", h("select", { onchange: (e) => { p.corner = e.target.value; saveNotice(); stripNow(); } }, CORNERS.map(([k, t]) => h("option", { value: k, selected: k === p.corner }, t)))),
    h("h3", {}, "Avisar dos eventos"), lead("hell", "Maré Infernal"), lead("hellx", "Maré Infernal em Nahantu ou Skovos (expansão)"), lead("boss", "Chefe mundial"), lead("legion", "Legião"),
    h("p", { className: "small dim" }, "Os avisos só saem com este programa aberto. Pode deixar minimizado."), msg,
    h("div", { className: "end" }, h("button", { onclick: async () => { try { await notice("teste", "Aviso de teste", "É aqui que os avisos vão aparecer. Volte ao jogo para ver por cima dele.", "good", { secs: 15, sound: true, force: true }); msg.textContent = "Mandei um aviso de 15 segundos para o canto da tela."; } catch (e) { msg.textContent = e.message; } } }, "Testar aviso"), h("button", { className: "primary", onclick: () => { close(); again(); } }, "Pronto"))));
}
