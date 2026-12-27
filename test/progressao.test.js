const test = require("node:test"), assert = require("node:assert"), P = require("../web/progressao.js");
const x = (n, r, c, q, m = "") => ({ n, en: n, m, me: m, r, c, q });
const p = { name: "Subida", steps: [{ name: "a", pts: [x("Arco", 1, 1, 2), x("Bola", 1, 1, 3), x("Arco", 1, 1, 5, "Fero")] }, { name: "b", pts: [x("Arco", 1, -1, 5, "Fero"), x("Bola", 15, 14, 3), x("Hidra", 1, 1, 8)] }] };
test("árvore em cada ponto, com devolução", () => {
  assert.deepEqual(P.after(p, 3).map((s) => [s.n, s.r, s.mods]), [["Arco", 1, ["Fero"]], ["Bola", 1, []]]);
  assert.deepEqual(P.after(p, 6).map((s) => [s.n, s.r, s.mods.length]), [["Arco", 1, 0], ["Bola", 15, 0], ["Hidra", 1, 0]]);
  assert.equal(P.spent(P.rows(p)), 17);
});
test("próximo ponto segue o que foi lido, o que foi marcado e o nível", () => {
  assert.equal(P.progress(p, 0, {}, 0).next, 0);
  assert.equal(P.progress(p, 0, { Arco: 1, Bola: 1 }, 0).next, 2);
  assert.equal(P.progress(p, 0, { Arco: 1, Bola: 1 }, 4).next, 4); // o aprimoramento só abre no 5
  const w = P.progress(p, 5, {}, 6); assert.deepEqual([w.next, w.wait], [-1, 5]);
  assert.deepEqual([P.progress(p, 6, {}, 6).next, P.progress(p, 6, {}, 6).wait], [-1, -1]);
});
test("aprimoramento lido no jogo conta sozinho; devolvido deixa de contar", () => {
  const q = { name: "q", steps: [p.steps[0], { name: "c", pts: [x("Hidra", 1, 1, 8)] }] }, r = { Arco: 1, Bola: 1 };
  assert.equal(P.progress(q, 0, r, 0, { Arco: { Fero: 1 } }).next, 3);
  assert.equal(P.progress(q, 0, r, 0, { Arco: { Fero: 0 } }).next, 2);
  assert.equal(P.progress(q, 3, r, 0, {}).next, 3);                    // marcado à mão
  assert.equal(P.progress(q, 3, r, 0, { Arco: { Fero: 0 } }).next, 2); // o jogo mostrou que devolveu
  assert.equal(P.progress(q, 3, { ...r, Bola: 0 }, 0, {}).next, 1);
});
// Como no guia do Mago: devolve Hidra e outros depois do começo e recompra o Teleporte mais tarde
const g = { name: "Leveling 1-70", steps: [
  { name: "a", pts: [x("Arco", 1, 1, 2), x("Bola", 1, 1, 3), x("Tele", 1, 1, 4), x("Gelo", 1, 1, 4), x("Arco", 1, 1, 5, "Fero"), x("Gelo", 1, 1, 7, "Regen"), x("Hidra", 1, 1, 8), x("Arco", 1, 1, 9, "Rec"), x("Tele", 1, 1, 11, "Mov")] },
  { name: "b", pts: [x("Hidra", 0, -1, 8), x("Gelo", 1, -1, 7, "Regen"), x("Tele", 1, -1, 11, "Mov"), x("Tele", 0, -1, 4), x("Nevasca", 15, 15, 14)] },
  { name: "c", pts: [x("Tele", 1, 1, 4), x("Tele", 1, 1, 11, "Mov"), x("Hidra", 1, 1, 8)] }] };
const marks = (r) => r.done.map((d) => ({ seen: "v", hand: "m", past: "-" })[d] || ".").join("");
test("nunca marca um ponto que a pessoa não tem", () => {
  const r = P.progress(g, 0, { Arco: 1, Bola: 1, Tele: 1, Gelo: 1 }, 7, { Arco: { Fero: 1 } });
  assert.equal(marks(r), "vvvvv............"); assert.equal(r.next, 5);
  // Qualquer combinação de pontos: o ✓ do jogo só aparece no que foi visto
  const l = P.rows(g); for (let k = 0; k < 512; k++) { const ranks = {}, mods = {}; l.slice(0, 9).forEach((y, i) => { if (!(k >> i & 1)) return; if (y.m) (mods[y.en] ||= {})[y.me] = 1; else ranks[y.en] = 1; });
    const d = P.progress(g, 0, ranks, 0, mods).done; l.forEach((y, i) => { const own = y.m ? mods[y.en]?.[y.me] === 1 : (ranks[y.en] || 0) >= y.r; assert.ok(d[i] === "" || (d[i] === "seen" && own), `${k} ${i} ${d[i]}`); }); }
});
test("devoluções do guia: seguem na ordem e não voltam a ser o próximo", () => {
  const all = { Arco: 1, Bola: 1, Tele: 1, Gelo: 1, Hidra: 1 }, m = { Arco: { Fero: 1, Rec: 1 }, Gelo: { Regen: 1 }, Tele: { Mov: 1 } };
  assert.equal(P.reach(g, all, m), 9); assert.equal(P.progress(g, 0, all, 0, m).next, 9);
  const a = P.progress(g, 0, { ...all, Hidra: 0 }, 0, m, 9); assert.equal(marks(a), "vvvvvv-vv-......."); assert.equal(a.next, 10);
  const m2 = { Arco: { Fero: 1, Rec: 1 }, Gelo: { Regen: 0 }, Tele: { Mov: 0 } }, b = P.progress(g, 0, { Arco: 1, Bola: 1, Gelo: 1, Tele: 0, Hidra: 0 }, 0, m2, 9); assert.equal(marks(b), "vv-vv--v-----...."); assert.equal(b.next, 13);
  const c = P.progress(g, 0, { Arco: 1, Bola: 1, Gelo: 1, Tele: 0, Hidra: 0, Nevasca: 15 }, 0, m2, 9); assert.equal(c.next, 14);
  // Devolveu algo que o guia não mandou: volta a ser o próximo
  assert.equal(P.progress(g, 0, { ...all, Bola: 0 }, 0, m, 9).next, 1);
});
test("marca à mão cede ao que o jogo mostra", () => {
  assert.equal(marks(P.progress(g, 9, { Arco: 1 }, 0, {})), "vmmmmmmmm........");
  assert.equal(P.progress(g, 9, { Arco: 1, Hidra: 0 }, 0, {}).next, 9 + 1); // devolução do guia em andamento
  assert.equal(P.progress(g, 9, { Arco: 1, Bola: 0 }, 0, {}).next, 1);
});
