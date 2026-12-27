"use strict";
// Horários dos eventos do jogo, calculados no computador, sem internet.
// Regras do projeto d4-tracker (RadMageIRL, licença MIT), conferidas no jogo na temporada 16, em 02/12/2026.
// Horário é certeza; chefe e região são previsão; a arena do chefe só o mapa do jogo mostra, 1 hora antes.
(function (root) {
  const MIN = 6e4, HOUR = 36e5, mod = (a, b) => ((a % b) + b) % b;
  // Nomes das regiões como no jogo em português. Os lugares ficam com o nome em inglês
  const REGIONS = {
    scosglen: { n: "Scosglen", arena: "Caen Adar" }, fractured: { n: "Cimeiras Fraturadas", arena: "Crisol" }, steppes: { n: "Estepes Secas", arena: "Saraan Caldera" },
    kehjistan: { n: "Kehjistão", arena: "Seared Basin" }, hawezar: { n: "Hawezar", arena: "Fields of Desecration" }, nahantu: { n: "Nahantu", arena: "The Cauldron", x: true }, skovos: { n: "Skovos", arena: "Hatred's Mortar", x: true },
  };
  // len: a Maré tem fim certo; chefe e Legião só aparecem como "agora" por alguns minutos
  const KINDS = {
    hell: { n: "Maré Infernal", every: HOUR, len: 55 * MIN, at: Date.UTC(2026, 11, 1, 18) },
    hellx: { n: "Maré Infernal da expansão", every: HOUR, len: 55 * MIN, at: Date.UTC(2026, 11, 1, 17, 30) },
    boss: { n: "Chefe mundial", every: 210 * MIN, len: 15 * MIN, at: Date.UTC(2026, 9, 24, 4) },
    legion: { n: "Legião", every: 25 * MIN, len: 5 * MIN, at: Date.UTC(2026, 9, 24, 2) },
  };
  // hellx: a Blizzard anunciou que há sempre uma Maré em Nahantu ou Skovos; um print do jogo de 24/12 às 10:09 confirma a que começou às 09:30
  const HELL = ["fractured", "scosglen", "steppes", "kehjistan", "hawezar"], HELL_PIN = [Date.UTC(2026, 11, 1, 18), 1];
  const BOSSES = ["Ashava", "Azmodan", "Morte Errante", "Avareza"];
  const ORDER = [0, 1, 1, 2, 2, 3, 3, 0, 0, 1, 1, 2, 2, 3, 0], BOSS_PIN = { at: Date.UTC(2026, 11, 1, 19, 30), i: 0 };
  // Legião: um lugar de um destes dois grupos, que se alternam, e um da expansão, em ordem fixa.
  // Conferido no print do jogo da Legião de 24/12 às 12:05: Haunted Wreckage e Viz-jun, como a regra dizia
  // O terceiro nome é o lugar no mapa, quando o evento se chama de outro jeito
  const SITES = [
    [["Kor Dragan", "fractured"], ["Carrowcrest Ruins", "scosglen"], ["Dilapidated Aqueducts", "kehjistan"], ["Alcarnus", "kehjistan"]],
    [["Haunted Wreckage", "hawezar"], ["Crusaders' Monument", "hawezar"], ["Norgoi Vigil", "steppes"], ["Temple of Rot", "steppes"]],
  ], SITE_PIN = Date.UTC(2026, 2, 18, 5, 20);
  const SITES_X = [["Siege of Chakhir Ruins", "nahantu", "Chakhir"], ["Of Souls and Spirits", "nahantu", "Viz-jun"], ["Cosmic Archives", "skovos"], ["Pirate Invasion", "skovos", "Cetos"]], SITE_X_PIN = Date.UTC(2026, 9, 24, 22);

  const steps = (from, to, every) => Math.round((to - from) / every);
  // Último começo até agora e o próximo
  const last = (k, now) => { const e = KINDS[k]; return e.at + Math.floor((now - e.at) / e.every) * e.every; };
  const next = (k, now) => last(k, now) + KINDS[k].every;
  // O que está acontecendo: { on, start, end } com o evento de agora ou o próximo
  function status(k, now) { const s = last(k, now), on = now < s + KINDS[k].len; return on ? { on, start: s, end: s + KINDS[k].len } : { on, start: next(k, now), end: next(k, now) + KINDS[k].len }; }

  // seen: o que a pessoa viu no mapa do jogo, { boss: { começo: { boss, region } }, hell: { começo: region }, hellx, legion }
  // O chefe visto acerta a ordem dali para a frente: vai para o lugar mais próximo que combina
  function bossPin(seen) {
    let pin = BOSS_PIN; const n = ORDER.length;
    for (const [at, x] of Object.entries(seen?.boss || {}).map(([a, x]) => [+a, x]).filter(([a, x]) => a >= BOSS_PIN.at && BOSSES.includes(x.boss)).sort((a, b) => a[0] - b[0])) {
      const want = mod(pin.i + steps(pin.at, at, KINDS.boss.every), n), b = BOSSES.indexOf(x.boss), far = (i) => Math.min(mod(i - want, n), mod(want - i, n));
      pin = { at, i: ORDER.map((_, i) => i).filter((i) => ORDER[i] === b).sort((p, q) => far(p) - far(q))[0] };
    }
    return pin;
  }
  // Uma Maré vista em outra região vale só para ela; duas seguidas com o mesmo desvio mudam a ordem
  function hellShift(seen) {
    const off = Object.entries(seen?.hell || {}).filter(([, r]) => HELL.includes(r)).sort((a, b) => a[0] - b[0]).map(([at, r]) => mod(HELL.indexOf(r) - HELL_PIN[1] - steps(HELL_PIN[0], +at, HOUR), 5)).slice(-2);
    return off.length === 2 && off[0] === off[1] ? off[0] : 0;
  }
  // Legião vista: { site, extra }, o lugar comum e o da expansão. Antes guardava só um nome
  const legionSeen = (v) => (typeof v !== "string" ? v || {} : SITES.flat().some((x) => x[0] === v) ? { site: v } : { extra: v });
  // Ícones da Legião vistos no mapa do jogo: de qual começo são. O jogo mostra alguns minutos antes; passados os primeiros
  // minutos, o que ainda aparece é da anterior. Devolve { start, v, now }; now: é a de agora ou a próxima, dá para guardar
  function legionOf(names, now, live) {
    const v = {}, s = status("legion", now), prev = s.start - KINDS.legion.every, group = (at) => { const d = detail("legion", at); return (!v.site || d.sites.some((x) => x[0] === v.site)) && (!v.extra || d.extra[0] === v.extra); };
    for (const n of names) { const k = legionSeen(n), [f] = Object.keys(k); if (v[f]) return null; v[f] = n; } // dois comuns ou dois da expansão não existem
    if (!names.length) return null;
    // Na tela ao vivo e perto da hora, o jogo vale mais que a regra. Em print, a regra diz se ele é antigo
    if (group(s.start) || (live && (s.on || s.start - now <= 12 * MIN))) return { start: s.start, v, now: true };
    return group(prev) ? { start: prev, v, now: false } : null;
  }
  // Onde e quem. sure: a pessoa viu no jogo; guess: previsão de um lugar só; senão regions são as possíveis
  function detail(k, start, seen) {
    const saw = seen?.[k]?.[start];
    if (k === "hell") return saw ? { regions: [saw], sure: true } : { regions: [HELL[mod(HELL_PIN[1] + steps(HELL_PIN[0], start, HOUR) + hellShift(seen), 5)]], guess: true };
    if (k === "hellx") return saw ? { regions: [saw], sure: true } : { regions: ["nahantu", "skovos"] };
    if (k === "boss") {
      const p = bossPin(seen), boss = saw?.boss || BOSSES[ORDER[mod(p.i + steps(p.at, start, KINDS.boss.every), ORDER.length)]];
      // A cada 4 aparições vem um segundo chefe, em Nahantu ou Skovos
      return { boss, bossSure: !!saw?.boss, regions: saw?.region ? [saw.region] : Object.keys(REGIONS).filter((r) => !REGIONS[r].x), sure: !!saw?.region, second: mod(start / 1000, 50400) === 10800, secondAt: saw?.second };
    }
    const v = legionSeen(saw), site = SITES.flat().find((x) => x[0] === v.site), far = SITES_X.find((x) => x[0] === v.extra), sites = site ? [site] : SITES[mod(steps(SITE_PIN, start, KINDS.legion.every), 2)];
    return { sites, regions: [...new Set(sites.map((x) => x[1]))], sure: !!site, extra: far || SITES_X[mod(steps(SITE_X_PIN, start, KINDS.legion.every), 4)], extraSure: !!far };
  }
  // Próximos começos em ordem, até tantas horas
  function coming(now, hours, kinds = Object.keys(KINDS)) {
    return kinds.flatMap((k) => { const out = []; for (let t = next(k, now); t < now + hours * HOUR; t += KINDS[k].every) out.push({ k, start: t }); return out; }).sort((a, b) => a.start - b.start);
  }
  // Avisos na hora de dar. want: { tipo: minutos antes, 0 = quando começar, null = não avisar }; done: chaves já avisadas.
  // Passou de 3 minutos (computador dormindo), não avisa mais.
  function due(now, want, done) {
    return Object.keys(KINDS).filter((k) => Number.isFinite(want[k])).map((k) => { const lead = want[k] * MIN, start = lead ? next(k, now) : last(k, now); return { k, start, key: k + start, late: now - (start - lead) }; })
      .filter((x) => x.late >= 0 && x.late < Math.min(3 * MIN, want[x.k] ? want[x.k] * MIN : Infinity) && !done.includes(x.key));
  }
  // Guarda o que ainda pode servir: dois dias, e o último chefe visto, que acerta a ordem
  function prune(seen, now) {
    const out = {}; for (const k of Object.keys(KINDS)) { const l = Object.entries(seen?.[k] || {}).sort((a, b) => a[0] - b[0]); out[k] = Object.fromEntries(l.filter(([t], i) => +t > now - 48 * HOUR || (k === "boss" && i === l.length - 1))); }
    // Altar que o jogo mostrou em cada Maré: { "hell" + começo: área }
    out.altar = Object.fromEntries(Object.entries(seen?.altar || {}).filter(([t]) => +t.replace(/\D+/, "") > now - 48 * HOUR));
    return out;
  }
  const span = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)), hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60); return hh ? `${hh} h ${String(mm).padStart(2, "0")} min` : mm >= 5 ? `${mm} min` : mm ? `${mm} min ${String(s % 60).padStart(2, "0")} s` : `${s} s`; };
  const api = { REGIONS, KINDS, BOSSES, SITES, SITES_X, HELL, last, next, status, detail, legionSeen, legionOf, coming, due, prune, span };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.EVENTS = api;
})(typeof self !== "undefined" ? self : this);
