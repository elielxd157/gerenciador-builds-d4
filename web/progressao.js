// Progressão da árvore de habilidades, ponto a ponto, e mercenários.
const PATH = (() => {
  const rows = (p) => p.steps.flatMap((s, k) => s.pts.map((x) => ({ ...x, k })));
  // Árvore depois das primeiras `n` linhas, no formato das habilidades de uma variante
  function after(p, n) {
    const map = new Map();
    for (const x of rows(p).slice(0, n)) {
      if (!map.has(x.en || x.n)) map.set(x.en || x.n, { n: x.n, en: x.en, r: 0, mods: [], bar: false });
      const s = map.get(x.en || x.n);
      if (!x.m) s.r = x.r;
      else if (x.c > 0) s.mods.push(x.m);
      else { const i = s.mods.indexOf(x.m); if (i >= 0) s.mods.splice(i, 1); }
    }
    return [...map.values()].filter((s) => s.r || s.mods.length);
  }
  const spent = (l) => l.reduce((a, x) => a + x.c, 0);
  const key = (x) => x.en + "|" + (x.m ? x.me || x.m : "");
  const seen = (x, ranks, mods) => (x.m ? mods?.[x.en]?.[x.me] === 1 : (ranks?.[x.en] || 0) >= x.r);
  // Até onde o personagem com certeza já chegou: ele tem tudo o que o guia teria naquela linha.
  // Só vale onde o total de pontos é recorde; no meio de uma devolução a árvore fica pequena e engana.
  function reach(p, ranks, mods) {
    const l = rows(p), now = new Map(); let sum = 0, top = 0, at = 0;
    l.forEach((x, i) => {
      if (x.m && x.c < 0) now.delete(key(x)); else now.set(key(x), x);
      sum += x.c; if (sum <= top) return; top = sum;
      if ([...now.values()].every((y) => (!y.m && !y.r) || seen(y, ranks, mods))) at = i + 1;
    });
    return at;
  }
  // done: "seen" visto no jogo, "hand" marcado à mão, "past" o guia já mandou devolver, "" falta.
  // count: linhas marcadas à mão; top: o mais longe que reach já chegou. O que foi visto no jogo vale mais que a marca.
  function progress(p, count, ranks, level, mods, top = 0) {
    const l = rows(p), gone = (x) => (x.m ? mods?.[x.en]?.[x.me] === 0 : ranks?.[x.en] !== undefined && ranks[x.en] < x.r), has = (x) => seen(x, ranks, mods);
    const front = Math.min(l.length, Math.max(count, top, reach(p, ranks, mods)));
    // Devoluções que vêm logo depois de onde ele está: contam assim que o ponto some no jogo
    let end = front; while (end < l.length && l[end].c < 0) end++;
    const back = (x, i) => l.findIndex((y, j) => j > i && y.c < 0 && key(y) === key(x) && (x.m || y.r < x.r));
    const done = l.map((x, i) => {
      if (x.c < 0) return i < front || (i < end && (x.m ? gone(x) : ranks?.[x.en] !== undefined && ranks[x.en] <= x.r)) ? "past" : "";
      // Recomprar depois de devolver: ter o ponto hoje não prova que já passou por lá
      if (i >= front) return has(x) && !l.some((y, j) => j < i && y.c < 0 && key(y) === key(x)) ? "seen" : "";
      const j = back(x, i); if (has(x)) return "seen";
      if (j >= 0 && (j < front || (j < end && gone(x)))) return "past";
      return !gone(x) && i < count ? "hand" : "";
    });
    const open = (x) => !level || x.q <= level;
    let next = l.findIndex((x, i) => !done[i] && open(x)); const wait = next < 0 ? l.findIndex((_, i) => !done[i]) : -1;
    return { done, next, wait };
  }
  return { rows, after, spent, progress, reach };
})();
if (typeof module !== "undefined") module.exports = PATH; // só para os testes

