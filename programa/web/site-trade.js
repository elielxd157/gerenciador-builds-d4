// Roda dentro da página do diablo.trade aberta no programa (site_windows.go põe este arquivo lá). Não faz parte da tela.
// Só lê o texto dos anúncios que o site já mostrou e desenha uma etiqueta por cima. Não pesquisa, não clica e não muda a página.
(() => {
  "use strict";
  const pipe = window.chrome && window.chrome.webview; if (!pipe || window.top !== window || window.d4bMark) return;
  const post = (m) => pipe.postMessage(JSON.stringify(m));
  const ours = /(^|\.)diablo\.trade$/.test(location.hostname);
  // Fora do site (a página de entrar na conta) só conta em que endereço está, sem o resto do link
  const here = () => (!ours ? location.origin + "/" : /\/listings(\/|$)/.test(location.pathname) ? location.href : location.origin + location.pathname);
  let at = "", alive = 0;
  const where = () => { const u = here(); if (u !== at) { at = u; post({ k: "at", u }); } };
  const awake = () => { if (Date.now() - alive > 15e3) { alive = Date.now(); post({ k: "on" }); } };
  for (const e of ["pointermove", "keydown", "wheel"]) addEventListener(e, awake, { passive: true, capture: true });
  // Vídeo de propaganda não faz barulho por cima do jogo. O som de mensagem do site não passa por aqui
  addEventListener("play", (e) => { if (e.target instanceof HTMLMediaElement && e.target.isConnected) e.target.muted = true; }, true);
  post({ k: "new" }); where(); setInterval(() => { if (!document.hidden) where(); }, 600);
  if (!ours) return;

  // O site troca de idioma: "900 Item Power" ou "900 Poder do item"
  const POWER = /item power|poder d[eo] item/i, POWERS = /item power|poder d[eo] item/gi, PRICE = /exact price|taking offers|pre[çc]o|ofertas/i, NUM = /\d{3}/;
  const FIELD = "nav,textarea,select,input:not([type=checkbox]):not([type=radio]):not([type=hidden])";
  const ids = new WeakMap(), sent = new Map(), cards = new Map(); let next = 1, labels = new Map();
  // O anúncio: sobe do "Item Power" até o bloco que já traz o preço. Sem achar o preço, fica o maior bloco que ainda
  // tem um item só e nenhum campo de busca
  function cardOf(el, all) {
    let c = el, top = el;
    for (let n = 0; n < 18; n++) {
      if (PRICE.test(top.textContent)) return top;
      const up = top.parentElement; if (!up || up === document.body || up === document.documentElement) break;
      const t = up.textContent; if (t.length > 6000 || up.querySelector(FIELD) || ((t.match(POWERS) || []).length > 1 && all.filter((x) => up.contains(x)).length > 1)) break;
      if (t.length > top.textContent.length) c = up; top = up;
    }
    return /\+|%/.test(c.textContent) && c.textContent.length > 60 ? c : null;
  }
  const yellow = (e) => { const m = getComputedStyle(e).color.match(/\d+(\.\d+)?/g); return !!m && m[0] > 180 && m[1] > 180 && m[2] < 110 && Math.abs(m[0] - m[1]) < 45; };
  // O parágrafo de um pedaço de texto: o elemento mais próximo que não corre junto com a linha
  const blockOf = (e, card) => { while (e !== card && e.parentElement && /^(inline$|contents)/.test(getComputedStyle(e).display)) e = e.parentElement; return e; };
  // As linhas como aparecem na tela: o mesmo parágrafo, ou pedaços na mesma altura, são uma linha só
  function rows(card) {
    const w = document.createTreeWalker(card, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT), out = [], r = document.createRange(); let n, br = 0, bits = 0;
    while ((n = w.nextNode()) && bits < 300) {
      if (n.nodeType === 1) { if (n.tagName === "BR") br++; continue; }
      const e = n.parentElement, t = n.data.replace(/\s+/g, " ").trim(); if (!t || /^(script|style)$/i.test(e.tagName)) continue;
      r.selectNodeContents(n); const q = r.getClientRects(); if (!q.length || !q[0].width) continue; bits++;
      const all = r.getBoundingClientRect(), k = blockOf(e, card), y = q[0].top, high = q[0].height, x = q[0].left, last = out.at(-1), gap = /^\s/.test(n.data) || (last && /\s$/.test(last.raw));
      const l = last && last.k === k && last.br === br ? last : out.find((o) => Math.abs(o.y + o.h / 2 - y - high / 2) < Math.min(o.h, high) * 0.45 && x >= o.right - 4 && x - o.right < 70);
      // "+" e "115" vêm em pedaços separados, mas colados na tela
      if (l) { l.t += (l.k === k && !gap && x - l.right < 1.5 && x >= l.right - 4 ? "" : " ") + t; l.end = Math.max(l.end, all.bottom); l.right = q[q.length - 1].right; l.raw = n.data; l.hot ||= yellow(e); }
      else out.push({ t, k, br, y, h: high, left: x, right: q[q.length - 1].right, end: all.bottom, raw: n.data, hot: yellow(e) });
    }
    out.sort((a, b) => a.y - b.y || a.left - b.left);
    // A estrela do afixo maior é um desenho com nome. Sem nome, o texto dele é amarelo
    for (const e of card.querySelectorAll("img,[aria-label],[title],svg")) {
      const name = [e.getAttribute("alt"), e.getAttribute("aria-label"), e.getAttribute("title"), e.getAttribute("src"), e.querySelector?.("title")?.textContent].join(" "); if (!/greater|afixo maior|maior afixo/i.test(name)) continue;
      const q = e.getBoundingClientRect(), y = q.top + q.height / 2, l = out.find((o) => y >= o.y - 3 && y <= o.end + 3); if (l) l.g = 1;
    }
    if (!out.some((o) => o.g)) for (const o of out) if (o.hot && /^[+x×]?\s?\d/i.test(o.t)) o.g = 1;
    return out.slice(0, 60).map((o) => [o.t.slice(0, 300), o.g || 0]);
  }
  let told = "";
  function look() {
    if (document.hidden || !document.body) return;
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), now = new Set(), fresh = [], all = []; let n;
    while ((n = w.nextNode()) && all.length < 80) {
      if (!POWER.test(n.data) || !n.parentElement || n.parentElement.closest("script,style,label,nav") || n.parentElement.closest("button")?.textContent.length < 40) continue;
      const near = n.parentElement.parentElement || n.parentElement; if (!NUM.test(n.data) && !NUM.test(near.textContent)) continue;
      if (n.parentElement.getClientRects().length) all.push(n.parentElement);
    }
    for (const e of all) {
      const c = cardOf(e, all); if (!c || now.has(c)) continue; now.add(c);
      let i = ids.get(c); if (!i) ids.set(c, (i = next++)); cards.set(i, c);
      if (sent.get(i) === c.textContent) continue; sent.set(i, c.textContent); labels.delete(i); const r = rows(c); if (r.length < 3) continue;
      const a = c.querySelector('a[href*="/listings/items/"]') || c.closest('a[href*="/listings/items/"]');
      fresh.push({ i, r, u: a ? a.href : "", q: (c.matches("[data-rarity]") ? c : c.querySelector("[data-rarity]"))?.getAttribute("data-rarity") || "" });
    }
    for (const [i, c] of cards) if (!now.has(c)) { cards.delete(i); sent.delete(i); labels.delete(i); }
    // Quantos itens a página mostra e em que idioma, para a tela saber se algum ficou sem ler
    const state = all.length + "/" + cards.size; if (fresh.length || state !== told) { told = state; post({ k: "cards", l: fresh, n: all.length, pt: all.some((e) => /poder/i.test(e.textContent)) }); } paint();
  }
  // No máximo uma olhada a cada meio segundo, por mais que a página mude
  let soon = 0; const later = (ms = 500) => { soon ||= setTimeout(() => { soon = 0; look(); }, ms); };
  // ---------- mouse parado em um anúncio ----------
  let rest = 0, on = 0;
  addEventListener("pointermove", (e) => {
    clearTimeout(rest); const t = e.target;
    rest = setTimeout(() => { for (const [i, c] of cards) if (c.contains(t)) { if (i !== on) { on = i; post({ k: "over", i }); paint(); } return; } }, 180);
  }, { passive: true, capture: true });
  // ---------- etiquetas: ficam fora do que o site desenha ----------
  let root = null, frame = 0;
  const TONE = { good: ["#16351f", "#7fd88f"], look: ["#3a2c12", "#f0c66a"], none: ["#1b1a19", "#a59c90"] };
  function paint() { if (!frame) frame = requestAnimationFrame(() => { frame = 0; draw(); }); }
  function draw() {
    if (!root) { if (!labels.size || document.readyState !== "complete") return; const o = document.createElement("d4b-etiquetas"); o.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483000"; root = o.attachShadow({ mode: "closed" }); document.documentElement.append(o); }
    const l = [];
    for (const [i, x] of labels) {
      const c = cards.get(i); if (!c || !c.isConnected) continue; const b = c.getBoundingClientRect(); if (b.bottom < 0 || b.top > innerHeight || !b.width) continue;
      const [bg, ink] = TONE[x.c] || TONE.none, box = (t, css) => { const e = document.createElement("div"); e.textContent = t; e.style.cssText = css; l.push(e); };
      if (x.c !== "none" || i === on) box("", `position:absolute;left:${b.left}px;top:${b.top}px;width:${b.width}px;height:${b.height}px;box-sizing:border-box;border:2px solid ${ink}${i === on ? "" : "88"};border-radius:10px`);
      box(x.t, `position:absolute;left:${b.left + 6}px;top:${Math.max(0, b.top - 11)}px;max-width:${b.width - 24}px;padding:2px 9px;border:1px solid ${ink};border-radius:4px;background:${bg};color:${ink};font:600 12px/1.45 "Segoe UI",sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis`);
    }
    root.replaceChildren(...l);
  }
  window.d4bMark = (list) => { for (const x of list) labels.set(x.i, x); paint(); };
  addEventListener("scroll", paint, { passive: true, capture: true }); addEventListener("resize", () => { paint(); later(); });
  document.addEventListener("visibilitychange", () => later());
  const start = () => { new MutationObserver(() => { later(); if (labels.size) paint(); }).observe(document.body, { childList: true, subtree: true, characterData: true }); later(50); };
  if (document.body) start(); else addEventListener("DOMContentLoaded", start);
})();
