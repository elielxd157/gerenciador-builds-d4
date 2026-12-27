// Árvore de habilidades e tabuleiros de excelência desenhados como no jogo, com zoom e arraste.
const MAP = (() => {
  const turn = (i, rot) => { let x = i % 21, y = (i / 21) | 0; for (let r = 0; r < rot; r++) [x, y] = [20 - y, x]; return [x, y]; };
  // Alcance do glifo: 3 casas, 4 a partir do nível 15 e 5 a partir do 46
  const reach = (level) => (level >= 46 ? 5 : level >= 15 ? 4 : 3);
  const boardOf = (bd, cat) => cat.boards.find((x) => x.i.includes(bd.id)) || cat.boards.find((x) => bd.n && (x.p === bd.n || x.e === bd.n));
  // Nó de cada casa do tabuleiro: {k: tipo, p: nome, g: imagem, d: atributos}
  function cells(bd, cat, layout) {
    const c = boardOf(bd, cat), out = new Map(), l = c ? c.l[0] : layout;
    if (l) { let n = 0; [...l].forEach((k, i) => { if (k !== ".") out.set(i, c ? cat.nodes[c.d[n++]] : { k }); }); }
    for (const i of bd.nodes) if (!out.has(i)) out.set(i, { k: "n" });
    return out;
  }
  const SIDES = [[10, 0, 0, -1], [20, 10, 1, 0], [10, 20, 0, 1], [0, 10, -1, 0]];
  // Portas compradas de um tabuleiro: 0 cima, 1 direita, 2 baixo, 3 esquerda
  const doors = (bd) => bd.nodes.map((i) => { const [x, y] = turn(i, bd.rot); return SIDES.findIndex((s) => s[0] === x && s[1] === y); }).filter((s) => s >= 0);
  // Lugar de cada tabuleiro. Sem a posição do site, encaixa pelas portas compradas; se não der, põe ao lado.
  function place(boards) {
    const at = [], used = new Map(), put = (k, x, y, sure) => { at[k] = { x, y, sure }; used.set(x + "," + y, k); };
    if (boards.length && boards.every((b) => Number.isInteger(b.x) && Number.isInteger(b.y)) && new Set(boards.map((b) => b.x + "," + b.y)).size === boards.length) {
      boards.forEach((b, k) => put(k, b.x, b.y, true)); return at;
    }
    if (boards.length) put(0, 0, 0, true);
    for (let again = true; again;) {
      again = false;
      for (let k = 1; k < boards.length; k++) {
        if (at[k]) continue;
        const mine = doors(boards[k]); let spot = null;
        for (let j = 0; j < boards.length && !spot; j++) if (at[j]) for (const s of doors(boards[j])) {
          const x = at[j].x + SIDES[s][2], y = at[j].y + SIDES[s][3];
          if (!used.has(x + "," + y) && mine.includes((s + 2) % 4)) { spot = [x, y]; break; }
        }
        if (spot) { put(k, ...spot, true); again = true; }
      }
    }
    let free = Math.max(0, ...at.filter(Boolean).map((p) => p.x)) + 1;
    boards.forEach((_, k) => { if (!at[k]) put(k, free++, 0, false); });
    return at;
  }
  // Quais nós da árvore estão acesos, a partir da lista de habilidades da build
  function light(tree, skills, cat, keyOf) {
    const on = new Map(), left = new Map(), find = new Map();
    skills.forEach((s, i) => { for (const n of [s.n, s.en]) if (n) find.set(keyOf(n), i); });
    const own = (n) => { const c = cat.skills[n.s]; return find.get(keyOf(c.p)) ?? find.get(keyOf(c.e)); };
    const seen = new Set();
    tree.n.forEach((n, i) => {
      if (n.s === undefined) return;
      const k = own(n); if (k === undefined) return; const s = skills[k]; seen.add(k);
      if (n.k === "s") { on.set(i, k); return; }
      if (!left.has(k)) left.set(k, s.mods.map(keyOf));
      const l = left.get(k), m = [n.p, n.e].map((x) => l.indexOf(keyOf(x || "-"))).find((x) => x >= 0);
      if (m !== undefined) { l.splice(m, 1); on.set(i, k); }
    });
    // A passagem entre a habilidade e o aprimoramento acende junto
    const lit = new Set(on.keys());
    for (const [a, b] of tree.l) for (const [p, q] of [[a, b], [b, a]]) if (on.has(p) && (tree.n[q].k === "h" || (tree.n[q].k === "." && tree.n[p].k === "m"))) lit.add(q);
    return { on, lit, lost: skills.filter((_, i) => !seen.has(i)) };
  }
  return { turn, reach, cells, place, light, boardOf };
})();
if (typeof module !== "undefined") module.exports = MAP; // só para os testes