// Builds salvas antes desta versão não têm a progressão nem os mercenários
const canRefresh = (b) => b?.id && /^https:\/\/maxroll\.gg\/d4\//.test(b.url || "");
function refreshBox(b, what) {
  const msg = h("p", { className: "small dim", role: "status" });
  return h("div", { className: "read" }, h("div", { className: "row" }, h("b", { className: "grow" }, what), h("button", { className: "primary", onclick: async (e) => {
    const btn = e.target; btn.disabled = true;
    try {
      const x = await D4.importMaxroll(b.url, pageText, cat, (t) => { msg.textContent = t; });
      b.paths = x.paths;
      b.variants.forEach((v, i) => { const w = x.variants.find((y) => y.name === v.name) || (x.variants.length === b.variants.length && x.variants[i]); if (w?.merc) v.merc = w.merc; if (w?.mech) v.mech = w.mech; });
      if (b !== preview) save(b); draw(); toast(b.paths.length || b.variants.some((v) => v.merc || v.mech) ? "Build atualizada" : "O guia não traz essas informações");
    } catch (err) { console.error(err); msg.textContent = err.message; msg.className = "small err"; btn.disabled = false; }
  } }, "Buscar no Maxroll")), h("p", { className: "small dim" }, "Traz a ordem dos pontos, os mercenários e as escolhas da classe. O que você já marcou na build continua."), msg);
}

