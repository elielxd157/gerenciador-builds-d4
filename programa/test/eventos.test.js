const test = require("node:test"), assert = require("node:assert"), E = require("../web/eventos.js");
const t = (s) => Date.parse(s + "Z"), M = 6e4;
test("horários batem com começos vistos no jogo", () => {
  for (const s of ["2026-10-24T14:30:00", "2026-10-24T21:30:00", "2026-11-20T07:00:00", "2026-12-21T19:00:00"]) assert.equal(E.last("boss", t(s)), t(s), s);
  for (const s of ["2026-10-24T19:55:00", "2026-10-24T20:45:00", "2026-11-20T06:05:00"]) assert.equal(E.last("legion", t(s)), t(s), s);
  assert.deepEqual(E.status("hell", t("2026-12-24T12:10:00")), { on: true, start: t("2026-12-24T12:00:00"), end: t("2026-12-24T12:55:00") });
  assert.deepEqual(E.status("hell", t("2026-12-24T12:56:00")), { on: false, start: t("2026-12-24T13:00:00"), end: t("2026-12-24T13:55:00") });
  assert.equal(E.next("hellx", t("2026-12-24T18:00:00")), t("2026-12-24T18:30:00")); assert.equal(E.last("hellx", t("2026-12-24T18:00:00")), t("2026-12-24T17:30:00"));
  // Print do jogo, 24/12 às 10:09 de Brasília: Maré em Kehjistão e em Skovos ao mesmo tempo, chefe às 10:30
  assert.ok(E.status("hellx", t("2026-12-24T13:09:00")).on); assert.equal(E.detail("hell", t("2026-12-24T13:00:00")).regions[0], "kehjistan"); assert.equal(E.next("boss", t("2026-12-24T13:09:00")), t("2026-12-24T13:30:00"));
  assert.equal(E.last("boss", t("2026-12-24T03:14:00")), t("2026-12-24T03:00:00")); assert.equal(E.next("boss", t("2026-12-24T03:14:00")), t("2026-12-24T06:30:00"));
});
test("chefe e região previstos, igual ao projeto de origem", () => {
  const boss = (s, seen) => E.detail("boss", t(s), seen).boss;
  assert.deepEqual(["2026-12-01T19:30:00", "2026-12-01T23:00:00", "2026-12-02T02:30:00", "2026-12-02T06:00:00", "2026-12-02T13:00:00"].map((s) => boss(s)), ["Ashava", "Azmodan", "Azmodan", "Morte Errante", "Avareza"]);
  assert.equal(boss("2026-12-24T03:00:00"), "Morte Errante"); assert.ok(E.detail("boss", t("2026-12-24T03:00:00")).second); assert.ok(!E.detail("boss", t("2026-12-24T06:30:00")).second);
  assert.equal(E.detail("boss", t("2026-12-24T03:00:00")).regions.length, 5); assert.ok(!E.detail("boss", t("2026-12-24T03:00:00")).sure);
  assert.deepEqual([18, 19, 20, 21, 22, 23].map((h) => E.detail("hell", t(`2026-12-01T${h}:00:00`)).regions[0]), ["scosglen", "steppes", "kehjistan", "hawezar", "fractured", "scosglen"]);
  assert.deepEqual(E.detail("hellx", t("2026-12-24T17:30:00")).regions, ["nahantu", "skovos"]);
  const a = E.detail("legion", t("2026-03-18T05:20:00")), b = E.detail("legion", t("2026-03-18T05:45:00")); assert.equal(a.sites[0][0], "Kor Dragan"); assert.equal(b.sites[0][0], "Haunted Wreckage");
  assert.equal(E.detail("legion", t("2026-10-24T22:25:00")).extra[0], "Of Souls and Spirits");
});
test("o que a pessoa viu no mapa vale mais que a previsão", () => {
  const at = t("2026-12-24T06:30:00"), seen = { boss: { [at]: { boss: "Azmodan", region: "hawezar" } } }, d = E.detail("boss", at, seen);
  assert.deepEqual([d.boss, d.bossSure, d.regions, d.sure], ["Azmodan", true, ["hawezar"], true]);
  assert.deepEqual([1, 2].map((n) => E.detail("boss", at + n * 210 * M, seen).boss), ["Morte Errante", "Morte Errante"], "a ordem segue do lugar mais próximo");
  const right = { boss: { [at]: { boss: "Morte Errante" } } }; assert.equal(E.detail("boss", at + 210 * M, right).boss, E.detail("boss", at + 210 * M).boss);
  const h = t("2026-12-24T12:00:00"), was = E.detail("hell", h + 36e5).regions[0], one = E.HELL[(E.HELL.indexOf(E.detail("hell", h).regions[0]) + 2) % 5];
  assert.deepEqual(E.detail("hell", h, { hell: { [h]: one } }), { regions: [one], sure: true }); assert.equal(E.detail("hell", h + 36e5, { hell: { [h]: one } }).regions[0], was, "uma só não muda a ordem");
  const two = { hell: { [h]: one, [h - 36e5]: E.HELL[(E.HELL.indexOf(one) + 4) % 5] } }; assert.equal(E.detail("hell", h + 36e5, two).regions[0], E.HELL[(E.HELL.indexOf(one) + 1) % 5]);
  assert.deepEqual(E.detail("legion", t("2026-12-24T12:00:00"), { legion: { [t("2026-12-24T12:00:00")]: "Alcarnus" } }).regions, ["kehjistan"]);
  const old = E.prune({ boss: { [at - 9e9]: { boss: "Ashava" }, [at - 8e9]: { boss: "Avareza" } }, hell: { [at - 9e9]: "scosglen" } }, at); assert.deepEqual([Object.keys(old.boss).length, Object.keys(old.hell).length], [1, 0]);
  assert.deepEqual(E.prune({ altar: { ["hell" + at]: "Amber Sands", ["hellx" + (at - 9e9)]: "Skartara" } }, at).altar, { ["hell" + at]: "Amber Sands" });
});
test("Legião: os dois lugares, e de qual horário é o que o mapa mostra", () => {
  // Print do jogo de 24/12 às 11:56, com a Legião das 12:05 em dois lugares
  const at = t("2026-12-24T15:05:00"), now = at - 8 * M, both = ["Haunted Wreckage", "Of Souls and Spirits"], v = { site: both[0], extra: both[1] }, d = E.detail("legion", at);
  assert.ok(d.sites.some((x) => x[0] === both[0])); assert.equal(d.extra[0], both[1]); assert.deepEqual([d.sure, d.extraSure], [false, false]);
  assert.deepEqual(E.legionOf(both, now), { start: at, v, now: true }); assert.deepEqual(E.legionOf([both[1]], now), { start: at, v: { extra: both[1] }, now: true });
  assert.deepEqual(E.legionOf(both, at + 8 * M), { start: at, v, now: false }, "print colado depois: é a que já começou"); assert.equal(E.legionOf(both, at + 8 * M, true).now, false, "ainda na tela depois de começar");
  assert.deepEqual(E.legionOf(both, at + 25 * M - 5 * M, true), { start: at + 25 * M, v, now: true }, "ao vivo e perto da hora, vale o jogo"); assert.equal(E.legionOf(both, at + 25 * M - 5 * M).now, false);
  assert.equal(E.legionOf(["Haunted Wreckage", "Alcarnus"], now), null); assert.equal(E.legionOf(["Cosmic Archives", "Of Souls and Spirits"], now), null); assert.equal(E.legionOf([], now), null);
  assert.equal(E.legionOf(["Haunted Wreckage", "Pirate Invasion"], now), null, "par que não existe não vale em print");
  const x = E.detail("legion", at, { legion: { [at]: v } }); assert.deepEqual([x.sites.map((q) => q[0]), x.regions, x.sure, x.extra[0], x.extraSure], [[both[0]], ["hawezar"], true, both[1], true]);
  const e = E.detail("legion", at, { legion: { [at]: { extra: "Pirate Invasion" } } }); assert.deepEqual([e.sites.length, e.sure, e.extra[0], e.extraSure], [4, false, "Pirate Invasion", true]);
  // Como era guardado antes: um nome só
  assert.deepEqual([E.legionSeen("Alcarnus"), E.legionSeen("Cosmic Archives"), E.legionSeen()], [{ site: "Alcarnus" }, { extra: "Cosmic Archives" }, {}]);
});
test("alarmes: na hora, uma vez só, e nada atrasado", () => {
  const w = { boss: [15], legion: [5], hell: [0], hellx: [] }, at = t("2026-12-24T06:30:00"), ks = (now, done = []) => E.due(now, w, done).map((x) => x.k).sort();
  assert.deepEqual(ks(at - 16 * M).includes("boss"), false); assert.ok(ks(at - 15 * M).includes("boss")); assert.ok(ks(at - 13 * M).includes("boss")); assert.ok(!ks(at - 11 * M).includes("boss"));
  assert.ok(!ks(at - 15 * M, [`boss${at}:15`]).includes("boss"));
  assert.ok(ks(t("2026-12-24T07:00:10")).includes("hell")); assert.ok(!ks(t("2026-12-24T07:04:00")).includes("hell")); assert.ok(!ks(t("2026-12-24T06:59:59")).includes("hell"));
  // Um dia inteiro, olhando a cada 5 segundos: cada começo avisa exatamente uma vez por antecedência
  const day = (want, once) => { const done = [], n = {}; for (let now = t("2026-12-24T00:00:01"); now < t("2026-12-25T00:00:01"); now += 5000) for (const x of E.due(now, want, done, once)) { done.push(...x.keys); n[x.k] = (n[x.k] || 0) + 1; } return n; };
  const n = day(w); assert.equal(n.hell, 24); assert.ok(n.boss === 7 || n.boss === 6); assert.ok(n.legion === 57 || n.legion === 58); assert.ok(!n.hellx);
  const m = day({ boss: [60, 15, 5, 0], hell: [15, 0] }); assert.ok(m.boss >= 26 && m.boss <= 28, m.boss); assert.ok(m.hell === 48 || m.hell === 47); assert.ok(!m.legion);
  assert.ok(E.coming(at - 1, 1).slice(0, 2).some((x) => x.k === "boss")); assert.equal(E.span(3725e3), "1 h 02 min"); assert.equal(E.span(65e3), "1 min 05 s"); assert.equal(E.span(31 * M), "31 min");
  // Marcado um a um: 10 minutos antes e na hora, só aquele, sem repetir o que o tipo já avisa
  assert.deepEqual(day({}, ["boss" + at]), { boss: 2 }); assert.deepEqual(E.due(at - 10 * M, {}, [], ["boss" + at]).map((x) => [x.k, x.start, x.m]), [["boss", at, 10]]);
  assert.equal(E.due(at + 1000, { boss: [0] }, [], ["boss" + at]).length, 1); assert.deepEqual(E.due(at, {}, [], ["hellx" + at]).map((x) => x.k), ["hellx"], "hellx não é hell");
});
test("mapa: todo lugar tem ponto, dentro da área certa", () => {
  const D = require("../web/mapa-dados.js"), poly = (s) => s.split(" ").map((q) => q.split(",").map(Number));
  const inside = ([x, y], P) => P.reduce((c, [a, b], i) => { const [p, q] = P[(i || P.length) - 1]; return (b > y) !== (q > y) && x < ((p - a) * (y - b)) / (q - b) + a ? !c : c; }, false), R = Object.keys(E.REGIONS);
  const inBox = ([x, y], r) => { const [a, b, c, d] = D.box[r]; return x >= a && x <= c && y >= b && y <= d; };
  for (const [n, r] of [...E.SITES.flat(), ...E.SITES_X]) assert.ok(D.legion[n] && inBox(D.legion[n], r), n);
  assert.equal(Object.keys(D.legion).length, 12); assert.deepEqual(Object.keys(D.boss).sort(), [...R].sort());
  for (const r of R) { assert.ok(inBox(D.boss[r], r), r); for (const [x, y, n] of D.altar[r]) assert.ok(inside([x, y], poly(D.hell[r].find((a) => a[0] === n)[1])), n); for (const [n, p] of D.hell[r]) assert.ok(poly(p).every(([x, y]) => x > 0 && y > 0 && x < D.w && y < D.h), n); }
  assert.equal(Object.values(D.altar).flat().length, 15); assert.ok(!Object.values(D.hell).flat().some((a) => a[0] === "Fields of Hatred"), "a Maré não toma os Campos de Ódio");
  // Arenas e lugares da Legião que também são área da Maré caem dentro do contorno do jogo
  const area = (r, n) => poly(D.hell[r].find((a) => a[0] === n)[1]);
  assert.ok(inside(D.boss.hawezar, area("hawezar", "Fields of Desecration"))); assert.ok(inside(D.boss.skovos, area("skovos", "Skartara")));
  for (const [n, r, z] of [["Kor Dragan", "fractured"], ["Carrowcrest Ruins", "scosglen"], ["Temple of Rot", "steppes"], ["Dilapidated Aqueducts", "kehjistan"], ["Siege of Chakhir Ruins", "nahantu", "Chakhir"], ["Cosmic Archives", "skovos"]]) assert.ok(inside(D.legion[n], area(r, z || n)), n);
});
