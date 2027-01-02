// Transforma o texto da descrição de um item (leitor de tela ou print) em item.
// Funciona com o jogo em português ou inglês. Puro: roda no navegador e no Node.
(function (root) {
  "use strict";
  const CONJ = typeof module !== "undefined" && module.exports ? require("./conjuntos.js") : root.CONJ;
  const fold = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const letters = (s) => fold(s).replace(/['’`´]/g, "").replace(/[^a-z]+/g, " ").trim();
  // Tira intervalos "[8 - 10]", diferenças "(+3)", avisos "(só Necromante)" e números
  const cleanLine = (s) => String(s || "").replace(/&(apos|quot);/g, "").replace(/\[[^\]]*\]/g, " ").replace(/\([^)]*\)/g, " ");
  const keyOf = (s) => letters(cleanLine(s));

  function grams(k) {
    const m = new Map(), t = " " + k + " ";
    for (let i = 0; i < t.length - 1; i++) { const g = t.slice(i, i + 2); m.set(g, (m.get(g) || 0) + 1); }
    m.n = t.length - 1; return m;
  }
  function dice(a, b) {
    if (Math.min(a.n, b.n) / Math.max(a.n, b.n) < 0.55) return 0;
    let n = 0;
    for (const [g, c] of a) n += Math.min(c, b.get(g) || 0);
    return (2 * n) / (a.n + b.n);
  }

  function prepare(cat) {
    const ix = {};
    const make = (list, fields) => {
      const exact = new Map(), all = [], kin = new Map();
      for (const x of list) for (const f of fields) {
        const k = keyOf(x[f]); if (!k) continue;
        if (!exact.has(k)) { exact.set(k, x); all.push({ x, k, g: grams(k) }); kin.set(k, [x]); } else if (!kin.get(k).includes(x)) kin.get(k).push(x);
      }
      return { exact, all, kin };
    };
    ix.affixes = make(cat.affixes, ["p", "e"]);
    ix.uniques = make(cat.uniques, ["p", "e"]);
    ix.powers = make([...cat.aspects.map((x) => ({ x, kind: "aspect", d: x.d, de: x.de })), ...cat.uniques.map((x) => ({ x, kind: "unique", d: x.d, de: x.de }))], ["d", "de"]);
    // Do nome mais longo para o mais curto, para achar o aspecto pelo nome do item
    const len = (x) => Math.max(letters(x.p).length, letters(x.e).length);
    ix.aspects = cat.aspects.filter((x) => Math.min(letters(x.p).length, letters(x.e).length) > 5).sort((a, b) => len(b) - len(a));
    ix.boards = make(cat.boards.filter((b) => !/_0+$/.test(b.i[0])), ["p", "e"]);
    ix.glyphs = make(cat.glyphs, ["p", "e"]);
    // Efeito de cada gema em arma (0), armadura (1) e joia (2), sem o número: "x#% de multiplicador de dano elétrico"
    ix.gems = (cat.gems || []).flatMap((g) => g.t.flatMap((t, n) => t.map((l) => { const k = letters(l.replace(/^.*?#%?/, "")); return { gem: g, n, pct: l.includes("%"), g: grams(k) }; })));
    // Palavras de nomes de equipamento e de tipos de peça, para saber se o que foi lido existe
    ix.words = new Map((cat.words || "").split(" ").filter(Boolean).map((w) => [fold(w), w]));
    ix.kinds = new Map([...cat.icons.flatMap((x) => [x.p, x.e]), ...KIND_WORDS].join(" ").split(/\s+/).map((w) => [fold(w), w]));
    ix.runes = cat.runes.flatMap((x) => [[x.p, x.d], [x.e, x.de]].map(([n, d]) => ({ x, n: letters(n), k: keyOf(d), g: grams(keyOf(d)) })));
    return ix;
  }
  // ---------- nomes ----------
  const KIND_WORDS = ["Ancestral Ancestrais Sagrado Sagrada Sagrados Sagradas Comum Comuns Mágico Mágica Mágicos Mágicas Raro Rara Raros Raras Lendário Lendária Lendários Lendárias Único Única Únicos Únicas Mítico Mítica Míticos Míticas Horádrico Horádrica Horádricos Horádricas de Conjunto Mão Tomo Tomos Mística Cortante Perfurante Contundente",
    "Sacred Common Magic Rare Legendary Unique Mythic Set Hand Tome Slashing Bludgeoning Piercing Bloodied"];
  // Quantas letras separam duas palavras; passou de max, tanto faz quantas
  function far(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (Math.min(...next) > max) return max + 1; row = next;
    }
    return row[b.length];
  }
  // A palavra do jogo mais parecida: a mesma, ou a única com uma letra diferente (duas nas compridas). "" se não há
  function wordOf(map, w) {
    const k = fold(w); if (map.has(k)) return map.get(k);
    const max = k.length > 7 ? 2 : k.length > 4 ? 1 : 0; let best = "", d = max + 1, tie = false;
    if (max) for (const [q, v] of map) { const n = far(k, q, max); if (n < d) { d = n; best = v; tie = false; } else if (n === d && n <= max) tie = true; }
    return tie ? "" : best;
  }
  const JOIN = /^(a|o|e|de|do|da|em|no|na|ao|of|to|in|an)$/;
  // Nome lido da tela sem os pedaços que não são palavra: "ER GÊNESE A" vira "GÊNESE". odd: palavras que o jogo não tem
  function tidyWords(name, ix) {
    if (!ix.words.size) return { name, odd: 0, n: 1 };
    let odd = 0, n = 0; const out = [];
    for (const t of name.split(/\s+/)) {
      const w = letters(t).replace(/ /g, ""); if (!w) continue;
      if (w.length < 3) { if (JOIN.test(w)) out.push(t); continue; }
      // A letra do jogo perde o acento na leitura: "RUINA" é "RUÍNA"
      const own = ix.words.get(w); if (own) { out.push(t.length === own.length && fold(t) === t.toLowerCase() ? own.toUpperCase() : t); n++; continue; }
      if (t.split(/['’-]/).every((x) => x.length < 3 || ix.words.has(fold(x)))) { out.push(t); n++; continue; }
      const fix = wordOf(ix.words, w); if (fix) n++; else odd++;
      out.push(fix ? fix.toUpperCase() : t);
    }
    // No começo só cabe artigo, e no fim nada: "E GÊNESE", "GÊNESE A"
    while (out.length && JOIN.test(fold(out[0])) && !(/^[ao]$/i.test(out[0]) && out.length > 1)) out.shift();
    while (out.length && JOIN.test(fold(out.at(-1)))) out.pop();
    return { name: out.join(" "), odd, n };
  }
  // Tipo da peça só com palavras que o jogo usa: "ado peoccama AmuletoLenáário" vira "Amuleto Lendário". junk: o que sobrou
  function tidyKind(text, ix) {
    let junk = 0; const out = [];
    for (const t of text.replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2").match(/[\p{L}-]+/gu) || []) {
      if (ix.kinds.has(fold(t))) { if (t.length > 2 || /^(de|do|da|of)$/i.test(t)) out.push(t); continue; }
      const fix = t.length > 4 && wordOf(ix.kinds, t); if (fix) out.push(fix); else if (t.length > 2 && t !== t.toUpperCase()) junk++;
    }
    while (/^(de|do|da|of)$/i.test(out[0] || "")) out.shift();
    return { type: out.join(" "), junk };
  }
  // Dá para confiar na leitura? 2: nome e tipo são do jogo. 1: há algo estranho. 0: não se sabe que peça é
  const trusted = new Map();
  function trust(it, ix) {
    if (!it?.cat || !it.power) return 0;
    const key = (it.orig || it.name) + "|" + it.type; let t = trusted.get(key);
    if (t === undefined) { const w = tidyWords(it.orig || it.name, ix); trusted.set(key, t = !w.n ? 0 : w.odd || tidyKind(it.type || "", ix).junk ? 1 : 2); }
    return t && it.junk ? 1 : t;
  }
  // Uma leitura ruim de uma peça já anotada: o mesmo poder e tipo, e um pedaço do nome ou um afixo igual
  // sure: duas leituras bateram. Com o mesmo nome, a diferença é mudança de verdade (encantou, temperou), não erro
  function blurred(old, it, ix, sure) {
    if (sure && (trust(it, ix) > 1 || (alike(old, it) && fold(old.orig || old.name) === fold(it.orig || it.name)))) return false;
    if (!it?.power || old.power !== it.power || (it.cat && !kin(old, it))) return false;
    const words = (x) => letters((x.orig || "") + " " + x.name).split(" ").filter((w) => w.length > 4), mine = words(old), word = words(it).some((w) => mine.some((q) => far(w, q, 2) <= (w.length > 7 ? 2 : 1))), n = shared(old, it, loosely);
    return trust(it, ix) < 2 ? word || n > 0 : word && n > 0;
  }

  function find(ix, key, min) {
    if (!key) return null;
    const e = ix.exact.get(key);
    if (e) return { x: e, s: 1 };
    const g = grams(key); let top = null, s = min;
    for (const c of ix.all) { const d = dice(g, c.g); if (d > s) { s = d; top = c.x; } }
    return top && { x: top, s };
  }

  // Há bônus que só mudam no sinal: "+# de vida máxima" e "#% de vida máxima". Um sinal por número da linha; o do intervalo vale para o último
  const signs = (s) => { const l = (cleanLine(s).match(/(?:\d[\d.,]*|#)\s*%?/g) || []).map((x) => (x.endsWith("%") ? "%" : "n")); if (l.length && /\]\s*%/.test(s)) l[l.length - 1] = "%"; return l.join(""); };
  function findAffix(ix, text, min) {
    const r = find(ix.affixes, keyOf(text), min), l = r && ix.affixes.kin.get(keyOf(r.x.p)); if (!l || l.length < 2) return r;
    const s = signs(text), x = l.find((q) => signs(q.p) === s); return x ? { ...r, x } : r;
  }
  const TYPES = [
    ["seal", /horadric seal|selo horadrico/], ["charm", /\bcharm\b/], ["helm", /\bhelm\b|\belmo\b/], ["chest", /chest armor|\bpeitoral\b/],
    ["gloves", /\bgloves\b|\bluvas\b/], ["pants", /\bpants\b|\bcalcas\b/], ["boots", /\bboots\b|\bbotas\b/], ["amulet", /\bamulet\b|\bamuleto\b/],
    ["ring", /\bring\b|\banel\b/], ["offhand", /\bshield\b|\bfocus\b|\btotem\b|\bescudo\b|\bfoco\b|\btomo\b/],
    ["ranged", /\bcrossbow\b|\bbow\b|\barco\b|\bbesta\b/],
    ["weapon", /\b(axe|sword|mace|dagger|staff|wand|scythe|polearm|quarterstaff|glaive|flail|machado|espada|maca|adaga|cajado|varinha|foice|haste|bastao|mangual)\b/],
  ];
  const SLOTS_OF = { ring: ["ring1", "ring2"], weapon: ["weapon1", "weapon2", "weapon3", "weapon4"], charm: ["charm1", "charm2", "charm3", "charm4", "charm5", "charm6"] };
  // Em português, o jogo chama de "Amuleto" o colar e a peça do Talismã
  const twin = (it) => !!it && /^(amulet|charm)$/.test(it.cat) && /amuleto/.test(letters(it.type || "")) && !/^(unique|mythic|set)$/.test(it.rarity), kin = (a, b) => a.cat === b.cat || (twin(a) && twin(b));
  // Pelos bônus: "charm", "amulet" ou "" quando servem aos dois
  function whichAmulet(it, ix) {
    const z = new Set(it.affixes.map((a) => findAffix(ix, a.t, 0.8)?.x.z).filter(Boolean));
    return z.size === 1 ? (z.has(1) ? "charm" : "amulet") : "";
  }
  // tab: aba do inventário aberta na tela, quando os bônus não decidem
  function settle(it, tab) { if (it?.unsure && tab) { it.cat = tab; delete it.unsure; } return it; }
  // Itens guardados antes desta regra
  // "Golpe de Sorte: Até 37% de chance…" que entrou como afixo, mas é o começo do poder da peça
  const powerLine = (a, g) => { const w = (t) => letters(t).split(" ").slice(0, 4), p = w(g.desc || ""); return a.k === "e" && !a.ga && p.length > 3 && w(a.t).join() === p.join(); };
  function recast(me, ix) {
    let n = 0; const fix = (it) => { if (!twin(it) || it.byHand || it.cat !== "amulet" || whichAmulet(it, ix) !== "charm") return false; it.cat = "charm"; delete it.img; return !!++n; };
    [...(me.inbox || []), ...(me.bag || [])].forEach(fix);
    if (fix(me.gear?.amulet)) { (me.bag ||= []).push(me.gear.amulet); delete me.gear.amulet; }
    for (const it of [...(me.inbox || []), ...(me.bag || []), ...Object.values(me.gear || {})]) {
      // "+1 na contagem do conjunto" que entrou como afixo
      const count = it.affixes.filter((a) => CONJ.isCount(a.t)); if (count.length) { it.affixes = it.affixes.filter((a) => !count.includes(a)); if (!it.plus) { const l = count.filter((a) => CONJ.line(a.t)).map((a) => CONJ.tidy(a.t)); if (l.length) it.plus = l; } n++; }
      // "Luvas Lendárias Ancestral", das versões anteriores
      if (/s Ancestral$/.test(it.type || "")) { it.type = it.type.replace(/l$/, "is"); n++; }
      // Mais afixos do que cabem: o último é o poder da peça, e o maior antes dele é a têmpera
      const over = () => !/^(seal|charm)$/.test(it.cat) && it.affixes.filter((a) => a.k === "e").length > MAX_AFFIXES;
      if (over() && powerLine(it.affixes.at(-1), it)) { it.affixes.pop(); n++; if (over() && it.affixes.at(-1).ga && !it.affixes.some((a) => a.k === "t")) it.affixes.at(-1).k = "t"; }
      if (it.iconed || !(it.power > 0 && it.power < GREATER_FROM) || !it.affixes.some((a) => a.ga)) continue;
      // Armadura da própria peça que entrou como afixo, e "maior" em item que não pode ter
      const [a] = it.affixes; if (a.ga && !it.base && OWN.test(it.cat) && OWN_LINE.test(keyOf(a.t)) && !/%/.test(a.t)) { it.base = a.t.replace(/^\+/, ""); it.affixes.shift(); }
      it.affixes.forEach((x) => { x.ga = false; }); n++;
    }
    return n;
  }
  // Uma leitura com os ícones à vista ensina o que é cada linha do item já guardado
  function learn(old, it) {
    if (!it.iconed) return false;
    const was = JSON.stringify(old), left = [...it.affixes];
    old.affixes = old.affixes.filter((a) => {
      const i = left.findIndex((x) => x.t === a.t); if (i < 0) return !(it.base && keyOf(a.t) === keyOf(it.base));
      put(a, left.splice(i, 1)[0]); return true;
    });
    if (it.base) old.base = it.base;
    old.iconed = true; return JSON.stringify(old) !== was;
  }
  // A mesma peça lida melhor: a qualidade, a têmpera que é maior e o bônus de conjunto que tinha entrado como afixo
  const fuller = (old, it) => !!old.orig && !!it.orig && letters(it.orig).endsWith(" " + letters(old.orig)) && old.name === it.name; // o nome inteiro
  function finer(old, it) {
    if (!it.iconed) return false;
    if (fuller(old, it) || (it.set && it.set !== old.set)) return true;
    const kind = (a) => [a.k, !!a.ga, !!a.cap, !!a.re].join(), left = [...it.affixes];
    return (!!it.q && it.q !== old.q) || old.affixes.some((a) => powerLine(a, it) && !it.affixes.some((x) => x.t === a.t)) || (!!it.plus && JSON.stringify(it.plus) !== JSON.stringify(old.plus)) || (!!old.iconed && old.affixes.some((a) => { const i = left.findIndex((x) => x.t === a.t); return i >= 0 && kind(left.splice(i, 1)[0]) !== kind(a); }));
  }
  function refine(old, it) {
    if (!finer(old, it)) return false;
    if (fuller(old, it)) old.orig = it.orig; if (it.set) old.set = it.set;
    if (it.q) { old.q = it.q; if (it.qmax) old.qmax = it.qmax; }
    if (it.plus) { old.plus = [...it.plus]; old.affixes = old.affixes.filter((a) => it.affixes.some((x) => x.t === a.t) || !CONJ.isCount(a.t) && !it.plus.some((t) => keyOf(t).endsWith(keyOf(a.t)))); }
    old.affixes = old.affixes.filter((a) => !powerLine(a, it) || it.affixes.some((x) => x.t === a.t));
    const left = [...it.affixes];
    for (const a of old.affixes) { const i = left.findIndex((x) => x.t === a.t); if (i < 0) continue; const [x] = left.splice(i, 1); put(a, x); if (x.r) a.r = [...x.r]; else if (!rollAt(a, old.q)) delete a.r; }
    return true;
  }
  // Peça anotada antes de o programa guardar a faixa dos afixos. fill: anota as que faltam
  function rolls(old, it, fill) {
    let n = 0;
    if (!old.pw && it.pw && old.name === it.name) { n++; if (fill) old.pw = structuredClone(it.pw); }
    if (!old.pv && it.pv && old.name === it.name) { n++; if (fill) old.pv = [...it.pv]; }
    for (const a of old.affixes) { const x = !a.r && !a.ga && it.affixes.find((y) => y.r && y.t === a.t); if (x) { n++; if (fill) a.r = [...x.r]; } }
    return n;
  }
  // Duas leituras da mesma peça: só fica a faixa que saiu igual nas duas
  function sureRolls(best, other) {
    best.affixes.forEach((a, i) => { if (a.r && a.r.join() !== other.affixes[i]?.r?.join()) delete a.r; });
    if (best.pw && JSON.stringify(best.pw) !== JSON.stringify(other.pw)) delete best.pw;
    if (JSON.stringify(best.pv) !== JSON.stringify(other.pv)) delete best.pv;
    // Sem certeza da qualidade, a conta do que foi sorteado também não vale
    if (best.q !== other.q) { delete best.q; delete best.qmax; for (const a of best.affixes) { delete a.cap; if (!rollAt(a, 0)) delete a.r; } }
    else best.affixes.forEach((a, i) => { if (a.cap && !other.affixes[i]?.cap) delete a.cap; });
    best.affixes.forEach((a, i) => { if (a.re && !other.affixes[i]?.re) delete a.re; });
    if (JSON.stringify(best.plus) !== JSON.stringify(other.plus)) delete best.plus;
    if (best.set !== other.set) delete best.set;
    return best;
  }
  // Leitura nova sem os ícones: fica o que já se sabia de cada linha
  function carry(old, it) {
    if (old?.socks && (!it.socks || it.sockets.length < old.sockets.length)) { it.sockets = [...old.sockets]; it.socks = true; }
    if (old) rolls(it, old, true);
    if (old?.q && !it.q) { it.q = old.q; if (old.qmax) it.qmax = old.qmax; }
    if (it.iconed || !old) return it;
    for (const a of it.affixes) { const o = old.affixes.find((x) => x.t === a.t); if (o) put(a, o); }
    if (!it.plus && old.plus) it.plus = [...old.plus];
    if (!it.set && old.set) it.set = old.set;
    if (!it.base && old.base) it.base = old.base;
    return it;
  }
  const slotsOf = (c) => SLOTS_OF[c] || (c ? [c] : []);

  const POWER = /item ?power|poder ?d[eo] ?(item|objeto)/, BUTTON = /(mouse|action) button|botao (direito|esquerdo|do meio|de acao|do mouse)/;
  const HEADER = /^(equipped|equipado|character|personagem)$/;
  const STOP = /^(empty socket|engaste vazio|encaixe vazio|requires level|requer (o )?nivel|nivel necessario|properties lost|propriedades perdidas|sell value|valor de venda|durability|durabilidade)|account bound|vinculado a conta/;
  const BASE = /damage per (second|hit)|attacks per second|dano por (segundo|golpe|acerto)|ataques por segundo|^masterwork|^(obra prima|aprimoramento)|armory loadout|unlocks charm slots|\bquality$|\bqualidade$/;
  // Só palavras de 3 letras ou mais contam: no print sobram letras soltas dos ícones.
  const words = (l) => l.match(/\p{L}{3,}/gu) || [];
  const isUpper = (l) => { const w = words(l); return w.length > 0 && w.every((t) => t === t.toUpperCase() && t !== t.toLowerCase() || /^\p{Ll}\p{Lu}{4,}$/u.test(t)); }; // "pECAMINOSA": só a primeira letra saiu pequena
  // Faixa EQUIPADO no alto da descrição. O nome de um item pode ter a mesma palavra, como "Magia Equipada"
  const wornBand = (l) => { const w = fold(l).match(/[a-z]{3,}/g) || [], i = w.findIndex((x) => /^[a-z]?quip(ped|ado|ada)$/.test(x)); return i >= 0 && w.every((x, n) => n === i || (x.length < 4 && !/ada$/.test(w[i]))); };
  const isHeader = (l) => HEADER.test(letters(words(l).join(" ")));
  // Tira o que sobra dos ícones no começo da linha: "€ * +28,7%", "& x Impresso:"
  const noIcon = (l) => l.replace(/^\W*\d{1,2}[:;.]?\s+(?=[+x]?\d)/, "").replace(/^[^+\[]{0,6}(?=\+\s?\d)/, "").replace(/^(?:(?!\p{L}{3}).){1,14}?(?=x\d[\d.,]*\s?%)/u, "").replace(/^[^\p{L}\p{N}+\[(]+(?:\p{L}\s+(?=[\p{Lu}\d+\[]))?/u, "");
  const FREE = /^(\+\s?\d|[^:+]{3,40}:\.?\s*\+\s?\d)/;

  function toNumber(x) {
    x = x.replace(/[.,]+$/, "");
    x = /^\d{1,3}([.,]\d{3})+([.,]\d{1,2})?$/.test(x) ? x.replace(/[.,](?=\d{3}(?:\D|$))/g, "") : x;
    return +x.replace(",", ".");
  }
  const show = (n) => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  const numbers = (t) => (String(t || "").replace(/\([^)]*\)/g, " ").match(/\d[\d.,]*/g) || []).map(toNumber).filter(Number.isFinite);
  // A faixa em que o jogo sorteia o número do afixo, "[17 - 22]", com o número que saiu: [17, 22, 20].
  // Com mais de uma faixa ou mais de um número não dá para saber qual é de qual: fica sem
  function rollOf(raw, t, tpl) {
    const m = [...raw.matchAll(/[[{|]\s*(\d[\d.,]*)\s*[-–—]\s*(\d[\d.,]*)\s*[\])}|]/g)]; if (m.length !== 1) return null;
    const lo = toNumber(m[0][1]), hi = toNumber(m[0][2]), n = numbers(t); if (!(lo < hi)) return null;
    for (const f of numbers(tpl)) { const i = n.indexOf(f); if (i >= 0) n.splice(i, 1); }
    return n.length === 1 ? [lo, hi, n[0]] : null;
  }
  // A qualidade soma 1% por ponto em cada afixo. No máximo, um deles ainda ganha mais 50%, e o número fica laranja
  const CAP_FROM = 25, CAP = 50, lift = (q, cap) => 1 + ((q || 0) + (cap ? CAP : 0)) / 100, half = (n) => 0.5 / 10 ** (String(n).split(".")[1] || "").length;
  // Graus de habilidade e outras contagens pequenas não seguem a porcentagem
  const count = (n, pct) => !pct && Number.isInteger(n) && n <= 10;
  // O que o jogo sorteou neste afixo, sem a qualidade: { n, lo, hi, cap, top }. top: o máximo, com esta qualidade, aparece com este mesmo número. null: a conta não fecha com a faixa
  function rollAt(a, q) {
    if (!Array.isArray(a.r)) return null;
    const [lo, hi, n] = a.r, out = (v, cap, h = 0) => ({ n: v + h + 1e-6 >= hi ? hi : v, lo, hi, cap: !!cap, top: v + h + 1e-6 >= hi }), inside = n >= lo && n <= hi;
    if (!q) return inside ? out(n) : null;
    if (inside && count(hi, /%/.test(a.t))) return out(n);
    for (const cap of a.cap ? [true] : q >= CAP_FROM ? [false, true] : [false]) { const f = lift(q, cap), v = n / f, h = half(n) / f; if (v >= lo - h - 1e-6 && v <= hi + h + 1e-6) return out(Math.max(lo, v), cap, h); }
    return null;
  }
  // Os números de um afixo sem a qualidade da peça, cada um com a folga do arredondamento: [[número, folga]]
  function bare0(a, q) {
    const l = [...String(a.t || "").replace(/\([^)]*\)/g, " ").matchAll(/([+x]\s?)?(\d[\d.,]*)\s*(%?)/g)].map((m) => ({ n: toNumber(m[2]), sign: !!m[1], pct: !!m[3] })).filter((x) => Number.isFinite(x.n));
    return l.map(({ n, sign, pct }) => ((l.length === 1 || sign) && !count(n, pct) ? [n / lift(q, a.cap), half(n) / lift(q, a.cap)] : [n, 0]));
  }
  // As duas peças têm a mesma melhoria? Se não, só dá para comparar o que foi sorteado
  const uneven = (a, b) => (a.q || 0) !== (b.q || 0) || [...a.affixes, ...b.affixes].some((x) => x.cap);
  const gapOf = ([x, h], [y, g], odd) => { const d = x - y; return Math.abs(d) <= (odd ? h + g : 0) + 1e-9 ? 0 : d; };
  // O mesmo afixo escrito com outros números
  const reword = (a, l) => { let i = 0; return { ...a, t: a.t.replace(/\([^)]*\)|\d[\d.,]*/g, (x) => (x[0] === "(" || !l[i] ? x : Math.abs(toNumber(x) - l[i][0]) < 1e-9 ? (i++, x) : (Math.round(l[i++][0] * 10) / 10).toLocaleString("pt-BR"))) }; };
  // Os números do poder lendário ou único, um por "#" do texto do catálogo: [número], [número, mínimo, máximo] quando o jogo
  // mostra a faixa, ou 0 quando ele não muda de peça para peça. null: a linha não bate com o texto, então não dá para confiar
  function powerNums(x, raw, all) {
    const line = raw.replace(/[[({|]?\s*[x+×]\s*[\])}|]/gi, " "), found = [];
    for (const m of line.matchAll(/[[({|]\s*(\d[\d.,]*)\s*[-–—]\s*(\d[\d.,]*)\s*[\])}|]|[[{|]\s*\d[\d.,]*\s*[\]}|]|\d[\d.,]*/g)) {
      if (m[1]) { const last = found.at(-1); if (last && !last.r && !/\p{L}/u.test(line.slice(last.end, m.index))) last.r = [toNumber(m[1]), toNumber(m[2])]; }
      else if (/^\d/.test(m[0])) found.push({ v: toNumber(m[0]), end: m.index + m[0].length });
    }
    for (const d of [x.d, x.de]) {
      const want = d.match(/#|\d[\d.,]*/g) || []; if (want.length !== found.length || want.some((w, i) => w !== "#" && toNumber(w) !== found[i].v)) continue;
      const vary = found.filter((f, i) => want[i] === "#"); if (all) return vary.map((f) => f.v);
      return vary.map(({ v, r }, i) => {
        const n = x.n?.[i]; if (n?.length === 1) return 0;
        if (r) return r[0] === r[1] ? 0 : v >= Math.min(...r) && v <= Math.max(...r) ? [v, ...r] : null;
        // Sem a faixa na tela, vale a do catálogo; no colar e na arma de duas mãos o jogo chega ao dobro
        return n?.length === 2 ? (v >= n[0] && v <= n[1] * 2 ? [v] : null) : 0;
      });
    }
    return null;
  }
  const powerUnit = (it, i) => ((it.desc || "").split("#")[i + 1]?.[0] === "%" ? "%" : "");
  // O mesmo aspecto, ou único, em duas peças: qual tem o número melhor? dark: falta ler o número de uma delas
  function powerGap(it, worn) {
    const out = { ups: [], downs: [], dark: false }, word = isUnique(it) ? "poder" : "aspecto"; if (!(it.desc || "").includes("#")) return out;
    if (!it.pw || !worn.pw || it.pw.length !== worn.pw.length) return { ...out, dark: true };
    it.pw.forEach((a, i) => {
      const b = worn.pw[i]; if (a === 0 && b === 0) return; if (!a || !b) { out.dark = true; return; }
      const r = a.length > 1 ? a : b.length > 1 ? b : null, d = (a[0] - b[0]) * (r && r[2] < r[1] ? -1 : 1), u = powerUnit(it, i);
      if (d) (d > 0 ? out.ups : out.downs).push({ a: { t: `${word} com ${show(a[0])}${u}` }, was: { t: show(b[0]) + u } });
    });
    return out;
  }
  const powerNews = (old, it) => !!old.pw && !!it.pw && old.name === it.name && old.pw.map((e) => e && e[0]).join() !== it.pw.map((e) => e && e[0]).join();
  const powerSay = (it) => it.pw.map((e, i) => e && show(e[0]) + powerUnit(it, i)).filter(Boolean).join(" e ");
  // Preenche os "#" do catálogo com os números da linha, na ordem; os que já são fixos no texto ficam de fora.
  function fill(tpl, line) {
    // O texto do bônus pode ter um número entre parênteses: "+#% de bônus de experiência de abate (#% no nível 70)"
    const nums = ((/\([^)]*#/.test(tpl) ? line.replace(/\[[^\]]*\]/g, " ") : cleanLine(line)).match(/\d[\d.,]*/g) || []).map(toNumber).filter(Number.isFinite);
    for (const f of (tpl.match(/\d[\d.,]*/g) || []).map(toNumber)) { const i = nums.indexOf(f); if (i >= 0) nums.splice(i, 1); }
    return tpl.replace(/#/g, () => (nums.length ? show(nums.shift()) : "#")).replace(/\s*\([^)]*#[^)]*\)/, "");
  }

  // ---------- engastes ----------
  // O jogo escreve "Engaste vazio" ou só o efeito da gema, sem o nome dela, depois dos afixos e do poder.
  // Cada grau de cada gema tem um valor próprio, então o efeito diz qual é.
  const EMPTY = "vazio", HOLE = /\b(engaste|encaixe) vazio\b|\bempty socket\b/;
  const BOTTOM = /^(requires level|requer (o )?nivel|nivel necessario|properties lost|propriedades perdidas|sell value|valor de venda|durability|durabilidade|tempers?\b|temperas?\b)|account bound|vinculado a conta/;
  // Mão secundária: o arquivo do jogo não diz de que lado ela conta, então vale qualquer um
  const canSocket = (c) => !/^(gloves|boots|charm|seal)$/.test(c); // luvas, botas e Talismã não têm engaste
  const sideOf = (c) => (/^(weapon|ranged)/.test(c) ? 0 : /^(amulet|ring)/.test(c) ? 2 : /^(helm|chest|pants)/.test(c) ? 1 : -1);
  // O jogo escreve "resistência a Fogo" e "dano do tipo Fogo"; os arquivos dele, "a dano ígneo" e "dano ígneo"
  const KINDS = { fogo: "igneo", gelo: "gelido", eletricidade: "eletrico", veneno: "venenoso", sombra: "sombrio", sombras: "sombrio" };
  const asFile = (t) => t.replace(/\b(resistencia a|dano do tipo) (fogo|gelo|eletricidade|veneno|sombras?)\b/g, (_, a, b) => (a === "dano do tipo" ? "dano " : a + " dano ") + KINDS[b]);
  function gemOf(text, c, ix, any) {
    const m = /^.{0,7}?(\d[\d.,]*)\s?(%?)\s*(\p{L}[^\d[\]#]{4,})$/u.exec(plain(text)); if (!m || !ix.gems.length) return null;
    const g = grams(asFile(letters(m[3]))), side = sideOf(c), v = toNumber(m[1]); let best = null, next = 0;
    for (const x of ix.gems) {
      if (x.pct !== !!m[2] || (side >= 0 && x.n !== side)) continue;
      const s = dice(g, x.g); if (!best || s > best.s) { if (best && best.x.gem !== x.gem) next = best.s; best = { x, s }; } else if (best.x.gem !== x.gem) next = Math.max(next, s);
    }
    if (!best || best.s < 0.86 || best.s - next < 0.04) return null;
    return any ? best.x.gem : best.x.gem.l.find((l) => Math.abs(l.v[best.x.n] - v) < 0.051) || null;
  }
  // Runa: o nome sozinho na linha, ou o texto dela
  function runeOf(text, alone, ix) {
    const t = letters(plain(text)).replace(/^(runa|rune)( d[eo]| of)?( ritual| invocacao| invocation)? /, "");
    if (alone) { const r = ix.runes.find((x) => x.n === t); if (r) return r.x; }
    const k = keyOf(plain(text)); if (k.length < 12) return null;
    const g = grams(k); let best = null, next = 0;
    for (const x of ix.runes) { if (x.k.length < 12) continue; const s = dice(g, x.g); if (!best || s > best.s) { if (best && best.x.x !== x.x) next = best.s; best = { x, s }; } else if (best.x.x !== x.x) next = Math.max(next, s); }
    return best && best.s > 0.86 && best.s - next > 0.04 ? best.x.x : null;
  }
  // Gema ou runa que começa na linha i. O texto pode quebrar em até 3 linhas
  function plugAt(lines, i, c, ix, runes) {
    let hit = null, len = 1;
    for (let n = 1, t = ""; n <= 3 && i + n <= lines.length; n++) {
      const l = lines[i + n - 1], q = letters(plain(l)); if (n > 1 && (markOf(l) || /\d/.test(l) || HOLE.test(q) || BOTTOM.test(q) || BUTTON.test(q))) break;
      t = (t + " " + plain(l)).trim(); const r = gemOf(t, c, ix) || (runes && runeOf(t, n === 1, ix)); if (r) { hit = r; len = n; }
    }
    return { hit, len };
  }
  // Lê os engastes de from em diante. null: não deu para ver a peça até o fim, então não dá para dizer nada
  function socketsIn(lines, from, c, ix, loose) {
    const out = []; let end = false, odd = false;
    for (let i = from; i < lines.length; i++) {
      const k = letters(plain(lines[i])); if (BUTTON.test(k) || BOTTOM.test(k)) { end = true; break; }
      if (HOLE.test(k)) { if (k.split(" ").length < 6) out.push(EMPTY); continue; }
      const { hit, len } = plugAt(lines, i, c, ix, true);
      // O nome da runa e o texto dela são a mesma runa
      if (hit) { if (!(out.at(-1) === hit.p && !hit.v && !runeOf(lines[i], true, { runes: ix.runes.filter((x) => x.n === k) }))) out.push(hit.p); i += len - 1; continue; }
      // Texto comprido depois de uma gema: era um pedaço do poder da peça. No único, é a história dele
      else if (loose && k.split(" ").length > 3) for (let n = out.length - 1; n >= 0; n--) if (out[n] !== EMPTY) out.splice(n, 1);
      // Tem jeito de gema, mas não deu para reconhecer: pode ser uma que foi lida errado
      odd ||= /^.{0,7}?\d[\d.,]*\s?%?\s*\p{L}{2}/u.test(plain(lines[i])) && k.length > 8;
    }
    return out.length > 3 || (!out.length && (!end || odd)) ? null : out;
  }
  const sockSig = (x) => (x?.socks ? "=" + (x.sockets || []).join("|") : "");
  // A leitura nova diz algo a mais dos engastes? Engaste não some de uma peça: ler menos do que antes é leitura ruim
  const plugNews = (old, it) => !!it.socks && sockSig(old) !== sockSig(it) && !(old.socks && it.sockets.length < old.sockets.length);
  // Anota na peça guardada os engastes lidos agora. Gema que uma versão antiga guardou como afixo sai da lista
  function plug(old, it, ix) {
    if (!plugNews(old, it)) return false;
    old.sockets = [...it.sockets]; old.socks = true;
    // O nome do afixo guardado pode ser outro ("dano elétrico" virava "dano do tipo Eletricidade"): vale o número, que é o da gema
    for (const n of it.sockets) {
      const v = ix.gems.map((x) => x.gem.l.find((l) => l.p === n)).find(Boolean)?.v, side = sideOf(it.cat); if (!v) continue;
      const i = old.affixes.findIndex((a) => a.k !== "t" && !it.affixes.some((x) => x.t === a.t) && (side < 0 ? v : [v[side]]).includes(toNumber(a.t.match(/\d[\d.,]*/)?.[0] || ""))); if (i >= 0) old.affixes.splice(i, 1);
    }
    return true;
  }

  // Tira do tipo os restos do desenho da peça: letras soltas, símbolos e pedaços em maiúsculas
  const cleanType = (t) => (t.match(/[\p{L}-]+/gu) || []).filter((w) => /^(de|do|da|of)$/i.test(w) || (w.length > 2 && w !== w.toUpperCase())).join(" ");
  // Linha do nome sem o que sobra do desenho da peça, à direita: "AMULETO F", "AMULETO '"
  const tidyName = (l) => l.replace(/[^\p{L}\s'’-]/gu, "").trim().replace(/(\S\S)(\s+([^AEO\s]|['’-]+))+$/u, "$1");
  // Sinais que o leitor de imagem põe na frente da linha, conforme o ícone do jogo
  // e: afixo; r: encantado; g: maior; s: maior com o bônus final; m: comum com o bônus final; t: têmpera; p: poder da peça ou linha horádrica; c: ícone que não conheço
  const MARKS = { e: "◆", g: "★", t: "⚒", c: "◈", r: "↻", s: "✪", m: "❖", p: "✦" }, markOf = (l) => Object.keys(MARKS).find((k) => l[0] === MARKS[k]) || "", plain = (l) => l.replace(/[◆★⚒◈✹↻✪❖✦]/g, "").trim();
  // O que o ícone diz do afixo passa de uma leitura para a outra
  const put = (a, x) => { a.k = x.k; a.ga = x.ga; for (const f of ["cap", "re"]) if (x[f]) a[f] = true; else delete a[f]; };
  // Número em laranja: o afixo que ganhou o bônus final da maximização. Vem logo depois do sinal do ícone
  const HOT = "✹";
  // Peças que trazem um atributo próprio (armadura ou resistência), escrito antes dos afixos
  const OWN = /^(helm|chest|gloves|pants|boots|offhand|amulet|ring)$/, OWN_LINE = /^((de )?armadura|(de )?resistencia a todos os elementos)$/;
  // Afixo maior só existe em item Ancestral, sempre de poder alto
  const GREATER_FROM = 700;
  // A qualidade da peça, no Ferreiro: "Qualidade 25 (+25)"; antes era "12/25 Obra-prima"
  const QLINE = /^\W*(\d{1,2})\s*\/\s*(\d{1,2})\s*(?:masterwork|obra|maximiz|aprimor|qualid|quality)/;
  const QONLY = /^\W*(?:qualidade|quality)\W{1,3}(\d{1,2})(?!\d|\s*[/.,%])/;
  const qualityOf = (l) => {
    const one = fold(l).match(QONLY); if (one) return +one[1] > 0 && +one[1] <= 40 ? { q: +one[1] } : null;
    const m = fold(l).match(QLINE), n = m && +m[1], top = m && +m[2]; return m && n <= top && top >= 4 && top <= 40 ? { q: n, qmax: top } : null;
  };
  // As duas runas da peça, abaixo do poder: "Mot de Poc (5/150) - Voraz Sombra"
  const RUNEWORD = /\(\s*\d+\s*\/\s*\d+\s*\)\s*[-–—]/;
  // Bônus de um conjunto do Talismã em uma peça comum: o nome do conjunto em uma linha, o efeito embaixo. Não é afixo
  const SETLINE = /^(?!golpe de sorte|lucky hit)(\p{L}[\p{L}'’-]*(?: [\p{L}'’-]+){1,7})\s?:\s*(?=$|\+\s?\d)/iu;
  function parseItem(input, ix) {
    const lines = input.map((l) => String(l).replace(/\u00a0/g, " ").replace(/\[(FAVORITED ITEM|MARKED AS JUNK)\]\.?\s*/gi, "").replace(/\s+/g, " ").trim()).map((l) => { const m = markOf(l), t = noIcon(plain(l)); return t && m ? MARKS[m] + (l.includes(HOT) ? HOT : "") + t : t; }).filter(Boolean);
    // Intervalo quebrado em duas linhas: "[46.0 -" / "57.5]%". A sobra volta para a linha de cima, senão vira o valor do próximo afixo. O ícone da gema pode ser lido como "(4)x16%", e o da runa como "3) Mot".
    for (let i = lines.length - 1; i > 0; i--) if ((/^\W*\d[\d.,\s]*[\])}|]/.test(lines[i]) && !/^\W*\d+[\])}|]\s*[+x×]?\s?\d/i.test(lines[i]) && !/^\W*\d\)\s+\p{Lu}[^[]*$/u.test(lines[i])) || (/^\W*\d[\d.,\s]*\W*$/.test(lines[i]) && /[-–—]\W*$/.test(lines[i - 1]))) lines[i - 1] += (/[[{|]\s*\d[\d.,]*$/.test(lines[i - 1]) ? " - " : " ") + lines.splice(i, 1)[0];
    // "[3,5" em cima e "- 5,0%" embaixo: o colchete do fim se perdeu
    for (let i = lines.length - 1; i > 0; i--) if (/^\W*\d[\d.,]*\s*%?$/.test(lines[i]) && /\[\s*\d[\d.,]*$/.test(lines[i - 1])) lines[i - 1] += " - " + lines.splice(i, 1)[0].replace(/^[^\d]+/, "").replace(/\s*%?$/, "]%");
    const pw = lines.findIndex((l) => POWER.test(fold(l)) && /\d/.test(l));
    if (pw < 1) return null;
    // Nome: linhas em maiúsculas logo acima do tipo
    let nameEnd = pw - 1;
    while (nameEnd >= 0 && (!isUpper(lines[nameEnd]) || isHeader(lines[nameEnd]))) nameEnd--;
    let nameAt = nameEnd;
    while (nameAt > 0 && isUpper(lines[nameAt - 1]) && !isHeader(lines[nameAt - 1])) nameAt--;
    let orig = nameEnd >= 0 ? lines.slice(nameAt, nameEnd + 1).map((l) => tidyName(l).replace(/(?<!\p{L})\p{Ll}(?=\p{Lu}{4})/gu, (x) => x.toUpperCase())).join(" ").split(/\s+/).filter((t) => t === t.toUpperCase()).join(" ").trim().replace(/(\S\S.*) [^AEO]$/, "$1") : lines[0];
    orig = tidyWords(orig, ix).name || orig;
    const typeText = lines.slice(Math.max(nameEnd + 1, pw - 3), pw).join(" ").replace(/\([^)]*\)/g, " "), kind = tidyKind(typeText, ix), type = letters(kind.type || typeText);
    let c = (TYPES.find(([, r]) => r.test(type)) || [""])[0];
    let rarity = /\bmythic\b|\bmitic[oa]s?\b/.test(type) ? "mythic" : /\bunique\b|\bunic[oa]s?\b/.test(type) ? "unique" : /\bset\b|\bconjunto\b/.test(type) ? "set" : /\blegendary\b|\blendari[oa]s?\b/.test(type) ? "legendary" : "common";
    // O número vem colado ao nome do campo, antes ou depois: "800 Item Power", "Poder do item: 252"
    const power = +((lines[pw].match(/(\d[\d.,]*)\s*(?:item ?power|(?:de )?poder)/i)?.[1] || lines[pw].match(/(?:item|objeto|power)[^\w[(]{0,4}(\d[\d.,]*)/i)?.[1] || lines[pw].match(/\d[\d.,]*/)[0]).replace(/[.,]/g, "")) || 0;

    const full = " " + letters(orig) + " ", named = (x) => [x.p, x.e].some((n) => letters(n) && full.includes(" " + letters(n) + " "));
    const affixes = [], ranged = [], marks = [], spots = [], iconed = lines.slice(pw + 1).some(markOf);
    const plugs = canSocket(c) && ix.gems.length > 0;
    let powerHit = null, i = pw + 1, base = "", said = "", tail = 0, set = null; const plus = [], hot = [], setPiece = c === "charm" || rarity === "set";
    while (i < lines.length) {
      const mark = markOf(lines[i]), k0 = letters(lines[i]);
      if (STOP.test(k0) || BUTTON.test(k0)) break;
      // Riscos e enfeites lidos como números soltos: "— 4", "—— +46"
      if (BASE.test(k0) || /^[+x]?\s?\d[\d.,]*%?$/.test(plain(lines[i])) || /^\W*\[/.test(lines[i]) || (!mark && !/[\p{L}+%]/u.test(lines[i]))) { i++; continue; }
      // Amuleto de um conjunto do Talismã: o nome do conjunto fecha os afixos, e embaixo vêm os bônus dele
      if (setPiece && !mark && !/:\s*\S|^\W*\+/.test(plain(lines[i]))) {
        const t = (n) => lines.slice(i, i + n).map((l) => plain(l).replace(/\([^)]*\)?|\d+\s*\/\s*\d+/g, " ")).join(" "); set = CONJ.byName(t(1)) || (lines[i + 1] && CONJ.byName(t(2)));
        if (set) break;
      }
      // Item horádrico: "+1 na contagem do conjunto" e, na linha de baixo, o nome do conjunto
      if (CONJ.isCount(plain(lines[i]))) {
        let t = plain(lines[i++]);
        for (let n = 0; n < 2 && i < lines.length && !CONJ.line(t) && !markOf(lines[i]) && !STOP.test(letters(lines[i])) && !BUTTON.test(letters(lines[i])); n++) t += " " + plain(lines[i++]);
        plus.push(CONJ.tidy(t)); tail = i; continue;
      }
      // Junta até 4 linhas, porque no print o texto quebra; um ícone novo começa outro afixo
      const own = !/^(seal|charm)$/.test(c) && (mark || !iconed) && plain(lines[i]).match(SETLINE);
      if (own && (own[0].length < plain(lines[i]).length || ((mark ? /^\W{0,2}\d/ : /^\W?\+\s?\d/).test(lines[i + 1] || "") && !markOf(lines[i + 1])))) {
        let t = plain(lines[i++]);
        for (let n = 0; n < 4 && i < lines.length && !markOf(lines[i]) && !STOP.test(letters(lines[i])) && !BUTTON.test(letters(lines[i])) && (t.endsWith(":") || (!/\.$/.test(t) && !/^[+x]?\d/.test(lines[i]))); n++) t += " " + plain(lines[i++]);
        plus.push(CONJ.tidy(t.replace(/\s*\+?\[[^\]]*\]?%?/g, "").trim())); tail = i; continue;
      }
      // Estrela dourada: é o poder da peça. "Golpe de Sorte: Até 37% de chance…" parece afixo, mas não é
      const star = mark === "p" && !setPiece && c !== "seal";
      let hit = null, len = 1, raw = "";
      for (let n = 1, t = ""; !star && n <= 4 && i + n <= lines.length; n++) {
        const l = lines[i + n - 1]; if (n > 1 && (markOf(l) || STOP.test(letters(l)) || BUTTON.test(letters(l)) || (plugs && plugAt(lines, i + n - 1, c, ix).hit))) break;
        t = (t + " " + plain(l)).trim();
        const r = /\d/.test(t) && findAffix(ix, t, 0.8);
        if (r && (!hit || r.s > hit.s + 0.02)) { hit = r; len = n; raw = t; }
      }
      const add = (t, en, tpl) => { const r = rollOf(raw, t, tpl); hot.push(lines[i].includes(HOT) || mark === "s" || mark === "m"); affixes.push({ t, en, k: mark === "t" ? "t" : "e", ga: false, ok: false, ...(r && { r }), ...(mark === "r" && { re: true }) }); marks.push(mark); ranged.push(/\[\s*\d/.test(raw)); spots.push([i, raw]); };
      if (hit) {
        // A faixa inteira pode ter ficado na linha de baixo
        if (!/\[\s*\d/.test(raw) && /^\W*\[\s*\d[\d.,]*\s*[-–—]\s*\d[\d.,]*\s*\]/.test(lines[i + len] || "")) raw += " " + lines[i + len++];
        // O número entre parênteses do bônus pode ter ficado na linha de baixo
        if (/\([^)]*#/.test(hit.x.p) && !/\([^)]*\d/.test(raw) && /^\W*\(\D{0,2}\d/.test(lines[i + len] || "")) raw += " " + plain(lines[i + len++]);
        // Atributo da própria peça: vem antes de todos, sem ícone e sem intervalo. O jogo pode mostrar ao lado a
        // diferença para a peça equipada, "(+32)", por isso um "+" na linha não quer dizer nada.
        const own = !base && !affixes.length && OWN_LINE.test(keyOf(hit.x.p)) && !/\d\s*%/.test(cleanLine(raw)) && !/\[\s*\d[\d.,]*\s*[-–—]/.test(raw) && (iconed ? !mark : OWN.test(c));
        if (own) base = fill(hit.x.p, raw).replace(/^\+/, "");
        else add(fill(hit.x.p, raw), fill(hit.x.e, raw), hit.x.p);
        i += len; if (!own) spots.at(-1).push(i); continue;
      }
      // Afixo que não está no catálogo: guarda o texto como veio
      if (!star && FREE.test(plain(lines[i]))) {
        let t = plain(lines[i]), n = 1;
        while (n < 4 && i + n < lines.length && !markOf(lines[i + n]) && !/^[+x\d]/.test(lines[i + n]) && !/:/.test(lines[i + n]) && (/^[\p{Ll}(\[]/u.test(lines[i + n]) || /\[[^\]]*$/.test(t)) && !STOP.test(letters(lines[i + n]))) t += " " + lines[i + n++];
        raw = t; add(t.replace(/\s*\+?\[[^\]]*\]?%?(\[[x+]\])?/g, "").replace(/\s*\([^)]*\)?/g, "").replace(/:\./, ":").trim(), "");
        i += n; spots.at(-1).push(i); continue;
      }
      // Texto longo que não é afixo: poder lendário ou único. Depois dele vêm as gemas.
      if (star || (k0.split(" ").length >= 4 && !/^(all resist|armor)/.test(k0))) {
        let t = "";
        for (let n = 0; n < 9 && i + n < lines.length; n++) {
          if (n && (STOP.test(letters(lines[i + n])) || RUNEWORD.test(lines[i + n]))) break;
          t = (t + " " + lines[i + n]).trim();
          const r = find(ix.powers, keyOf(t).replace(/^(\w{1,2} )?(imprinted|impresso|impressao|gravado|imprimido) /, ""), powerHit ? powerHit.s : 0.78);
          // O nome do item traz o do aspecto; sem isso, o texto precisa bater quase por inteiro
          if (r && r.s < 0.88 && !named(r.x.x)) continue;
          if (r && (!powerHit || r.s > powerHit.s)) { powerHit = r; said = t; }
        }
        if (powerHit || (!star && k0.split(" ").length >= 7)) break;
        // Poder que não reconheci: o resto do texto dele também não é afixo
        if (star) { do i++; while (i < lines.length && !markOf(lines[i]) && !STOP.test(letters(lines[i])) && !BUTTON.test(letters(lines[i])) && !(plugs && plugAt(lines, i, c, ix).hit)); continue; }
      }
      i++;
    }
    // Gema em peça sem poder lendário fica logo abaixo dos afixos. O que a separa deles: o valor é o de uma gema e só ela não mostra intervalo
    let after = pw + 1;
    if (plugs) for (let n = 0; n < 3 && affixes.length > 1 && ranged.some(Boolean) && !ranged.at(-1) && !/[gs]/.test(marks.at(-1)) && plugAt(lines, spots.at(-1)[0], c, ix).hit; n++) for (const l of [affixes, ranged, marks, spots, hot]) l.pop();
    if (spots.length) after = Math.max(spots.at(-1)[2], tail);
    let sockets = plugs ? socketsIn(lines, after, c, ix, !/^(unique|mythic|set)$/.test(rarity)) : lines.slice(after).some((l) => HOLE.test(letters(l))) ? null : [];
    // Afixo que pode ser uma gema com o número lido errado: não dá para dizer que a peça não tem engaste
    if (plugs && sockets && !sockets.length && ranged.some(Boolean) && !ranged.at(-1) && !/[gs]/.test(marks.at(-1)) && gemOf(lines.slice(spots.at(-1)[0], spots.at(-1)[2]).map(plain).join(" "), c, ix, true)) sockets = null;
    // Peça comum: a única linha de armadura ou resistência é a da própria peça, mesmo que um enfeite tenha virado "+"
    if (rarity === "common" && affixes.length === 1 && !ranged[0] && /^(armor|all resist|armadura|de armadura)/.test(keyOf(affixes[0].t))) { base = affixes.pop().t.replace(/^\+/, ""); ranged.pop(); marks.pop(); hot.pop(); }
    // Afixo maior: o ícone da estrela diz; sem ver o ícone, é o que não mostra intervalo na descrição avançada
    if (power >= GREATER_FROM) affixes.forEach((a, n) => { a.ga = /[gs]/.test(marks[n]) || (!/^[etrm]$/.test(marks[n]) && ranged.some(Boolean) && !ranged[n]); });
    // Têmpera que virou maior perde o desenho dela e fica com a estrela. É a última linha: a peça já tem os 4 afixos,
    // ou já tem um igual, e afixo não se repete
    const last = affixes.at(-1); if (last?.ga && iconed && !/^(seal|charm)$/.test(c) && !marks.includes("t") && marks.at(-1) !== "s" && !ranged.at(-1) && (marks.filter(Boolean).length > MAX_AFFIXES || affixes.slice(0, -1).some((a) => a.t && keyOf(a.t) === keyOf(last.t) && lone(a.t) === lone(last.t)))) last.k = "t";

    // Número abaixo do mínimo da faixa não existe no jogo: foi lido errado. Acima do máximo pode ser melhoria da peça
    let wrong = 0; const quality = lines.slice(pw + 1).map(qualityOf).find(Boolean), q = quality?.q || 0;
    affixes.forEach((a, n) => {
      if (hot[n] && q >= CAP_FROM) a.cap = true;
      if (!a.r) return; if (a.ga) { delete a.r; return; }
      const x = rollAt(a, q); if (x?.cap) a.cap = true;
      if (!x) { if (a.r[2] < a.r[0]) wrong++; delete a.r; }
    });

    let known = null;
    if (rarity === "unique" || rarity === "mythic") {
      known = find(ix.uniques, letters(orig), 0.72)?.x || (powerHit?.x.kind === "unique" ? powerHit.x.x : null);
      // O enfeite atrás do nome atrapalha a leitura dele. Se o poder confirma qual é o único, vale o nome certo
      if (known && powerHit?.x.x === known && ![known.p, known.e].some((n) => letters(n) === letters(orig))) orig = known.p.toUpperCase();
    }
    const asp = rarity === "legendary" && (powerHit?.x.kind === "aspect" ? powerHit.x.x : ix.aspects.find(named)) || null;
    // Em português, colar e amuleto do Talismã têm o mesmo nome no jogo
    if (c === "amulet" && /amuleto/.test(type) && (rarity === "set" || (known && !known.i.some((x) => /^(?!Talisman).*Amulet/.test(x))))) c = "charm";
    const found = known || asp, nums = found && said && powerHit.x.x === found && found.d.includes("#") ? powerNums(found, said) : null, out = {
      name: known ? known.p : asp ? "Aspecto: " + asp.p : orig, en: found ? found.e : "", orig, type: kind.type || cleanType(typeText), ...(kind.junk + wrong > 0 && { junk: kind.junk + wrong }), cat: c, rarity, power,
      desc: found ? found.d : "", affixes, sockets: sockets || [], ...(sockets && { socks: true }), own: false, ...(base && { base }), ...(iconed && { iconed: true }), ...(nums?.some((n) => n !== null) && { pw: nums }), ...(nums?.some((n, i) => n === 0 && !found.n?.[i]) && { pv: powerNums(found, said, true) }), ...quality, ...(plus.length && { plus }), ...(set && { set: set.p }),
    };
    if (twin(out) && out.cat === "amulet") { const w = whichAmulet(out, ix); if (w) out.cat = w; else out.unsure = true; }
    return out;
  }

  // ---------- registro do NVDA ----------
  // Uma fala vem como lista do Python: ['texto', LangChangeCommand ('pt_BR'), "outro"]
  function speechText(repr) {
    const out = []; let depth = 0;
    for (let i = 0; i < repr.length; i++) {
      const c = repr[i];
      if (c === "(") depth++; else if (c === ")") depth--;
      else if (c === "'" || c === '"') {
        let s = "";
        for (i++; i < repr.length && repr[i] !== c; i++) {
          if (repr[i] !== "\\") { s += repr[i]; continue; }
          const m = repr.slice(i + 1).match(/^(?:x([0-9a-f]{2})|u([0-9a-f]{4})|U([0-9a-f]{8}))/i);
          if (m) { s += String.fromCodePoint(parseInt(m[1] || m[2] || m[3], 16)); i += m[0].length; }
          else { i++; s += { n: "\n", r: "", t: " " }[repr[i]] ?? repr[i]; }
        }
        if (depth <= 0) out.push(s);
      }
    }
    return out.join(" ").split("\n").map((x) => x.trim()).filter(Boolean);
  }
  // Junta falas até formar itens completos. push() e flush() devolvem listas de linhas.
  function collector() {
    let buf = [];
    const start = (b) => {
      const p = b.findLastIndex((l) => POWER.test(fold(l)) && /\d/.test(l));
      if (p < 0) return null;
      let a = p - 1;
      while (a >= 0 && !isUpper(b[a])) a--;
      while (a > 0 && isUpper(b[a - 1]) && !isHeader(b[a - 1])) a--;
      return a < 0 ? null : b.slice(a);
    };
    return {
      push(lines) {
        const done = [];
        for (const l of lines) {
          buf.push(l);
          if (BUTTON.test(fold(l))) { const it = start(buf); if (it) { done.push(it); buf = []; } }
        }
        if (buf.length > 300) buf = buf.slice(-150);
        return done;
      },
      flush() { const it = start(buf); buf = []; return it ? [it] : []; },
    };
  }

  // ---------- comparação ----------
  // Vida em % não é vida em número. Sem o número escrito não dá para saber; menos de 1 é porcentagem guardada do jeito antigo
  const lone = (t) => { const s = signs(t), n = cleanLine(t).match(/\d[\d.,]*/); return s.length !== 1 || /#/.test(t) ? "" : s === "n" && toNumber(n[0]) < 1 ? "%" : s; };
  const same = (a, b) => ((!!a.en && !!b.en && keyOf(a.en) === keyOf(b.en)) || keyOf(a.t) === keyOf(b.t)) && (!lone(a.t) || !lone(b.t) || lone(a.t) === lone(b.t));
  const sameName = (a, b) => (!!a.en && !!b.en && letters(a.en) === letters(b.en)) || letters(a.name) === letters(b.name);
  // O que a build pede em uma peça, separado como no jogo. Uma peça comporta 4 afixos, e é isso que a build guarda
  // (main4 em importar.js). Se a pessoa escreveu mais à mão, need diz quantos bastam. A têmpera é feita no Ferreiro.
  const MAX_AFFIXES = 4;
  function parts(want) {
    const of = (k) => want.affixes.filter((a) => (a.k || "e") === k), affixes = of("e");
    return { base: of("i"), affixes, temper: of("t"), need: isUnique(want) ? affixes.length : Math.min(MAX_AFFIXES, affixes.length) };
  }
  function wantText(want) {
    const p = parts(want), l = (x) => x.map((a) => a.t).join("; ");
    return [p.affixes.length && (p.need < p.affixes.length ? `${p.need} destes afixos: ` : "") + l(p.affixes), p.temper.length && `Têmpera, feita depois no Ferreiro: ${l(p.temper)}`].filter(Boolean).join(". ");
  }
  // Este pedido de compra é do equipamento desta etapa da build? Anéis e armas podem estar em outro espaço da família.
  const wantSig = (w) => [w.name, ...w.affixes.map((a) => a.k + a.t).sort()].join("|");
  const fromStage = (x, gear) => Object.entries(gear).some(([s, w]) => s.replace(/\d$/, "") === x.slot.replace(/\d$/, "") && wantSig(w) === wantSig(x.want));
  function compare(mine, want) {
    const left = [...(mine ? mine.affixes : [])];
    // Têmpera só conta como têmpera, e afixo da peça só como afixo, mesmo com o texto igual
    const tempered = (a) => a.k === "t";
    const rows = want.affixes.map((w) => { const n = left.findIndex((m) => tempered(m) === tempered(w) && same(m, w)); return { want: w, mine: n < 0 ? null : left.splice(n, 1)[0] }; });
    const special = want.rarity !== "common" && !!want.name && want.name !== want.type, name = !!mine && special && sameName(mine, want);
    // O atributo da própria peça não conta: ele vem com o tipo do item
    const { need, affixes, temper } = parts(want), got = (k) => rows.filter((r) => r.mine && (r.want.k || "e") === k).length;
    const short = Math.max(0, need - got("e")), hits = need - short + got("t"), all = need + temper.length;
    // Afixo que o guia lista depois dos 4 principais: não conta como pedido, mas também não é qualquer um
    const spare = [...(want.spare || [])], also = left.filter((m) => { const n = tempered(m) ? -1 : spare.findIndex((w) => same(m, w)); return n >= 0 && spare.splice(n, 1); });
    // O único ou aspecto certo vale mais que afixos; um único errado não serve de base.
    return { rows, name, special, hits, all, short, choice: affixes.length > need, extra: left, also, score: hits + (name ? 3 : 0) };
  }
  // Anéis, armas e amuletos do Talismã podem estar em outra ordem: casa cada um com o melhor pedido.
  function align(gear, want) {
    const out = { ...gear };
    for (const g of Object.values(SLOTS_OF)) {
      const items = g.map((s) => gear[s]).filter(Boolean); let free = [...g];
      const pairs = items.flatMap((it) => g.filter((s) => want[s]).map((s) => ({ it, s, n: compare(it, want[s]).score }))).filter((p) => p.n > 0).sort((a, b) => b.n - a.n);
      for (const s of g) delete out[s];
      const done = new Set();
      for (const p of pairs) if (!done.has(p.it) && free.includes(p.s)) { out[p.s] = p.it; done.add(p.it); free = free.filter((x) => x !== p.s); }
      for (const it of items) if (!done.has(it)) { const own = g.find((s) => gear[s] === it), s = free.includes(own) ? own : free[0]; out[s] = it; free = free.filter((x) => x !== s); }
    }
    return out;
  }
  // Para cada item guardado: em que espaço da build ele supera o equipado?
  const WAYS = { down: 0, same: 1, other: 2, mixed: 3, up: 4 };
  function suggestions(item, gear, want) {
    return slotsOf(item.cat).filter((s) => want[s]).map((s) => { const now = compare(gear[s], want[s]), then = compare(item, want[s]), by = versus(gear[s], now, item, then), off = by.way === "up" && CONJ.lost(gear[s], item, gear, s, want); return { slot: s, now, then, by: off ? { ...by, way: "other", off } : by }; })
      .sort((a, b) => (b.then.score - b.now.score) - (a.then.score - a.now.score) || WAYS[b.by.way] - WAYS[a.by.way]);
  }
  // O item novo contra o que está em uso. Com o mesmo tanto de afixos da build, quem decide são os números:
  // up: algum maior e nenhum menor; down: algum menor e nenhum maior; same: tudo igual; mixed: uns sobem e outros descem;
  // other: os afixos são outros, ou os números não dão para comparar
  function versus(worn, now, item, then) {
    const out = { way: "same", ups: [], downs: [] };
    const spare = (c) => c.score + Math.min(c.short, c.also.length);
    // Com menos dos 4 principais, mas o mesmo tanto contando as outras opções do guia: quem decide é a pessoa
    if (worn && then.score < now.score && then.name === now.name && spare(then) >= spare(now)) return { ...out, way: "other" };
    if (!worn || then.score !== now.score) return { ...out, way: then.score > now.score ? "up" : then.score < now.score ? "down" : "same" };
    if (then.name !== now.name) return { ...out, way: "other" };
    let odd = false; const clean = uneven(item, worn);
    then.rows.forEach((r, i) => {
      const a = r.mine, was = now.rows[i].mine; if (!a && !was) return;
      if (!a || !was) { odd = true; return; }
      const x = bare0(a, item.q), y = bare0(was, worn.q), unit = (t) => (/%/.test(t) ? "%" : "") + (/^x/.test(t) ? "x" : "");
      if (x.length !== y.length || unit(a.t) !== unit(was.t)) { odd = true; return; }
      const d = x.map((n, k) => gapOf(n, y[k], clean)), up = d.some((n) => n > 0), down = d.some((n) => n < 0), pair = clean ? { a: reword(a, x), was: reword(was, y), clean } : { a, was };
      if (up && down) odd = true; else if (up) out.ups.push(pair); else if (down) out.downs.push(pair);
    });
    // O mesmo aspecto pode vir mais forte ou mais fraco
    if (then.name) { const p = powerGap(item, worn); out.ups.unshift(...p.ups); out.downs.unshift(...p.downs); out.dark = p.dark; }
    out.way = odd || (out.dark && !out.ups.length) ? "other" : out.ups.length && out.downs.length ? "mixed" : out.ups.length ? "up" : out.downs.length ? "down" : "same";
    // Números maiores em uma peça mais fraca: o dano ou a armadura dela podem cair
    if (out.way === "up" && item.power && worn.power && item.power < worn.power * 0.95) { out.way = "mixed"; out.weak = [item.power, worn.power]; }
    return out;
  }
  // Nenhum número de a é maior que o de b (as duas com os mesmos afixos)
  const noBetter = (a, b) => a.affixes.every((x) => b.affixes.some((y) => keyOf(y.t) === keyOf(x.t) && y.k === x.k && ((l, m) => l.every((n, i) => m[i] && gapOf(n, m[i], uneven(a, b)) <= 0))(bare0(x, a.q), bare0(y, b.q)))) && (a.name !== b.name || ((p) => !p.ups.length && !p.dark)(powerGap(a, b)));
  // "+22 da vida máxima (o seu: 20)", até dois
  const rollList = (l) => l.slice(0, 2).map(({ a, was, clean }) => `${a.t} (o seu: ${numbers(was.t).map(show).join(" e ")}${/%/.test(was.t) ? "%" : ""}${clean ? " sem a qualidade" : ""})`).join("; ");

  // ---------- assistente ----------
  const isUnique = (x) => x.rarity === "unique" || x.rarity === "mythic" || x.rarity === "set";
  const complete = (c) => (!c.special || c.name) && c.hits === c.all;
  // Melhor uso de uma lista de itens em uma build: cada item serve em um espaço só.
  function fit(items, want) {
    const pairs = items.flatMap((it) => slotsOf(it.cat).filter((s) => want[s]).map((s) => ({ it, s, c: compare(it, want[s]) }))).filter((p) => p.c.score > 0).sort((a, b) => b.c.score - a.c.score);
    const used = new Set(), out = {};
    for (const p of pairs) if (!used.has(p.it) && !out[p.s]) { used.add(p.it); out[p.s] = p; }
    let have = 0, all = 0;
    for (const w of Object.values(want)) { const c = compare(null, w); all += c.all + (c.special ? 3 : 0); }
    for (const p of Object.values(out)) have += p.c.score;
    return { slots: out, pct: all ? Math.round((100 * have) / all) : 0 };
  }
  // Os itens da pessoa já combinam mais com uma etapa adiante da mesma build? stages: [{ id, name, gear }] na ordem do guia.
  // why: "fit" (outra etapa combina mais) ou "done" (a de agora está quase completa). Com pouca coisa lida, não opina
  function nextStage(worn, bag, stages, cur) {
    const size = (g) => Object.keys(g || {}).length, at = stages.findIndex((x) => x.id === cur), now = stages[at], n = size(now?.gear);
    if (!n || size(worn) < Math.min(8, Math.ceil(n / 2))) return null;
    const items = [...Object.values(worn), ...bag], pct = fit(items, now.gear).pct, later = stages.slice(at + 1).filter((x) => size(x.gear)).map((x) => ({ id: x.id, name: x.name, pct: fit(items, x.gear).pct, now: pct, from: now.name }));
    const best = later.reduce((a, b) => (!a || b.pct > a.pct ? b : a), null);
    if (best && best.pct >= 30 && best.pct >= pct + 5) return { ...best, why: "fit" };
    return later.length && pct >= 95 ? { ...later[0], why: "done" } : null;
  }
  // Passos em ordem: trocar pelo que já tem, ajustar na cidade, procurar no jogo.
  function plan(gear, bag, want, byRolls = true) {
    const mine = align(gear, want), steps = [], swapped = new Set();
    const swaps = bag.flatMap((it) => suggestions(it, mine, want).map((x) => ({ it, ...x, gain: x.then.score - x.now.score || (byRolls && mine[x.slot] && x.by.way === "up" ? 0.1 * x.by.ups.length : 0) }))).filter((x) => x.gain > 0 && !x.by.off).sort((a, b) => b.gain - a.gain);
    const used = new Set();
    for (const x of swaps) if (!used.has(x.it) && !swapped.has(x.slot)) { used.add(x.it); swapped.add(x.slot); steps.push({ kind: "swap", slot: x.slot, item: x.it, old: mine[x.slot], now: x.now, then: x.then, by: x.by, rank: 100 + x.gain }); }
    for (const [slot, w] of Object.entries(want)) {
      if (swapped.has(slot)) continue;
      const it = mine[slot], c = compare(it, w);
      if (!it) { steps.push({ kind: "empty", slot, want: w, rank: 20 - (w.rarity === "mythic" ? 10 : 0) }); continue; }
      if (complete(c)) continue;
      const miss = c.rows.filter((r) => !r.mine).map((r) => r.want), base = c.short ? miss.filter((a) => (a.k || "e") === "e") : [], temper = miss.filter((a) => a.k === "t");
      if (isUnique(w)) { if (!c.name) steps.push({ kind: "hunt", slot, want: w, item: it, rank: w.rarity === "mythic" ? 10 : 40 }); continue; }
      const { need } = parts(w), short = c.short;
      // Vale investir na peça só se ela já for boa
      if (isUnique(it) || (need && short > Math.max(1, Math.floor(need / 2)))) { steps.push({ kind: "better", slot, want: w, item: it, miss: base, short, rank: 30 + short }); continue; }
      if (c.special && !c.name) steps.push({ kind: "imprint", slot, want: w, item: it, rank: 80 });
      // O Ocultista troca sempre o mesmo afixo: em uma peça já encantada, só dá para mexer nele
      const done = it.affixes.find((a) => a.re), free = c.extra.filter((a) => a.k === "e" && (done ? a === done : !a.ga)), swapOut = free.find((a) => !c.also.includes(a)) || free[0];
      if (short === 1 && swapOut) steps.push({ kind: "enchant", slot, want: w, item: it, miss: base[0], out: swapOut, rank: 70 });
      else if (short) steps.push({ kind: "better", slot, want: w, item: it, miss: base, short, rank: 25 + short });
      if (temper.length) steps.push({ kind: "temper", slot, want: w, item: it, miss: temper, rank: 60 });
    }
    return steps.sort((a, b) => b.rank - a.rank);
  }

  // ---------- comércio ----------
  const SLOT_EN = { helm: "Helm", chest: "Chest Armor", gloves: "Gloves", pants: "Pants", boots: "Boots", amulet: "Amulet", ring: "Ring", weapon: "Weapon", ranged: "Ranged Weapon", offhand: "Off-Hand", seal: "Horadric Seal", charm: "Charm" };
  const slotEn = (s) => SLOT_EN[String(s || "").replace(/\d+$/, "")] || "Item";
  // "1,5m", "200k", "2 bi", "3.500.000" viram número de ouro
  function gold(t) {
    const m = fold(t).trim().match(/^(\d[\d.,]*)\s*(k|mil|mi|m|milhao|milhoes|kk|b|bi|bilhao|bilhoes)?$/);
    if (!m) return null;
    const mult = !m[2] ? 1 : /^(k|mil)$/.test(m[2]) ? 1e3 : /^b/.test(m[2]) ? 1e9 : 1e6;
    return Math.round(toNumber(m[1]) * mult);
  }
  function goldText(n, en) {
    const [d, u] = n >= 1e9 ? [1e9, en ? "B" : " bi"] : n >= 1e6 ? [1e6, en ? "M" : " mi"] : n >= 1e3 ? [1e3, en ? "K" : " mil"] : [1, ""];
    return (n / d).toLocaleString(en ? "en-US" : "pt-BR", { maximumFractionDigits: 2 }) + u;
  }
  const enNum = (t) => t.replace(/\d[\d.,]*\d/g, (x) => x.replace(/[.,]/g, (c) => (c === "." ? "," : ".")));
  const enAffix = (a) => (a.en ? enNum(a.en) : a.t);
  const bare = (a) => enAffix(a).replace(/[+x]?\s*[\d#][\d.,]*\s*%?/g, "").replace(/\s+/g, " ").trim();
  function sellAd(it, price) {
    const name = isUnique(it) && it.en ? it.en : `${it.rarity === "legendary" ? "Legendary " : ""}${slotEn(it.cat)}`;
    return [`WTS ${name}${it.power ? ` (${it.power} Item Power)` : ""}`, ...it.affixes.map((a) => "- " + enAffix(a) + (a.ga ? " (Greater Affix)" : "")), price ? `Price: ${goldText(price, true)} gold` : "Price: offer"].join("\n");
  }
  function buyAd(w, slot, max) {
    const name = isUnique(w) && w.en ? w.en : `${w.rarity === "common" ? "Rare/Legendary" : "Legendary"} ${slotEn(slot)}`;
    const p = parts(w);
    return [`WTB ${name}`, p.need < p.affixes.length && `Any ${p.need} of:`, ...p.affixes.map((a) => "- " + bare(a)), max ? `Paying up to ${goldText(max, true)} gold` : "PM me your price"].filter(Boolean).join("\n");
  }
  // Aspecto e têmpera se põem depois. Só nos afixos que nascem com a peça, ela é melhor que a que está em uso? null: não
  const bones = (c) => ({ rows: c.rows.filter((r) => (r.want.k || "e") === "e"), name: false, score: 0 });
  function finerBones(it, mine, want, s) {
    const worn = mine[s.slot]; if (!worn || isUnique(it) || isUnique(want[s.slot]) || it.power < worn.power * 0.95) return null;
    if (s.then.short !== s.now.short) return s.then.short < s.now.short ? {} : null;
    const by = s.now.hits > 0 && versus(worn, bones(s.now), it, bones(s.then)); return by && by.way === "up" ? { by } : null;
  }
  // O item ajuda alguma build? Conta melhorar o equipado ou ter o único certo.
  // O melhor resultado entre as builds: "up" ajuda; "look" tem os mesmos afixos ou outros no lugar, e só olhando os números; "" não ajuda
  function helps(it, gear, wants) {
    let best = "";
    for (const w of wants) {
      const mine = align(gear, w);
      for (const x of suggestions(it, mine, w)) {
        if (x.by.way === "up" || (isUnique(it) && x.then.name)) return "up";
        if (/^(mixed|other)$/.test(x.by.way) || finerBones(it, mine, w, x)) best = "look";
      }
    }
    return best || (CONJ.wantedBy(it, [gear, ...wants]) ? "look" : "");
  }
  const useful = (it, gear, wants) => helps(it, gear, wants) === "up";

  // O que fazer com um item visto no jogo. want: a etapa que a pessoa segue; others: [{ name, gear }] das outras builds da classe.
  // kind: better (guardar), first (serve, e não sei o que está em uso), other (só para outra etapa), look (olhar antes), sell, "" (sem opinião)
  function advise(it, gear, want, others = []) {
    const slots = slotsOf(it.cat); if (!slots.length || it.unsure || (!want && !others.length)) return { kind: "" };
    const mine = want ? align(gear, want) : gear, s = want && suggestions(it, mine, want)[0], base = s ? { slot: s.slot, now: s.now, then: s.then, by: s.by, worn: mine[s.slot] || null } : {};
    if (s && mine[s.slot] && s.by.way === "up") return { kind: "better", ...base };
    if (s && !mine[s.slot] && s.then.score > 0) return { kind: "first", ...base };
    const o = others.find((x) => useful(it, gear, [x.gear])); if (o) return { kind: "other", ...base, build: o.name };
    if (s && /^(mixed|other)$/.test(s.by.way)) return { kind: "look", why: s.by.off ? "off" : s.by.way === "mixed" ? "rolls" : s.by.dark ? "aspect" : "swap", ...(s.by.dark && { unread: mine[s.slot].pw ? "item" : "worn", uniq: isUnique(it) }), ...base };
    const hora = CONJ.wantedBy(it, [want, mine, ...others.map((x) => x.gear)]); if (hora) return { kind: "look", why: "set", ...hora, ...base };
    const born = s && finerBones(it, mine, want, s); if (born) return { kind: "look", why: "base", ...base, ...born };
    // Raro demais, ou mais forte que o que está em uso: quem decide é a pessoa
    const worn = slots.map((k) => gear[k]).filter(Boolean).sort((a, b) => a.power - b.power)[0];
    if (isUnique(it)) return { kind: "look", why: "unique", ...base };
    if (it.affixes.some((a) => a.ga)) return { kind: "look", why: "ga", ...base };
    if (!worn) return { kind: "", ...base };
    if (it.power > worn.power * 1.05) return { kind: "look", why: "power", power: [it.power, worn.power], ...base };
    return { kind: "sell", ...base };
  }

  // ---------- metas da sessão ----------
  const goalKey = (g) => g.kind + ":" + (g.slot || g.slots?.join() || g.path || g.board || "");
  // Até n metas: primeiro o que dá para fazer já, depois o próximo ponto, depois o que procurar
  function goals(gear, bag, want, { point = null, board = null, skip = [], n = 3 } = {}) {
    const steps = want ? plan(gear, bag, want, false) : [], total = Object.values(want || {}).reduce((a, w) => { const c = compare(null, w); return a + c.all + (c.special ? 3 : 0); }, 0) || 1;
    const worth = (s) => ({ swap: () => s.then.score - s.now.score, imprint: () => 3, enchant: () => 1, temper: () => s.miss.length, hunt: () => 3, better: () => s.short }[s.kind]?.() || 0);
    const mine = want ? align(gear, want) : {}, now = (slot) => compare(mine[slot], want[slot]);
    const of = (s) => { const c = now(s.slot); return { kind: s.kind, slot: s.slot, step: s, pct: Math.max(1, Math.round((100 * worth(s)) / total)), from: { score: c.score, short: c.short, temper: c.rows.filter((r) => r.want.k === "t" && r.mine).length }, to: s.kind === "swap" ? s.then.score : 0 }; };
    const empty = steps.filter((s) => s.kind === "empty").map((s) => s.slot).slice(0, 3);
    const list = [...steps.filter((s) => s.rank >= 60).map(of), point && { kind: "point", ...point }, empty.length && { kind: "read", slots: empty }, ...steps.filter((s) => s.rank < 60 && s.kind !== "empty").map(of), board && { kind: "board", ...board }].filter(Boolean);
    return list.map((g) => ({ ...g, key: goalKey(g) })).filter((g) => !skip.includes(g.key)).slice(0, n);
  }
  // Uma meta só conta como feita quando o personagem lido mostra isso
  function goalDone(g, gear, want, { point = null, nodes = () => 0 } = {}) {
    if (g.kind === "point") return !!point ? point.path === g.path && point.i > g.i : false;
    if (g.kind === "board") return nodes(g.board) >= g.target;
    if (g.kind === "read") return g.slots.every((s) => gear[s]);
    const w = want?.[g.slot]; if (!w) return false;
    const c = compare(align(gear, want)[g.slot], w);
    switch (g.kind) {
      case "swap": return c.score >= g.to;
      case "imprint": case "hunt": return c.name;
      case "enchant": return c.short < g.from.short;
      case "temper": return c.rows.filter((r) => r.want.k === "t").every((r) => r.mine);
      case "better": return c.score > g.from.score;
    }
    return false;
  }

  function findBoard(text, ix) {
    const ls = text.split("\n").map(letters).filter((l) => l.length > 2), out = { board: null, glyph: null };
    for (const [k, t] of [["board", ix.boards], ["glyph", ix.glyphs]]) {
      let s = 0;
      for (const l of ls) { const r = find(t, l.replace(/^(glyph|glifo|board|tabuleiro) /, ""), 0.8); if (r && r.s > s) { s = r.s; out[k] = r.x; } }
    }
    return out;
  }

  // Modelos pequenos se confundem com ferramentas no meio da conversa. Por isso o
  // programa reconhece o pedido e a IA só diz de qual passo a pessoa está falando.
  function wish(text) {
    const t = fold(text);
    if (/\?/.test(text)) return "";
    if (/\b(poe|ponha|coloca|coloque|adiciona|adicione|inclui|inclua|anota|anote|quero comprar)\b/.test(t) && /\b(lista|compras?|comprar)\b/.test(t)) return "buy";
    if (/\b(nao|ainda|quando|se eu)\b/.test(t)) return "";
    return /\b(ja|acabei de|consegui|terminei)\b/.test(t) || /^(eu )?(equipei|encantei|imprimi|temperei|troquei|fiz)\b/.test(t) ? "done" : "";
  }
  // ---------- acompanhar o jogo ----------
  const itemSig = (x) => [x.power, ...x.affixes.map((a) => a.t)].join("|");
  const shared = (a, b, f = (t) => t) => { const l = b.affixes.map((x) => f(x.t)); return a.affixes.filter((x) => { const i = l.indexOf(f(x.t)); return i >= 0 && l.splice(i, 1); }).length; };
  // Versões antigas guardavam "+1,5 de vida máxima" e "(#% no nível 70)": a mesma peça, com o texto diferente
  const loosely = (t) => t.replace(/\s*\([^)]*\)/g, "").replace(/%/g, "").replace(/^\+/, "");
  // Dá para guardar? Item comum não tem afixo: vale se o tipo, o nome e o poder foram lidos e nada indica raridade maior
  const readable = (it) => !!it && (it.affixes.length > 0 || (it.rarity === "common" && !!it.cat && it.power > 0 && letters(it.orig).length > 2 && !/\b(magic|magic[oa]s?|rare|rar[oa]s?)\b/.test(letters(it.type))));
  // A mesma peça depois de maximizar: os afixos são os mesmos e todos os números cresceram na mesma medida
  function grown(a, b) {
    if (!(a.q || b.q) || a.power !== b.power || a.affixes.length !== b.affixes.length || a.affixes.length < 2) return false;
    if (a.name !== b.name && dice(grams(letters(a.orig || a.name)), grams(letters(b.orig || b.name))) <= 0.85) return false;
    const left = [...b.affixes], spans = [];
    for (const x of a.affixes) {
      const i = left.findIndex((y) => keyOf(y.t) === keyOf(x.t) && lone(y.t) === lone(x.t)); if (i < 0) return false;
      const n = numbers(x.t), m = numbers(left.splice(i, 1)[0].t); if (n.length !== m.length) return false;
      n.forEach((v, k) => { if (v !== m[k] && !(count(v, /%/.test(x.t)) && Math.abs(v - m[k]) < 3)) spans.push([(m[k] - half(m[k])) / (v + half(v)), (m[k] + half(m[k])) / (v - half(v))]); });
    }
    // O bônus final pode ter entrado, saído ou mudado de afixo
    const jump = lift(CAP_FROM, true) / lift(CAP_FROM), fits = (f) => { let up = 0, down = 0; return spans.every(([lo, hi]) => { const at = (k) => f * k >= lo - 1e-9 && f * k <= hi + 1e-9; return at(1) || (at(jump) && ++up < 2) || (at(1 / jump) && ++down < 2); }); };
    return spans.length > 0 && (a.q && b.q ? [lift(b.q) / lift(a.q)] : [1, ...spans.flat().flatMap((x) => [x, x / jump, x * jump])].filter((f) => f >= 1 / lift(CAP_FROM) - 0.02 && f <= lift(CAP_FROM) + 0.02)).some(fits);
  }
  // É a mesma peça, talvez encantada, temperada ou com aspecto novo?
  function alike(a, b) {
    if (!a || !b || !kin(a, b)) return false;
    if (grown(a, b)) return true;
    const n = shared(a, b, loosely), most = Math.max(a.affixes.length, b.affixes.length);
    if (n >= 2 && n >= most - 1) return true;
    // Sem afixo em uma das duas (item comum): valem o nome e o poder
    if (!Math.min(a.affixes.length, b.affixes.length)) return a.power === b.power && dice(grams(letters(a.orig || a.name)), grams(letters(b.orig || b.name))) > 0.85;
    return dice(grams(letters(a.orig || a.name)), grams(letters(b.orig || b.name))) > 0.85 && n >= Math.max(1, Math.min(a.affixes.length, b.affixes.length) - 1);
  }
  // Nada de novo: mesmo item, ou leitura cortada dele
  const covers = (old, it) => alike(old, it) && (old.name === it.name || (old.rarity === it.rarity && old.power === it.power && it.affixes.length > 0 && old.affixes.length === it.affixes.length && !/^(unique|mythic|legendary)$/.test(it.rarity) && dice(grams(letters(old.orig)), grams(letters(it.orig))) > 0.85)) && shared(it, old) === it.affixes.length && (it.affixes.length > 0 || old.affixes.length > 1 || (fold(old.type) === fold(it.type) && !old.affixes.length));
  // O que fazer com um item visto na tela. eq: o jogo diz que está no corpo.
  // spot: o espaço do corpo que o mouse aponta, ou "bag" quando aponta para o inventário.
  function seen(me, it, eq, spot = "") {
    // Bárbaro usa até 4 armas, Renegado 2 mais a de longo alcance; os outros, 1
    const slots = it.cat === "weapon" ? slotsOf("weapon").slice(0, { 2: 4, 3: 2 }[me.cls] || 1) : slotsOf(it.cat), look = twin(it) ? [...slotsOf("amulet"), ...slotsOf("charm")] : slots, at = look.find((s) => covers(me.gear[s], it)) || look.find((s) => alike(me.gear[s], it));
    if (!eq && spot === "bag") {
      // Era do corpo e agora está no inventário: só com dois afixos iguais, porque peça simples se repete
      const g = me.gear[at], n = g ? shared(g, it) : 0;
      if (g && n === g.affixes.length && n === it.affixes.length) return n >= 2 ? { kind: "off", slot: at } : { kind: "same" };
      const b = me.bag.findIndex((x) => alike(x, it)); if (b >= 0) return covers(me.bag[b], it) ? { kind: "same" } : { kind: "refresh", list: me.bag, i: b };
      return { kind: "bag", i: me.inbox.findIndex((x) => alike(x, it)) };
    }
    // Bárbaro e Renegado têm mais armas, em outra disposição: nelas não dá para saber o lugar
    const here = eq && slots.includes(spot) && (it.cat !== "weapon" || slots.length === 1) ? spot : "";
    if (here && at !== here && alike(me.gear[here], it)) return covers(me.gear[here], it) ? { kind: "same" } : { kind: "update", slot: here };
    if (at && here && at !== here) return { kind: "move", from: at, slot: here };
    if (at) return covers(me.gear[at], it) || !eq ? { kind: "same" } : { kind: "update", slot: at };
    if (eq) {
      const slot = here || (slots.length === 1 ? slots[0] : slots.find((s) => !me.gear[s]));
      return slot ? { kind: "equip", slot } : { kind: "ask" };
    }
    for (const l of [me.bag, me.inbox]) { const i = l.findIndex((x) => alike(x, it)); if (i >= 0) return covers(l[i], it) ? { kind: "same" } : { kind: "refresh", list: l, i }; }
    return { kind: "ask" };
  }
  // Número da imagem do item: a dele, a do único com esse nome, ou a comum do tipo
  const BY_SLOT = { helm: "Helm", chest: "ChestArmor", gloves: "Gloves", pants: "Legs", boots: "Boots", amulet: "Amulet", ring1: "Ring", ring2: "Ring", seal: "HoradricSeal" };
  function imageOf(g, slot, cat) {
    if (!g) return 0; if (g.img) return g.img;
    const names = [g.name, g.en].map(keyOf).filter(Boolean), u = cat.uniques.find((x) => names.includes(keyOf(x.p)) || names.includes(keyOf(x.e)));
    if (u) return u.g || 0;
    const icon = (t) => cat.icons.find((x) => x.t === t)?.g || 0;
    if (/^charm/.test(slot || g.cat || "")) return icon("Charm");
    if (BY_SLOT[slot || g.cat]) return icon(BY_SLOT[slot || g.cat]);
    // O nome mais comprido ganha: "Machado de Duas Mãos" antes de "Machado"
    const text = " " + keyOf(`${g.type || ""} ${g.orig || ""}`) + " ";
    const hit = cat.icons.filter((x) => x.t !== "Charm").flatMap((x) => [x.p, x.e].map((n) => [keyOf(n), x.g])).filter(([n]) => n && text.includes(" " + n + " ")).sort((a, b) => b[0].length - a[0].length)[0];
    return hit ? hit[1] : icon({ ring: "Ring", shield: "Shield", focus: "Focus", totem: "OffHandTotem" }[g.cat]);
  }
  const snap = (c) => JSON.parse(JSON.stringify({ gear: c.gear, paragon: c.paragon || {}, skills: c.skills || [], ranks: c.ranks || {}, bonus: c.bonus || {}, mods: c.mods || {}, level: c.level || 0, mech: c.mech || [] }));
  // Junta o que a tela mostrou com o que já se sabia: o que estava coberto fica como estava
  const mergeBoard = (old, { on, off }) => { const s = new Set(old || []); off.forEach((i) => s.delete(i)); on.forEach((i) => s.add(i)); return [...s].sort((a, b) => a - b); };
  // Habilidade cujo nome está na linha, com tolerância a letras mal lidas
  function skillName(line, skills) {
    const a = keyOf(line), g = grams(a); let best = null; if (a.length < 3) return null;
    for (const s of skills) for (const n of [s.p, s.e]) { const b = keyOf(n), v = a === b ? 1 : dice(g, grams(b)); if (v > 0.8 && (!best || v > best.v)) best = { s, v }; }
    return best;
  }
  // Graus que vêm dos itens: "(Contribuição de itens: 2)". null: a linha existe, mas o número não foi lido
  function itemRanks(lines) {
    for (const l of lines) {
      const k = letters(l).replace(/ [a-z]{1,2}$/, "");
      if (k.length < 12 || k.length > 30 || Math.max(dice(grams(k), grams("contribuicao de itens")), dice(grams(k), grams("item contribution"))) < 0.6) continue;
      const n = /[:;.,\s]\s*(\d{1,2}|[li|])\W*$/i.exec(l) || /(\d{1,2})\W*$/.exec(l); return !n ? null : /\d/.test(n[1]) ? +n[1] : 1;
    }
    return 0;
  }
  // Nome e grau na descrição de uma habilidade ("Grau 5/15" ou "Rank 5/15"). skills: [{p,e,m}]
  // O jogo soma os graus dos itens no número da faixa. r: só os pontos da pessoa; items: os que vêm de itens.
  // lines.blue: o número está azul, que é como o jogo mostra quando há graus de itens
  function parseSkill(lines, skills) {
    const at = lines.findIndex((l) => /\b(grau|rank)\b\W{0,3}[\dlios]{1,2} ?\/ ?[\dlios]{2}\b/.test(fold(l))); if (at < 1) return null;
    const num = (x) => +x.replace(/[li]/g, "1").replace(/o/g, "0").replace(/s/g, "5"), m = /\b(?:grau|rank)\b\W{0,3}([\dlios]{1,2}) ?\/ ?([\dlios]{2})\b/.exec(fold(lines[at])), r = num(m[1]), max = num(m[2]);
    const best = lines.slice(Math.max(0, at - 5), at).map((l) => skillName(l, skills)).filter(Boolean).sort((a, b) => b.v - a.v)[0];
    if (!best || max !== best.s.m || r > 40) return null;
    const items = itemRanks(lines.slice(at + 1));
    return items === null || items > r || (lines.blue && !items) ? null : { s: best.s, r: r - items, items };
  }
  // Aprimoramento na descrição do jogo: nome no alto e texto logo abaixo. mods: nós "m" da árvore da classe.
  // got: "Devolução" no rodapé, que o jogo só mostra no que já foi comprado.
  function parseMod(lines, mods) {
    let best = null, next = 0;
    lines.slice(0, 12).forEach((l, i) => {
      const a = keyOf(l), g = grams(a); if (a.length < 3) return;
      for (const n of mods) {
        if (![n.p, n.e].some((x) => { const b = keyOf(x); return a === b || dice(g, grams(b)) > 0.8; })) continue;
        // Compara com um pedaço do mesmo tamanho: depois da descrição vêm avisos e o rodapé
        const want = grams(keyOf(n.d)), size = n.d.length; let body = "", v = 0;
        for (const t of lines.slice(i + 1, i + 14)) { body += " " + t; v = Math.max(v, dice(grams(keyOf(body)), want)); if (body.length > size * 1.6 + 60) break; }
        if (!best || v > best.v) { if (best && best.n !== n) next = Math.max(next, best.v); best = { n, v, i }; } else if (best.n !== n) next = Math.max(next, v);
      }
    });
    if (!best || best.v < 0.7 || best.v - next < 0.08) return null;
    return { n: best.n, got: lines.slice(best.i + 1).some((l) => l.length < 30 && keyOf(l).split(" ").some((w) => w.length > 5 && dice(grams(w), grams("devolucao")) > 0.7 || w === "refund")) };
  }
  // Diferenças entre dois momentos do personagem, em frases
  function diff(a, b, { slot, board, skill, mod = (s, m) => m, mech = (k) => k }) {
    const out = [], call = (x) => (x.orig && x.name.startsWith("Aspecto: ") ? x.orig : x.name), all = (g) => Object.values(g).map((x) => itemSig(x) + sockSig(x)).sort().join("\n"), plugged = (x) => x.sockets.filter((s) => s !== EMPTY).join(" e ") || "nada";
    if (all(a.gear) !== all(b.gear) || Object.values(b.gear).some((x) => !Object.values(a.gear).some((y) => y.name === x.name))) for (const s of new Set([...Object.keys(a.gear), ...Object.keys(b.gear)])) {
      const o = a.gear[s], n = b.gear[s];
      // Engaste lido pela primeira vez não é troca: antes só não se sabia
      if (o?.socks && n?.socks && plugged(o) !== plugged(n) && alike(o, n)) out.push({ gear: true, t: `${slot(s)}, ${call(n)}: engastes agora com ${plugged(n)}, antes com ${plugged(o)}` });
      if (o && n && itemSig(o) === itemSig(n) && o.name === n.name) continue;
      if (!o) out.push({ gear: true, t: `${slot(s)}: equipou ${call(n)}` });
      else if (!n) out.push({ gear: true, t: `${slot(s)}: tirou ${call(o)}` });
      else if (!alike(o, n)) out.push({ gear: true, t: `${slot(s)}: trocou ${call(o)} por ${call(n)}` });
      else {
        const had = o.affixes.map((x) => x.t), has = n.affixes.map((x) => x.t), gone = had.filter((x) => !has.includes(x)), got = has.filter((x) => !had.includes(x));
        const what = [gone.length && got.length ? `${gone.join("; ")} virou ${got.join("; ")}` : got.length ? `ganhou ${got.join("; ")}` : gone.length ? `perdeu ${gone.join("; ")}` : "", o.name !== n.name && `agora tem ${n.name}`, o.power !== n.power && n.power && `poder ${o.power} para ${n.power}`].filter(Boolean).join(", ");
        if (what) out.push({ gear: true, t: `${slot(s)}, ${call(n)}: ${what}` });
      }
    }
    for (const k of new Set([...Object.keys(a.paragon), ...Object.keys(b.paragon)])) {
      const x = (a.paragon[k] || []).length, y = (b.paragon[k] || []).length;
      if (x !== y) out.push({ k: "p:" + k, from: x, to: y, t: `Excelência, ${board(k)}: ${x} para ${y} pontos` });
    }
    for (const k of new Set([...Object.keys(a.ranks || {}), ...Object.keys(b.ranks || {})])) {
      const x = a.ranks?.[k] || 0, y = b.ranks?.[k] || 0;
      // Leitura antiga que somava os graus dos itens: é acerto, não ponto devolvido
      if (x !== y) out.push(a.bonus?.[k] === undefined && b.bonus?.[k] && x === y + b.bonus[k] ? { k: "b:" + k, from: x, to: y, t: `Habilidade ${skill(k)}: corrigida para ${y} pontos seus, porque ${b.bonus[k]} vinham de itens` } : { k: "r:" + k, from: x, to: y, t: `Habilidade ${skill(k)}: ${x} para ${y} pontos` });
    }
    for (const k of new Set([...Object.keys(a.mods || {}), ...Object.keys(b.mods || {})])) for (const m of new Set([...Object.keys(a.mods?.[k] || {}), ...Object.keys(b.mods?.[k] || {})])) {
      const x = a.mods?.[k]?.[m] || 0, y = b.mods?.[k]?.[m] || 0;
      if (x !== y) out.push({ k: `m:${k}:${m}`, from: x, to: y, t: `${skill(k)}: ${y ? "pegou" : "devolveu"} ${mod(k, m)}` });
    }
    if ((a.level || 0) !== (b.level || 0) && b.level) out.push({ k: "nv", from: a.level || 0, to: b.level, t: a.level ? `Nível: ${a.level} para ${b.level}` : `Nível ${b.level}` });
    for (const x of b.mech || []) if (!(a.mech || []).includes(x)) out.push({ k: "c:" + x, from: 0, to: 1, t: `${mech(x)}, passou a usar` });
    for (const x of a.mech || []) if (!(b.mech || []).includes(x)) out.push({ k: "c:" + x, from: 1, to: 0, t: `${mech(x)}, deixou de usar` });
    for (const x of b.skills) if (!a.skills.includes(x)) out.push({ k: "s:" + x, t: `Habilidade pronta: ${skill(x)}` });
    for (const x of a.skills) if (!b.skills.includes(x)) out.push({ k: "s:" + x, t: `Habilidade desmarcada: ${skill(x)}` });
    return out;
  }
  // Duas leituras da mesma imagem concordam? O nome pode vir cortado; tipo, números e poder não podem divergir.
  const agree = (a, b) => !!a && !!b && (a.cat === b.cat || (kin(a, b) && !!(a.unsure || b.unsure))) && itemSig(a) === itemSig(b) && !(a.iconed && b.iconed && a.affixes.some((x, i) => x.k !== b.affixes[i].k)) && !(a.en && b.en && a.en !== b.en);
  const near = (a, b) => Math.abs(a.length - b.length) < 5 && dice(grams(a), grams(b)) > 0.8;
  const affixOf = (ix, text) => findAffix(ix, text, 0.8)?.x || null;
  const api = { bareEn: bare, affixOf, nextStage, powerNums, powerGap, powerNews, powerSay, noBetter, rollAt, finer, refine, rolls, sureRolls, versus, rollList, helps, trust, blurred, tidyWords, tidyKind, EMPTY, canSocket, sideOf, gemOf, sockSig, plugNews, plug, wornBand, advise, goals, goalDone, MARKS, HOT, learn, carry, same, twin, settle, recast, near, fromStage, parts, wantText, imageOf, readable, mergeBoard, parseSkill, parseMod, skillName, agree, alike, covers, seen, snap, diff, itemSig, wish, fold, keyOf, prepare, parseItem, speechText, collector, compare, complete, align, suggestions, fit, plan, isUnique, gold, goldText, sellAd, buyAd, useful, slotsOf, findBoard };
  if (typeof module !== "undefined") module.exports = api; else root.CHAR = api;
})(typeof window !== "undefined" ? window : globalThis);
