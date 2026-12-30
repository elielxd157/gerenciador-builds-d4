"use strict";
// Aba Conversar e perguntas por cima do jogo. Quem responde é o programa, na hora, com o que ele sabe (dados-ia.js).
// A IA entra quando a pessoa pede. Ela roda no próprio computador, com o motor que o programa instala.
// Quem já tem o Ollama com um modelo pode continuar usando o dele.
const ai = { st: null, old: null, ctl: null, live: null, poll: 0, warm: "", rest: 0 };
const iaPrefs = (() => { const d = { model: "", gpu: false, key: "F9", voice: false, wake: false }; try { return { ...d, ...JSON.parse(localStorage.ia || "{}") }; } catch { return d; } })();
const saveIa = () => { localStorage.ia = JSON.stringify(iaPrefs); };
const iaHave = () => (ai.st?.models || []).filter((m) => m.have);
const iaModel = () => iaHave().find((m) => m.id === iaPrefs.model) || iaHave()[0] || null;
const iaSource = () => (iaModel() ? "own" : ai.old?.length ? "ollama" : "");
const redrawChat = () => { if (charOn && me && ctab === "chat" && !$("#dlg").open && !($("#main").contains(document.activeElement) && document.activeElement.tagName === "TEXTAREA" && document.activeElement.value)) draw(); };
const iaPost = (what, body) => call("/api/ia/" + what, { method: "POST", ...(body && { body: JSON.stringify(body) }) });

// ---------- motor ----------
async function iaRefresh() {
  const was = JSON.stringify([ai.st?.state, ai.st?.job, ai.st?.step, ai.st?.err, iaHave().map((m) => m.id)]);
  try { ai.st = await (await call("/api/ia/status")).json(); } catch { ai.st ||= { models: [], state: "", job: "", works: false }; }
  if (!iaModel() && !ai.old) { try { ai.old = ((await (await call("/api/ai/tags")).json()).models || []).map((m) => m.name).filter((n) => !/embed/i.test(n)); } catch { ai.old = []; } }
  if (JSON.stringify([ai.st.state, ai.st.job, ai.st.step, ai.st.err, iaHave().map((m) => m.id)]) !== was) redrawChat(); else if (ai.st.job) paintLoad();
  // De olho enquanto algo está acontecendo
  clearTimeout(ai.poll); if (ai.st.job || ai.st.state === "ligando") ai.poll = setTimeout(iaRefresh, 700);
  return ai.st;
}
async function iaInstall(id) {
  try { await iaPost("install?m=" + id); iaPrefs.model = id; saveIa(); } catch (e) { ai.st.err = e.message; redrawChat(); }
  for (await iaRefresh(); ai.st.job; ) await new Promise((r) => setTimeout(r, 500));
  if (!ai.st.err && iaModel()) { toast("IA instalada"); iaKey(); quietly(iaWake()); }
}
const NOAI = "A IA não está instalada. Instale em Meu personagem, Conversar.";
// Liga, se preciso, e espera ficar pronta
async function iaReady() {
  const m = iaModel(); if (!m) throw new Error(NOAI);
  if (ai.st.state !== "pronta" || ai.st.model !== m.id || ai.st.gpu !== iaPrefs.gpu) await iaPost(`start?m=${m.id}&gpu=${iaPrefs.gpu ? 1 : 0}`);
  for (await iaRefresh(); ai.st.state === "ligando"; ) { await new Promise((r) => setTimeout(r, 250)); await iaRefresh(); }
  if (ai.st.state !== "pronta") throw new Error(ai.st.err || "A IA não ligou.");
}
const iaHead = () => [{ role: "system", content: RULES + "\n\n" + iaCore() }];
// Com outra tela aberta, vale o último personagem usado
const iaMe = () => (me ||= chars.find((c) => c.id === localStorage.char) || chars[0] || null);
// Deixa lida a parte que não muda, para a primeira resposta vir mais rápido
async function iaWake() {
  if (!ai.st) await iaRefresh();
  if (iaSource() !== "own" || !iaMe()) return;
  await iaReady(); const head = iaHead(), k = ai.st.model + head[0].content; if (ai.warm === k || ai.ctl) return;
  ai.warm = k; await iaTalk([...head, { role: "user", content: "Oi." }], { max: 1 });
}
const iaStop = async () => { ai.warm = ""; await iaPost("stop"); await iaRefresh(); };
// A tecla só fica reservada, e a escuta só roda, com a IA instalada ou acompanhando o jogo
const iaListen = () => !!iaSource() || !!watching;
function iaKey() { const on = iaListen(); quietly(iaPost("key?k=" + (on ? iaPrefs.key : ""))); if (on && !ai.hear) iaHear(); }