// Próximo ponto do personagem no caminho que ele segue, ou null
function nextPoint(b, v, who) {
  const p = b?.paths?.length && v && pathOf(b, v, who); if (!p) return null;
  const mark = who.path?.[b.id], on = mark?.name === p.name, r = PATH.progress(p, on ? mark.n : 0, who.ranks, who.level, who.mods, on ? mark.top : 0), i = r.next >= 0 ? r.next : r.wait;
  return i < 0 ? null : { x: PATH.rows(p)[i], i, wait: r.next < 0, path: p.name };
}
// Guarda o ponto mais longe a que o personagem chegou, para saber depois se uma devolução é a do guia
function advance(who) {
  const b = builds.find((x) => x.id === who.build), v = b && (b.variants.find((x) => x.id === who.variant) || b.variants[0]); if (!b?.paths?.length || !v) return;
  const p = pathOf(b, v, who), n = PATH.reach(p, who.ranks, who.mods), m = who.path?.[b.id]; if (!n) return;
  if (m?.name === p.name) m.top = Math.max(m.top || 0, n); else if (!m) (who.path ||= {})[b.id] = { name: p.name, n: 0, top: n };
}
// O ponto mais longe veio de um grau que era de item: volta para onde os pontos da pessoa chegam
function rewind(who, en, r) {
  for (const b of builds) { const m = who.path?.[b.id], p = m?.top && b.paths?.find((x) => x.name === m.name); if (p && PATH.reach(p, who.ranks, who.mods) >= m.top) m.top = PATH.reach(p, { ...who.ranks, [en]: r }, who.mods); }
}
// Sem escolha: o caminho com o nome desta etapa ou o que tem mais etapas (normalmente o de leveling)
function pathOf(b, v, who, name) {
  const best = b.paths.reduce((a, p) => (p.steps.length > a.steps.length ? p : a)), by = (n) => n && b.paths.find((p) => p.name === n);
  return by(name) || by(who?.path?.[b.id]?.name) || b.paths.find((p) => p.name === v.name && (p.steps.length > 1 || best.steps.length < 2)) || best;
}
const pointText = (x) => x.n + ", " + (x.m ? x.m : x.c < 0 ? `devolver até o grau ${x.r}` : `grau ${x.r}`);
const seenPath = new Map(); // caminho e ponto escolhidos na tela, por build e personagem
function pathView(b, v, who) {
  const paths = b?.paths || [];
  if (!b) return h("p", { className: "dim" }, "Escolha uma build acima para ver a ordem dos pontos.");
  if (!paths.length) return h("div", { className: "stack" }, h("p", { className: "dim" }, "Esta build não tem a ordem dos pontos de habilidade."), canRefresh(b) && refreshBox(b, "Esta build tem guia no Maxroll"));
  const key = (who?.id || "") + b.id, st = seenPath.get(key) || {}; seenPath.set(key, st);
  const p = pathOf(b, v, who, st.name), l = PATH.rows(p), mark = who?.path?.[b.id], count = mark?.name === p.name ? mark.n : 0, pr = who && PATH.progress(p, count, who.ranks, who.level, who.mods, mark?.name === p.name ? mark.top : 0), aim = pr ? (pr.next >= 0 ? pr.next : pr.wait) : -1;
  const at = Math.min(l.length - 1, st.at ?? (who ? (aim < 0 ? l.length - 1 : aim) : p.steps[0].pts.length - 1)), cur1 = l[at], total = PATH.spent(l), used = PATH.spent(l.slice(0, at + 1));
  const pick = (i) => { st.at = i; st.name = p.name; draw(); };
  // A marca à mão vale até o jogo mostrar outra coisa
  const forget = (x, k) => { if (x.m) { if (who.mods?.[x.en]?.[x.me] === k) delete who.mods[x.en][x.me]; } else if (!k && who.ranks?.[x.en] === 0) delete who.ranks[x.en]; };
  const setDone = (n) => { if (n > count) l.slice(0, n).forEach((x) => forget(x, 0)); else if (n === count - 1) forget(l[n], 1); // limpar tudo não apaga o que foi visto no jogo
    const top = who.path?.[b.id]?.name === p.name && who.path[b.id].top; (who.path ||= {})[b.id] = { name: p.name, n, ...(top && n >= count && { top }) }; st.name = p.name; delete st.at; changed(); };
  const nm = (x) => (english.on && x.en ? x.en : x.n), sub = (x) => (x.m ? (english.on && x.me ? x.me : x.m) : x.c < 0 ? `Volta ao grau ${x.r}` : x.c > 1 ? `Grau ${x.r - x.c + 1} ao ${x.r}` : `Grau ${x.r}`);
  const T = cat.trees[b.cls], icon = (x) => { const own2 = (n) => n.s !== undefined && (cat.skills[n.s].e === x.en || cat.skills[n.s].p === x.n); return T?.n.find((n) => own2(n) && (x.m ? n.k === "m" && (n.p === x.m || n.e === x.me) : n.k === "s"))?.g; };
  let n = 0, i = -1;
  const list = h("div", { className: "plist", tabindex: 0, "aria-label": "Pontos em ordem" }, p.steps.map((s, k) => h("div", {}, h("div", { className: "pstep" + (k === cur1.k ? " on" : "") }, s.name),
    h("ol", {}, s.pts.map((x) => {
      i++; const me1 = i, from = n + 1; n += x.c; const g = icon(x), ok = pr?.done[me1], lock = who?.level && x.q > who.level;
      return h("li", {}, h("button", { className: "prow" + (me1 > at ? " later" : "") + (x.m ? " pm" : "") + (ok ? " ok" + (ok === "seen" ? "" : " " + ok) : ""), title: { seen: "Visto no jogo", hand: "Marcado por você", past: "O guia manda devolver este ponto, e você já passou daqui" }[ok] || null, "aria-current": me1 === at ? "step" : null, onclick: () => pick(me1) },
        h("span", { className: "pn" }, ok ? (ok === "past" ? "–" : "✓") : x.c > 1 ? `${from}–${n}` : x.c < 0 ? "−" : from), h("span", { className: "pi" }, g ? picture("d4-tools/images/webp/" + g, "") : ""),
        h("span", { className: "grow" }, h("b", {}, nm(x)), h("small", {}, (x.c < 0 ? "Devolva: " : "") + sub(x))), me1 === aim ? h("span", { className: "ptag go" }, "Próximo") : x.q > 2 && !ok && h("span", { className: "ptag" + (lock ? " no" : "") }, "Nv. " + x.q)));
    })))));
  const tree = T ? treeView({ cls: b.cls }, { id: "p" + key, skills: PATH.after(p, at + 1), extra: [] }, null, { now: cur1 }) : h("p", { className: "dim" }, "Sem o desenho da árvore desta classe.");
  const lv = who && h("input", { type: "number", min: 1, max: 99, value: who.level || "", placeholder: "Ex.: 23", "aria-label": "Seu nível", onchange: (e) => { typedLevel(who, Math.min(99, Math.max(0, Math.round(+e.target.value) || 0))); delete st.at; changed(); } });
  const step1 = p.steps.map((s, k) => l.findLastIndex((x) => x.k === k));
  const view = h("div", { className: "stack" },
    h("div", { className: "phead" },
      paths.length > 1 ? h("label", { className: "row" }, "Caminho", h("select", { onchange: (e) => { const q = paths[e.target.value]; seenPath.set(key, { name: q.name }); draw(); } }, paths.map((x, k) => h("option", { value: k, selected: x === p }, x.name + (x.steps.length > 1 ? ` (${x.steps.length} etapas)` : ""))))) : h("span", {}, "Caminho: ", h("b", {}, p.name)),
      who && h("label", { className: "row", title: "Acompanhando o jogo, leio o nível sozinho no losango à esquerda da barra de experiência" }, "Seu nível", lv), who && levelLow?.id === who.id && h("span", { className: "small warn" }, `No jogo li ${levelLow.n}. `, h("button", { className: "link", onclick: () => { who.level = levelLow.n; levelLow = null; delete st.at; changed(); } }, "Usar " + levelLow.n)), h("span", {}, "Pontos: ", h("b", { className: "gold-t" }, used), ` de ${total}`),
      h("span", {}, "Precisa do nível ", h("b", {}, Math.max(2, ...l.slice(0, at + 1).map((x) => x.q))))),
    who && pr && h("div", { className: "read", id: "mynext" }, aim < 0 ? h("b", {}, "Você já fez todos os pontos deste caminho.") : h("div", { className: "row" }, h("span", { className: "grow" }, pr.next >= 0 ? "Próximo ponto: " : `Suba até o nível ${l[aim].q} para: `, h("b", {}, nm(l[aim])), ", " + sub(l[aim]).toLowerCase()),
      pr.next >= 0 && h("button", { className: "primary", onclick: () => setDone(aim + 1) }, "Já fiz este ponto")),
      h("div", { className: "row" }, h("span", { className: "small dim grow" }, "Com o programa acompanhando, abra a árvore no jogo: vejo sozinho os aprimoramentos comprados que aparecem na tela. Para o grau de uma habilidade, pare o mouse nela. Se eu não ler algum, marque aqui." + (pr.done.includes("hand") ? " ✓ verde: visto no jogo. ✓ cinza: marcado por você." : "")),
        at !== aim && !pr.done[at] && h("button", { className: "quiet small", onclick: () => setDone(at + 1) }, "Já fiz até o ponto escolhido"), count > 0 && h("button", { className: "quiet small", onclick: () => setDone(count - 1) }, "Desfazer o último"), pr.done.includes("hand") && h("button", { className: "quiet small", onclick: () => setDone(0) }, "Limpar o que marquei à mão"))),
    h("div", { className: "psteps", role: "tablist", "aria-label": "Etapas" }, p.steps.map((s, k) => h("button", { role: "tab", "aria-selected": String(k === cur1.k), onclick: () => pick(step1[k]) }, s.name))),
    h("div", { className: "prog" }, list, h("div", {}, h("div", { className: "row pnav" }, h("button", { disabled: at <= 0, onclick: () => pick(at - 1) }, "Anterior"), h("span", { className: "grow" }, h("b", {}, nm(cur1)), ", " + sub(cur1).toLowerCase()), h("button", { disabled: at >= l.length - 1, onclick: () => pick(at + 1) }, "Próximo")), tree)),
    !p.sorted && h("p", { className: "small dim" }, "Este guia diz o que ter ao fim de cada etapa, mas não a ordem exata dentro dela. Dentro da etapa, eu ordenei pelo nível em que cada ponto abre."),
    h("p", { className: "small dim" }, "O nível é o mínimo para o ponto abrir no jogo. Alguns pontos também vêm de missões e regiões, então você pode estar adiantado."));
  // Mantém a lista parada ao trocar de ponto, com o atual sempre à vista
  requestAnimationFrame(() => { const c = list.querySelector("[aria-current]"); if (!c) return; list.scrollTop = st.top || 0; const a = c.offsetTop - list.offsetTop, z = a + c.offsetHeight; if (a < list.scrollTop + 40 || z > list.scrollTop + list.clientHeight - 20) list.scrollTop = a - list.clientHeight / 2; list.addEventListener("scroll", () => { st.top = list.scrollTop; }); });
  return view;
}

