// Roda dentro da página do diablo.trade aberta no programa (site_windows.go põe este arquivo lá). Não faz parte da tela.
// Só lê o texto dos anúncios que o site já mostrou e desenha uma etiqueta por cima. Não pesquisa, não clica e não muda a página.
(() => {
  "use strict";
  const pipe = window.chrome && window.chrome.webview; if (!pipe || window.top !== window || window.d4bMark) return;
  const post = (m) => pipe.postMessage(JSON.stringify(m));
  const ours = /(^|\.)diablo\.trade$/.test(location.hostname);
  // Fora do site (a página de entrar na conta) só conta em que endereço está, sem o resto do link
  const here = () => (!ours ? location.origin + "/" : /^\/listings/.test(location.pathname) ? location.href : location.origin + location.pathname);
  let at = "", alive = 0;
  const where = () => { const u = here(); if (u !== at) { at = u; post({ k: "at", u }); } };
  const awake = () => { if (Date.now() - alive > 15e3) { alive = Date.now(); post({ k: "on" }); } };
  for (const e of ["pointermove", "keydown", "wheel"]) addEventListener(e, awake, { passive: true, capture: true });
  // Vídeo de propaganda não faz barulho por cima do jogo. O som de mensagem do site não passa por aqui
  addEventListener("play", (e) => { if (e.target instanceof HTMLMediaElement && e.target.isConnected) e.target.muted = true; }, true);
  post({ k: "new" }); where(); setInterval(() => { if (!document.hidden) where(); }, 600);
  if (!ours) return;

  const POWER = /\bitem power\b/i, PRICE = /exact price|taking offers/i, NUM = /\d{3}/;
  const ids = new WeakMap(), sent = new Map(), cards = new Map(); let next = 1, labels = new Map();
  // O anúncio: sobe do "Item Power" até o bloco que já traz o preço, sem engolir o anúncio do lado
  function cardOf(el) {
    let c = el;
    for (let n = 0; n < 14 && c.parentElement && c !== document.body; n++) {
      if (PRICE.test(c.textContent)) return c;
      const up = c.parentElement, t = up.textContent; if (up === document.body || t.length > 4000 || (t.match(/\bitem power\b/gi) || []).length > 1) break;
      c = up;
    }
    return /\n|\+|%/.test(c.textContent) && c.textContent.length > 60 ? c : null;
  }
  // As linhas como aparecem na tela: pedaços de texto na mesma altura são uma linha só
  function rows(card) {
    const w = document.createTreeWalker(card, NodeFilter.SHOW_TEXT), bits = [], r = document.createRange(); let n;
    while ((n = w.nextNode()) && bits.length < 300) {
      const t = n.data.replace(/\s+/g, " ").trim(); if (!t || /^(script|style)$/i.test(n.parentElement.tagName)) continue;
      r.selectNodeContents(n); const b = r.getClientRects(); if (!b.length || !b[0].width) continue;
      const all = r.getBoundingClientRect(); bits.push({ t, y: b[0].top, h: b[0].height, x: b[0].left, end: all.bottom });
    }
    const out = [];
    for (const b of bits) {
      const l = out.find((o) => Math.abs(o.y + o.h / 2 - b.y - b.h / 2) < Math.min(o.h, b.h) * 0.45 && b.x >= o.left - 2);
      if (l) { l.t += " " + b.t; l.end = Math.max(l.end, b.end); } else out.push({ ...b, left: b.x });
    }
    out.sort((a, b) => a.y - b.y);
    // A estrela do afixo maior é um desenho com nome
    for (const e of card.querySelectorAll("img[alt],[aria-label],[title],svg")) {
      const name = e.getAttribute("alt") || e.getAttribute("aria-label") || e.getAttribute("title") || e.querySelector?.("title")?.textContent || ""; if (!/greater/i.test(name)) continue;
      const q = e.getBoundingClientRect(), y = q.top + q.height / 2, l = out.find((o) => y >= o.y - 3 && y <= o.end + 3); if (l) l.g = 1;
    }
    return out.slice(0, 60).map((o) => [o.t.slice(0, 300), o.g || 0]);
  }
  function look() {
    if (document.hidden || !document.body) return;
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), now = new Set(), fresh = []; let n;
    while ((n = w.nextNode()) && now.size < 80) {
      if (!POWER.test(n.data) || !n.parentElement || n.parentElement.closest("script,style,button,label,nav,header")) continue;
      const near = n.parentElement.parentElement || n.parentElement; if (!NUM.test(n.data) && !NUM.test(near.textContent)) continue;
      const c = cardOf(n.parentElement); if (!c || now.has(c)) continue; now.add(c);
      let i = ids.get(c); if (!i) ids.set(c, (i = next++)); cards.set(i, c);
      if (sent.get(i) === c.textContent) continue; sent.set(i, c.textContent); labels.delete(i); const r = rows(c); if (r.length < 3) continue;
      const a = c.querySelector('a[href*="/listings/items/"]') || c.closest('a[href*="/listings/items/"]');
      fresh.push({ i, r, u: a ? a.href : "", q: (c.matches("[data-rarity]") ? c : c.querySelector("[data-rarity]"))?.getAttribute("data-rarity") || "" });
    }
    for (const [i, c] of cards) if (!now.has(c)) { cards.delete(i); sent.delete(i); labels.delete(i); }
    if (fresh.length) post({ k: "cards", l: fresh }); paint();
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