// Lê respostas em pedaços: uma linha JSON por pedaço (Ollama) ou "data: {...}" (motor próprio)
async function lines(res, each) {
  const rd = res.body.getReader(), dec = new TextDecoder(); let buf = "";
  for (;;) {
    const { done, value } = await rd.read();
    buf += done ? "\n" : dec.decode(value, { stream: true });
    const parts = buf.split("\n"); buf = parts.pop();
    for (const p of parts) { const l = p.replace(/^data:\s*/, "").trim(); if (!l || l === "[DONE]" || l[0] === ":") continue; const j = JSON.parse(l); if (j.error) throw new Error(String(j.error.message || j.error)); each(j); }
    if (done) return;
  }
}
async function iaTalk(messages, { schema, max = 500, signal, each = () => {} } = {}) {
  // Parada há 5 minutos, desliga e devolve a memória ao jogo
  clearTimeout(ai.rest); ai.rest = setTimeout(() => { if (!ai.ctl && !(iaPrefs.wake && watching)) quietly(iaStop()); }, 3e5);
  if (iaSource() === "ollama") return lines(await call("/api/ai/chat", { method: "POST", signal, body: JSON.stringify({ model: ai.old.includes(iaPrefs.old) ? iaPrefs.old : ai.old[0], stream: true, think: false, keep_alive: "10m", format: schema, messages, options: { num_ctx: 12288, temperature: schema ? 0 : 0.2, num_predict: max, ...(localStorage.aiCpu === "1" ? { num_gpu: 0 } : {}) } }) }), (j) => { if (j.message?.content) each(j.message.content); });
  return lines(await call("/api/ia/chat", { method: "POST", signal, body: JSON.stringify({ messages, stream: true, temperature: schema ? 0 : 0.2, max_tokens: max, cache_prompt: true, ...(schema && { response_format: { type: "json_schema", json_schema: { name: "r", schema } } }) }) }), (j) => { const t = j.choices?.[0]?.delta?.content; if (t) each(t); });
}

// ---------- perguntar ----------
// As duas últimas trocas, sem a pergunta de agora. deep: a de agora já tem resposta do programa, que também vai
const past = (chat, deep) => chat.slice(deep ? -4 : -5, deep ? undefined : -1).map(({ role, content }) => ({ role, content }));
// A IA só propõe; quem confirma é a pessoa.
function proposal(kind, n, steps) {
  const s = steps[n - 1];
  if (!s) return null;
  if (kind === "done" && stepText(s)[2]) return { label: `Marcar como feito: ${stepText(s)[0]}?`, run: () => { stepDone(s); toast("Passo concluído"); } };
  if (kind === "buy" && s.want && ["hunt", "better"].includes(s.kind) && s.want.rarity !== "mythic") return { label: `Pôr na lista de compras: ${CHAR.isUnique(s.want) ? s.want.name : "item lendário"} para ${SLOTS[s.slot]}?`, run: () => { wantToBuy(s.slot, s.want); changed(); toast("Está em Comércio, Quero comprar"); } };
  return null;
}
// A IA só entra quando a pessoa pede: no botão, ou começando a pergunta com "IA". Pequena, ela junta coisas que não têm a ver
// "ia fazer a maré hoje" é o verbo ir
const toIA = (t) => t.match(/^ia(?:\s*[,:]\s*|\s+(?!\S*[aei]r\b))(\S.{2,})$/is)?.[1] || "";
// over: perguntou por cima do jogo; tell recebe o texto conforme ele chega; deep: quer a IA mesmo com resposta na hora
async function ask(text, { over = false, deep = false, tell = () => {} } = {}) {
  text = text.trim().slice(0, 2000); if (ai.ctl || !text) return "";
  const who = me, chat = (who.chat ||= []), before = chat.findLast((m) => m.role === "user")?.content || "";
  if (!deep) chat.push({ role: "user", content: text }); if (chat.length > 40) chat.splice(0, chat.length - 40);
  // "já equipei o elmo": a IA só diz de qual passo a pessoa fala
  const forced = toIA(text), mark = !over && !deep && !forced && !!iaSource() && !!CHAR.wish(text) && iaSteps(who).length > 0;
  const now = !deep && !forced && !mark && iaDirect(text, { who, before });
  if (now) { ai.live = null; chat.push({ role: "assistant", content: now, d: 1 }); save(who); redrawChat(); scrollChat(); return now; }
  save(who); text = forced || text;
  const live = (ai.live = { who, text: "", cards: [], err: "" }); ai.ctl = new AbortController(); const { signal } = ai.ctl;
  redrawChat(); scrollChat(); let own = "";
  try {
    if (iaSource() !== "ollama") await iaReady();
    const f = iaFacts(text, { who, before }), kind = mark ? CHAR.wish(text) : "", head = iaHead();
    if (kind) {
      let out = "";
      await iaTalk([...head, { role: "user", content: `${f.text}\n\nA pessoa disse: "${text}"\nDe qual número da lista PRÓXIMOS PASSOS DO EQUIPAMENTO ela está falando? Compare o item ou o espaço citado. Se não for nenhum, responda 0.` }],
        { schema: { type: "object", properties: { numero: { type: "integer" } }, required: ["numero"] }, max: 30, signal, each: (t) => { out += t; } });
      let n = 0; try { n = JSON.parse(out).numero; } catch {}
      const p = proposal(kind, n, f.steps); if (p) live.cards.push(p);
    }
    // As perguntas anteriores vão sem os dados delas, que já podem ter mudado
    if (mark && !live.cards.length) own = iaDirect(text, { who, before });
    else if (!live.cards.length) await iaTalk([...head, ...past(chat, deep), { role: "user", content: `DADOS PARA ESTA PERGUNTA:\n${f.text}\n\n${over ? SHORT : LONG}\n\nPERGUNTA: ${text}` }], { max: over ? 220 : 500, signal, each: (t) => { live.text += t; paintLive(); tell(live.text); } });
  } catch (e) { if (e.name !== "AbortError") live.err = e.message; }
  ai.ctl = null;
  const said = own || live.text.trim() || (live.cards.length ? "Confirma abaixo?" : "");
  if (said) { chat.push({ role: "assistant", content: said, ...((own || live.cards.length) && { d: 1 }) }); save(who); } else if (!live.err && !signal.aborted) live.err = "A IA não respondeu. Tente perguntar de outro jeito.";
  live.text = ""; redrawChat(); scrollChat(); quietly(iaRefresh());
  return said;
}

