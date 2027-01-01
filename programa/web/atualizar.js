"use strict";
// Atualizar uma build do guia: junta a versão nova com o que a pessoa marcou e diz o que mudou.
(function (root) {
  const node = typeof module !== "undefined" && module.exports, C = node ? require("./personagem.js") : root.CHAR, SLOTS = (node ? require("./importar.js") : root.D4).SLOTS;
  const id = (x) => C.fold(x.en || x.n || x.name || ""), same = (a, b) => id(a) === id(b) || C.fold(a.n || a.name || "") === C.fold(b.n || b.name || "");
  const short = (g) => g.name.replace(/^Aspecto: /, "") || g.type || "item", list = (l) => l.map((x) => x.t || x).join("; ");
  // O que está em um e não está no outro, contando repetidos
  const minus = (a, b, eq) => { const left = [...b]; return a.filter((x) => { const i = left.findIndex((y) => eq(x, y)); if (i >= 0) left.splice(i, 1); return i < 0; }); };
  const sameAffix = (a, b) => (a.k || "e") === (b.k || "e") && C.same(a, b);

  // Qual etapa antiga é qual etapa nova: pelo nome; sem o nome, pela mais parecida (a pessoa ou o guia pode ter trocado o nome)
  function likeness(a, b) {
    const slots = [...new Set([...Object.keys(a.gear), ...Object.keys(b.gear)])], sk = minus(a.skills, b.skills, same).length + b.skills.length, n = slots.length + sk;
    return n ? (slots.filter((s) => a.gear[s] && b.gear[s] && same(a.gear[s], b.gear[s])).length + a.skills.length - minus(a.skills, b.skills, same).length) / n : 0;
  }
  function pairs(old, fresh) {
    const left = [...old.variants], out = new Map();
    for (const f of fresh.variants) { const i = left.findIndex((v) => C.fold(v.name) === C.fold(f.name)); if (i >= 0) out.set(f, left.splice(i, 1)[0]); }
    for (const f of fresh.variants) if (!out.has(f)) {
      const best = left.filter((v) => !/\(cópia\)/.test(v.name)).map((v) => ({ v, s: likeness(v, f) })).sort((a, b) => b.s - a.s)[0];
      if (best?.s > 0.6) { out.set(f, best.v); left.splice(left.indexOf(best.v), 1); }
    }
    return { of: out, left };
  }

  function gearNews(o, f, out) {
    for (const s in SLOTS) {
      const a = o.gear[s], b = f.gear[s], at = SLOTS[s] + ": "; if (!a && !b) continue;
      if (a?.hand) { f.gear[s] = a; if (!b || !same(a, b) || minus(b.affixes, a.affixes, sameAffix).length) out.push(at + "você mudou esta peça à mão, fica a sua"); continue; }
      if (!a) { out.push(`${at}entra ${short(b)}`); continue; }
      if (!b) { out.push(`${at}sai ${short(a)}`); continue; }
      if (!same(a, b)) { out.push(`${at}${short(b)} no lugar de ${short(a)}`); continue; }
      // O mesmo item: o que já estava marcado continua
      b.own = a.own; const done = a.affixes.filter((x) => x.ok); for (const x of b.affixes) { const i = done.findIndex((y) => sameAffix(x, y)); if (i >= 0) { x.ok = true; done.splice(i, 1); } }
      const inn = minus(b.affixes, a.affixes, sameAffix), gone = minus(a.affixes, b.affixes, sameAffix), eq = (x, y) => C.fold(x) === C.fold(y), si = minus(b.sockets, a.sockets, eq), so = minus(a.sockets, b.sockets, eq), pi = minus([...(b.plus || []), ...(b.more || [])], [...(a.plus || []), ...(a.more || [])], eq);
      const l = [inn.length && "entra " + list(inn), gone.length && "sai " + list(gone), pi.length && "da temporada: " + pi.join(", "), si.length && "engaste novo: " + si.join(", "), so.length && "sai do engaste: " + so.join(", ")].filter(Boolean);
      if (l.length) out.push(`${at}${short(b)}, ${l.join("; ")}`);
    }
  }
  function skillNews(o, f, out) {
    const inn = minus(f.skills, o.skills, same), gone = minus(o.skills, f.skills, same), eq = (x, y) => C.fold(x) === C.fold(y);
    if (inn.length) out.push("Habilidades que entram: " + inn.map((s) => s.n + (s.r ? " " + s.r : "")).join(", "));
    if (gone.length) out.push("Habilidades que saem: " + gone.map((s) => s.n).join(", "));
    for (const s of f.skills) {
      const was = o.skills.find((x) => same(x, s)); if (!was) continue;
      const mi = minus(s.mods, was.mods, eq), mo = minus(was.mods, s.mods, eq), l = [was.r !== s.r && `de ${was.r} para ${s.r} pontos`, mi.length && "entra " + mi.join(", "), mo.length && "sai " + mo.join(", ")].filter(Boolean);
      if (l.length) out.push(`${s.n}: ${l.join("; ")}`);
    }
  }
  function paragonNews(o, f, out) {
    const a = o.paragon.at(-1)?.boards || [], b = f.paragon.at(-1)?.boards || [], inn = minus(b, a, same), gone = minus(a, b, same);
    if (inn.length) out.push("Tabuleiros que entram: " + inn.map((x) => x.n).join(", "));
    if (gone.length) out.push("Tabuleiros que saem: " + gone.map((x) => x.n).join(", "));
    for (const x of b) {
      const was = a.find((y) => same(x, y)); if (!was) continue;
      const on = x.nodes.filter((n) => !was.nodes.includes(n)).length, off = was.nodes.filter((n) => !x.nodes.includes(n)).length, pts = (n) => (n === 1 ? "1 ponto" : n + " pontos");
      const l = [C.fold(x.g) !== C.fold(was.g) && `glifo ${x.g || "nenhum"} no lugar de ${was.g || "nenhum"}`, on && `${pts(on)} a mais`, off && `${pts(off)} a menos`].filter(Boolean);
      if (l.length) out.push(`Tabuleiro ${x.n}: ${l.join(", ")}`);
    }
  }
  // Compara o conteúdo, não a ordem em que os campos foram gravados
  const flat = (x) => JSON.stringify(x ?? null, (k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)), differ = (a, b) => flat(a) !== flat(b);
  const strip = (b) => flat({ ...b, id: 0, got: 0, updated: 0, active: 0, odd: 0, hora: 0, variants: b.variants.map((v) => ({ ...v, id: 0 })) });
  // Põe na build salva só o que o guia tem da temporada nas peças que continuam as mesmas. Diz quantas ganharam algo
  function season(old, fresh) {
    let n = 0; if (fresh.odd) old.odd = fresh.odd; else delete old.odd;
    for (const [f, o] of pairs(old, fresh).of) for (const s in SLOTS) {
      const a = o.gear[s], b = f.gear[s]; if (!a || !b || a.hand || !same(a, b)) continue;
      for (const k of ["plus", "more"]) if (b[k] && flat(b[k]) !== flat(a[k])) { a[k] = structuredClone(b[k]); n++; }
    }
    return n;
  }
  // old: a build salva; fresh: a que acabou de vir do site. Não mexe em nenhuma das duas
  function merge(old, fresh) {
    old = structuredClone(old); fresh = structuredClone(fresh);
    const { of, left } = pairs(old, fresh), news = [], followed = old.variants[old.active];
    const variants = fresh.variants.map((f) => {
      const o = of.get(f); if (!o) { news.push({ name: f.name, l: ["Etapa nova no guia"] }); return f; }
      const l = []; gearNews(o, f, l); skillNews(o, f, l); paragonNews(o, f, l);
      if (differ(o.merc, f.merc)) l.push("Mercenários mudaram"); if (differ(o.mech, f.mech)) l.push("As escolhas da classe mudaram");
      if (l.length) news.push({ name: o.name, l });
      return { ...f, id: o.id, name: o.name };
    });
    const all = [];
    if (differ(old.paths, fresh.paths)) all.push("A ordem dos pontos de habilidade mudou");
    if (differ(old.filters.map((x) => x.code), fresh.filters.map((x) => x.code))) all.push("Os filtros de loot mudaram");
    const b = { ...fresh, id: old.id, name: old.name, notes: old.notes, url: old.url, variants: [...variants, ...left], got: fresh.got || Date.now() };
    b.active = Math.max(0, b.variants.findIndex((v) => v.id === followed?.id));
    // Etapa que saiu do guia, ou que a pessoa criou, não é apagada
    if (left.length) all.push(`${left.length === 1 ? "Esta etapa não está no guia e continua na sua build" : "Estas etapas não estão no guia e continuam na sua build"}: ${left.map((v) => v.name).join(", ")}`);
    const moved = news.length > 0 || all.length > (left.length ? 1 : 0); if (!moved && strip(b) !== strip(old)) all.unshift("Pequenos ajustes de números e posições");
    if (all.length) news.push({ name: "", l: all });
    return { b, news, changed: strip(b) !== strip(old) };
  }
  const api = { merge, season };
  if (node) module.exports = api; else root.RENEW = api;
})(typeof self !== "undefined" ? self : this);
