// Conversão das builds do Maxroll e do Mobalytics para o formato do programa.
// Não toca na tela: funciona no navegador e no Node (testes).
(function (root) {
  "use strict";
  const CONJ = typeof module !== "undefined" && module.exports ? require("./conjuntos.js") : root.CONJ;
  const CLASSES = ["Mago", "Druida", "Bárbaro", "Renegado", "Necromante", "Natispírito", "Paladino", "Bruxo"];
  const CLASSES_EN = ["sorcerer", "druid", "barbarian", "rogue", "necromancer", "spiritborn", "paladin", "warlock"];
  const SLOTS = {
    helm: "Elmo", chest: "Peitoral", gloves: "Luvas", pants: "Calças", boots: "Botas",
    amulet: "Amuleto", ring1: "Anel 1", ring2: "Anel 2",
    weapon1: "Arma 1", weapon2: "Arma 2", weapon3: "Arma 3", weapon4: "Arma 4",
    ranged: "Arma de longo alcance", offhand: "Mão secundária", seal: "Selo Horádrico",
    charm1: "Amuleto do Talismã 1", charm2: "Amuleto do Talismã 2", charm3: "Amuleto do Talismã 3",
    charm4: "Amuleto do Talismã 4", charm5: "Amuleto do Talismã 5", charm6: "Amuleto do Talismã 6",
  };
  const RARITIES = ["common", "legendary", "unique", "set", "mythic"];
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8).padEnd(6, "0");

  // Uma peça comporta 4 afixos. O guia que lista mais põe em ordem de importância, então ficam os 4 primeiros, com a vez
  // para os que ele pede maiores. Os outros vão para spare: não aparecem como pedido, mas o programa sabe que servem
  const MAX_AFFIXES = 4;
  // A linha horádrica que entrou entre os afixos (ou foi parar nos que sobram) volta para o lugar dela. No selo ela é afixo mesmo
  function horaOut(g, slot) {
    if (!slot || /^(seal|charm)/.test(slot)) return false;
    const is = (a) => !!CONJ.line(a.t), l = [...g.affixes, ...(g.spare || [])].filter(is); if (!l.length) return false;
    g.affixes = g.affixes.filter((a) => !is(a)); if (g.spare) { g.spare = g.spare.filter((a) => !is(a)); if (!g.spare.length) delete g.spare; }
    for (const a of l) if (!(g.plus || []).some((t) => CONJ.sameLine(t, a.t))) (g.plus ||= []).push(CONJ.tidy(a.t));
    return true;
  }
  function main4(g, slot) {
    const moved = horaOut(g, slot);
    const e = g.affixes.filter((a) => (a.k || "e") === "e"); if (e.length <= MAX_AFFIXES) return moved;
    const keep = new Set([...e.filter((a) => a.ga), ...e.filter((a) => !a.ga)].slice(0, MAX_AFFIXES));
    g.spare = [...(g.spare || []), ...e.filter((a) => !keep.has(a)).map(({ t, en }) => ({ t, en: en || "" }))]; g.affixes = g.affixes.filter((a) => (a.k || "e") !== "e" || keep.has(a));
    return true;
  }
  // As builds salvas antes desta regra
  const trim4 = (b) => b.variants.map((v) => Object.entries(v.gear || {}).map(([s, g]) => main4(g, s)).some(Boolean)).some(Boolean);

  // Tira marcações do jogo: "[ms]Anel", "{c_important}X{/c}", "[expr|fmt|]"
  function plain(s) {
    return String(s || "")
      .replace(/^\s*\[(?:[mfn][sp]|n)\]/, "")
      .replace(/\{c_label\}|\{[^{}]*\}/g, "")
      .replace(/\\\[x\\\]/g, "")
      .replace(/\[[^\[\]]*\|([^\[\]]*)\|[^\[\]]*\]/g, (_, f) => (f.includes("%") ? "#%" : "#"))
      .replace(/[ \t]+/g, " ").replace(/\r/g, "").trim();
  }
  const num = (n) => (Math.round(n * 100) / 100).toLocaleString("pt-BR");
  function fill(text, values, pct) {
    if (!values || values.length !== 1 || (text.match(/#/g) || []).length !== 1) return text;
    return text.replace("#", num(pct ? values[0] * 100 : values[0]));
  }

  function indexCatalog(cat) {
    const ix = {};
    for (const k in cat) {
      ix[k] = new Map();
      for (const x of cat[k]) for (const i of x.i || []) ix[k].set(i, x);
    }
    return ix;
  }

  // ---------- Maxroll ----------
  const MAX_SLOTS = { 4: "helm", 5: "chest", 6: "offhand", 10: "ranged", 13: "gloves", 14: "pants", 15: "boots", 16: "ring1", 17: "ring2", 18: "amulet", 20: "seal", 21: "charm1", 22: "charm2", 23: "charm3", 24: "charm4", 25: "charm5", 26: "charm6" };
  const DATA = "https://assets-ng.maxroll.gg/d4-tools/game/data.";

  function boardLayout(board) {
    return board.nodes.map((n) => !n ? "." : /Gate/.test(n) ? "g" : /Socket/.test(n) ? "s" : /Start/.test(n) ? "x"
      : /Legendary/.test(n) ? "l" : /Rare/.test(n) ? "r" : /Magic/.test(n) ? "m" : "n").join("");
  }

  function convertMaxroll(profile, game, cat, url, fragment) {
    const { data: D, pt: T, en: E } = game;
    const ix = indexCatalog(cat);
    const b = JSON.parse(profile.data);
    const cls = Math.max(0, CLASSES_EN.indexOf(String(profile.class || "").toLowerCase()));
    const affixKey = new Map(Object.entries(D.affixes).map(([k, a]) => [a.id, k]));
    const tr = (sec, id) => ({ pt: plain(T[sec]?.[id]?.name), en: plain(E[sec]?.[id]?.name) });

    function affix(a, kind) {
      const key = affixKey.get(a.nid), raw = D.affixes[key];
      const known = ix.affixes.get(String(a.nid));
      if (!known && raw && (raw.magicType === 2 || raw.magicType === 4)) return null; // poder do único
      let pt, en;
      if (known) { pt = fill(known.p, a.values, known.v); en = fill(known.e, a.values, known.v); }
      else {
        const d = T.affixes[key]?.desc;
        if (!d) return { t: "Afixo desconhecido (" + a.nid + ")", en: "", k: kind, ga: !!a.greater, ok: false };
        const pct = /\*\s*100/.test(d);
        pt = fill(plain(d).replace(/\s+/g, " "), a.values, pct); en = fill(plain(E.affixes[key]?.desc).replace(/\s+/g, " "), a.values, pct);
      }
      return { t: pt, en, k: kind, ga: !!a.greater, ok: false };
    }

    // Item horádrico: a linha de um conjunto do Talismã em uma peça comum. O número do atributo que conta as peças muda quando o jogo
    // é atualizado (828, 829...), então ele é achado pelo nome
    const counts = new Set(Object.keys(D.attributes || {}).filter((k) => D.attributes[k]?.name === "Set_Item_Count").map(Number)); if (!counts.size) counts.add(829);
    const setById = new Map(Object.entries(D.itemSets || {}).flatMap(([k, s]) => [[s.id, k], [k, k]])), plusOne = (k) => "+1 na contagem do conjunto " + tr("itemSets", k).pt;
    function setLine(a) {
      const key = affixKey.get(a?.nid), one = (D.affixes[key]?.attributes || []).find((x) => counts.has(x.id) && setById.has(x.param)); if (!key) return "";
      if (one) return plusOne(setById.get(one.param));
      const d = T.affixes[key]?.desc || "", name = /\{c_set\}([^{}]+)\{\/c\}\s*:/.exec(d); if (CONJ.isCount(plain(d)) && CONJ.line(plain(d))) return CONJ.tidy(plain(d));
      const need = D.affixes[key].condition, of = counts.has(need?.id) && setById.get(need.param); if (!/^Talisman_SealAffix_/.test(key) && !name && !of) return "";
      return (of && !name ? tr("itemSets", of).pt + ": " : "") + fill(plain(d).replace(/\s+/g, " "), a.values, /\*\s*100/.test(d)).replace(/:\s*\+\s*x/, ": x").replace(/\s*\.$/, "");
    }
    // Onde o site guarda o efeito horádrico pode mudar: procura em tudo o que a peça tem e o programa não conhece
    const KNOWN = new Set(["id", "power", "name", "implicits", "explicits", "tempered", "aspects", "legendaryPower", "sockets", "upgrade", "mythic", "values", "greater"]), odd = new Set();
    const nidOf = (v) => (affixKey.has(v) ? v : typeof v === "string" && Object.hasOwn(D.affixes, v) ? D.affixes[v].id : undefined);
    function horadric(it, type) {
      const out = new Set(), plug = /^(Charm|HoradricSeal)$/.test(type);
      const walk = (v, deep) => {
        if (v === null || v === undefined || deep > 4) return;
        if (typeof v !== "object") { const l = setById.has(v) ? plusOne(setById.get(v)) : setLine({ nid: nidOf(v) }); if (l) out.add(l); return; }
        const own = Array.isArray(v) ? null : [v.nid, v.affix, v.id].map(nidOf).find((n) => affixKey.has(n)), l = own && setLine({ nid: own, values: v.values || (v.value === undefined ? undefined : [v.value]) }); if (l) { out.add(l); return; }
        Object.values(v).forEach((x) => walk(x, deep + 1));
      };
      for (const k of ["implicits", "explicits", "tempered", "aspects", "legendaryPower"]) for (const a of [].concat(it[k] || [])) { const l = (!plug || /Count/.test(k)) && setLine(a); if (l) out.add(l); }
      for (const k in it) if (!KNOWN.has(k)) { const n = out.size; walk(it[k], 0); if (out.size === n && it[k] && typeof it[k] === "object" && Object.keys(it[k]).length) odd.add(k); }
      return [...out];
    }
    function item(it) {
      const g = D.items[it.id] || {};
      const type = T.itemTypes[g.type] ? plain(T.itemTypes[g.type].name) : "";
      const mythicUp = it.mythic && g.magicType === 2;
      const out = { name: "", en: "", type, rarity: mythicUp ? "mythic" : RARITIES[g.magicType] || "common", desc: "", affixes: [], sockets: [], own: false, ...(g.image && { img: g.image }) };
      const named = g.magicType >= 2 ? tr("items", it.id) : null;
      const mine = !/^(Charm|HoradricSeal)$/.test(g.type), plus = horadric(it, g.type), powers = [].concat(it.legendaryPower || [], it.aspects || []).filter((a) => !mine || !setLine(a)), aspectRef = powers[0];
      const aspect = (ref) => { const c = ix.aspects.get(String(ref.nid)), k = affixKey.get(ref.nid), pre = T.affixes[k]?.prefix || T.affixes[k]?.suffix; return c ? c.p : plain(pre); };
      if (named && named.pt) {
        out.name = named.pt; out.en = named.en;
        out.desc = ix.uniques.get(it.id)?.d || "";
        if (g.set) out.desc = "Conjunto: " + tr("itemSets", g.set).pt;
      } else if (aspectRef) {
        const c = ix.aspects.get(String(aspectRef.nid)), k = affixKey.get(aspectRef.nid);
        const pre = T.affixes[k]?.prefix || T.affixes[k]?.suffix, preEn = E.affixes[k]?.prefix || E.affixes[k]?.suffix;
        out.name = "Aspecto: " + (c ? c.p : plain(pre) || "desconhecido");
        out.en = c ? c.e : plain(preEn);
        out.desc = c ? c.d : plain(T.affixes[k]?.desc);
        out.rarity = "legendary";
      } else out.name = type || it.name || it.id;
      for (const [list, k] of [["implicits", "i"], ["explicits", "e"], ["tempered", "t"]])
        for (const a of it[list] || []) { const r = a && !(mine && setLine(a)) && affix(a, k); if (r) out.affixes.push(r); }
      if (plus.length) out.plus = plus;
      // Segundo aspecto da peça. Em item com nome próprio não: pode ser sobra de quando a pessoa do guia trocou de item
      const more = named?.pt ? [] : powers.slice(1).map(aspect).filter(Boolean); if (more.length) out.more = more;
      for (const s of it.sockets || []) if (s) out.sockets.push(tr("items", s).pt || s);
      return out;
    }

    const treeName = Object.keys(D.skillTrees).find((k) => k.toLowerCase().startsWith(CLASSES_EN[cls]));
    const nodes = new Map((D.skillTrees[treeName]?.nodes || []).map((n) => [String(n.id), n]));
    function skills(p) {
      const steps = p.skillTree?.steps || [];
      const step = steps[steps.length - 1];
      const bar = (p.skillBar || []).filter(Boolean), map = new Map();
      const get = (power) => {
        if (!map.has(power)) { const n = tr("skills", power); map.set(power, { n: n.pt || n.en || power, en: n.en, r: 0, mods: [], bar: bar.includes(power) }); }
        return map.get(power);
      };
      bar.forEach(get);
      // Dois formatos: {nó: pontos} ou a lista de nós na ordem em que os pontos são gastos.
      let ranks = step?.data || {};
      if (Array.isArray(ranks)) { const n = {}; for (const id of ranks) n[id] = (n[id] || 0) + 1; ranks = n; }
      for (const [id, rank] of Object.entries(ranks)) {
        const rw = rank > 0 && D.skillTreeRewards[nodes.get(id)?.rewardId];
        if (!rw || !rw.power) continue;
        const s = get(rw.power);
        if (rw.type === 1) {
          const i = (D.skills[rw.power]?.mods || []).findIndex((m) => m.id === rw.mod);
          const m = T.skills[rw.power]?.mods?.[i];
          if (m?.name) s.mods.push(plain(m.name));
        } else s.r = rank;
      }
      return [...map.values()];
    }

    // Nível em que cada nó abre de verdade: o maior exigido no caminho desde o grupo de habilidades
    const opens = (() => {
      const l = D.skillTrees[treeName]?.nodes || [], need = l.map((n) => n.requiredLevel || 0), at = l.map((n) => (n.root === 1 ? n.requiredLevel || 0 : Infinity));
      const wires = D.skillTrees[treeName]?.connections || [];
      for (let again = true; again;) { again = false; for (const { node1: a, node2: b } of wires) for (const [x, y] of [[a, b], [b, a]]) { const v = Math.max(at[x], need[y]); if (v < at[y]) { at[y] = v; again = true; } } }
      return new Map(l.map((n, i) => [String(n.id), at[i] < Infinity ? at[i] : need[i]]));
    })();
    // Ordem dos pontos de habilidade. O site guarda cada etapa de dois jeitos: a lista de nós na ordem dos
    // cliques, ou só quantos pontos cada nó tem ao fim da etapa. No segundo a ordem dentro da etapa não existe,
    // então os pontos vão pelo nível em que abrem.
    function path(p) {
      const steps = (p.skillTree?.steps || []).filter((s) => s?.data), listed = (s) => Array.isArray(s.data);
      const rw = (id) => { const n = nodes.get(String(id)), r = n && D.skillTreeRewards[n.rewardId]; return r?.power ? r : null; };
      const sorted = steps.length > 0 && steps.every(listed);
      if (!sorted && steps.length < 2) return null;
      // Listas que, somadas, passam do limite de um nó repetem as etapas de antes
      const sum = {}; if (sorted) for (const s of steps) for (const id of s.data) sum[id] = (sum[id] || 0) + 1;
      const whole = !sorted || Object.entries(sum).some(([id, n]) => { const r = rw(id); return r && n > (r.type === 1 ? 1 : r.ranks || 15); });
      const have = new Map(), out = [];
      const put = (pts, id, to) => {
        const r = rw(id), was = have.get(id) || 0; if (!r || to === was) return;
        to ? have.set(id, to) : have.delete(id);
        const last = pts.at(-1);
        if (last && last.id === id && last.c > 0 && to > was) { last.r = to; last.c += to - was; return; }
        const x = { id, n: tr("skills", r.power).pt || tr("skills", r.power).en || r.power, en: tr("skills", r.power).en, m: "", me: "", r: to, c: to - was, q: opens.get(id) };
        if (r.type === 1) { const i = (D.skills[r.power]?.mods || []).findIndex((m) => m.id === r.mod), name = (t) => plain(t.skills[r.power]?.mods?.[i]?.name || ""); x.me = name(E); x.m = name(T) || x.me || "Aprimoramento"; }
        pts.push(x);
      };
      steps.forEach((s, k) => {
        const pts = [], end = {};
        if (listed(s)) for (const id of s.data) end[id] = (end[id] || 0) + 1; else for (const id in s.data) if (s.data[id] > 0) end[id] = s.data[id];
        if (whole) for (const id of [...have.keys()]) if ((end[id] || 0) < have.get(id)) put(pts, id, end[id] || 0);
        if (listed(s)) {
          const skip = whole ? new Map(have) : new Map();
          for (const v of s.data) { const id = String(v); if (skip.get(id) > 0) skip.set(id, skip.get(id) - 1); else put(pts, id, (have.get(id) || 0) + 1); }
        } else {
          const fresh = Object.keys(end).filter((id) => rw(id) && end[id] > (have.get(id) || 0)).sort((a, z) => opens.get(a) - opens.get(z));
          for (const id of fresh) if (rw(id).type === 0 && !have.has(id)) put(pts, id, 1);
          for (const id of fresh) if (rw(id).type === 1) put(pts, id, end[id]);
          for (const id of fresh) if (rw(id).type === 0) put(pts, id, end[id]);
        }
        if (pts.length) out.push({ name: s.name || "Etapa " + (k + 1), pts: pts.map(({ id, ...x }) => x) });
      });
      return out.length ? { name: p.name || "Progressão", sorted, steps: out } : null;
    }

    function merc(p) {
      const m = p.mercenary || {}; if (!m.id && !m.support) return null;
      const ids = Array.isArray(m.tree) ? m.tree : Object.keys(m.tree || {}).filter((k) => m.tree[k] > 0), [skill, call] = m.supportSkills || [];
      return { id: m.id || "", nodes: ids.map(Number), support: m.support || "", skill: skill || "", call: (call && T.skills[call] && tr("skills", call).pt) || "" };
    }

    // Escolhas próprias da classe nesta etapa: encantamentos, bênçãos, juramento... Guarda os códigos como vêm; mecanicas.js dá os nomes
    function mech(p) {
      const FIELDS = [["enchants"], ["spiritBoons"], ["technique"], ["specialization"], ["minionUpgrades"], ["animalSpirits"], ["oath"], ["warlockShard", "warlockFragment"]][cls] || [];
      const flat = (v) => (typeof v === "string" && v ? [v] : typeof v === "number" ? [String(v)] : Array.isArray(v) ? v.flatMap(flat) : v && typeof v === "object" ? (typeof v.id === "string" || typeof v.id === "number" ? [String(v.id)] : Object.keys(v).filter((k) => v[k])) : []);
      const l = FIELDS.flatMap((f) => flat(p[f])), w = cls === 5 ? l : [...new Set(l)]; // Natispírito pode repetir o animal
      // Bárbaro: com que armas cada habilidade é usada
      const a = cls === 2 && p.arsenal && typeof p.arsenal === "object" ? Object.entries(p.arsenal).filter(([k, v]) => T.skills[k] && ["blunt", "slash", "dual"].includes(v)).map(([k, t]) => ({ n: tr("skills", k).pt || tr("skills", k).en || k, t })) : [];
      return w.length || a.length ? { w, a } : null;
    }

    const layouts = {};
    function paragon(p) {
      return (p.paragon?.steps || []).map((st, i) => ({
        name: st.name || "Etapa " + (i + 1),
        boards: (Array.isArray(st.data) ? st.data : st.data?.boards || []).map((bd) => {
          if (D.paragonBoards[bd.id]) layouts[bd.id] = boardLayout(D.paragonBoards[bd.id]);
          return {
            id: bd.id, n: tr("paragonBoards", bd.id).pt || bd.id, en: tr("paragonBoards", bd.id).en,
            g: bd.glyph ? tr("paragonGlyphs", bd.glyph).pt || bd.glyph : "", gen: bd.glyph ? tr("paragonGlyphs", bd.glyph).en : "",
            gl: bd.glyphLevel || 0, rot: (bd.rotation || 0) % 4, ...(bd.position && { x: bd.position.x, y: bd.position.y }),
            nodes: Object.keys(bd.nodes || {}).filter((k) => bd.nodes[k]).map(Number),
          };
        }),
      }));
    }

    function extra(p) {
      const out = [], m = p.mercenary || {};
      if (m.id) out.push({ k: "Mercenário", v: tr("mercenaries", m.id).pt || m.id });
      if (m.support) out.push({ k: "Reforço", v: tr("mercenaries", m.support).pt || m.support });
      return out;
    }

    const variants = [];
    let active = 0;
    const visible = b.profiles.map((p, i) => [p, i]).filter(([p]) => p.hidden !== true);
    visible.forEach(([p, i], pos) => {
      const gear = {};
      let w = 1;
      for (const [slot, ref] of Object.entries(p.items || {})) {
        const it = b.items[ref];
        if (!it) continue;
        const key = MAX_SLOTS[slot] || ([7, 8, 9, 11, 12].includes(+slot) && w <= 4 ? "weapon" + w++ : null);
        if (key) gear[key] = item(it);
      }
      if (/^\d+$/.test(fragment || "") ? pos === +fragment - 1 : i === b.activeProfile) active = pos;
      variants.push({ id: uid(), name: p.name || "Variante " + (pos + 1), gear, skills: skills(p), paragon: paragon(p), extra: extra(p), merc: merc(p), mech: mech(p) });
    });
    if (!variants.length) throw new Error("Essa build do Maxroll está vazia.");
    // Os perfis ocultos entram aqui: é neles que muitos guias guardam a árvore de leveling
    const paths = b.profiles.map(path).filter(Boolean);
    return normalize({
      paths, name: profile.name || "Build do Maxroll", cls, source: "Maxroll", url, season: String(profile.season || ""),
      active, layouts, variants, filters: (b.lootFilters || []).filter((f) => f.code).map((f) => ({ name: f.name || "Filtro", code: f.code })), odd: [...odd], hora: HORA,
    });
  }

  // Sobe quando o programa aprende a ler mais da parte horádrica do site: as builds lidas antes disso buscam só essa parte, uma vez
  const HORA = 2;
  // `get` baixa um endereço e devolve o texto
  async function importMaxroll(url, get, cat, say) {
    let link = url;
    if (!/\/d4\/planner\//.test(url)) {
      say("Lendo o guia…");
      const m = (await get(url)).match(/https:\/\/maxroll\.gg\/d4\/planner\/[a-z0-9]+(?:#\d+)?/i);
      if (!m) throw new Error("Não achei uma build nessa página do Maxroll. Abra o guia e copie o link do planner.");
      link = m[0];
    }
    const m = link.match(/\/d4\/planner\/([a-z0-9]+)[^#]*(?:#(.*))?/i);
    if (!m) throw new Error("Esse link do planner não tem o código da build.");
    say("Baixando a build e os dados do jogo…");
    const [profile, data, pt, en] = await Promise.all([
      get("https://planners.maxroll.gg/profiles/d4/" + m[1]),
      get(DATA + "min.json?latest"), get(DATA + "ptbr.json?latest"), get(DATA + "enus.json?latest"),
    ].map(async (p) => JSON.parse(await p)));
    say("Convertendo…");
    return { ...convertMaxroll(profile, { data, pt, en }, cat, url, m[2]), got: Date.now() };
  }

  // Lista de guias da página maxroll.gg/d4/build-guides
  const GUIDES_URL = "https://maxroll.gg/d4/build-guides";
  function firstObject(text, from) {
    let depth = 0, str = false;
    for (let i = from; i < text.length; i++) {
      const c = text[i];
      if (str) { if (c === "\\") i++; else if (c === '"') str = false; }
      else if (c === '"') str = true;
      else if (c === "{") depth++;
      else if (c === "}" && !--depth) return JSON.parse(text.slice(from, i + 1));
    }
    throw new Error("incompleto");
  }
  const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
  const decode = (s) => String(s || "").replace(/<[^>]*>/g, "").replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (m, d, x, n) =>
    d ? String.fromCodePoint(+d) : x ? String.fromCodePoint(parseInt(x, 16)) : ENT[n] || m);
  function parseGuides(html) {
    let res = null;
    try {
      const at = html.indexOf("window.__remixContext");
      for (const n of walk(firstObject(html, html.indexOf("{", at)))) if (at >= 0 && Array.isArray(n.hits)) { res = n; break; }
    } catch { /* cai no erro abaixo */ }
    const items = (res?.hits || []).filter((g) => /^https:\/\/maxroll\.gg\/d4\/build-guides\/[a-z0-9-]+$/.test(g.permalink || "")).map((g) => ({
      title: decode(g.post_title), url: g.permalink, text: decode(g.excerpt), author: decode(g.post_author?.display_name),
      cls: CLASSES_EN.indexOf(String(g.taxonomies?.classes?.[0] || "").replace(/^d4-/, "")),
      kind: (g.taxonomies?.metas || []).includes("d4-leveling") ? "leveling" : "endgame", updated: (g.post_modified_unix || 0) * 1000,
    }));
    if (!items.length) throw new Error("O Maxroll mudou a página de guias e não consegui ler a lista. Importar pelo link pode continuar funcionando.");
    return { items: items.sort((a, b) => b.updated - a.updated), total: Math.max(items.length, res.estimatedTotalHits || 0) };
  }

  // Tier list de endgame. A ordem dos itens dentro de cada faixa é a do site.
  const TIERS_URL = "https://maxroll.gg/d4/tierlists/endgame-tier-list";
  // Endereço da tier list de leveling: o que o índice do site indicar, ou o nome mais provável
  const TIERS_INDEX = "https://maxroll.gg/d4/tierlists", LEVELING_URL = "https://maxroll.gg/d4/tierlists/leveling-tier-list";
  const levelingLinks = (html) => [...new Set([...String(html).matchAll(/\/d4\/tierlists\/([a-z0-9-]*level[a-z0-9-]*)/g)].map((m) => "https://maxroll.gg/d4/tierlists/" + m[1]))];
  // Sem tier list, os guias de leveling separados por classe
  function levelingByClass(guides) {
    const l = guides.items.filter((g) => g.kind === "leveling" && g.cls >= 0);
    return { byClass: true, updated: "", season: "", tiers: CLASSES.map((name, cls) => ({ name, cls, items: l.filter((g) => g.cls === cls).map((g) => ({ name: g.title.replace(/\s*(leveling|build)?\s*(build)?\s*guide$/i, "").trim() || g.title, url: g.url, cls, move: 0, fresh: false })) })).filter((t) => t.items.length) };
  }
  function parseTiers(html) {
    let block = null, post = null;
    try {
      const at = html.indexOf("window.__remixContext");
      if (at >= 0) for (const n of walk(firstObject(html, html.indexOf("{", at)))) {
        if (!post && Array.isArray(n.gutenbergBlock)) post = n;
        if (Array.isArray(n.tiers) && Array.isArray(n.items)) { block = n; break; }
      }
    } catch { /* cai no erro abaixo */ }
    const tiers = (block?.tiers || []).map((t) => ({ name: decode(t?.name), items: [] }));
    for (const x of block?.items || []) {
      const t = tiers.find((y) => y.name === x?.tier); // fora das faixas ficam as versões com bug, que o site não mostra
      if (!t || !/^https:\/\/maxroll\.gg\/d4\/build-guides\/[a-z0-9-]+\/?$/.test(x.link || "")) continue;
      const m = /^is(Up|Down)(\d)$/.exec(x.tierIndicator?.value || x.tierIndicator || "");
      t.items.push({ name: decode(x.name), url: x.link.replace(/\/$/, ""), cls: CLASSES_EN.indexOf(String(x.icon || "").replace(/^d4\//, "")), move: m ? (m[1] === "Up" ? 1 : -1) * m[2] : 0, fresh: !!x.isNew });
    }
    const full = tiers.filter((t) => t.items.length);
    if (!full.length) throw new Error("O Maxroll mudou a página da tier list e não consegui ler. A lista de guias pode continuar funcionando.");
    return { tiers: full, updated: /^\d{4}-\d\d-\d\d/.test(post?.modifiedIso || "") ? post.modifiedIso.slice(0, 10) : "", season: decode(post?.taxonomies?.gameVersion?.[0]) };
  }

  // ---------- Mobalytics (código-fonte colado) ----------
  function* walk(v) {
    if (!v || typeof v !== "object") return;
    if (!Array.isArray(v)) yield v;
    for (const k in v) yield* walk(v[k]);
  }
  const STOP = new Set(["of", "the", "a", "s", "to", "and", "skills"]);
  const words = (s) => new Set(String(s).toLowerCase().replace(/['’]/g, "").replace(/[^a-z ]+/g, " ").split(/\s+/)
    .map((w) => (w === "max" ? "maximum" : w)).filter((w) => w && !STOP.has(w)));
  function best(list, text, cls, min) {
    const q = words(text);
    let top = null, score = min;
    for (const x of list) {
      const w = (x._w ||= words(x.e));
      let n = 0;
      for (const t of q) if (w.has(t)) n++;
      let s = (2 * n) / (q.size + w.size || 1);
      if (cls >= 0 && x.c && !(x.c & (1 << cls))) s -= 0.05;
      if (s > score) { score = s; top = x; }
    }
    return top;
  }
  const title = (s) => String(s || "").replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());

  function mobSlot(slug, gear) {
    const s = slug.toLowerCase();
    const next = (base, max) => { for (let i = 1; i <= max; i++) if (!gear[base + i]) return base + i; return null; };
    if (/helm/.test(s)) return "helm"; if (/chest/.test(s)) return "chest"; if (/glove/.test(s)) return "gloves";
    if (/pants|legs/.test(s)) return "pants"; if (/boots/.test(s)) return "boots"; if (/amulet/.test(s)) return "amulet";
    if (/ring/.test(s)) return next("ring", 2); if (/ranged/.test(s)) return "ranged";
    if (/off-?hand/.test(s)) return "offhand"; if (/seal/.test(s)) return "seal"; if (/charm/.test(s)) return next("charm", 6);
    if (/weapon/.test(s)) return next("weapon", 4);
    return null;
  }

  function importMobalytics(text, cat, url) {
    let state;
    const at = text.search(/window\.__PRELOADED_STATE__\s*=/);
    try {
      if (at >= 0) {
        const body = text.slice(text.indexOf("=", at) + 1).split(/<\/script>/i)[0].trim();
        state = JSON.parse(body.replace(/;\s*$/, ""));
      } else state = JSON.parse(text);
    } catch { throw new Error("O texto colado está incompleto. Copie o código-fonte inteiro da página do Mobalytics."); }
    let build = null, cls = -1, season = "";
    const titles = {};
    for (const n of walk(state)) {
      if (!build && Array.isArray(n.buildVariants?.values)) build = n;
      for (const c of Array.isArray(n.childrenVariants) ? n.childrenVariants : []) if (c?.id && c.title) titles[c.id] ||= c.title;
      if (n.groupSlug === "class" && cls < 0) cls = CLASSES_EN.indexOf(String(n.name).toLowerCase());
      if (!season && typeof n.name === "string") season = n.name.match(/^Season\s+(\d+)$/i)?.[1] || "";
    }
    if (!build) throw new Error("Não achei uma build do Mobalytics nesse texto.");
    const variants = build.buildVariants.values.map((v, i) => {
      const gear = {}, skills = [];
      for (const s of v.genericBuilder?.slots || []) {
        const e = s.gameEntity || {}, name = String(e.entity?.title || e.title || "").trim();
        if (!name) continue;
        if (/skill/i.test(e.type || "")) { skills.push({ n: name, en: "", r: 0, mods: [], bar: true }); continue; }
        if (!["aspects", "uniqueItems", "charms", "seals", "items"].includes(e.type)) continue;
        const key = mobSlot(s.gameSlotSlug || "", gear);
        if (!key) continue;
        const uq = e.type === "uniqueItems" || e.type === "charms" ? best(cat.uniques, name.replace(/\(.*\)/, ""), cls, 0.8) : null;
        const asp = !uq && /aspect/i.test(name) ? best(cat.aspects, name.replace(/aspect/i, ""), cls, 0.7) : null;
        const m = e.modifiers || {};
        const conv = (list, k) => (list || []).map((a) => {
          const slug = String(a.id || a.slug || "").replace(/-/g, " "), f = best(cat.affixes, slug, cls, 0.6);
          return { t: f ? f.p : title(slug), en: f ? f.e : "", k, ga: a.isGreater === true, ok: false };
        });
        gear[key] = {
          name: uq ? uq.p : asp ? "Aspecto: " + asp.p : name, en: uq ? uq.e : asp ? asp.e : "", type: "", desc: (uq || asp)?.d || "",
          rarity: uq ? "unique" : e.type === "charms" ? "set" : "legendary", own: false,
          affixes: [...conv(m.implicitStats, "i"), ...conv(m.gearStats || m.charmStats || m.sealStats, "e"), ...conv(m.temperingStats, "t")],
          sockets: (m.socketStats || []).map((x) => title(x.slug || x.id)),
        };
      }
      const slugs = (v.paragon?.nodes || []).map((n) => n.slug || "");
      const boards = (v.paragon?.boards || []).map((b) => {
        const slug = b.board?.slug || "", nodes = [];
        for (const s of slugs) {
          const r = s.startsWith(slug + "-x") && s.slice(slug.length).match(/^-x(\d+)-y(\d+)$/);
          if (r) nodes.push((r[2] - 1) * 21 + (r[1] - 1));
        }
        const strip = (x) => title(String(x || "").replace(new RegExp("^(" + CLASSES_EN.join("|") + ")-"), ""));
        const bn = strip(slug), gn = strip(b.glyph?.slug);
        const cb = /start/i.test(bn) ? null : best(cat.boards, bn, -1, 0.8), cg = gn && best(cat.glyphs, gn, -1, 0.8);
        return { id: "", n: cb ? cb.p : /start/i.test(bn) ? "Iniciar" : bn, en: bn, g: cg ? cg.p : gn, gen: gn, gl: b.glyphLevel || 0, rot: Math.round((b.rotation || 0) / 90) % 4, nodes };
      });
      return { id: uid(), name: titles[v.id] || v.name || "Variante " + (i + 1), gear, skills, paragon: boards.length ? [{ name: "Final", boards }] : [], extra: [] };
    });
    if (!variants.length) throw new Error("Essa build do Mobalytics está vazia.");
    return normalize({ name: build.name || "Build do Mobalytics", cls: Math.max(0, cls), source: "Mobalytics", url: url || "", season, active: 0, layouts: {}, variants, filters: [] });
  }

  // ---------- Formato próprio ----------
  // Aceita qualquer JSON e devolve uma build bem formada; arquivos vêm de terceiros.
  function normalize(b) {
    const str = (v, n = 4000) => (typeof v === "string" ? v.slice(0, n) : typeof v === "number" ? String(v) : "");
    const arr = (v) => (Array.isArray(v) ? v.filter((x) => x !== null && x !== undefined) : []);
    const int = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.trunc(Number(v)) || 0));
    if (!b || typeof b !== "object" || !Array.isArray(b.variants)) throw new Error("Esse arquivo não é uma build deste programa.");
    const variants = arr(b.variants).map((v) => {
      const gear = {};
      for (const s in SLOTS) {
        const g = v.gear && v.gear[s];
        if (!g || typeof g !== "object") continue;
        gear[s] = {
          name: str(g.name, 200), en: str(g.en, 200), type: str(g.type, 100), rarity: RARITIES.includes(g.rarity) ? g.rarity : "legendary", desc: str(g.desc),
          ...(int(g.img, 0, 4294967295) && { img: int(g.img, 0, 4294967295) }), own: g.own === true, ...(g.hand === true && { hand: true }), sockets: arr(g.sockets).map((x) => str(x, 100)).filter(Boolean),
          affixes: arr(g.affixes).map((a) => ({ t: str(a.t, 600), en: str(a.en, 600), k: ["i", "e", "t"].includes(a.k) ? a.k : "e", ga: a.ga === true, ok: a.ok === true })).filter((a) => a.t),
        };
        const lists = { plus: arr(g.plus).map((x) => str(x, 300)).filter(Boolean).slice(0, 4), more: arr(g.more).map((x) => str(x, 100)).filter(Boolean).slice(0, 4), spare: arr(g.spare).map((a) => ({ t: str(a.t, 600), en: str(a.en, 600) })).filter((a) => a.t).slice(0, 20) };
        for (const k in lists) if (lists[k].length) gear[s][k] = lists[k];
        main4(gear[s], s);
      }
      return {
        id: uid(), name: str(v.name, 100) || "Variante", gear,
        skills: arr(v.skills).map((s) => ({ n: str(s.n, 100), en: str(s.en, 100), r: int(s.r, 0, 99), mods: arr(s.mods).map((m) => str(m, 100)), bar: s.bar === true })).filter((s) => s.n),
        paragon: arr(v.paragon).map((p) => ({ name: str(p.name, 100), boards: arr(p.boards).map((x) => ({
          id: str(x.id, 80), n: str(x.n, 100), en: str(x.en, 100), g: str(x.g, 100), gen: str(x.gen, 100), gl: int(x.gl, 0, 999), rot: int(x.rot, 0, 3), ...(Number.isInteger(x.x) && Number.isInteger(x.y) && Math.abs(x.x) < 30 && Math.abs(x.y) < 30 && { x: x.x, y: x.y }),
          nodes: arr(x.nodes).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < 441) })) })),
        extra: arr(v.extra).map((x) => ({ k: str(x.k, 60), v: str(x.v, 200) })),
        ...(v.merc && typeof v.merc === "object" && { merc: { id: str(v.merc.id, 80), nodes: arr(v.merc.nodes).map((n) => int(n, 0, 1e6)), support: str(v.merc.support, 80), skill: str(v.merc.skill, 100), call: str(v.merc.call, 100) } }),
        ...(v.mech && typeof v.mech === "object" && { mech: { w: arr(v.mech.w).map((x) => str(x, 100)).filter(Boolean).slice(0, 30), a: arr(v.mech.a).filter((x) => ["blunt", "slash", "dual"].includes(x.t)).map((x) => ({ n: str(x.n, 100), t: x.t })).filter((x) => x.n).slice(0, 30) } }),
      };
    });
    if (!variants.length) variants.push({ id: uid(), name: "Principal", gear: {}, skills: [], paragon: [], extra: [] });
    const layouts = {};
    for (const k in b.layouts || {}) if (/^[.ngsxlrm]{441}$/.test(b.layouts[k])) layouts[k] = b.layouts[k];
    return {
      id: uid(), v: 1, name: str(b.name, 150) || "Sem nome", cls: int(b.cls, 0, 7), source: str(b.source, 40), url: /^https:\/\//.test(b.url || "") ? str(b.url, 500) : "",
      paths: arr(b.paths).slice(0, 30).map((p) => ({ name: str(p.name, 100), sorted: p.sorted === true, steps: arr(p.steps).map((s) => ({ name: str(s.name, 100), pts: arr(s.pts).map((x) => ({
        n: str(x.n, 100), en: str(x.en, 100), m: str(x.m, 100), me: str(x.me, 100), r: int(x.r, 0, 99), c: int(x.c, -99, 99), q: int(x.q, 0, 99) })).filter((x) => x.n && x.c) })).filter((s) => s.pts.length) })).filter((p) => p.steps.length),
      season: str(b.season, 10), ...(int(b.hora, 0, 99) && { hora: int(b.hora, 0, 99) }), ...(int(b.got, 0, 9e15) && { got: int(b.got, 0, 9e15) }), ...(arr(b.odd).length && { odd: arr(b.odd).map((x) => str(x, 40)).filter(Boolean).slice(0, 12) }), notes: str(b.notes, 50000), active: int(b.active, 0, variants.length - 1), layouts, variants,
      filters: arr(b.filters).map((f) => ({ name: str(f.name, 100), code: str(f.code, 20000) })), updated: Date.now(),
    };
  }

  function toText(b) {
    const L = [`${b.name} (${CLASSES[b.cls]})`];
    if (b.url) L.push(b.url);
    for (const v of b.variants) {
      L.push("", `== ${v.name} ==`);
      if (v.skills.length) {
        L.push("", "HABILIDADES");
        for (const s of v.skills) L.push(`- ${s.n}${s.r ? " " + s.r : ""}${s.mods.length ? ": " + s.mods.join(", ") : ""}`);
      }
      L.push("", "EQUIPAMENTO");
      for (const s in SLOTS) {
        const g = v.gear[s];
        if (!g) continue;
        L.push(`- ${SLOTS[s]}: ${g.name}`);
        for (const a of g.affixes) L.push(`    ${a.ga ? "* " : ""}${a.t}`);
        for (const t of g.plus || []) L.push(`    Horádrico: ${t}`);
        if (g.sockets.length) L.push(`    Engastes: ${g.sockets.join(", ")}`);
      }
      const p = v.paragon[v.paragon.length - 1];
      if (p) { L.push("", "EXCELÊNCIA"); for (const x of p.boards) L.push(`- ${x.n}${x.g ? " + glifo " + x.g : ""} (girar ${x.rot * 90}°)`); }
    }
    if (b.notes) L.push("", "NOTAS", b.notes);
    return L.join("\n");
  }

  const api = { HORA, CLASSES, SLOTS, RARITIES, uid, plain, importMaxroll, convertMaxroll, parseGuides, GUIDES_URL, parseTiers, levelingLinks, levelingByClass, TIERS_URL, TIERS_INDEX, LEVELING_URL, importMobalytics, normalize, main4, trim4, toText };
  if (typeof module !== "undefined") module.exports = api; else root.D4 = api;
})(typeof window !== "undefined" ? window : globalThis);