// ---------- mercenários ----------
let mercOn = {}, mercAt = {}; // o mercenário que está sendo visto em cada build ou personagem
// Mesmo desenho do Maxroll: em vermelho o caminho da build, apagado o resto. Com personagem, ✓ é o que a pessoa já tem
const SQUARE = (r) => `M${-r} ${-r}h${2 * r}v${2 * r}h${-2 * r}z`, NICKS = (r, k) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => `M${x * r} ${y * (r - k)}L${x * (r - k)} ${y * r}`).join("");
const face = (m) => h("span", { className: "face" }, h("b", { ariaHidden: "true" }, m.p[0]), m.g && picture("d4-tools/images/webp/" + m.g, ""));
function mercView(b, v0, who) {
  // Ver outra etapa aqui não muda a etapa que o personagem segue
  const stages = b?.variants || [], v = (who && stages.find((x) => x.id === mercAt[b?.id])) || v0, m = v?.merc, find = (id) => cat.mercs.find((x) => x.id === id), hired = find(m?.id), help = find(m?.support), at0 = who ? who.id : b.id, show = find(mercOn[at0]) || hired || cat.mercs[0];
  const want = new Set(show === hired ? m.nodes : []), mine = who && new Set(who.merc?.[show.id] || []), title = (n) => (english.on ? n.e : n.p), used = m?.skill && help?.n.find((n) => n.id === m.skill);
  const trig = m?.call && cat.skills.find((s) => s.c === b.cls && [s.p, s.e].includes(m.call)), trigIcon = trig && cat.trees[b.cls]?.n.find((n) => n.k === "s" && cat.skills[n.s] === trig)?.g, callName = trig ? title(trig) : m?.call;
  const stage = (x) => { mercOn = {}; if (who) { mercAt = { [b.id]: x.id }; } else { b.active = stages.indexOf(x); step = {}; save(b); } draw(); };
  const seeMerc = (x) => { mercOn = { [at0]: x.id }; draw(); };
  const card = (x) => h("button", { className: "mcard", "aria-pressed": String(x === show), title: "Ver a árvore de " + x.p, onclick: () => seeMerc(x) }, face(x), h("span", {}, x.p));

  const SY = 1.9, root = [0, -126 * SY], N = show.n.map((n) => ({ ...n, y: n.y * SY })), path = (n) => want.has(n.i) || (!want.size && !!mine?.has(n.i));
  const top = N.findIndex((n) => n.k === "." && Math.abs(n.x) < 2 && n.y < -200), xs = N.map((n) => n.x), ys = N.map((n) => n.y), box = [Math.min(...xs) - 40, root[1] - 62, Math.max(...xs) - Math.min(...xs) + 80, Math.max(...ys) - root[1] + 62 + 40];
  const wires = show.l.map(([a, c, ...q]) => { const pts = [[N[a].x, N[a].y]]; for (let i = 0; i < q.length; i += 2) pts.push([q[i], q[i + 1] * SY]); pts.push([N[c].x, N[c].y]); const lit = [a, c].every((i) => N[i].k === "." || path(N[i])) && [a, c].some((i) => path(N[i])); return { d: bend(pts), lit, gem: lit ? [a, c].filter((i) => N[i].k === "." && i !== top) : [] }; }).sort((a, z) => a.lit - z.lit);
  const gems = new Set(wires.flatMap((w) => w.gem));
  const lines = wires.map((w) => svg("g", { class: "mwire" + (w.lit ? " on" : "") }, svg("path", { d: w.d, class: "edge" }), svg("path", { d: w.d, class: "mid" })));
  const toggle = (n) => { const s = new Set(mine); s.has(n.i) ? s.delete(n.i) : s.add(n.i); (who.merc ||= {})[show.id] = [...s]; changed(); };
  const nodes = N.map((n, i) => {
    if (n.k === ".") return i === top ? null : svg("path", { ...at(n.x, n.y, LOZ(9)), class: "mgem" + (gems.has(i) ? " on" : "") });
    const on = path(n), has = !!mine?.has(n.i), big = n.k === "s", state = (on ? " on" : "") + (has ? " has" : "") + (mine && want.has(n.i) && !has ? " lack" : "") + (has && want.size && !want.has(n.i) ? " extra" : "");
    const note = want.has(n.i) ? (mine ? (has ? "Você tem, como a build pede" : "A build pede e falta") : "A build usa") : has ? "Você tem" + (want.size ? ", e a build não pede" : "") : "";
    return tip(svg("g", { class: "mnode" + state, transform: `translate(${n.x} ${n.y})`, tabindex: 0, role: mine ? "button" : "img", "aria-pressed": mine && String(has), "aria-label": title(n), click: mine && (() => toggle(n)) },
      big ? [svg("path", { d: SQUARE(36), class: "out frame" }), svg("path", { d: SQUARE(29), class: "in" }), svg("path", { d: NICKS(36, 13), class: "etch2" })] : [svg("circle", { r: 26, class: "out frame" }), svg("circle", { r: 20.5, class: "in" })],
      svg("text", { y: 7, class: "ini" }, title(n)[0]), svgIcon(n.g, 0, 0, big ? 52 : 36, "art"), big && svg("path", { d: SQUARE(26), class: "rim" }),
      has && svg("g", { class: "tick", transform: big ? "translate(30 -30)" : "translate(19 -19)" }, svg("circle", { r: 9.5 }), svg("path", { d: "M-4.5 0l3.2 3.6 6-7" }))), title(n), [big ? "Habilidade" : "Passiva", ...n.d.split("\n"), note]);
  });
  const crown = tip(svg("g", { class: "mroot", transform: `translate(${root})`, tabindex: 0, role: "img", "aria-label": show.r.p }, svg("path", { d: SQUARE(38), class: "stone1" }), svg("path", { d: LOZ(54), class: "stone2" }), svg("path", { d: LOZ(43), class: "stone3" }), svg("circle", { r: 29, class: "halo" }), svg("text", { y: 7, class: "ini" }, show.r.p[0]), svgIcon(show.r.g, 0, 0, 50, "art")), show.r.p, ["Poder principal de " + show.p, ...show.r.d.split("\n")]);
  const tree = svg("svg", { class: "map mtree", viewBox: box.join(" "), role: "group", "aria-label": "Árvore de " + show.p }, lines, crown, nodes);

  // Reforço: o quadro é o que ele faz; o losango é a sua habilidade que chama
  const S = (cls, g, letter, t, l, ...k) => tip(svg("svg", { class: "mbadge " + cls, viewBox: "-42 -42 84 84", tabindex: 0, role: "img", "aria-label": t }, k, svg("text", { y: 7, class: "ini" }, letter), svgIcon(g, 0, 0, 46, "art"), svg("path", { d: SQUARE(23), class: "rim" })), t, l);
  const what = used && S("sq", used.g, title(used)[0], title(used), [`Como reforço, ${help.p} usa esta habilidade`, ...used.d.split("\n")], svg("path", { d: SQUARE(33), class: "out" }), svg("path", { d: SQUARE(26), class: "in" }));
  const whenUse = help && S("dia", trigIcon, callName ? callName[0] : "?", callName || "Habilidade sua", [callName ? `${help.p} aparece quando você usar ${callName}` : "O guia não diz qual habilidade sua chama o reforço"], svg("path", { d: LOZ(41), class: "out" }), svg("path", { d: SQUARE(25), class: "in" }));
  const pair = m && h("div", { className: "mhire" }, hired && h("div", {}, h("small", {}, "Contratado"), card(hired)), help && h("div", {}, h("small", {}, "Reforço"), h("div", { className: "row" }, card(help), what, whenUse)));

  const info = (n) => h("li", { className: mine && !mine.has(n.i) ? "todo" : "" }, h("span", { className: "pi" + (n.k === "s" ? "" : " round") }, h("i", { ariaHidden: "true" }, title(n)[0]), n.g ? picture("d4-tools/images/webp/" + n.g, "") : ""), h("div", {}, h("b", {}, title(n)), mine && h("span", { className: "small " + (mine.has(n.i) ? "better" : "warn") }, mine.has(n.i) ? " Você tem" : " Falta"), n.d.split("\n").map((t) => h("p", { className: "small" }, t))));
  const picks = N.filter((n) => want.has(n.i)).sort((a, z) => a.y - z.y), have = mine ? picks.filter((n) => mine.has(n.i)).length : 0;
  const { bubble, hint } = hinter(tree), sheet = h("div", { className: "panel mboard" },
    stages.length > 1 && h("div", { className: "mstages", role: "tablist", "aria-label": "Etapas da build" }, stages.map((x) => h("button", { role: "tab", "aria-selected": String(x === v), onclick: () => stage(x) }, x.name, who && x === v0 && h("small", {}, " sua etapa")))),
    pair, tree, bubble);
  for (const e of [tree, ...sheet.querySelectorAll(".mbadge")]) { const k = e === tree ? { hint, bubble } : hinter(e); if (e !== tree) e.after(k.bubble); e.addEventListener("pointermove", (x) => k.hint(x.target, x.clientX, x.clientY)); }
  const role = (x) => [x === hired && "contratado", x === help && "reforço"].filter(Boolean).join(" e ");
  return h("section", { className: "stack" },
    !m && h("p", { className: "dim" }, v ? "Esta build não diz qual mercenário usar. Veja abaixo o que cada um faz." : "Escolha uma build acima para ver o mercenário recomendado."), !m && canRefresh(b) && refreshBox(b, "Esta build tem guia no Maxroll"),
    h("div", { className: "tools", style: "margin:0" }, h("span", { className: "small dim" }, "Ver a árvore de"), h("div", { className: "seg" }, cat.mercs.map((x) => h("button", { "aria-pressed": String(x === show), onclick: () => seeMerc(x) }, x.p, role(x) && h("span", { className: "small dim" }, " " + role(x))))), enToggle()),
    h("div", { className: "msheet" }, sheet,
      h("div", { className: "stack" },
        help && h("div", { className: "panel mlist" }, h("div", { className: "bar-title" }, "Reforço: " + help.p), h("ul", {}, h("li", { className: "plain" }, used ? h("p", {}, "Usa ", h("b", {}, title(used)), callName ? [" quando você usar ", h("b", {}, callName)] : "", ".") : h("p", {}, "O guia não diz qual habilidade escolher."), h("p", { className: "small dim" }, callName ? "No jogo, escolha essas duas na tela do reforço." : "O guia não diz qual habilidade sua chama o reforço.")))),
        h("div", { className: "panel mlist" }, h("div", { className: "bar-title" }, picks.length ? `Pontos de ${show.p}` : show.r.p), picks.length > 0 && mine && h("p", { className: "small dim", style: "padding:8px 14px 0" }, `Você marcou ${have} de ${picks.length}. Clique em um ponto da árvore para dizer que já tem.`),
          picks.length ? h("ul", {}, picks.map(info)) : h("ul", {}, h("li", { className: "plain" }, show.r.d.split("\n").map((t) => h("p", { className: "small" }, t)), show === help && h("p", { className: "small dim" }, "Como reforço, só a habilidade escolhida importa. Os pontos da árvore valem quando ele é o contratado.")))))),
    h("p", { className: "small dim" }, (mine ? "Vermelho: o caminho da build. ✓ verde: o que você já tem. " : "Vermelho: o caminho da build. ") + "Passe o mouse em um ponto para ver o que ele faz."));
}