// ---------- por cima do jogo ----------
const iaCard = (title, text, secs) => quietly(call("/api/notice", { method: "POST", body: JSON.stringify({ id: "ia", title, text, tone: "ia", secs, corner: noticePrefs.corner }) }));
const plain = (t) => t.replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#+\s*/gm, "").replace(/^\s*[*-]\s+/gm, "• ").trim();
function speak(t) { if (iaPrefs.voice) sayAloud(t); }
function sayAloud(t) {
  if (!window.speechSynthesis) return;
  speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(plain(t).replace(/•/g, "")); u.lang = "pt-BR"; u.rate = 1.1;
  u.voice = speechSynthesis.getVoices().find((v) => /^pt[-_]BR/i.test(v.lang)) || null; speechSynthesis.speak(u);
}
async function askOver(text) {
  if (!iaMe()) return iaCard("IA", "Crie um personagem no programa primeiro.", 8);
  if (ai.ctl) ai.ctl.abort(); // a pergunta nova vale mais
  while (ai.ctl) await new Promise((r) => setTimeout(r, 50));
  let shown = 0; if (iaSource() && toIA(text)) iaCard(text, ai.st?.state === "pronta" || iaSource() === "ollama" ? "Pensando…" : "Ligando a IA…", 120);
  const said = await ask(text, { over: true, tell: (t) => { if (Date.now() - shown > 600) { shown = Date.now(); iaCard(text, plain(t), 60); } } });
  // Fica o tempo de ler com calma
  if (said) { iaCard(text, plain(said), Math.min(60, 10 + Math.round(said.length / 12))); speak(said); } else iaCard(text, ai.live?.err || "Não consegui responder.", 12);
}
async function iaHear() {
  for (ai.hear = true; iaListen(); ) {
    let t = ""; try { t = (await (await call("/api/ia/heard")).json()).text; } catch { await new Promise((r) => setTimeout(r, 3000)); }
    if (t) quietly(askOver(t));
  }
  ai.hear = false;
}
// Ao abrir o programa: vê se a IA está instalada e deixa a tecla pronta
async function iaBoot() { await iaRefresh(); iaKey(); }

