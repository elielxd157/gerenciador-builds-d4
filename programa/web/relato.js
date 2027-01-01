"use strict";
// Relatar problema: guarda os últimos erros da tela e abre a página do GitHub já preenchida. Nada sai daqui sem a pessoa ver.
const FAULTS = [];
function fault(e) {
  const t = String(e?.message || e || "").slice(0, 160), at = String(e?.stack || "").match(/([\w-]+\.js:\d+:\d+)/)?.[1]; if (!t) return;
  const line = t + (at ? ` (${at})` : ""); if (FAULTS.at(-1) !== line) FAULTS.push(line); if (FAULTS.length > 6) FAULTS.shift();
}
addEventListener("error", (e) => { if (e.error || e.message) fault(e.error || e.message); });
addEventListener("unhandledrejection", (e) => fault(e.reason));
{ const old = console.error; console.error = (...a) => { fault(a.find((x) => x instanceof Error) || a[0]); old.apply(console, a); }; }
const screenName = () => guidesOn ? "Guias do Maxroll" : eventsOn ? "Eventos" : tool ? { now: "O que fazer agora", map: "Mapa", uniq: "Únicos por chefe", obol: "Curiosidades", cmp: "Comparar builds", site: "Diablo.trade" }[tool] : charOn ? "Meu personagem, aba " + ctab : cur ? "Build, aba " + tab : "Início";
// O nome dos personagens é da pessoa: sai do texto técnico
const noNames = (t) => chars.reduce((s, c) => (c.name.length > 2 ? s.replaceAll(c.name, "…") : s), t);
function faultText({ sistema, erros }, where) {
  const l = [...erros, ...FAULTS].slice(-8);
  return noNames([`Versão ${upd?.version || "?"}, ${sistema}`, `Tela: ${where}`, `Acompanhando o jogo: ${watching ? "sim" : "não"}`, ...[...new Set(builds.flatMap((b) => b.odd || []))].slice(0, 8).map((x) => `Campo do guia que não conheço: ${x}`), ...(where === "Diablo.trade" && site.cards.has(site.on) ? ["Último anúncio:", ...LISTING.sample(site.cards.get(site.on).rows)] : []), `Janela ${innerWidth}x${innerHeight}, escala ${Math.round(devicePixelRatio * 100)}%`, l.length ? "Últimos erros:" : "Nenhum erro anotado.", ...l].join("\n"));
}
async function reportDialog() {
  const where = screenName(); let info; try { info = faultText(await (await call("/api/report")).json(), where); } catch (e) { return toast(e.message); }
  const what = h("textarea", { rows: 5, maxLength: 3000, required: true, placeholder: "Ex.: colei o print do meu elmo e o programa leu como luva" }), more = h("input", { type: "checkbox", checked: true });
  const text = () => what.value.trim() + (more.checked ? "\n\n---\nDados do programa\n```\n" + info + "\n```" : "");
  dialog(h("form", { className: "stack", onsubmit: async (e) => {
    e.preventDefault(); const t = text(), first = what.value.trim().split("\n")[0]; if (!first) return;
    try {
      // Comprido demais para ir no endereço: vai pela área de transferência, copiado antes de o navegador ficar na frente
      const copied = encodeURIComponent(first + t).replace(/[!'()*]/g, "%21").length > 1800; if (copied) await copy(t, "Relato copiado");
      const r = await (await call("/api/report", { method: "POST", body: JSON.stringify({ titulo: first.length > 70 ? first.slice(0, 69) + "…" : first, texto: t }) })).json(); close();
      toast(r.colar ? "O relato é comprido, então copiei o texto. Na página que abriu, aperte Ctrl+V." : "Abri a página no navegador. Confira o texto e clique em Create para enviar.", 8000);
    } catch (x) { toast(x.message, 6000); }
  } }, h("h2", {}, "Relatar problema"), field("O que aconteceu?", what),
    h("label", { className: "row small" }, more, "Mandar junto os dados do programa"), h("details", {}, h("summary", { className: "small" }, "Ver o que vai junto"), h("pre", { className: "small rinfo" }, info)),
    h("p", { className: "small dim" }, "Abre uma página do GitHub já preenchida. Só é enviado quando você confirmar lá, e precisa de conta no GitHub. O relato fica público: não escreva senha nem dados pessoais."),
    h("div", { className: "end" }, cancel(), h("button", { type: "button", onclick: () => { if (what.reportValidity()) copy(text(), "Relato copiado"); } }, "Só copiar"), h("button", { className: "primary" }, "Abrir no GitHub"))));
  what.focus();
}
