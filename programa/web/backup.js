"use strict";
// Backup dos personagens e das builds em um arquivo, e a volta dele.
const flushAll = () => Promise.all([chest.save && stashWrite(), ...[...timers.values()].map(({ b, t }) => { clearTimeout(t); return write(b); })]);
const isId = (x) => typeof x === "string" && /^[a-z0-9]{6,40}$/.test(x);
const plainObj = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : {});
const okItem = (x) => !!x && typeof x === "object" && typeof x.name === "string" && Array.isArray(x.affixes) && x.affixes.every((a) => a && typeof a.t === "string");
const numsOnly = (x) => Object.fromEntries(Object.entries(plainObj(x)).filter(([, n]) => Number.isFinite(n) && n >= 0));
// O arquivo pode ter sido mexido: só entra o que tem a forma certa
function cleanChar(c) {
  if (!c || !isId(c.id) || typeof c.name !== "string" || !CLASSES[c.cls]) return null;
  const items = (l) => (Array.isArray(l) ? l.filter(okItem) : []);
  return { ...c, build: String(c.build || ""), variant: String(c.variant || ""), gear: Object.fromEntries(Object.entries(plainObj(c.gear)).filter(([s, x]) => SLOTS[s] && okItem(x))), bag: items(c.bag), inbox: items(c.inbox), paragon: Object.fromEntries(Object.entries(plainObj(c.paragon)).filter(([, l]) => Array.isArray(l))), updated: +c.updated || Date.now(), ...DIARY.clean(c), mech: MECH.clean(cat.mechs?.[c.cls], c.mech), glyphs: numsOnly(c.glyphs), sheet: numsOnly(c.sheet), cityDone: numsOnly(c.cityDone) };
}
// As etapas mantêm o número delas, porque o personagem lembra qual está seguindo
function cleanBuild(b) {
  const x = { ...normalize(b), id: b.id, updated: +b.updated || Date.now() }, ids = (Array.isArray(b.variants) ? b.variants : []).filter((v) => v !== null && v !== undefined).map((v) => v.id);
  if (ids.length === x.variants.length && new Set(ids).size === ids.length) x.variants.forEach((v, i) => { if (isId(ids[i])) v.id = ids[i]; });
  return x;
}
function readBackup(j) {
  if (!j || j.tipo !== "d4builds-backup") throw new Error("Esse arquivo não é um backup deste programa.");
  const l = (x) => (Array.isArray(x) ? x : []);
  return { when: Date.parse(j.quando) || 0, chars: l(j.personagens).map(cleanChar).filter(Boolean), builds: l(j.builds).filter((b) => isId(b?.id)).map((b) => { try { return cleanBuild(b); } catch { return null; } }).filter(Boolean), marks: l(l(j.mapa).find((x) => x?.id === MARKS)?.feito), jour: l(j.mapa).find((x) => x?.id === JOUR), stash: l(l(j.mapa).find((x) => x?.id === STASHDOC)?.itens).filter(okItem) };
}
const count = (n, one, many) => (n === 1 ? "1 " + one : n + " " + many);
const inside = (c, b) => `${count(c, "personagem", "personagens")} e ${count(b, "build", "builds")}`;
async function restore(k) {
  await flushAll();
  if (chars.length + builds.length) await call("/api/backup?para=antes", { method: "POST" }); // dá para voltar atrás
  const put = (list, x) => { const i = list.findIndex((y) => y.id === x.id); if (i < 0) list.push(x); else list[i] = x; };
  k.builds.forEach((b) => put(builds, b)); k.chars.forEach((c) => { put(chars, c); snaps.set(c.id, CHAR.snap(c)); });
  await Promise.all([...k.builds, ...k.chars].map(write));
  // As marcas do mapa somam: restaurar nunca desmarca
  if (k.marks.length) { setMarks([...mapDone, ...k.marks]); await saveMarks(); }
  // A jornada e o baú também só somam
  if (k.jour?.temporada === JORNADA.season) { const was = [jourDone, jourNo]; setJour(k.jour); was[0].forEach((x) => jourDone.add(x)); was[1].forEach((x) => jourNo.add(x)); jourDone.forEach((x) => jourNo.delete(x)); await saveJour(); }
  if (k.stash?.length) { for (const it of k.stash) if (!stash.some((x) => CHAR.covers(x, it))) stash.push(it); await stashWrite(); }
  cur = builds.find((b) => b.id === cur?.id) || builds[0] || null; me = chars.find((c) => c.id === me?.id) || chars[0] || null;
  toast("Backup restaurado"); draw();
}
function askRestore(k) {
  if (!k.chars.length && !k.builds.length) return toast("Esse backup está vazio.");
  const over = [...k.chars.filter((c) => chars.some((x) => x.id === c.id)), ...k.builds.filter((b) => builds.some((x) => x.id === b.id))].map((x) => x.name);
  confirmDialog("Restaurar este backup?", `Ele é de ${when(k.when)} e tem ${inside(k.chars.length, k.builds.length)}. ${over.length ? `Volta ao que era nesse dia: ${over.slice(0, 6).join(", ")}${over.length > 6 ? ` e mais ${over.length - 6}` : ""}. ` : ""}O resto continua. Antes, guardo uma cópia de como está agora.`, "Restaurar backup", () => restore(k).catch((e) => toast(e.message)));
}
function backupDialog() {
  const msg = h("p", { className: "small", role: "status" }), rows = h("div", {}), say = (t, bad) => { msg.textContent = t; msg.className = "small " + (bad ? "err" : "dim"); };
  const from = { dia: "Cópia do dia", antes: "Antes de restaurar", pedido: "Salvo por você" };
  const load = async () => {
    try {
      const l = await (await call("/api/backups")).json();
      rows.replaceChildren(l.length ? h("table", {}, h("tbody", {}, l.map((x) => h("tr", {}, h("td", {}, when(Date.parse(x.quando))), h("td", { className: "small dim" }, `${from[x.origem]}: ${inside(x.personagens, x.builds)}`),
        h("td", { style: "text-align:right" }, h("button", { className: "quiet small", "aria-label": "Restaurar " + when(Date.parse(x.quando)), onclick: async () => { try { askRestore(readBackup(await (await call("/api/backups/" + encodeURIComponent(x.nome))).json())); } catch (e) { say(e.message, true); } } }, "Restaurar")))))) : h("p", { className: "small dim" }, "Nenhuma cópia ainda."));
    } catch (e) { say(e.message, true); }
  };
  const file = h("input", { type: "file", accept: ".json", hidden: true, onchange: async (e) => { try { askRestore(readBackup(JSON.parse(await e.target.files[0].text()))); } catch (x) { say(x instanceof SyntaxError ? "Esse arquivo não é um backup deste programa." : x.message, true); e.target.value = ""; } } });
  dialog(h("div", { className: "stack" }, h("h2", {}, "Backup"),
    h("p", { className: "dim" }, "Guarda em um arquivo todos os personagens, com itens, histórico, habilidades e excelência, todas as builds, o baú, a jornada e as marcas do mapa."),
    h("div", { className: "row" }, h("button", { className: "primary", onclick: async () => { try { await flushAll(); const r = await (await call("/api/backup", { method: "POST" })).json(); say(`Salvo com ${inside(r.personagens, r.builds)} em Documentos, na pasta Backups Diablo 4. Para não perder se o computador estragar, copie o arquivo para um pen drive ou para a nuvem.`); load(); } catch (e) { say(e.message, true); } } }, "Salvar backup agora"),
      h("button", { onclick: () => call("/api/backups/open", { method: "POST" }).catch((e) => say(e.message, true)) }, "Abrir a pasta"), h("button", { onclick: () => file.click() }, "Restaurar de um arquivo"), file), msg,
    h("h3", {}, "Cópias neste computador"), h("p", { className: "small dim" }, "Também guardo uma cópia sozinho no primeiro uso de cada dia, e fico com as 10 últimas."), rows, h("div", { className: "end" }, cancel("Fechar"))));
  load();
}