// ---------- telas ----------
const gb = (n) => (n / 1e9).toFixed(1).replace(".", ",") + " GB";
const copyBrief = () => copy(`${RULES}\n\n${briefing().text}\n\nMinha pergunta: `, "Resumo copiado. Cole no chat de IA e escreva a pergunta no fim.");
// Negrito e listas simples; o resto fica como texto puro
const rich = (t) => t.replace(/^#+\s*/gm, "").replace(/^\s*[*-]\s+/gm, "• ").split(/\*\*(.+?)\*\*/g).map((x, i) => (i % 2 ? h("b", {}, x) : x));
function paintLive() { const e = $("#live"); if (e && ai.live) { e.replaceChildren(...rich(ai.live.text)); scrollChat(); } }
function scrollChat() { const e = $("#talk"); if (e) e.scrollTop = e.scrollHeight; }
const loadText = () => { const s = ai.st, p = s.total ? Math.floor((100 * s.done) / s.total) : 0; return [s.step === "conferindo" ? "Conferindo o arquivo…" : `Baixando a IA: ${gb(s.done)} de ${gb(s.total)}, ${p}%`, p]; };
function paintLoad() { const e = $("#pull"); if (!e) return; const [t, p] = loadText(); e.firstChild.textContent = t; e.querySelector("i").style.width = p + "%"; }
const iaErr = () => ai.st.err && h("div", { className: "row" }, h("p", { className: "err grow", role: "alert" }, ai.st.err), ai.st.vc && h("button", { onclick: () => call("/api/open?url=" + encodeURIComponent("https://aka.ms/vs/17/release/vc_redist.x64.exe"), { method: "POST" }) }, "Baixar da Microsoft"));
function iaOffer() {
  const st = ai.st, m = st.models[0]; if (!st.works) return h("p", { className: "small dim" }, "A IA do programa só funciona no Windows de 64 bits.");
  if (st.job) { const [t, p] = loadText(); return h("div", { id: "pull", className: "item" }, h("p", { role: "status" }, t), h("div", { className: "bar" }, h("i", { style: `width:${p}%` })), h("p", { className: "small dim" }, "Pode usar o programa e jogar enquanto baixa. Se parar, continua de onde estava."), h("div", { className: "end" }, h("button", { className: "quiet small", onclick: () => quietly(iaPost("cancel").then(iaRefresh)) }, "Parar"))); }
  return h("div", { className: "item row" }, h("div", { className: "grow" }, h("h3", {}, "IA, se quiser uma segunda opinião"),
    h("p", { className: "small" }, "O programa já responde sem ela. A IA explica e compara com as palavras dela, e pode errar. Gratuita, sem conta, e roda no seu PC: o que você pergunta não sai dele."),
    h("p", { className: "small dim" }, `${gb(m.size)} para baixar, uma vez só. Usa perto de 4 GB de memória enquanto está ligada.`),
    st.ram > 0 && st.ram < 15 && h("p", { className: "small warn" }, `Este PC tem ${st.ram} GB de memória. Com o jogo aberto pode faltar.`)), h("button", { className: "primary", onclick: () => iaInstall(m.id) }, "Instalar"));
}
function iaOptions() {
  const src = iaSource(), box = (k, label, then) => h("label", { className: "own-l" }, h("input", { type: "checkbox", checked: iaPrefs[k], onchange: (e) => { iaPrefs[k] = e.target.checked; saveIa(); then?.(); } }), label);
  return h("details", { className: "sec", open: !!ai.opts, ontoggle: (e) => { ai.opts = e.target.open; } }, h("summary", { className: "small dim" }, "Opções"), h("div", { className: "stack", style: "margin-top:12px" },
    src === "ollama" && h("label", { className: "row" }, "Modelo do Ollama", h("select", { onchange: (e) => { iaPrefs.old = e.target.value; saveIa(); } }, ai.old.map((m) => h("option", { value: m, selected: m === iaPrefs.old }, m)))),
    h("label", { className: "row" }, "Tecla para perguntar por cima do jogo", h("select", { onchange: (e) => { iaPrefs.key = e.target.value; saveIa(); iaKey(); draw(); } }, ["F6", "F7", "F8", "F9", "F10", ""].map((k) => h("option", { value: k, selected: k === iaPrefs.key }, k || "Nenhuma")))),
    box("voice", "Ler em voz alta as respostas por cima do jogo", () => speak("Pronto. Vou ler as respostas assim.")),
    src === "own" && box("gpu", "Usar a placa de vídeo na IA. Responde bem mais rápido, mas ocupa perto de 3 GB da memória dela.", () => quietly(iaStop())),
    src === "own" && box("wake", "Deixar a IA ligada enquanto acompanho o jogo. Sem isso, ela liga na primeira pergunta para ela."),
    h("div", { className: "row" }, h("button", { onclick: () => { me.chat = []; ai.live = null; changed(); } }, "Limpar conversa"), h("button", { onclick: copyBrief }, "Copiar resumo para outro chat de IA"),
      src === "own" && h("button", { className: "quiet", onclick: () => confirmDialog("Apagar a IA?", `Libera ${gb(iaModel().size)} no disco. Para usar de novo, é preciso baixar outra vez.`, "Apagar IA", async () => { await iaPost("remove?m=" + iaModel().id); await iaRefresh(); iaKey(); draw(); }) }, "Apagar a IA"))));
}
function chatView(b, v) {
  if (!ai.st) { quietly(iaRefresh()); return h("p", { className: "dim", role: "status" }, "Abrindo a conversa…"); }
  const src = iaSource(), chat = me.chat || [], live = ai.live?.who === me ? ai.live : null, busyNow = !!ai.ctl, st = ai.st, last = chat.at(-1);
  const q = h("textarea", { rows: 2, placeholder: "Pergunte sobre seus itens, sua build, chefes ou eventos", "aria-label": "Sua pergunta", onkeydown: (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } } });
  const send = () => { const t = q.value; if (!busyNow && t.trim()) { q.value = ""; ask(t); } };
  const ideas = ["O que eu faço agora?", "Qual peça minha é a mais fraca?", "Quando é o próximo chefe mundial?", "Que chefe eu enfrento?", "O que posso vender?"];
  const asked = chat.findLast((m) => m.role === "user")?.content || "", go = !busyNow && last?.d && iaGo(asked, me), more = !busyNow && last?.d && src && !live?.cards.length && iaMore(asked, me);
  setTimeout(scrollChat);
  return h("section", { className: "chat" },
    h("p", { className: "small dim" }, iaPrefs.key ? ["Dentro do jogo, aperte ", h("b", {}, iaPrefs.key), src ? " e escreva a pergunta." : " e escreva a pergunta. Vale com Acompanhar o jogo ligado."] : "A tecla para perguntar dentro do jogo está desligada, em Opções."),
    h("div", { id: "talk", role: "log", className: chat.length ? "" : "new" }, !chat.length && h("p", { className: "dim" }, "O programa responde na hora, com o que ele sabe: eventos, chefes, onde achar um item, o que trocar, vender e melhorar, e como funcionam as partes do jogo."),
      chat.map((m) => h("div", { className: "msg " + m.role }, rich(m.content), m.role === "assistant" && !m.d && h("div", { className: "small dim by" }, "Resposta da IA. Pode ter erro."))),
      live && busyNow && h("div", { className: "msg assistant", id: "live" }, live.text ? rich(live.text) : h("span", { className: "dim" }, st.state === "pronta" || src === "ollama" ? "A IA está pensando…" : "Ligando a IA. A primeira resposta demora mais.")),
      live && live.err && h("p", { className: "err" }, live.err),
      (go || more) && h("div", { className: "row" }, go && (typeof go[1] === "string" ? h("a", { className: "small", href: go[1], target: "_blank", rel: "noopener noreferrer" }, go[0]) : h("button", { className: "small", onclick: go[1] }, go[0])),
        more && h("button", { className: "quiet small", onclick: () => ask(asked, { deep: true }) }, "Perguntar isso à IA")),
      live && !busyNow && live.cards.map((c) => h("div", { className: "item row" }, h("p", { className: "grow" }, c.label), h("button", { className: "primary", onclick: () => { live.cards = []; c.run(); } }, "Confirmar"), h("button", { onclick: () => { live.cards = live.cards.filter((x) => x !== c); draw(); } }, "Não")))),
    !busyNow && h("div", { className: "row" }, ideas.map((t) => h("button", { className: "small", onclick: () => ask(t) }, t))),
    h("div", { className: "row say" }, q, busyNow ? h("button", { onclick: () => ai.ctl.abort() }, "Parar") : h("button", { className: "primary", onclick: send }, "Enviar")),
    src && h("p", { className: "small dim" }, "Para perguntar direto à IA, comece com “IA”. Exemplo: IA, por que a minha luva é a pior?"),
    src !== "own" && iaOffer(), iaErr(),
    src === "own" && st.state && h("div", { className: "row iabar" }, h("p", { className: "small dim grow", role: "status" }, st.state === "pronta" ? "IA ligada. Desliga sozinha depois de 5 minutos parada." : "Ligando a IA…"), h("button", { className: "quiet small", onclick: () => quietly(iaStop()) }, "Desligar")),
    iaOptions());
}
