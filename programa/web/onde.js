"use strict";
// Onde conseguir cada coisa que a build pede: chefe e chave para os únicos, peça do Provedor para os aspectos.
const SRC_KIND = { helm: "elmo", chest: "peitoral", pants: "calças", gloves: "luvas", boots: "botas", amulet: "amuleto", ring: "anel", weapon: "arma de uma mão", weapon2: "arma de duas mãos", shield: "escudo" };
// O que falta na etapa que o personagem segue: únicos com chefe e quantos dos que faltam cada chefe dá
function missingUniques(who) {
  const { v } = target(who); if (!v) return [];
  const have = [...Object.values(who.gear), ...who.bag].filter((it) => it.cat !== "charm").map((it) => it.name), out = [];
  for (const [s, g] of Object.entries(v.gear)) { const x = !/^(charm|seal)/.test(s) && byName(cat.uniques, g.name); if (x && !g.own && !have.includes(x.p) && !out.includes(x)) out.push(x); }
  return out;
}
const bossRank = (who) => UNIQ.rank(missingUniques(who), cat.uniques.filter((x) => x.c), who.cls);
const keyText = (b) => UQ_KEY[b.key][0];
function uniqueSource(who, x) {
  const f = UNIQ.from(x);
  if (f.kind === "mythic") return { t: "É mítico: pode sair de qualquer chefe da lista, menos Muufisto.", go: [["Ver os chefes", () => openBoss(who, "")]] };
  if (f.kind === "shared") return { t: "Os sites discordam: o OP.GG diz que sai de qualquer chefe da lista, e o D4Guides diz que só cai por sorte ou no Cubo Horádrico." };
  if (f.kind !== "boss") return { t: "Nenhum dos dois sites que uso diz de onde ele vem." };
  // Primeiro o chefe que também dá outras peças que faltam
  const order = bossRank(who).map((r) => r.b), l = [...f.bosses].sort((a, b) => UNIQ.sure(b, x) - UNIQ.sure(a, x) || order.indexOf(a) - order.indexOf(b)), b = l[0], spot = b.lair && allSpots().find((p) => p.id === "lair:" + b.lair);
  const more = order.includes(b) ? bossRank(who).find((r) => r.b === b).hits.filter((o) => o !== x) : [];
  return { boss: b, t: `Chefe: ${b.p}. Para abrir o prêmio: ${keyText(b)}.` + (l.length > 1 ? ` Também sai de ${listOf(l.slice(1).map((o) => o.p))}.` : "") + (more.length ? ` Também pode dar ${listOf(more.map((o) => o.p))}, que falta na build.`.replace("falta", more.length > 1 ? "faltam" : "falta") : "") + (UNIQ.sure(b, x) ? "" : " Só um dos dois sites confirma."),
    go: [["Ver " + b.p, () => openBoss(who, b.k)], spot && ["Ver no mapa", () => showMap(spot.id)]].filter(Boolean) };
}
function aspectSource(who, x) {
  const power = obol.cls === who.cls ? obol.power : 0, w = CURIOS.why(x, who.cls, power);
  if (w === "power") return { t: `O aspecto só aparece em item de poder ${CURIOS.min(x)} ou mais.` };
  if (w) return { t: "O aspecto não sai no Provedor de Curiosidades. Procure no Códice do Poder, nas masmorras e nas atividades." };
  const l = CURIOS.rows(who.cls, [obolId(x)], power).filter((r) => r.cheap), r = l[0]; if (!r) return null;
  return { obol: r, t: `Onde achar o aspecto: gaste óbolos em ${listOf(l.map((o) => SRC_KIND[o.slot]))}. ${obolText(r)[0].toUpperCase() + obolText(r).slice(1)} vem com ele, a ${r.price} óbolos por item.`, go: [["Ver em Curiosidades", () => { obol.cls = who.cls; obol.want = [obolId(x)]; saveObol(); goTool("obol"); }]] };
}
function openBoss(who, k) { uq.cls = who.cls; uq.slot = ""; uqBoss = k; uqQ = ""; uqTab = ""; goTool("uniq"); }
// O aspecto que a pessoa já tem, ou que está em uma peça do inventário, não precisa ser procurado
function codexSource(who, x) {
  if (cxHas(who, x)) return { have: true, t: `O aspecto ${x.p} você já tem no Códice: basta achar uma peça boa e imprimir no Ocultista.` };
  const it = cxDonor(who, x); return it && { have: true, t: `O aspecto ${x.p} está em ${called(it)}, no seu inventário. Se não for usar a peça, desmanche no Ferreiro e ele vai para o Códice.` };
}
// De onde vem a peça pedida neste espaço; null quando não há o que dizer
function sourceOf(who, want, slot) {
  if (!want?.name || /^(charm|seal)/.test(slot)) return null;
  if (want.name.startsWith("Aspecto: ")) { const x = cxOf(want.name); return x ? codexSource(who, x) || aspectSource(who, x) : null; }
  const x = byName(cat.uniques, want.name); return x ? uniqueSource(who, x) : null;
}
// Só nos passos em que falta conseguir algo
const stepSource = (who, s) => (s.kind === "imprint" && codexSource(who, cxOf(s.want.name)) ? null : ["hunt", "imprint", "empty", "better"].includes(s.kind) ? sourceOf(who, s.want, s.slot) : null);
const sourceLine = (src) => src && h("div", { className: "src" }, h("p", { className: "small" }, src.t), src.go && h("div", { className: "row" }, src.go.map(([t, f]) => h("button", { className: "link", onclick: f }, t))));