// ---------- mapa com zoom ----------
const views = new Map(), tips = new WeakMap();
const svg = (tag, attrs = {}, ...kids) => {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) if (typeof v === "function") e.addEventListener(k, v); else if (v !== false && v != null) e.setAttribute(k, v);
  e.append(...kids.flat(Infinity).filter((x) => x || x === 0)); return e;
};
const svgIcon = (id, x, y, z, cls) => id && svg("image", { href: `/img/d4-tools/images/webp/${id}.webp`, x: x - z / 2, y: y - z / 2, width: z, height: z, class: cls, error: (e) => e.target.remove() });
const tip = (el, title, lines) => { tips.set(el, [title, ...lines]); el.setAttribute("data-tip", ""); return el; };
// Descrição que aparece ao passar o mouse ou chegar com o teclado em um ponto do desenho
function hinter(root) {
  const bubble = h("div", { className: "tip", hidden: true });
  const hint = (target, x, y) => {
    const t = tips.get(target.closest?.("[data-tip]")); bubble.hidden = !t; if (!t) return;
    bubble.replaceChildren(h("b", {}, t[0]), ...t.slice(1).filter(Boolean).map((l) => h("div", {}, l)));
    bubble.style.left = Math.min(x + 14, innerWidth - bubble.offsetWidth - 8) + "px"; bubble.style.top = Math.max(4, Math.min(y + 14, innerHeight - bubble.offsetHeight - 8)) + "px";
  };
  root.addEventListener("pointerleave", () => { bubble.hidden = true; });
  root.addEventListener("focusin", (e) => { const r = e.target.getBoundingClientRect(); if (e.target.matches(":focus-visible")) hint(e.target, r.right, r.bottom); });
  root.addEventListener("focusout", () => { bubble.hidden = true; });
  root.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.namespaceURI !== "http://www.w3.org/1999/xhtml") { e.preventDefault(); e.target.dispatchEvent(new MouseEvent("click", { bubbles: true })); } });
  return { bubble, hint };
}
function mapView(key, box, label, ...layers) {
  const [X, Y, W, H] = box, root = svg("svg", { class: "map", role: "group", "aria-label": label }, layers), { bubble, hint } = hinter(root);
  let v = views.get(key), drag = null, moved = false;
  // z = 1 mostra o mapa inteiro; o recorte acompanha a forma da tela
  const show = () => {
    const w = root.clientWidth || 900, t = root.clientHeight || 600;
    if (!v) { const z = Math.max(1, (H / t) / (W / w)); v = { x: X + W / 2, y: H > W * 1.5 ? Y + (t * W) / w / 2 : Y + H / 2, z: H > W * 1.5 ? z : 1 }; if (!root.clientWidth) { const u = v; v = null; return u.z; } }
    const u = Math.max(W / w, H / t) / v.z;
    // inside: a vista não passa da borda, quando o mapa enche a tela
    const keep = (c, o, L, s) => (!root.inside ? Math.min(o + L, Math.max(o, c)) : s >= L ? o + L / 2 : Math.min(o + L - s / 2, Math.max(o + s / 2, c)));
    // Fora da janela ainda não há tamanho de verdade: a vista guardada não pode mudar
    if (root.clientWidth) { v.x = keep(v.x, X, W, w * u); v.y = keep(v.y, Y, H, t * u); }
    views.set(key, v); root.setAttribute("viewBox", [v.x - (w * u) / 2, v.y - (t * u) / 2, w * u, t * u].join(" ")); root.style.setProperty("--u", u); root.onview?.(u); return u;
  };
  const zoom = (f, e) => {
    const old = show(), r = root.getBoundingClientRect(), dx = e ? e.clientX - r.x - r.width / 2 : 0, dy = e ? e.clientY - r.y - r.height / 2 : 0;
    v = { ...v, z: Math.min(12, Math.max(1, v.z * f)) }; const u = Math.max(W / r.width, H / r.height) / v.z;
    v.x += dx * (old - u); v.y += dy * (old - u); show();
  };
  root.addEventListener("wheel", (e) => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.25 : 0.8, e); }, { passive: false });
  root.addEventListener("pointerdown", (e) => { if (e.button === 0) { drag = { x: e.clientX, y: e.clientY, vx: v.x, vy: v.y }; moved = false; } });
  root.addEventListener("pointermove", (e) => {
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!moved && Math.hypot(dx, dy) > 4) { moved = true; root.setPointerCapture(e.pointerId); root.classList.add("drag"); }
      if (moved) { const u = show(); v = { ...v, x: drag.vx - dx * u, y: drag.vy - dy * u }; show(); bubble.hidden = true; return; }
    }
    hint(e.target, e.clientX, e.clientY);
  });
  const stop = () => { drag = null; root.classList.remove("drag"); };
  root.addEventListener("pointerup", stop); root.addEventListener("pointercancel", stop);
  root.addEventListener("click", (e) => { if (moved) { e.stopPropagation(); moved = false; } }, true);
  new ResizeObserver(show).observe(root);
  root.focusOn = (x, y, z) => { v = { x, y, z }; show(); };
  // Mostra um retângulo inteiro, do tamanho que couber
  root.fit = ([a, b, c, d]) => { const w = root.clientWidth || 900, t = root.clientHeight || 600; v = { x: a + c / 2, y: b + d / 2, z: Math.max(1, Math.max(W / w, H / t) / Math.max(c / w, d / t)) }; show(); };
  root.dataset.key = key;
  return h("div", { className: "mapbox" }, root, bubble, h("div", { className: "zoom" },
    h("button", { "aria-label": "Aproximar", onclick: () => zoom(1.4) }, "+"), h("button", { "aria-label": "Afastar", onclick: () => zoom(1 / 1.4) }, "−"),
    h("button", { onclick: () => { v = { x: X + W / 2, y: Y + H / 2, z: 1 }; show(); } }, "Ver tudo")),
    h("p", { className: "small dim" }, "Role a roda do mouse para aproximar e arraste para mover. Passe o mouse sobre um ponto para ver o que ele dá."));
}

