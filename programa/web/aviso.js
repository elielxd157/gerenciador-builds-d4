"use strict";
// Avisos por cima do jogo e o aviso de cada item lido. As escolhas ficam neste computador.
const NOTICE0 = { on: true, item: true, goal: true, stage: true, route: true, corner: "tl", sound: "sino", vol: 60, voice: false, strip: "next", frame: { point: true, goal: true }, level: true, size: 1, when: "", boss: null, once: [], lead: { hell: [5], hellx: [], boss: [15, 5, 0], legion: [5] } };
// boss: só estes chefes; null: todos. once: começos marcados com o sino, um a um. when "game": só com o jogo aberto
const noticePrefs = (() => { try { const p = JSON.parse(localStorage.avisos || "{}"); 
  // Como era guardado antes: um horário por evento, e som e faixa só ligados ou desligados
  for (const [k, v] of Object.entries(p.lead || {})) if (!Array.isArray(v)) p.lead[k] = v == null ? [] : [v];
  if (typeof p.sound === "boolean") p.sound = p.sound ? NOTICE0.sound : ""; if (typeof p.strip === "boolean") p.strip = p.strip ? "all" : NOTICE0.strip;
  // Antes do quadro, o evento só aparecia perto da hora: quem não mexeu nisso passa a ver o próximo
  if (!p.frame && p.strip === "soon") p.strip = NOTICE0.strip;
  return { ...NOTICE0, ...p, lead: { ...NOTICE0.lead, ...p.lead }, frame: { ...NOTICE0.frame, ...p.frame } }; } catch { return structuredClone(NOTICE0); } })();
