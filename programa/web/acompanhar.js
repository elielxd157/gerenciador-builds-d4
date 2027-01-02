"use strict";
// Acompanhar o jogo pela imagem da tela e guardar o histórico de mudanças.
const snaps = new Map();
const dayOf = (t) => new Date(t).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
const hourOf = (t) => new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const when = (t) => `${dayOf(t)} ${hourOf(t)}`;
const baseline = (l) => l.forEach((c) => snaps.set(c.id, CHAR.snap(c)));

// Chamada a cada gravação: compara com a anterior e anota só o que mudou.
function track(c) {
  const old = snaps.get(c.id), now = CHAR.snap(c); snaps.set(c.id, now);
  if (!old) return;
  const b = builds.find((x) => x.id === c.build), v = b && (b.variants.find((x) => x.id === c.variant) || b.variants[b.active] || b.variants[0]);
  const board = (k) => { for (const x of builds) for (const y of x.variants) for (const st of y.paragon) for (const z of st.boards) if ((z.id || z.n) === k) return z.n; return cat.boards.find((x) => x.i.includes(k))?.p || "tabuleiro"; };
  const skill = (k) => { for (const x of builds) for (const y of x.variants) for (const z of y.skills) if ((z.en || z.n) === k) return z.n; return cat.skills.find((x) => x.e === k)?.p || k; };
  const mod = (s, m) => cat.trees[c.cls]?.n.find((n) => n.k === "m" && n.e === m && cat.skills[n.s].e === s)?.p || m;
  const list = CHAR.diff(old, now, { slot: (s) => SLOTS[s] || s, board, skill, mod, mech: (k) => { const m = cat.mechs?.[c.cls], r = m && MECH.find(m, k); return r ? `${m.g[r.g].p}: ${r.o.p}` : k; } });
  if (!list.length) return;
  const log = (c.log ||= []), at = Date.now(), pct = (g) => CHAR.fit(Object.values(g), v.gear).pct;
  const gear = list.filter((e) => e.gear);
  if (gear.length && v && Object.keys(v.gear).length) { const p = [pct(old.gear), pct(now.gear)]; if (p[0] !== p[1]) gear.at(-1).pct = p; }
  for (const { k, from, to, t, pct: p } of list) {
    // Vários cliques seguidos no mesmo tabuleiro ou habilidade viram uma linha só
    const last = log.at(-1);
    if (k && last?.k === k && at - last.at < 6e5) {
      if (from === undefined || last.from === to) log.pop();
      else Object.assign(last, { at, to, t: t.replace(/: \d+ para/, `: ${last.from} para`) });
    } else log.push({ at, t, ...(k && { k }), ...(from !== undefined && { from, to }), ...(p && { pct: p }) });
  }
  if (log.length > 400) log.splice(0, log.length - 400);
}