// ---------- árvore de habilidades ----------
// Medidas e formas tiradas de prints do jogo: 1 unidade = 1 ponto da tela dele.
let treeNames = false;
const at = (x, y, d) => ({ transform: `translate(${x} ${y})`, d });
const STAR = "M0-54l17 19 21-3-3 21 19 17-19 17 3 21-21-3-17 19-17-19-21 3 3-21-19-17 19-17-3-21 21 3z", LOZ = (r) => `M0-${r}l${r} ${r}-${r} ${r}-${r}-${r}z`;
const SPIKES = "M0-21l3 4 3-1 0 4 4 0-1 4 3 0-1 3 4 1 6 6-6 6-4 1 1 3-3 0 1 4-4 0 0 4-3-1-3 4-3-4-3 1 0-4-4 0 1-4-3 0 1-3-4-1-6-6 6-6 4-1-1-3 3 0-1-4 4 0 0-4 3 1z";
const padlock = (x, y, q, cls = "") => svg("g", { class: "lock " + cls, transform: `translate(${x} ${y})` }, svg("path", { d: "M-7 0h14l-7 9z", class: "tag" }), svg("path", { d: "M-4-10v-4a4 4 0 0 1 8 0v4", class: "ring" }), svg("rect", { x: -6, y: -10, width: 12, height: 9, rx: 1 }), svg("text", { y: 6 }, q));
// Caminho com os cantos arredondados
function bend(pts) {
  let d = `M${pts[0]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [p, c, n] = [pts[i - 1], pts[i], pts[i + 1]], cut = (q) => { const l = Math.hypot(q[0] - c[0], q[1] - c[1]) || 1, r = Math.min(18, l / 2) / l; return [c[0] + (q[0] - c[0]) * r, c[1] + (q[1] - c[1]) * r]; };
    d += `L${cut(p)}Q${c} ${cut(n)}`;
  }
  return d + `L${pts.at(-1)}`;
}
// `who` é o personagem: a árvore mostra o grau que ele tem contra o que a build pede.
// `look` é só para ver: destaca o ponto look.now e leva o mapa até ele.
function treeView(b, v, who, look) {
  const isNow = (n) => look && (cat.skills[n.s].e === look.now.en || cat.skills[n.s].p === look.now.n) && (look.now.m ? n.k === "m" && (n.p === look.now.m || n.e === look.now.me) : n.k === "s");
  const rankOf = (c) => who?.ranks?.[c.e] || 0, inBuild = (c) => v.skills.some((s) => s.en === c.e || [c.p, c.e].includes(s.n));
  const extra = who ? cat.skills.filter((c) => c.c === b.cls && rankOf(c) && !inBuild(c)).map((c) => ({ n: c.p, en: c.e, r: 0, mods: [], bar: false })) : [], all = [...v.skills, ...extra];
  const T = cat.trees[b.cls], { on, lit, lost } = MAP.light(T, all, cat, CHAR.keyOf), N = T.n;
  const xs = N.map((n) => n.x), ys = N.map((n) => n.y), x0 = Math.min(...xs) - 45, y0 = Math.min(...ys) - 45, W = Math.max(...xs) + 45 - x0, H = Math.max(...ys) + 45 - y0;
  const name = (n) => { const s = cat.skills[n.s]; return english.on ? s.e : s.p; };
  const hubs = N.map((n, i) => [n, i]).filter(([n]) => n.k === "h").sort((p, q) => p[0].q - q[0].q), links = [], nodes = [], last = hubs.findLastIndex(([, i]) => lit.has(i));
  // Aprimoramentos que o personagem já tem acendem junto com a passagem até eles
  const used = new Set(lit), has = (n) => n.k === "m" && who?.mods?.[cat.skills[n.s].e]?.[n.e] === 1;
  if (who) for (const [a, c] of T.l) for (const [i, j] of [[a, c], [c, a]]) if (has(N[i])) { lit.add(i); if (N[j].k === ".") lit.add(j); }
  lit.add(hubs[0][1]); // o primeiro grupo já nasce aberto
  links.push(svg("rect", { x: x0 - W, y: y0 - H, width: W * 3, height: H * 3, class: "stone" }));
  hubs.forEach(([n]) => links.push([150, 215, 300].map((r) => svg("circle", { cx: n.x, cy: n.y, r, class: "etch" })), svg("path", { ...at(n.x, n.y, "M0-300L212 212-300 0 212-212 0 300-212-212 300 0-212 212z"), class: "etch" })));
  const wires = [[], []];
  for (const [a, c, ...q] of T.l) {
    const pts = [[N[a].x, N[a].y]]; for (let i = 0; i < q.length; i += 2) pts.push([q[i], q[i + 1]]); pts.push([N[c].x, N[c].y]);
    const l = +(lit.has(a) && lit.has(c)), d = bend(pts); wires[l].push(svg("path", { d, class: "wire" + (l ? " on" : "") }), svg("path", { d, class: "core" + (l ? " on" : "") }));
  }
  links.push(wires);
  for (let i = 1; i < hubs.length; i++) { const p = { x1: hubs[i - 1][0].x, y1: hubs[i - 1][0].y, x2: hubs[i][0].x, y2: hubs[i][0].y }; links.push(svg("line", { ...p, class: "rail" }), svg("line", { ...p, class: "rail in" + (i <= last ? " on" : "") })); }
  const clips = svg("defs", {}, svg("clipPath", { id: "loz" }, svg("path", { d: LOZ(14) })), svg("clipPath", { id: "orb" }, svg("circle", { r: 9 })));
  N.forEach((n, i) => {
    const l = lit.has(i), cls = l ? " on" : "";
    if (n.k === ".") nodes.push(l ? svg("path", { ...at(n.x, n.y, LOZ(5)), class: "gem" }) : padlock(n.x, n.y, n.q));
    else if (n.k === "h") nodes.push(tip(svg("g", { class: "hub" + cls }, svg("path", { ...at(n.x, n.y, STAR), class: "star" }), svg("path", { ...at(n.x, n.y, LOZ(36)), class: "in" }),
      l ? [svg("circle", { cx: n.x, cy: n.y, r: 19, class: "thorn" }), svg("circle", { cx: n.x, cy: n.y, r: 10, class: "eye" })] : [svg("path", { ...at(n.x, n.y, LOZ(24)), class: "gold" }), svg("text", { x: n.x, y: n.y - 3, class: "nv" }, "NV."), svg("text", { x: n.x, y: n.y + 13, class: "num" }, n.q || 1)],
      treeNames && n.p && svg("text", { x: n.x, y: n.y + 70, class: "name" }, n.p)), n.p || "Grupo de habilidades", [n.q ? `Abre no nível ${n.q}` : "Aberto desde o começo"]));
    else if (n.k === "s") {
      const s = all[on.get(i)], c = cat.skills[n.s], want = s?.r || 0, have = rankOf(c), add = who && l && on.get(i) >= v.skills.length, need = add ? 0 : Math.max(1, want);
      const full = who && want ? want : c.m, r = who ? have : want, state = !who || !l ? "" : add ? " extra" : have >= need ? "" : " lack", can = !look && (l || who);
      nodes.push(tip(svg("g", { class: "skill" + cls + state + (isNow(n) ? " now" : ""), tabindex: can && 0, role: can && "button", "aria-label": can && `${name(n)}, ${r} de ${full}`, click: can && (() => (who ? rankDialog(who, c, want) : skillDialog(v, on.get(i)))) },
        svg("circle", { cx: n.x, cy: n.y, r: 29, class: "plate" }), svg("rect", { x: n.x - 25, y: n.y - 25, width: 50, height: 50, class: "plate frame" }), svg("rect", { x: n.x - 19, y: n.y - 19, width: 38, height: 38, class: "hole" }),
        svg("text", { x: n.x, y: n.y + 6, class: "ini" }, name(n)[0]), svgIcon(n.g, n.x, n.y, 36, "art"),
        l && svg("g", { class: "rank" }, svg("rect", { x: n.x - 18, y: n.y + 20, width: 36, height: 14, rx: 2 }), svg("text", { x: n.x, y: n.y + 31 }, `${r}/${full}`)),
        treeNames && svg("text", { x: n.x, y: n.y + 46, class: "name" }, name(n))),
        name(n), who ? [have || who.bonus?.[c.e] ? `Você tem ${rankText(who, c.e)}` : "Você ainda não tem", l && !add ? (want ? `A build pede ${want}` : "A build usa") : "A build não usa", s?.mods.length > 0 && "Aprimoramentos da build: " + s.mods.join(", "), "Clique para corrigir o seu grau"] : l ? [`${r} de ${full} pontos`, s.bar && "Na barra de habilidades", s.mods.length > 0 && "Aprimoramentos: " + s.mods.join(", "), !look && "Clique para editar"] : ["Fora desta build"]));
    } else {
      const got = has(n), use = used.has(i), shut = !l && n.q, state = !who ? "" : got ? (use ? "" : " extra") : use ? " lack" : "";
      nodes.push(tip(svg("g", { class: (n.v ? "variant" : "mod") + cls + state + (isNow(n) ? " now" : ""), transform: `translate(${n.x} ${n.y})` },
        n.v ? [svg("path", { d: SPIKES, class: "spike" }), svg("path", { d: LOZ(15), class: "frame" + (shut ? " gold" : "") })] : svg("circle", { r: 11, class: "frame" }),
        !shut && n.g && svg("g", { "clip-path": n.v ? "url(#loz)" : "url(#orb)" }, svgIcon(n.g, 0, 0, n.v ? 28 : 17, "art")), shut && padlock(0, 0, n.q, "big")),
        english.on ? n.e : n.p, ["Aprimoramento de " + name(n), n.d, n.q && `Abre no nível ${n.q}`, who && (got ? "Você tem" : use ? "Falta pegar" : ""), use ? (who ? "A build usa" : "Ativo nesta build") : "Fora desta build"]));
    }
  });
  const bar = v.skills.filter((s) => s.bar), iconOf = (s) => N.find((n) => n.k === "s" && [cat.skills[n.s].p, cat.skills[n.s].e].some((x) => [s.n, s.en].includes(x)))?.g;
  const map = mapView((who ? "k" + who.id : "t") + v.id, [x0, y0, W, H], "Árvore de habilidades", clips, links, nodes), goal = N.find((n) => n.s !== undefined && isNow(n));
  if (goal) { const root = map.querySelector("svg.map"); requestAnimationFrame(() => root.isConnected && root.focusOn(goal.x, goal.y, Math.max(2.2, views.get(root.dataset.key)?.z || 0))); }
  return h("div", { className: "stack" }, map,
    bar.length > 0 && h("div", { className: "skillbar", role: "list", "aria-label": "Barra de habilidades" }, bar.map((s) => h("div", { role: "listitem" }, h("div", { className: "slot" }, iconOf(s) ? picture("d4-tools/images/webp/" + iconOf(s), "") : ""), h("span", { className: "small" }, english.on && s.en ? s.en : s.n)))),
    lost.length > 0 && h("p", { className: "small dim" }, "Não encontrei na árvore: " + lost.map((s) => s.n).join(", ") + ". Elas aparecem em Lista."));
}

// ---------- tabuleiros de excelência ----------
const KIND = { n: "Nó normal", m: "Nó mágico", r: "Nó raro", l: "Nó lendário", s: "Encaixe de glifo", g: "Portão", x: "Início" };
const focusBoard = (key, st, k) => { const p = MAP.place(st.boards)[k], el = document.querySelector(`svg.map[data-key="${key}"]`); if (!el) return; el.focusOn(p.x * 210 + 105, p.y * 210 + 105, 1); const vb = el.viewBox.baseVal; el.focusOn(p.x * 210 + 105, p.y * 210 + 105, Math.max(1, Math.min(vb.width, vb.height) / 225)); el.scrollIntoView({ block: "nearest" }); };
function boardsMap(b, st, key, mineOf, onpick) {
  const at = MAP.place(st.boards), back = [], links = [], nodes = [], xs = at.map((p) => p.x), ys = at.map((p) => p.y), x0 = Math.min(...xs), y0 = Math.min(...ys);
  st.boards.forEach((bd, k) => {
    const ox = at[k].x * 210, oy = at[k].y * 210, want = new Set(bd.nodes), mine = mineOf?.(bd), cells = MAP.cells(bd, cat, b.layouts[bd.id]), have = mine || want, pos = (i) => { const [x, y] = MAP.turn(i, bd.rot); return [ox + x * 10 + 5, oy + y * 10 + 5]; };
    back.push(svg("rect", { x: ox, y: oy, width: 210, height: 210, class: "board" }), svg("rect", { x: ox, y: oy, width: 210, height: 210, fill: "url(#grid)" }));
    const sock = [...cells].find(([, n]) => n.k === "s")?.[0];
    if (sock !== undefined && bd.g) { const [cx, cy] = pos(sock), r = MAP.reach(bd.gl); for (let y = -r; y <= r; y++) { const w = r - Math.abs(y); back.push(svg("rect", { x: cx - 5 - w * 10, y: cy - 5 + y * 10, width: w * 20 + 10, height: 10, class: "zone" })); } }
    back.push(svg("text", { x: ox + 5, y: oy + 11, class: "bname" }, `${k + 1}. ${english.on && bd.en ? bd.en : bd.n}`));
    for (const i of have) for (const j of [i % 21 < 20 ? i + 1 : -1, i + 21]) if (have.has(j)) { const [x1, y1] = pos(i), [x2, y2] = pos(j); links.push(svg("line", { x1, y1, x2, y2 })); }
    for (const [i, n] of cells) {
      const [x, y] = pos(i), on = have.has(i), glyph = n.k === "s" && bd.g ? cat.glyphs.find((g) => [g.p, g.e].includes(bd.g)) : null;
      const state = mine ? (on && !want.has(i) ? " extra" : !on && want.has(i) ? " lack" : "") : "";
      const shape = n.k === "g" ? svg("path", { d: `M${x} ${y - 4.6}l4.6 4.6-4.6 4.6-4.6-4.6z`, class: "frame" }) : n.k === "l" || n.k === "x" ? svg("path", { d: `M${x} ${y - 4.8}l4.2 2.4v4.8l-4.2 2.4-4.2-2.4v-4.8z`, class: "frame" }) : svg("circle", { cx: x, cy: y, r: n.k === "s" ? 4.6 : 4, class: "frame" });
      const title = (n.k === "s" && bd.g ? "Glifo: " + bd.g : n.p) || KIND[n.k];
      nodes.push(tip(svg("g", { class: `node k-${n.k}${on ? " on" : ""}${state}`, ...(onpick && { click: () => onpick(bd, i), tabindex: want.has(i) || on ? 0 : null, role: "button", "aria-pressed": String(on), "aria-label": title }) },
        n.k === "r" && svg("rect", { x: x - 3.4, y: y - 3.4, width: 6.8, height: 6.8, class: "frame" }), shape, svgIcon(glyph?.g || n.g, x, y, n.k === "s" ? 7.5 : 6, "art")),
        title, [title !== KIND[n.k] && KIND[n.k], n.k === "s" && bd.gl > 0 && "Nível " + bd.gl, ...(n.d || []), mine ? (state === " extra" ? "Você tem, mas a build não usa" : state ? "Falta comprar" : on ? "Você tem" : "A build não usa") : on ? "" : "A build não usa"]));
    }
  });
  const grid = svg("defs", {}, svg("pattern", { id: "grid", width: 10, height: 10, patternUnits: "userSpaceOnUse" }, svg("path", { d: "M10 0H0V10", class: "gridline" })));
  return h("div", {}, mapView(key, [x0 * 210 - 6, y0 * 210 - 6, (Math.max(...xs) - x0 + 1) * 210 + 12, (Math.max(...ys) - y0 + 1) * 210 + 12], "Tabuleiros de excelência", grid, back, svg("g", { class: "path" }, links), nodes),
    at.some((p) => !p.sure) && h("p", { className: "small dim", style: "margin-top:6px" }, "Não consegui descobrir onde encaixar todos os tabuleiros, então alguns estão só lado a lado."));
}
