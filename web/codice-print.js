"use strict";
// Acha nomes de aspecto no texto lido de um print do Códice do Poder. Só contas, sem tela.
(function (root) {
  const flat = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  // O jogo escreve "Aspecto Acelerador" na lista e "Luvas Aceleradoras" na peça: o gênero e o plural não contam
  const stem = (w) => (w.length > 4 ? w.replace(/(?:[ao]s?|es|s)$/, "") : w);
  const LINK = /^(de|da|do|das|dos|e|a|o|em|na|no|nas|nos|ao|com)$/;
  // Uma letra trocada pela leitura, a cada 6
  function near(a, b) {
    if (a === b) return true; const max = Math.floor(Math.max(a.length, b.length) / 6); if (!max || Math.abs(a.length - b.length) > max) return false;
    let row = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
    return row[b.length] <= max;
  }
  // O pedaço é o nome inteiro? Sobra de palavra depois dele quer dizer outro aspecto, ou nome cortado
  function named(words, key) {
    if (words.length < key.length || !key.every((k, i) => near(stem(words[i]), k))) return false;
    return words.slice(key.length).every((w) => !LINK.test(w) && (w.length < 3 || /\d/.test(w)));
  }
  // O texto do efeito aparece, na ordem, em algum lugar da tela?
  function told(text, want) {
    if (want.length < 6) return false;
    for (let i = 0; i < text.length; i++) {
      if (text[i] !== want[0] && text[i] !== want[1]) continue;
      let hit = 0, at = i; const end = Math.min(text.length, i + Math.ceil(want.length * 1.6) + 4);
      for (const w of want) { let j = at; while (j < end && !near(text[j], w)) j++; if (j < end) { hit++; at = j + 1; } }
      if (hit >= want.length * 0.85) return true;
    }
    return false;
  }
  const long = (t) => flat(t).split(" ").filter((w) => w.length > 2 && !/\d/.test(w));
  // lines: textos lidos. aspects: os da classe. Devolve os aspectos citados, na ordem do catálogo
  function find(lines, aspects) {
    const rows = lines.map(flat).filter(Boolean), all = rows.flatMap((r) => long(r)), chunks = [];
    for (const r of rows) { const cut = r.split(/\baspectos?\b/); cut.forEach((c, i) => { const w = c.trim().split(" ").filter(Boolean); if (w.length) chunks.push({ w, sure: i > 0 }); }); }
    const keys = aspects.map((x) => ({ x, k: flat(x.p).split(" ").map(stem) })), same = (a, b) => a.length === b.length && a.every((w, i) => w === b[i]), out = new Set();
    for (const { w, sure } of chunks) {
      const l = keys.filter(({ k }) => (sure || k.join("").length > 6) && named(w, k)).sort((a, b) => b.k.length - a.k.length); if (!l.length) continue;
      const exact = l.filter((c) => c.k.every((q, i) => q === stem(w[i]))), best = (exact.length ? exact : l).filter((c, _, m) => c.k.length === m[0].k.length);
      // Dois aspectos com o mesmo nome, ou parecidos demais: só o texto do efeito decide
      if (best.length === 1 && !keys.some((q) => q.x !== best[0].x && same(q.k, best[0].k))) out.add(best[0].x);
    }
    for (const { x } of keys) if (!out.has(x) && told(all, long(x.d))) out.add(x);
    return aspects.filter((x) => out.has(x));
  }
  const api = { find };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.CODEXSCAN = api;
})(typeof self !== "undefined" ? self : globalThis);