const hintOf = (hd) => {
  const [x, y, w, h] = (hd.get("x-painel") || "").split(",").map(Number), [right, my] = (hd.get("x-mouse") || "").split(",").map(Number);
  return w > 0 && h > 0 ? { panel: { x, y, w, h }, tree: !!hd.get("x-arvore"), mouse: Number.isFinite(my) ? { right, y: my } : null } : undefined;
};
let watching = null;
const STATES = {
  esperando: "Acompanhando. Pare o mouse em um item ou habilidade até eu ler, 1 a 2 segundos, ou abra a árvore, a excelência ou o mapa.",
  fora: "Acompanhando. Esperando o Diablo IV ficar na frente.",
  preto: "Não consigo ver o jogo: a imagem vem preta. No Diablo IV, em Opções, Vídeo, troque para janela em tela cheia sem borda.",
};
function stopWatching() { if (watching) { watching.ctl.abort(); watching = null; iaKey(); PRINT.ready(false); } }
async function startWatching() {
  const st = watching = { state: "", ctl: new AbortController() };
  PRINT.ready(true); say("Acompanhando."); draw(); iaKey(); if (iaPrefs.wake) quietly(iaWake()); treeMine = treeAsked = treeLast = null;
  const LOOK = { mapa: lookMap, tabuleiro: lookBoards, nivel: lookLevel, encanto: lookEnchants, arvore: lookSkills, bolsa: lookBag };
  st.wait = []; // imagens na fila, da mais antiga para a mais nova
  while (watching === st) {
    try {
      const r = await call("/api/screen?state=" + st.state, { signal: st.ctl.signal });
      if (/json/.test(r.headers.get("content-type"))) {
        const { state } = await r.json();
        if (state !== st.state) { st.state = state; say(STATES[state], state === "preto"); if (state === "esperando") keysHint(); }
      } else {
        const blob = await r.blob(), kind = r.headers.get("x-tela");
        st.state ||= "esperando";
        // Continua de olho na tela enquanto lê: o que aparecer nesse meio tempo entra na fila
        const job = { kind }; st.wait.push(job);
        job.done = queue = queue.then(() => {
          st.wait.shift(); if (watching !== st) return;
          // Nenhuma imagem é pulada: a de antes pode mostrar outra parte da árvore, e algumas leituras só valem repetidas
          return LOOK[kind] ? LOOK[kind](blob) : look(blob, hintOf(r.headers));
        }).catch((e) => console.error(e));
        while (watching === st && st.wait.length > 3) await st.wait[0].done;
      }
    } catch (e) { if (watching !== st) return; stopWatching(); say(e.message, true); if (charOn || eventsOn || tool === "now") draw(); }
  }
}
// Tabuleiros de excelência visíveis na imagem. O que está coberto ou fora da tela não muda.
const TREE = ["Sorc", "Druid", "Barb", "Rogue", "Necro", "Spirit", "Paladin", "Warlock"];
async function lookBoards(blob, pasted) {
  const who = me; if (!who) return;
  const list = cat.boards.flatMap((b) => b.i.map((id, i) => ({ key: id, lay: b.l[i], b }))).filter((x) => x.key.split("_")[1] === TREE[who.cls]);
  const all = BOARDS.read(await PRINT.pixels(blob), list), found = all.filter((f) => f.sure);
  const pre = pasted ? "" : "Acompanhando. ";
  if (!all.length) return pasted ? say("Não achei um tabuleiro. O print precisa ser da tela inteira do jogo, com a excelência aberta.", true) : look(blob); // pode ser outra tela com pontos alinhados, como a de habilidades
  if (!found.length) return say(pre + "Vi a excelência, mas não li com certeza. Feche a descrição aberta ou mova o tabuleiro para o meio.");
  const st = target(who).v?.paragon.at(-1), out = [];
  for (const f of found) {
    const { b } = list.find((x) => x.key === f.key), bd = st?.boards.find((x) => x.id === f.key || [b.p, b.e].includes(x.n) || x.en === b.e), k = bd ? bd.id || bd.n : f.key;
    const old = who.paragon[k] || [], now = CHAR.mergeBoard(old, f);
    if (now.join() !== [...old].sort((a, b) => a - b).join()) { who.paragon[k] = now; out.push(`${b.p}, ${now.length} pontos${f.whole ? "" : " no que aparece na tela"}`); }
  }
  if (!out.length) return say(pre + "Excelência: sem mudança.");
  keep(who); say(`${pre}Excelência: ${out.join("; ")}.`);
}
// Com o botão do mouse apertado, redesenhar faria o clique se perder: espera soltar
let holding = false, owed = false;
addEventListener("pointerdown", () => { holding = true; }, true);
for (const e of ["pointerup", "pointercancel", "blur"]) addEventListener(e, () => setTimeout(() => { holding = false; if (owed) { owed = false; redraw(); } }), true);
const redraw = () => { if ((charOn || tool === "now") && !$("#dlg").open && !typing()) holding ? (owed = true) : draw(); };
const keep = (who) => { save(who); if (who === me) redraw(); };
// Habilidade sob o mouse: guarda o grau e marca como pronta quando chega ao que a build pede
async function lookSkill(who, p) {
  const list = cat.skills.filter((s) => s.c === who.cls), first = await p.read(); let x = CHAR.parseSkill(first, list), same = false;
  if (!x && first.blue === undefined) return ""; // não é a faixa do grau
  // Só vale se outra leitura, em outro tamanho, der a mesma habilidade, o mesmo grau e os mesmos graus de itens
  for (const k of [0.82, 1.2]) { const y = CHAR.parseSkill(await p.read(k), list); if (!y) continue; if (!x) { x = y; continue; } same = y.s === x.s && y.r === x.r && y.items === x.items; break; }
  if (!same) return first.blue ? `${CHAR.skillName(p.name, list)?.s.p || p.name}: vi que parte dos graus vem de itens, mas não li quantos. Não anotei. Tire o mouse e pare de novo.` : "";
  p.got = x;
  const { s, r, items } = x, old = who.ranks?.[s.e] || 0, w = target(who).v?.skills.find((k) => k.en === s.e || [s.p, s.e].includes(k.n)), id = w && (w.en || w.n);
  const has = who.skills?.includes(id), ready = w && r >= Math.max(1, w.r) && !has, drop = w && !r && has;
  const was = who.bonus?.[s.e], plain = old === r && !ready && !drop && (was || 0) === items;
  if (plain && was === items) return `${s.p}: sem mudança.`;
  setRank(who, s, r, items); keep(who); if (plain) return `${s.p}: sem mudança.`;
  return `${s.p}: ${rankText(who, s.e)}${w?.r > r ? `, a build pede ${w.r}` : ""}.`;
}
// Aprimoramentos: 1 comprado, 0 visto sem comprar. Quem nunca foi visto não entra.
const modsOf = (who) => cat.trees[who.cls].n.filter((n) => n.k === "m");
const isModOf = (who) => { const names = new Set(modsOf(who).flatMap((n) => [CHAR.keyOf(n.p), CHAR.keyOf(n.e)])), list = [...names]; return (t) => { const k = CHAR.keyOf(t); return k.length > 2 && (names.has(k) || (k.length > 6 && list.some((n) => CHAR.near(k, n)))); }; };
const modOf = (who, n) => who.mods?.[cat.skills[n.s].e]?.[n.e];
function setMod(who, n, v) {
  const s = cat.skills[n.s].e; if (modOf(who, n) === v) return false;
  // Só vale anotar que não tem se antes constava como comprado ou marcado à mão
  if (!v && modOf(who, n) === undefined && !Object.values(who.path || {}).some((p) => p.n)) return false;
  ((who.mods ||= {})[s] ||= {})[n.e] = v; advance(who); return true;
}
async function lookMod(who, p) {
  const list = modsOf(who), [a, b] = (await Promise.all([p.read(), p.read(0.82)])).map((l) => CHAR.parseMod(l, list)), x = a || b; if (!x || (a && b && a.n !== b.n)) return "";
  const s = cat.skills[x.n.s], got = a?.got || b?.got, name = `${s.p}, ${x.n.p.toLowerCase()}`;
  // Sem "Devolução" nas duas leituras de uma tela inteira: não está comprado
  if (!got && !(a && b && p.whole)) return `${name}: não vi se está comprado. O print precisa mostrar a descrição até o fim.`;
  p.got = { n: x.n, on: !!got };
  // Tirar um ponto só com a árvore confirmando: o leitor de texto pode pular uma palavra
  if (!got) return modOf(who, x.n) === 1 ? "" : `${name}: ainda não comprado.`;
  if (!setMod(who, x.n, 1)) return `${name}: sem mudança.`;
  keep(who); return `${name}: comprado.`;
}
// A árvore toda de uma vez, sem depender do mouse: a linha vermelha mostra o que está comprado.
// Lida em dois tamanhos; só conta o que os dois mostram. null se não deu para encaixar a árvore na imagem
async function wholeTree(who, blob) {
  const rd = async (max) => SKILLTREE.read(await PRINT.pixels(blob, max, 0.65), cat.trees[who.cls]);
  const a = await rd(1080), b = a && (await rd(930)); if (!b) return null;
  const both = (x, y) => x.filter((v) => y.includes(v)); return { on: both(a.on, b.on), off: both(a.off, b.off), mods: { on: both(a.mods.on, b.mods.on), off: both(a.mods.off, b.mods.off) } };
}
// Depois de ler a descrição, olha a árvore em volta e tira os pontos que foram devolvidos no jogo
async function lookTree(who, blob, p) {
  const list = cat.skills.filter((s) => s.c === who.cls), here = p.mod ? p.got?.n : p.got?.s || CHAR.skillName(p.name, list)?.s; if (!here) return "";
  if (p.got) treeMine = who.id; // a descrição é desta classe: a árvore na tela é a deste personagem
  const c = p.cover, at = p.mod ? here : cat.skills.indexOf(here); let r = await wholeTree(who, blob);
  // Sem a árvore inteira, ou com o contorno do mouse em cima do ponto devolvido, procura a partir da habilidade apontada
  if (!r || (p.mod && p.got && !p.got.on && modOf(who, here) === 1 && !r.mods.off.includes(here))) { const img = await PRINT.pixels(blob, 1080), k = img.k; r = SKILLTREE.read(img, cat.trees[who.cls], at, { x0: c.x0 * k, x1: c.x1 * k, y0: c.y0 * k, y1: c.y1 * k }); }
  // O que a descrição diz tem que bater com o que a árvore mostra
  if (p.mod && !p.got.on && modOf(who, here) === 1 && !r?.mods.off.includes(here)) return `Não tenho certeza se ${cat.skills[here.s].p}, ${here.p.toLowerCase()} foi devolvido. Se foi, use Desfazer na Progressão.`;
  if (!r || (p.mod && r.mods[p.got.on ? "off" : "on"].includes(here)) || (p.got?.r > 0 && !r.on.includes(at)) || (p.got?.r === 0 && r.on.includes(at))) return "";
  return treeNews(who, r);
}
// Anota o que a árvore mostra e diz o que mudou
function treeNews(who, r) {
  const had = (s) => who.ranks?.[s.e] || target(who).v?.skills.some((k) => (k.en === s.e || [s.p, s.e].includes(k.n)) && who.skills?.includes(k.en || k.n));
  const gone = r.off.map((i) => cat.skills[i]).filter(had), name = (n) => `${cat.skills[n.s].p}, ${n.p.toLowerCase()}`;
  gone.forEach((s) => setRank(who, s, 0));
  // Comprada, com o grau ainda não lido: tem pelo menos 1 ponto
  const fresh = r.on.map((i) => cat.skills[i]).filter((s) => !who.ranks?.[s.e]); fresh.forEach((s) => setRank(who, s, 1));
  // Marcada à mão na Progressão, mas a árvore mostra sem ponto: vale o que está no jogo
  const never = Object.values(who.path || {}).some((p) => p.n) ? r.off.map((i) => cat.skills[i]).filter((s) => who.ranks?.[s.e] === undefined) : []; never.forEach((s) => setRank(who, s, 0));
  let moved = false; const plus = r.mods.on.filter((n) => setMod(who, n, 1)), less = r.mods.off.filter((n) => { const had1 = modOf(who, n) === 1, did = setMod(who, n, 0); moved ||= did; return did && had1; });
  if (gone.length || fresh.length || plus.length || never.length || moved) keep(who);
  return [fresh.length && `Na árvore, vi ${fresh.map((s) => s.p).join(", ")} com ponto. Pare o mouse em cima para eu ler o grau.`, plus.length && `Na árvore, vi comprado: ${plus.map(name).join("; ")}.`, (gone.length || less.length) && `Sem ponto no jogo, tirei: ${[...gone.map((s) => s.p), ...less.map(name)].join("; ")}.`].filter(Boolean).join(" ");
}
// As árvores das classes são parecidas. Antes de anotar pela imagem, é preciso saber que esta é a do personagem:
// uma descrição lida na mesma sessão, ou várias coisas compradas que já constavam aqui
let treeMine = null, treeAsked = null, treeLast = null;
function knownTree(who, r) {
  if (treeMine === who.id) return true;
  const old = (s) => who.ranks?.[cat.skills[s].e], yes = r.on.filter((s) => old(s) > 0).length + r.mods.on.filter((n) => modOf(who, n) === 1).length, no = r.off.filter((s) => old(s) > 0).length + r.mods.off.filter((n) => modOf(who, n) === 1).length;
  if (yes >= 3 && yes > 2 * no) treeMine = who.id; return treeMine === who.id;
}
// A tela da árvore, ao vivo
async function lookSkills(blob) {
  const who = me; if (!who || (levelLow && levelLow.id === who.id)) return; // nível menor que o anotado: pode ser outro personagem
  const r = await wholeTree(who, blob); if (!r) return; PRINT.trust();
  if (!knownTree(who, r)) { if (treeAsked !== who.id && r.on.length) { treeAsked = who.id; say(`Acompanhando. Vi a árvore de habilidades. Pare o mouse em uma habilidade ou aprimoramento, uma vez só, para eu confirmar que é de ${who.name}.`); } return; }
  // Comprado vale na hora. Para tirar um ponto, duas imagens seguidas: uma animação pode apagar a linha por um instante
  const was = treeLast?.id === who.id ? treeLast : { off: [], mods: [] }; treeLast = { id: who.id, off: r.off, mods: r.mods.off };
  const t = treeNews(who, { on: r.on, off: r.off.filter((s) => was.off.includes(s)), mods: { on: r.mods.on, off: r.mods.off.filter((n) => was.mods.includes(n)) } }); if (t) say("Acompanhando. " + t);
}
// Habilidade em um print colado; vazio quando não há uma
async function skillPrint(who, blob) {
  const list = cat.skills.filter((s) => s.c === who.cls);
  const found = await PRINT.find(blob, (t) => CHAR.skillName(t, list), isModOf(who));
  // Print da árvore sem descrição aberta: a pessoa escolheu mandar para este personagem
  if (!found.some((p) => p.skill || p.mod || p.x0 !== undefined)) { const r = await wholeTree(who, blob); return r ? treeNews(who, r) || "Árvore de habilidades: sem mudança." : ""; }
  for (const p of found) {
    if (!p.skill && !p.mod) continue;
    const t = [await (p.mod ? lookMod : lookSkill)(who, p), await lookTree(who, blob, p)].filter(Boolean).join(" "); if (t) return t;
  }
  return "";
}
// Colar ou Talismã: o que a pessoa escolheu, ou o que já se sabia, vale mais que uma leitura em dúvida
const keptKind = (old, it) => (CHAR.twin(old) && CHAR.twin(it) && (old.byHand || (it.unsure && !old.unsure)) ? { cat: old.cat, byHand: old.byHand, unsure: undefined } : {});
// Só vale o que duas leituras, em tamanhos diferentes, derem igual. Se as duas primeiras não baterem, a terceira desempata
async function sureItem(p, it) {
  const got = [], ix = index();
  for (const k of [1, 0.82, 0.91]) {
    const x = k === 1 ? it : CHAR.settle(CHAR.parseItem(await p.read(k), ix), p.tab); if (!CHAR.readable(x) || !CHAR.trust(x, ix)) continue;
    const y = got.find((g) => CHAR.agree(g, x));
    if (y) {
      const best = CHAR.trust(x, ix) > CHAR.trust(y, ix) ? x : y;
      CHAR.sureRolls(best, best === x ? y : x);
      // Os engastes também: se as duas não derem o mesmo, fica o que já se sabia
      if (CHAR.sockSig(x) !== CHAR.sockSig(y)) { best.sockets = []; delete best.socks; }
      return { it: best, sure: true };
    }
    got.push(x);
  }
  return { it: got.sort((a, b) => CHAR.trust(b, ix) - CHAR.trust(a, ix))[0] || it, sure: false };
}
// Quando a peça foi vista no jogo pela última vez; ajuda a achar o que já foi vendido
function sawAgain(who, it, look) {
  const t = Date.now(); if (!it) return; const back = !!it.gone; delete it.gone;
  if (back || (look && it.look !== look) || t - (it.vi || 0) > 6e4) { it.vi = t; if (look && it.look !== look) { it.look = look; delete it.met; } persist(who); }
}
// Inventário aberto no jogo, sem nada na frente: marca os itens da lista que não estão mais lá. Só marca; quem tira é a pessoa
let bagSeen = null;
const isCharm = (it) => /^(charm|seal)$/.test(it.cat);
async function lookBag(blob, pasted) {
  const who = me, x = who && (await PRINT.bagOf(blob)); if (!x?.cells) return false;
  // No acompanhamento, só vale depois de duas imagens iguais: uma janela por cima ou uma animação não conta
  const key = who.id + x.tab + x.cells.map((c) => (c ? 1 : 0)).join(""), again = bagSeen === key; bagSeen = key; if (!pasted && !again) return true;
  const charms = x.tab === "charm", list = who.bag.filter((it) => isCharm(it) === charms), r = BAG.gone(list, x.cells, lastSaw), was = JSON.stringify([list.map((it) => it.gone || 0), who.game?.[x.tab]?.n]);
  for (const it of r.here) if (!it.met) { it.met = true; persist(who); }
  for (const it of list) { if (r.sure.includes(it)) it.gone = 1; else if (r.rest.includes(it)) it.gone = 2; else delete it.gone; }
  who.game = { ...who.game, [x.tab]: { n: r.n, at: Date.now() } };
  const out = r.sure.length + r.rest.length, at = `${charms ? "Talismã" : "Inventário"}: ${r.n === 1 ? "1 espaço ocupado" : r.n + " espaços ocupados"} no jogo`;
  if (JSON.stringify([list.map((it) => it.gone || 0), r.n]) !== was) keep(who);
  if (pasted || out) say(`${pasted ? "" : "Acompanhando. "}${at}. ${!out ? "Nenhum item da sua lista parece ter saído." : `${out === 1 ? "1 item da sua lista já saiu" : out + " itens da sua lista já saíram"} de lá. Veja na aba Inventário.`}`);
  return true;
}
// A peça já anotada que esta leitura torta mostra, se houver
function blurOf(who, it, sure) {
  const loose = [...who.bag, ...who.inbox], old = [...Object.values(who.gear), ...loose].find((x) => CHAR.blurred(x, it, index(), sure));
  if (loose.includes(old)) sawAgain(who, old, it.look);
  return old;
}
const rolled = new WeakSet();
const blurText = (old) => `${called(old)}: não li direito desta vez e não mudei nada. Se ela mudou, tire o mouse e pare de novo.`;
// Guarda um item visto na tela ou em um print; devolve o que fez. p.bad: a leitura saiu torta e nada foi guardado
async function placeItem(who, p, it, news = "", sure = false) {
  let r = CHAR.seen(who, it, p.eq, p.at);
  // Fora do corpo e do inventário: com o baú sendo lido, é de lá. Uma peça que já está na lista do baú continua nela
  const away = !p.eq && p.at !== "bag" && p.far !== false, chested = away && stash.find((x) => CHAR.covers(x, it)); if (chested && !(chestOn() && CHAR.rolls(chested, it))) { chested.vi = Date.now(); chest.last = Date.now(); return news || `${called(it)}: está no seu baú.`; }
  if (away && chestOn()) { const s = sure ? { it, sure } : await sureItem(p, it); p.sure = s.sure; p.it = s.it; if (s.sure) return stashSaw(who, s.it); if (CHAR.trust(s.it, index()) < 2) { p.bad = true; return news; } it = s.it; r = { kind: "ask" }; sure = true; }
  const all = [...Object.values(who.gear), ...who.bag, ...who.inbox];
  if (r.kind === "same") {
    const old = all.find((x) => CHAR.covers(x, it)); if (!Object.values(who.gear).includes(old)) sawAgain(who, old, p.at === "bag" && p.look);
    const first = old && it.iconed && !old.iconed, gems = old && CHAR.plugNews(old, it), range = old && !rolled.has(old) && CHAR.rolls(old, it) > 0, force = old && CHAR.powerNews(old, it), fine = old && CHAR.finer(old, it);
    if (first || gems || range || force || fine) {
      if (range) rolled.add(old); // uma vez por peça: se as duas leituras não baterem, não insiste
      const two = CHAR.parseItem(await p.read(0.82), index());
      if (CHAR.agree(it, two)) {
        const swap = gems && !!old.socks, plugged = gems && CHAR.sockSig(two) === CHAR.sockSig(it) && CHAR.plug(old, it, index());
        if ([first && CHAR.learn(old, it), plugged, (range || fine) && CHAR.rolls(old, CHAR.sureRolls(it, two), true), fine && CHAR.refine(old, it)].some(Boolean)) { if (!swap) snaps.set(who.id, CHAR.snap(who)); keep(who); } // é acerto da leitura, não mudança no item
        // O mesmo aspecto impresso de novo, com outro número
        if (force && CHAR.agree(old, it) && !CHAR.powerNews(it, two)) { const was = CHAR.powerSay(old); old.pw = structuredClone(it.pw); keep(who); return `${called(old)}: o número do ${CHAR.isUnique(old) ? "poder" : "aspecto"} mudou de ${was} para ${CHAR.powerSay(old)}.`; }
        if (plugged && (swap || it.sockets.length)) return `${called(it)}: ${swap ? "mudou nos engastes" : "li os engastes"}: ${socketText(it)}.`;
      }
    }
    return news || `${called(it)}: sem mudança.`;
  }
  if (!sure) {
    const s = await sureItem(p, it); p.sure = s.sure; p.it = s.it;
    // Leitura torta de uma peça que já está anotada não é outra peça
    const old = blurOf(who, s.it, s.sure); if (old) { p.it = old; return news || blurText(old); }
    if (s.sure && s.it !== it) return placeItem(who, p, s.it, news, true);
    if (!s.sure) {
      if (CHAR.trust(s.it, index()) < 2) { p.bad = true; return news; }
      if (r.kind === "refresh") return "";
      it = s.it; r = { kind: "ask" };
    }
  }
  if (/^(equip|bag|off)$/.test(r.kind) && STASH.take(stash, it)) saveStash(); // saiu do baú
  CHAR.carry(all.find((x) => CHAR.alike(x, it)), it);
  const printed = r.kind === "update" && (sure || p.sure) && cxPrinted(who.gear[r.slot], it) && cxTake(who, it);
  if (r.kind === "update") { who.gear[r.slot] = { ...it, ...keptKind(who.gear[r.slot], it), ...(who.gear[r.slot].bound && { bound: true }) }; news = `${SLOTS[r.slot]}: anotei a mudança em ${called(it)}.${printed ? ` Marquei ${it.name.slice(9)} no Códice, porque você imprimiu esse aspecto.` : ""}`; }
  else if (r.kind === "equip") {
    const old = who.gear[r.slot]; if (old && !who.bag.some((x) => CHAR.covers(x, old))) who.bag.push(old);
    for (const l of [who.bag, who.inbox]) { const i = l.findIndex((x) => CHAR.alike(x, it)); if (i >= 0) l.splice(i, 1); }
    who.gear[r.slot] = it; news = `${SLOTS[r.slot]}: ${called(it)} equipado.`;
  } else if (r.kind === "move") {
    const old = who.gear[r.slot]; who.gear[r.slot] = who.gear[r.from]; if (old) who.gear[r.from] = old; else delete who.gear[r.from];
    news = `${SLOTS[r.slot]}: ${called(it)} está aqui.`;
  } else if (r.kind === "off") { const off = who.gear[r.slot]; off.vi = Date.now(); delete off.gone; if (p.look) off.look = p.look; who.bag.push(off); delete who.gear[r.slot]; news = `${called(it)}: saiu do corpo, está no inventário.`; }
  else if (r.kind === "bag") {
    const old = r.i >= 0 ? who.inbox.splice(r.i, 1)[0] : null; // estava em "confira": agora já se sabe onde está
    it.at = Date.now(); if (p.look) it.look = p.look; who.bag.push(old ? { ...it, ...keptKind(old, it), ...(old.sale && { sale: old.sale, price: old.price }) } : it); news = `${called(it)}: guardado no Inventário.`;
  } else if (r.kind === "refresh") { if (p.at === "bag" && p.look) it.look = p.look; it.vi = Date.now(); r.list[r.i] = { ...it, ...keptKind(r.list[r.i], it), ...(r.list[r.i].sale && { sale: r.list[r.i].sale, price: r.list[r.i].price }) }; news = `${called(it)}: atualizado.`; }
  else if (who.inbox.some((x) => CHAR.alike(x, it))) return "";
  else { it.at = Date.now(); who.inbox.push(it); news = `${called(it)}: lido, confira onde ele está.`; }
  keep(who); return news;
}
// Pelo nome e pelo poder: esta peça já está anotada?
const mineOf = (who) => (lines) => { const t = CHAR.fold(lines.join(" ")); return [...Object.values(who.gear), ...who.bag, ...who.inbox, ...stash].some((x) => x.orig && x.power && t.includes(CHAR.fold(x.orig)) && t.includes(String(x.power))); };
// hint: onde a descrição apareceu; se não der para ler por ali, olha a imagem inteira
async function look(blob, hint) {
  const who = me; if (!who) return;
  // Nada onde a descrição apareceu: olha a imagem inteira, que demora mais, só se não houver outra esperando
  const news = (hint && (await lookAt(who, blob, hint))) || ((!hint || !(hint.tree || watching?.wait.some((x) => x.kind === "descricao"))) && (await lookAt(who, blob))) || "";
  if (news) say("Acompanhando. " + news);
}
// A descrição saiu torta: não guarda nada e diz para tentar de novo
let blurAt = 0;
function blurRead() {
  if (Date.now() - blurAt > 2e4 && noticePrefs.item) { blurAt = Date.now(); quietly(notice("item", "Não li esse item direito", "Não guardei nada. Tire o mouse dele e pare de novo.", "bad", { secs: 5 })); }
  return "Um item saiu torto na leitura e não foi guardado. Tire o mouse dele e pare de novo.";
}
async function lookAt(who, blob, hint) {
  let news = "";
  // O equipado primeiro: se saiu uma peça do corpo, ela já conta como inventário
  const list = cat.skills.filter((s) => s.c === who.cls);
  for (const p of (await PRINT.find(blob, (t) => CHAR.skillName(t, list), isModOf(who), hint, mineOf(who))).reverse()) {
    if (p.skill || p.mod) { news = [await (p.mod ? lookMod : lookSkill)(who, p), await lookTree(who, blob, p)].filter(Boolean).join(" ") || news; continue; }
    let it = CHAR.settle(CHAR.parseItem(await p.read(), index()), p.tab);
    if (!CHAR.readable(it) || !CHAR.trust(it, index())) {
      const s = await sureItem(p, it);
      if (!s.sure) { const old = CHAR.readable(it) && blurOf(who, it); if (old) news ||= blurText(old); else if (CHAR.readable(it)) news ||= blurRead(); else if (!hint) news ||= "Vi a descrição de um item, mas não consegui ler o nome, o tipo ou os afixos."; continue; }
      it = s.it;
    }
    const before = iaSaw; iaSaw = { id: who.id, it, eq: !!p.eq, at: Date.now() };
    news = (await placeItem(who, p, it, news)) || news;
    if (p.bad) { iaSaw = before; news ||= blurRead(); continue; }
    if (p.it && iaSaw?.it === it) iaSaw.it = p.it;
    quietly(tellItem(who, p, p.it || it));
  }
  return news;
}
// Nível lido do losango. Só vale se dois tamanhos da imagem derem o mesmo número e, ao vivo, duas imagens seguidas
let levelSaw = null, levelLow = null;
// from: onde o losango está, quando os encantamentos no print já dizem
async function levelOf(blob, cropped, from) {
  const img = await PRINT.pixels(blob), a = LEVEL.find(img, cropped ? img.width / 61 : 0, from); if (!a) return null;
  // Confere o número com a imagem ampliada, no mesmo lugar em que o losango já foi achado
  const c = document.createElement("canvas"), b = await createImageBitmap(blob);
  for (const k of [1.3, 1.15]) {
    c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
    const g = c.getContext("2d", { willReadFrequently: true }); g.imageSmoothingQuality = "high"; g.drawImage(b, 0, 0, c.width, c.height);
    const n = LEVEL.read(g.getImageData(0, 0, c.width, c.height), a.x * k, a.y * k, a.k * k); if (n) return n === a.n ? n : null;
  }
  return null;
}
function setLevel(who, n) {
  const r = LEVEL.judge(who, n), from = who.level || 0; levelLow = r.kind === "low" ? { id: who.id, n: r.n } : null;
  if (r.kind === "low" && ctab === "skills") draw();
  if (r.kind !== "up") return "";
  who.level = r.n; who.levelRead = n; keep(who);
  if (from) levelTell(who, r.n);
  return from ? `Nível ${r.n}.` : `Nível ${r.n} lido do jogo.`;
}
async function lookLevel(blob) {
  const who = me; if (!who) return;
  const n = await levelOf(blob, true), was = levelSaw; levelSaw = n && { id: who.id, n };
  const t = n && was?.id === who.id && was.n === n ? setLevel(who, n) : ""; if (t) say("Acompanhando. " + t);
}
// A pessoa corrigiu o número: se a leitura der esse valor errado de novo, vale o que ela escreveu
function typedLevel(who, v) {
  if (v && who.levelRead && who.levelRead !== v && who.level === (who.levelFix?.[who.levelRead] || who.levelRead)) (who.levelFix ||= {})[who.levelRead] = v;
  who.level = v; levelLow = null;
}
// Não redesenha enquanto a pessoa escreve em um campo desta tela
const typing = () => document.hasFocus() && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "");