const saveNotice = () => { localStorage.avisos = JSON.stringify(noticePrefs); };
// Sem o programa na frente, vai por cima do jogo; com ele na frente, basta o aviso da própria tela
async function notice(id, title, text, tone, { secs = 9, sound = false, force = false } = {}) {
  if (!force && (!noticePrefs.on || document.hasFocus())) { if (secs && title && document.hasFocus()) toast(title + ". " + text, 7000); return; }
  await call("/api/notice", { method: "POST", body: JSON.stringify({ id, title, text, tone, secs, corner: noticePrefs.corner, size: noticePrefs.size, sound }) });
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
      base: a.by?.ups?.length ? `${at}: os afixos que vêm com ela são melhores que os do seu. Sobe: ${CHAR.rollList(a.by.ups)}. O aspecto e a têmpera você põe depois.` : `${at}: nos afixos que vêm com ela, chega mais perto da build que o seu. O aspecto e a têmpera você põe depois.`,
      off: `${at}: tem mais da build que o seu, mas trocar desliga o bônus de ${a.by?.off?.need} do conjunto ${a.by?.off?.s.p}.`,
      set: a.one ? `Horádrico: soma 1 no conjunto ${a.set}${a.sure ? ", que você ou a sua build usa" : ""}.` : `Horádrico: traz um efeito do conjunto ${a.set}${a.sure ? ", que você ou a sua build usa" : ""}.`,
      swap: `${at}: ${hits(a.then || { hits: 0, all: 0 })} da build, ${(a.then?.hits || 0) < (a.now?.hits || 0) ? `e o seu tem ${a.now.hits}. Mas ele traz outros que o guia aceita` : "o mesmo tanto que o seu, mas são outros afixos"}. Compare os dois.` }[a.why], "warn"];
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
// Um botão para cada antecedência. O mais comum fica ligado de fábrica
const LEADS = [[60, "1 hora"], [30, "30 min"], [15, "15 min"], [10, "10 min"], [5, "5 min"], [0, "Na hora"]];
const LEAD_NAMES = { hell: "Maré Infernal", hellx: "Maré em Nahantu ou Skovos (expansão)", boss: "Chefe mundial", legion: "Legião" };
function noticeDialog() {
  const p = noticePrefs, msg = h("p", { className: "small dim", role: "status" }), again = () => { evTick(); if (eventsOn) drawEvents(); }, view = h("div", {}), redo = () => view.replaceChildren(framePreview()); redo();
  const chips = (label, opts, has, flip) => h("div", { className: "chips", role: "group", "aria-label": label }, opts.map(([v, t]) => { const b = h("button", { type: "button", "aria-pressed": String(has(v)), onclick: () => { flip(v); saveNotice(); for (const [i, [w]] of opts.entries()) b.parentNode.children[i].setAttribute("aria-pressed", String(has(w))); } }, t); return b; }));
  const flip = (l, v) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]);
  const lead = (k) => h("div", { className: "alead" }, h("b", {}, LEAD_NAMES[k]), chips("Avisar: " + LEAD_NAMES[k], LEADS.filter(([m]) => m < EVENTS.KINDS[k].every / 6e4), (m) => p.lead[k].includes(m), (m) => { p.lead[k] = flip(p.lead[k], m); }),
    k === "boss" && [h("span", { className: "small dim" }, "Quais chefes"), chips("Quais chefes", EVENTS.BOSSES.map((b) => [b, b]), (b) => !p.boss || p.boss.includes(b), (b) => { const l = flip(p.boss || EVENTS.BOSSES, b); p.boss = l.length === EVENTS.BOSSES.length ? null : l; })]);
  const pick = (label, k, opts) => field(label, h("select", { onchange: (e) => { p[k] = e.target.value; saveNotice(); if (k === "sound" && p.sound) quietly(playSound(p.sound, p.vol)); frameNow(); redo(); } }, opts.map(([v, t]) => h("option", { value: v, selected: v === p[k] }, t))));
  dialog(h("div", { className: "stack" }, h("h2", {}, "Avisos e alarmes"),
    h("p", { className: "small dim" }, "Aparecem por cima do jogo, no canto da tela, sem receber cliques. O jogo precisa estar em janela ou em tela cheia sem borda. O programa precisa ficar aberto; pode deixar minimizado."),
    tick("Mostrar avisos por cima do jogo", () => p.on, (x) => { p.on = x; frameNow(); redo(); }), pick("Lugar na tela", "corner", CORNERS),
    h("h3", {}, "Quadro no canto do jogo"), h("p", { className: "small dim" }, "Fica sempre na tela enquanto você joga. Escolha o que ele mostra."), view,
    tick("Próximo ponto de habilidade ou de excelência", () => p.frame.point, (x) => { p.frame.point = x; frameNow(); redo(); }), tick("Meta da sessão", () => p.frame.goal, (x) => { p.frame.goal = x; frameNow(); redo(); }),
    tick("Próxima parada da rota do mapa", () => p.route, (x) => { p.route = x; frameNow(); redo(); }), pick("Eventos", "strip", [["next", "O próximo"], ["soon", "Do primeiro alarme até começar"], ["all", "Os três próximos"], ["", "Nenhum"]]),
    h("h3", {}, "Alarmes de eventos"), h("p", { className: "small dim" }, "Quanto antes avisar. Pode ligar mais de um; todos desligados, não avisa."), ["boss", "hell", "hellx", "legion"].map(lead),
    h("p", { className: "small dim" }, "O nome do chefe é previsão. Para um evento só, use o sino na lista de próximos eventos."),
    h("div", { className: "row" }, pick("Som", "sound", [...Object.entries(SOUND_NAMES), ["", "Sem som"]]), field("Volume", h("input", { type: "range", min: 5, max: 100, step: 5, value: p.vol, onchange: (e) => { p.vol = +e.target.value; saveNotice(); quietly(playSound(p.sound, p.vol)); } }))),
    tick("Falar o alarme em voz alta", () => p.voice, (x) => { p.voice = x; if (x) sayAloud("Pronto. Vou falar os alarmes assim."); }),
    pick("Quando tocar", "when", [["", "Sempre"], ["game", "Só com o jogo aberto"]]),
    h("h3", {}, "Outros avisos"),
    tick("Dizer se guardo ou vendo cada item lido", () => p.item, (x) => { p.item = x; }),
    tick("Avisar quando eu cumprir uma meta", () => p.goal, (x) => { p.goal = x; }),
    tick("Avisar quando meus itens combinarem mais com outra etapa da build", () => p.stage, (x) => { p.stage = x; }),
    tick("Ao subir de nível, dizer onde gastar o ponto", () => p.level, (x) => { p.level = x; }), msg,
    h("div", { className: "end" }, h("button", { onclick: async () => { try { const own = await playSound(p.sound, p.vol); if (p.voice) sayAloud("Alarme de teste"); await notice("teste", "Alarme de teste", "É aqui que os avisos vão aparecer. Volte ao jogo para ver por cima dele.", "boss", { secs: 15, sound: !own, force: true }); msg.textContent = "Mandei um aviso de 15 segundos para o canto da tela."; } catch (e) { msg.textContent = e.message; } } }, "Testar"), h("button", { className: "primary", onclick: () => { close(); again(); } }, "Pronto"))));
}
