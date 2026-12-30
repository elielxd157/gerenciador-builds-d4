"use strict";
// Versão nova: a publicada no GitHub é obrigatória e entra com um botão; o zip na pasta Downloads continua valendo.
let upd = null, updT = 0, updLater = false; // updLater: a troca falhou e a pessoa seguiu com esta versão
async function lookUpdate(force) {
  if (!force && Date.now() - updT < 15e3) return mustUpdate(); updT = Date.now();
  try { upd = await (await call("/api/update")).json(); } catch { return; }
  if (localStorage.trocou) { if (localStorage.trocou === upd.version) toast("Pronto. Você está na versão " + upd.version, 6000); delete localStorage.trocou; }
  $("#ver").textContent = "Versão " + upd.version; $("#ver").title = "Ver se há versão nova"; drawUpdate();
  // A resposta da internet pode demorar: a tela não espera por ela
  if (upd.net) { try { upd = await (await call("/api/update?rede=1")).json(); } catch { return; } drawUpdate(); mustUpdate(); }
}
function drawUpdate() {
  const box = (...kids) => [h("div", { className: "read" }, ...kids)];
  const fresh = dataNew ? box(h("p", { className: "small" }, "Chegaram dados novos do jogo."), h("button", { onclick: useData }, "Usar agora")) : [];
  $("#upd").replaceChildren(...(upd?.online ? box(h("p", { className: "small" }, "Saiu a versão ", h("b", {}, upd.online.version), ". ", watching ? "Ela é obrigatória: atualize quando parar de acompanhar o jogo." : "É preciso atualizar."), h("button", { className: "primary", onclick: () => { updLater = false; mustUpdate(true); } }, "Atualizar agora"))
    : upd?.found ? box(h("p", { className: "small" }, "Versão nova na pasta Downloads: ", h("b", {}, upd.found.version)), h("button", { className: "primary", onclick: () => askSwap() }, "Trocar agora"))
    : upd?.newer ? box(h("p", { className: "small warn" }, `Você abriu uma versão antiga. Neste computador já foi usada a ${upd.newer}.`)) : fresh));
}
// A tela cobre o programa inteiro até atualizar. Não aparece no meio do jogo nem por cima de algo que a pessoa está preenchendo.
function mustUpdate(now) {
  if (!upd?.online || $("#must") || (!now && (watching || over.on || updLater || $("#dlg").open))) return;
  if ($("#dlg").open) close();
  const { version: v, notes = [], size } = upd.online, mb = (n) => (n / 1048576).toFixed(1).replace(".", ",");
  const bar = h("progress", { max: size, value: 0, "aria-label": "Quanto já baixou" }), step = h("p", { className: "small dim", role: "status" }), foot = h("div", { className: "end" });
  const go = h("button", { className: "primary", onclick: () => run() }, "Atualizar agora");
  const wall = h("div", { id: "must", role: "alertdialog", "aria-modal": "true", "aria-labelledby": "must-t" }, h("div", { className: "stack" }, h("h2", { id: "must-t" }, "Saiu uma versão nova"),
    h("p", {}, "Atualize para continuar usando. O programa baixa a versão ", h("b", {}, v), ` (${mb(size)} MB), fecha e abre de novo sozinho. Suas builds e seu personagem continuam salvos.`),
    notes.length > 0 && h("div", {}, h("h3", {}, "O que mudou"), h("ul", {}, notes.map((n) => h("li", {}, n)))), step, foot));
  const shut = (on) => { for (const e of [$("#side"), $("#main")]) e.inert = on; };
  const ask = () => { step.replaceChildren("Você está na versão " + upd.version + "."); foot.replaceChildren(go); go.focus(); };
  const failed = (msg) => {
    step.replaceChildren(h("span", { className: "warn" }, msg)); go.textContent = "Tentar de novo";
    foot.replaceChildren(h("button", { onclick: () => { updLater = true; wall.remove(); shut(false); } }, "Usar esta por enquanto"), h("button", { onclick: () => call("/api/update/pagina", { method: "POST" }).catch((e) => toast(e.message)) }, "Baixar pelo site"), go); go.focus();
  };
  const run = async () => {
    foot.replaceChildren(); step.replaceChildren(bar, h("span", {}, "Baixando"));
    try { await flushAll(); await call("/api/update/rede", { method: "POST" }); } catch (e) { return failed(e.message); }
    localStorage.trocou = v;
    for (let lost = 0; ;) {
      await new Promise((r) => setTimeout(r, 300));
      let s; try { s = await (await call("/api/update/rede")).json(); lost = 0; } catch { if (++lost < 3) continue; s = { step: "trocando", gone: true }; }
      if (s.err) { delete localStorage.trocou; return failed(s.err); }
      const swap = s.step === "trocando"; bar.value = swap ? size : s.done;
      step.lastChild.textContent = swap ? "Trocando. O programa vai fechar e abrir de novo. Se ele não voltar em meio minuto, abra pelo mesmo arquivo de sempre." : `Baixando: ${mb(s.done)} de ${mb(size)} MB`;
      if (s.gone || (swap && !s.busy)) return stopWatching();
    }
  };
  document.body.append(wall); shut(true); ask();
}
const askSwap = () => confirmDialog(`Trocar para a versão ${upd.found.version}?`, "O programa fecha e abre de novo sozinho, em alguns segundos. As suas builds e o seu personagem continuam salvos.", "Trocar agora", () => swapNow());
async function swapNow(file) {
  try {
    await flushAll(); // nada pode ficar por gravar
    await call("/api/update", { method: "POST", body: file || null });
    if (!file) localStorage.trocou = upd.found.version;
  } catch (e) { return toast(e.message, 9000); }
  stopWatching(); dialog(h("div", { className: "stack" }, h("h2", {}, "Trocando de versão"), h("p", {}, "O programa vai fechar e abrir de novo. Se ele não voltar em meio minuto, abra pelo mesmo arquivo de sempre.")));
}
async function versionDialog() {
  await lookUpdate(true); if (!upd || $("#must")) return;
  if (upd.online) { updLater = false; return mustUpdate(true); }
  if (upd.found) return askSwap();
  const pick = h("input", { type: "file", accept: ".zip", hidden: true, onchange: () => { const f = pick.files[0]; if (f) { close(); swapNow(f); } } });
  dialog(h("div", { className: "stack" }, h("h2", {}, "Versão " + upd.version), h("p", {}, seasonLine()), h("p", {}, upd.net ? "Não achei versão mais nova. O programa procura sozinho quando abre e de tempos em tempos." : "Não achei versão mais nova na pasta Downloads."),
    h("p", { className: "small dim" }, "Se você baixou um zip mais novo à mão, ele aparece aqui quando estiver na pasta Downloads. Se ele foi para outra pasta, escolha o arquivo."), pick,
    h("div", { className: "end" }, cancel("Fechar"), upd.on && h("button", { onclick: () => pick.click() }, "Escolher o zip"))));
}
