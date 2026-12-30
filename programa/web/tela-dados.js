"use strict";
// Dados da temporada: avisa quando estão velhos e põe em uso os que chegam pela internet (dados.go).
// A maior temporada vista nas builds e nas listas do Maxroll e do Mobalytics: é o sinal de que virou
const seasonNo = (t) => { const n = +(String(t || "").match(/^\d{1,2}$/) || String(t || "").match(/(?:season|temporada)\s*(\d{1,2})/i)?.slice(1) || [])[0]; return n || 0; };
function seasonSeen() {
  const near = [...builds.map((b) => b.season), preview?.season, ...Object.values(tierLists).map((t) => t?.season)].map(seasonNo).filter((n) => n > TEMPORADA.n && n <= TEMPORADA.n + 4); // número absurdo não é temporada
  return near.length ? Math.max(...near) : 0;
}
const OLD_DAYS = 60;
// Uma frase quando não dá mais para confiar nos dados, ou vazio
function seasonOld(now = Date.now()) {
  const n = seasonSeen(), days = Math.floor((now - Date.parse(TEMPORADA.visto + "T12:00:00")) / 864e5), end = " Horários, chefes e listas podem ter mudado. Os dados novos chegam sozinhos quando ficarem prontos.";
  return n ? `Já há builds da temporada ${n}, e os dados do programa são da ${TEMPORADA.n}.` + end : days >= OLD_DAYS ? `Os dados da temporada ${TEMPORADA.n} foram conferidos há ${days} dias, em ${dayText(TEMPORADA.visto)}. Se a temporada virou, eles podem estar velhos.` + end : "";
}
const seasonNote = () => { const t = seasonOld(); return t && h("p", { className: "note warn", role: "note" }, t); };
const seasonLine = () => `Dados do jogo: temporada ${TEMPORADA.n}, conferidos em ${dayText(TEMPORADA.visto)}.`;

let dataNew = "";
// Conta ao programa que a tela abriu bem com estes dados e pergunta se há mais novos
async function lookData() {
  let r; try { r = await (await call("/api/dados?v=" + TEMPORADA.v)).json(); } catch { return; }
  if (!r.v || r.v === TEMPORADA.v || r.v === dataNew) return;
  dataNew = r.v; drawUpdate(); if (!watching && !over.on) toast("Chegaram dados novos do jogo. Eles entram na próxima vez que você abrir o programa.", 7000);
}
async function useData() { try { await flushAll(); } catch (e) { return toast(e.message, 6000); } location.reload(); }