function logView(b, v) {
  const log = [...(me.log || [])].reverse(), days = new Map();
  for (const e of log) { const d = dayOf(e.at); days.has(d) ? days.get(d).push(e) : days.set(d, [e]); }
  if (!log.length) return h("p", { className: "dim" }, "Nada anotado ainda. Cada troca de item, encanto, ponto de excelência ou habilidade aparece aqui com a hora.");
  return h("section", {}, [...days].map(([d, l]) => {
    const p = l.filter((e) => e.pct);
    return h("div", {}, h("h3", { className: "sec" }, d === dayOf(Date.now()) ? "Hoje" : d, p.length > 0 && h("span", { className: "small dim" }, ` equipamento de ${p.at(-1).pct[0]}% para ${p[0].pct[1]}%`)),
      h("table", {}, h("tbody", {}, l.map((e) => h("tr", {}, h("td", { className: "dim", style: "width:64px" }, hourOf(e.at)), h("td", {}, e.t), h("td", { style: "text-align:right;white-space:nowrap" }, e.pct && h("span", { className: e.pct[1] > e.pct[0] ? "better" : "dim" }, `${e.pct[0]}% para ${e.pct[1]}%`)))))));
  }), h("div", { className: "end sec" }, h("button", { className: "quiet small", onclick: () => confirmDialog("Limpar o histórico?", "As mudanças anotadas somem. Os itens e as builds continuam.", "Limpar histórico", () => { me.log = []; changed(); }) }, "Limpar histórico")));
}
