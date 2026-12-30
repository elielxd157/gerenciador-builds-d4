"use strict";
// Equipado como na tela Personagem do jogo: armadura à esquerda, joias à direita, armas embaixo e o inventário em grade.
const DOLL = { left: ["helm", "chest", "gloves", "pants", "boots"], right: ["amulet", "ring1", "ring2"], charms: ["seal", "charm1", "charm2", "charm3", "charm4", "charm5", "charm6"] };
const ARMS = { 2: ["weapon1", "weapon2", "weapon3", "weapon4"], 3: ["weapon1", "weapon2", "ranged"] };
const GHOST = { weapon: "Espada", ranged: "Arco", offhand: "Escudo" };
let picked = null; // espaço ("helm") ou item do inventário aberto ao lado

// Um quadrado do jogo. card() monta a descrição que aparece ao passar o mouse.
function itemCell({ it, slot, label, ghost, mark, done, card, pick, rows = [] }) {
  const icon = itemIcon(it || ghost || {}, slot), me2 = pick !== undefined && picked === pick;
  const b = h("button", { className: `cell q-${it ? it.rarity : "none"}`, "aria-label": label + (mark ? `, ${mark} afixos da build` : "") + sockLabel(rows), "aria-pressed": String(me2), onclick: () => { picked = pick; draw(); } },
    icon, h("span", { className: "cell-name" }, it ? called(it) : SLOTS[slot] || ""), socks(rows), mark && h("span", { className: "mark" + (done ? " done" : "") }, mark));
  let tip = null; const hide = () => { tip?.remove(); tip = null; };
  b.addEventListener("mouseenter", () => {
    if (picked === pick) return; // já está aberto ao lado
    tip = h("div", { className: "item-tip", role: "presentation" }, card()); b.parentNode.append(tip);
    const r = b.getBoundingClientRect(), t = tip.getBoundingClientRect();
    tip.style.left = (r.right + 10 + t.width < innerWidth ? r.right + 10 : Math.max(8, r.left - 10 - t.width)) + "px";
    tip.style.top = Math.max(8, Math.min(r.top, innerHeight - t.height - 8)) + "px";
  });
  b.addEventListener("mouseleave", hide);
  return b;
}
// slots: { espaço: { it, w, c, own } }; slotCard(s, tip) monta a descrição de um espaço
function dollView(v, mine, want, slotCard) {
  const has = (s) => mine[s] || want[s], arms = ["weapon1", "weapon2", "weapon3", "weapon4", "ranged", "offhand"].filter((s) => (ARMS[me.cls] || ["weapon1", "offhand"]).includes(s) || has(s)), charms = DOLL.charms.filter(has);
  const known = [...DOLL.left, ...arms, ...DOLL.right, ...charms];
  if (typeof picked === "string" ? !known.includes(picked) : !me.bag.includes(picked)) picked = known.find((s) => mine[s]) || known.find((s) => want[s]) || known[0];
  const cell = (s) => {
    const it = mine[s], w = want[s], c = w && CHAR.compare(it, w), fam = s.replace(/\d$/, "");
    return itemCell({ it, slot: s, label: SLOTS[s] + (it ? ", " + called(it) : ", nada lido"), ghost: w || { type: GHOST[fam] || "" }, mark: it && c && c.all > 0 && `${c.hits}/${c.all}`, done: c && CHAR.complete(c), card: () => slotCard(s, true), pick: s, rows: sockRows(it, w) });
  };
  const cmps = Object.keys(want).map((s) => CHAR.compare(mine[s], want[s])), hits = cmps.reduce((a, c) => a + c.hits, 0), all = cmps.reduce((a, c) => a + c.all, 0), left = arms.slice(0, Math.ceil(arms.length / 2)), right = arms.slice(left.length);
  const spare = Math.max(33, Math.ceil(me.bag.length / 11) * 11) - me.bag.length;
  return h("div", { className: "sheet" },
    h("div", { className: "panel" },
      h("h3", { className: "bar-title" }, "Personagem"),
      h("div", { className: "doll" }, h("div", { className: "col" }, DOLL.left.map(cell)),
        h("div", { className: "hero" }, classIcon(me.cls), h("b", {}, me.name), h("span", { className: "dim" }, CLASSES[me.cls]), v && h("div", { className: "stat" }, h("b", {}, `${hits} de ${all}`), h("span", { className: "small dim" }, "afixos da build"))),
        h("div", { className: "col right" }, DOLL.right.map(cell)),
        h("div", { className: "arms" }, h("div", {}, left.map(cell)), h("div", {}, right.map(cell)))),
      sockKey(mine, want),
      charms.length > 0 && [h("h3", { className: "bar-title" }, "Talismã"), h("div", { className: "charms" }, charms.map(cell))],
      h("h3", { className: "bar-title" }, "Inventário", h("span", { className: "small dim" }, me.bag.length === 1 ? "1 item" : me.bag.length + " itens", me.bag.length > 0 && h("button", { className: "quiet small", onclick: () => startClean(goneOnes()) }, goneOnes().length ? `Limpar: ${goneOnes().length} já ${goneOnes().length === 1 ? "saiu" : "saíram"} do jogo` : "Limpar"))),
      h("div", { className: "bag" }, me.bag.map((it) => itemCell({ it, slot: "", label: called(it) + ", no inventário", card: () => h("article", { className: "item q-" + it.rarity }, title(it), affixList(it), sockLines(it, null, it.cat, true), verdict(it, v)), pick: it, rows: sockRows(it, null) })), Array.from({ length: spare }, () => h("i", { className: "cell" })))),
    h("div", { className: "detail gear" }, typeof picked === "string" ? slotCard(picked) : looseCard(me.bag, picked, v, true)));
}
