"use strict";
// Filtro de loot do jogo: lê e escreve o código que o jogo importa e monta as regras a partir do que falta na build.
// O código é um texto em base64 com campos numerados. O jogo escreve até os zeros, por isso a escrita é feita à mão.
(function (root) {
  const node = typeof module !== "undefined" && module.exports, CHAR = node ? require("./personagem.js") : root.CHAR, DATA = node ? require("./filtro-dados.js") : root.FILTRO_DADOS;
  // Limites do jogo. Passou deles, o jogo corta sem avisar
  const MAX = { rules: 25, name: 24, affixes: 15, uniques: 10, sets: 5, least: 4, power: 900 };
  const SHOW = 0, PAINT = 2, HIDE = 3;
  const POWER = 0, RARITY = 1, CODEX = 3, GREATER = 4, TYPE = 5, AFFIX = 6, UNIQUE = 8, SET = 9;
  const RAR = { common: 1, magic: 2, rare: 4, legendary: 8, unique: 16, mythic: 32, set: 64 };
  // Longe das cores que o jogo já usa para raridade
  const COLORS = { hunt: "FF00FF", up: "00FFFF", maybe: "5FA8B0", mythic: "FFA6D7", codex: "FF3B3B" };

  // ---------- código ----------
  const utf8 = (s) => new TextEncoder().encode(s);
  function varint(n) { const o = []; do { const c = n % 128; n = Math.floor(n / 128); o.push(n ? c | 128 : c); } while (n); return o; }
  const num = (f, v) => [...varint(f * 8), ...varint(v)], fix = (f, v) => [...varint(f * 8 + 5), v & 255, (v >>> 8) & 255, (v >>> 16) & 255, v >>> 24], sub = (f, b) => [...varint(f * 8 + 2), ...varint(b.length), ...b];
  const base64 = (b) => btoa(String.fromCharCode(...b)), unbase64 = (s) => Uint8Array.from(atob(s.replace(/\s+/g, "")), (c) => c.charCodeAt(0));
  function encodeWhen(c) {
    const o = num(1, c.t);
    for (const i of c.ids || []) o.push(...fix(2, i));
    for (const [x, y] of c.big || []) o.push(...sub(3, [...fix(1, x), ...fix(2, y)]));
    if (c.a !== undefined) o.push(...num(4, c.a));
    if (c.b !== undefined) o.push(...num(5, c.b));
    if (c.flag !== undefined) o.push(...num(6, c.flag));
    return o;
  }
  function encode(f) {
    const o = [];
    for (const r of f.rules) o.push(...sub(1, [...(r.name === undefined ? [] : sub(1, [...utf8(r.name)])), ...num(2, r.act), ...fix(3, (0xff000000 | parseInt(r.color, 16)) >>> 0), ...r.when.flatMap((c) => sub(4, encodeWhen(c))), ...num(5, r.on === false ? 0 : 1)]));
    return base64([...o, ...sub(2, [...utf8(f.name)]), ...num(3, f.x ?? 1), ...num(4, f.y ?? 1)]);
  }
  function fields(b) {
    const o = []; let i = 0;
    const int = () => { let r = 0, m = 1, c; do { c = b[i++]; if (c === undefined) throw new Error("código cortado"); r += (c & 127) * m; m *= 128; } while (c > 127); return r; };
    while (i < b.length) {
      const k = int(), f = Math.floor(k / 8), w = k % 8;
      if (w === 0) o.push([f, int()]);
      else if (w === 5) { if (i + 4 > b.length) throw new Error("código cortado"); o.push([f, (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0]); i += 4; }
      else if (w === 2) { const n = int(); if (i + n > b.length) throw new Error("código cortado"); o.push([f, b.subarray(i, i + n)]); i += n; }
      else throw new Error("não é um código de filtro");
    }
    return o;
  }
  function decode(code) {
    const text = (b) => new TextDecoder().decode(b), f = { name: "", rules: [] };
    for (const [k, v] of fields(unbase64(code))) {
      if (k === 2) f.name = text(v); else if (k === 3) f.x = v; else if (k === 4) f.y = v;
      else if (k === 1) {
        const r = { act: 0, color: "", on: true, when: [] };
        for (const [q, x] of fields(v)) {
          if (q === 1) r.name = text(x); else if (q === 2) r.act = x; else if (q === 3) r.color = (x & 0xffffff).toString(16).padStart(6, "0").toUpperCase(); else if (q === 5) r.on = !!x;
          else if (q === 4) { const c = {}; for (const [p, y] of fields(x)) { if (p === 1) c.t = y; else if (p === 2) (c.ids ||= []).push(y); else if (p === 3) (c.big ||= []).push(fields(y).map((z) => z[1])); else if (p === 4) c.a = y; else if (p === 5) c.b = y; else if (p === 6) c.flag = y; } r.when.push(c); }
        }
        f.rules.push(r);
      }
    }
    return f;
  }

  // ---------- regras ----------
  const isUnique = (w) => w.rarity === "unique" || w.rarity === "mythic", family = (s) => s.replace(/\d$/, ""), chunk = (l, n) => l.reduce((a, x, i) => (i % n ? a.at(-1).push(x) : a.push([x]), a), []);
  const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  // O jogo joga fora um nome comprido demais
  const ruleName = (s) => { while (utf8(s).length > MAX.name) s = plain(s) === s ? s.slice(0, -1).trim() : plain(s); return s; };
  // "+# de Força" vira "Força"; "#% de redução de recarga" vira "Redução de recarga"
  const affixName = (x) => { const t = x.p.replace(/^[+x]?\s*#\s*%?\s*(de\s+|da\s+|do\s+|para\s+)?/i, "").replace(/#\s*%?/g, "").replace(/\s+/g, " ").trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
  // O jogo tem o mesmo afixo com dois textos ("de vida máxima", "da vida máxima"), e só um deles vem no chão
  const rolled = (x, ix) => (!x || DATA.a[x.i[0]] ? x : [x.p, x.e].flatMap((t) => ix.affixes.kin.get(CHAR.keyOf(t)) || []).find((q) => DATA.a[q.i[0]]) || x);
  // Os afixos desta peça que podem vir em um item do chão, com o número do filtro
  function wanted(w, ix) {
    const out = [];
    for (const a of [...CHAR.parts(w).affixes, ...(w.spare || [])]) { const x = rolled(CHAR.affixOf(ix, a.t), ix), id = x && DATA.a[x.i[0]]; if (id && !out.some((q) => q.id === id)) out.push({ id, a, name: affixName(x) }); }
    return out.slice(0, MAX.affixes);
  }
  const typeOf = (slot, w, cat) => {
    const f = family(slot), T = { helm: "Helm", chest: "ChestArmor", gloves: "Gloves", pants: "Legs", boots: "Boots", amulet: "Amulet", ring: "Ring", seal: "HoradricSeal", charm: "Charm" }[f], k = CHAR.fold(w.type || "");
    return cat.icons.find((x) => (T ? x.t === T : CHAR.fold(x.p) === k || CHAR.fold(x.e) === k)) || null;
  };
  const catalogUnique = (w, cat) => { const n = CHAR.fold(w.name), e = CHAR.fold(w.en); return cat.uniques.find((x) => (e && CHAR.fold(x.e) === e) || CHAR.fold(x.p) === n) || null; };
  const setOf = (w) => { const n = CHAR.fold((/^(?:conjunto|set): (.+)$/im.exec(w.desc || "") || [])[1]); return (n && DATA.s.find((x) => CHAR.fold(x[0]) === n || CHAR.fold(x[1]) === n)) || null; };

  /* gear, bag: o que a pessoa tem; want: a etapa da build. hide: "", "low" (brancos e azuis) ou "mid" (e amarelos).
     short: poucas regras, para montar à mão no jogo. Devolve as regras, na ordem em que valem, e o que ficou de fora. */
  function make({ gear = {}, bag = [], want, cat, ix, hide = "", short = false }) {
    const mine = CHAR.align(gear, want), items = [...Object.values(gear), ...bag], owned = (w) => items.some((it) => CHAR.compare(it, w).name && !/^Aspecto/.test(w.name)), rules = [], out = [];
    const rule = (name, act, color, say, ...when) => ({ name: ruleName(name), act, color, say, when });
    const top = [], maybe = [], ends = [];

    // 1. Únicos e conjuntos que a build usa
    const hunt = [], have = [], sets = [];
    for (const [slot, w] of Object.entries(want)) {
      const charm = family(slot) === "charm";
      if (isUnique(w)) {
        const x = catalogUnique(w, cat), ids = x && DATA.u[x.i[0]]?.[charm ? 1 : 0];
        if (!ids?.length) { out.push({ slot, why: "unique", name: w.name }); continue; }
        const l = owned(w) ? have : hunt; if (!l.some((q) => q.name === x.p && q.charm === charm)) l.push({ name: x.p, ids, charm });
      } else if (w.rarity === "set") {
        const s = setOf(w); if (!s) { out.push({ slot, why: "set", name: w.name }); continue; }
        if (!owned(w) && !sets.some((q) => q[2] === s[2])) sets.push(s);
      }
    }
    // Um único pode ter mais de um número; ele não se divide entre duas regras
    const groups = (l) => l.reduce((a, x) => { const g = a.at(-1); if (g && g.reduce((n, q) => n + q.ids.length, 0) + x.ids.length <= MAX.uniques) g.push(x); else a.push([x]); return a; }, []);
    const names = (g) => g.map((x) => x.name + (x.charm ? " (amuleto do Talismã)" : ""));
    groups(hunt).forEach((g, i) => top.push(rule("Único que falta" + (i ? " " + (i + 1) : ""), PAINT, COLORS.hunt, "Únicos da build que você ainda não tem", { t: UNIQUE, ids: g.flatMap((x) => x.ids), names: names(g) })));
    chunk(sets, MAX.sets).forEach((g, i) => top.push(rule("Conjunto que falta" + (i ? " " + (i + 1) : ""), PAINT, COLORS.hunt, "Peças do Talismã dos conjuntos da build", { t: SET, ids: g.map((x) => x[2]), names: g.map((x) => x[0]) })));
    top.push(rule("Mítico", PAINT, COLORS.mythic, "Qualquer mítico", { t: RARITY, a: RAR.mythic }));

    // 2. Peças com mais afixos da build do que a sua
    const slots = [];
    for (const [slot, w] of Object.entries(want)) {
      if (isUnique(w) || w.rarity === "set" || family(slot) === "charm") continue;
      const type = typeOf(slot, w, cat), list = wanted(w, ix); if (!type || !DATA.t[type.t]) { out.push({ slot, why: "type", name: w.type }); continue; }
      if (!list.length) { out.push({ slot, why: "affix", name: w.name }); continue; }
      const pool = [mine[slot], ...bag.filter((it) => CHAR.slotsOf(it.cat).includes(slot))].filter(Boolean), all = Math.min(MAX.least, list.length);
      const count = (it) => Math.min(all, list.filter((q) => it.affixes.some((m) => m.k !== "t" && CHAR.same(m, q.a))).length);
      const best = pool.map((it) => ({ it, n: count(it) })).sort((a, b) => b.n - a.n || (b.it.power || 0) - (a.it.power || 0))[0];
      slots.push({ slot, type, list, all, hits: best ? best.n : 0, read: !!mine[slot], power: best?.it.power || 0, big: !!best && best.it.affixes.some((a) => a.ga) });
    }
    // Anéis e armas iguais dividem a regra, e vale a mais fraca das duas
    const kinds = [];
    for (const s of slots) { const key = s.type.t + s.list.map((q) => q.id).sort().join(), old = kinds.find((k) => k.key === key); if (!old) kinds.push({ ...s, key, slots: [s.slot] }); else { old.slots.push(s.slot); if (s.hits < old.hits || (s.hits === old.hits && s.power < old.power)) Object.assign(old, { hits: s.hits, power: s.power, big: s.big, read: s.read }); } }
    const affix = (l, a) => ({ t: AFFIX, ids: l.map((q) => q.id), a, names: l.map((q) => q.name) }), kind = (k) => ({ t: TYPE, ids: [DATA.t[k.type.t]], names: [k.type.p] }), label = (k) => k.type.p.replace(" de Duas Mãos", " 2M");
    if (short) {
      // Uma regra só para todas as peças: três ou mais dos afixos que a build mais pede
      const n = new Map(); for (const k of kinds) for (const q of k.list) n.set(q.id, { ...q, n: (n.get(q.id)?.n || 0) + k.slots.length });
      const l = [...n.values()].sort((a, b) => b.n - a.n).slice(0, MAX.affixes), least = Math.min(3, l.length);
      if (l.length) top.push(rule("Afixos da build", PAINT, COLORS.up, `Peças com ${least} ou mais afixos que a build pede`, affix(l, least)));
    } else for (const k of kinds) {
      const n = Math.max(Math.min(2, k.all), k.hits + 1), have = k.read ? `a sua tem ${k.hits}` : "ainda não li a sua";
      if (n <= k.all) top.push(rule("Melhora " + label(k), PAINT, COLORS.up, `${k.type.p} com ${n} ou mais afixos da build (${have})`, kind(k), affix(k.list, n)));
      else if (!k.big) top.push(rule("Melhora " + label(k), PAINT, COLORS.up, `${k.type.p} com os ${k.all} afixos da build e pelo menos um afixo maior (a sua já tem os ${k.all})`, kind(k), affix(k.list, k.all), { t: GREATER, a: 1, flag: 1 }));
      else out.push({ slot: k.slots[0], why: "done", name: k.type.p });
      if (n <= k.all && k.hits >= 2 && k.power && k.power < MAX.power) maybe.push(rule("Talvez " + label(k), PAINT, COLORS.maybe, `${k.type.p} com ${k.hits} afixos da build, como a sua, e mais poder`, kind(k), affix(k.list, k.hits), { t: POWER, a: k.power + 1, b: MAX.power }));
    }
    if (have.length && !short) groups(have).forEach((g, i) => maybe.unshift(rule("Seu único, com maior" + (i ? " " + (i + 1) : ""), PAINT, COLORS.maybe, "Únicos que você já tem, com afixo maior", { t: UNIQUE, ids: g.flatMap((x) => x.ids), names: names(g) }, { t: GREATER, a: 1, flag: 1 })));

    // 3. Códice, e o que esconder. Nada some se combinou com uma regra de cima
    ends.push(rule("Melhora o Códice", PAINT, COLORS.codex, "Lendário com um aspecto mais forte que o do seu Códice", { t: CODEX, flag: 1 }));
    if (hide) {
      ends.push(rule("Talismã à vista", SHOW, "FFFFFF", "Amuletos do Talismã e Selos continuam aparecendo", { t: TYPE, ids: [DATA.t.Charm, DATA.t.HoradricSeal], names: ["Amuleto do Talismã", "Selo Horádrico"] }));
      ends.push(rule("Com afixo maior", SHOW, "FFFFFF", "Tudo o que tem afixo maior continua aparecendo", { t: GREATER, a: 1, flag: 1 }));
      ends.push(rule(hide === "mid" ? "Esconde fracos" : "Esconde branco e azul", HIDE, "FFFFFF", hide === "mid" ? "Some com brancos, azuis e amarelos" : "Some com brancos e azuis", { t: RARITY, a: RAR.common | RAR.magic | (hide === "mid" ? RAR.rare : 0) }));
    }
    const room = MAX.rules - ends.length; if (top.length > room) out.push({ why: "room", n: top.length - room });
    rules.push(...top.slice(0, room), ...maybe.slice(0, Math.max(0, room - top.length)), ...ends);
    return { rules, out };
  }

  // As condições de uma regra em palavras, com o nome que a tela do jogo em inglês usa
  const RARITY_PT = [[1, "Comum"], [2, "Mágico"], [4, "Raro"], [8, "Lendário"], [16, "Único"], [32, "Mítico"], [64, "Conjunto"]];
  function words(c) {
    const l = (c.names || []).join(", ");
    switch (c.t) {
      case POWER: return ["Poder do item", `de ${c.a} a ${c.b}`, "Item Power Range"];
      case RARITY: return ["Raridade", RARITY_PT.filter(([n]) => c.a & n).map((x) => x[1]).join(", "), "Item Rarity Match"];
      case CODEX: return ["Melhoria do Códice", "marque que é melhoria", "Codex Upgrade Check"];
      case GREATER: return ["Afixos maiores", c.flag ? `pelo menos ${c.a}` : `menos de ${c.a}`, "Greater Affix Check"];
      case TYPE: return ["Tipo de item", l, "Item Type Match"];
      case AFFIX: return ["Afixos obrigatórios", `pelo menos ${c.a} destes: ${l}`, "Has Required Affixes"];
      case UNIQUE: return ["Único específico", (c.names || []).join("; "), "Is Specific Unique"];
      case SET: return ["Bônus de conjunto do Talismã", l, "Talisman Set Bonus"];
    }
    return ["Condição", "", ""];
  }
  const api = { MAX, SHOW, PAINT, HIDE, COLORS, encode, decode, make, words, affixName, ruleName, setOf, wanted, typeOf };
  if (node) module.exports = api; else root.FILTRO = api;
})(typeof window !== "undefined" ? window : globalThis);
