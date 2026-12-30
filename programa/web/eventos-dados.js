"use strict";
// Quando e em que ordem vêm os eventos. É o que muda com a temporada; a conta fica em eventos.js.
// Regras do projeto d4-tracker (RadMageIRL, licença MIT), conferidas no jogo na temporada 16, em 02/12/2026.
(function (root) {
  const MIN = 6e4, HOUR = 36e5;
  const EVDATA = {
    // at: um começo conhecido. len: a Maré tem fim certo; chefe e Legião só aparecem como "agora" por alguns minutos
    KINDS: {
      hell: { n: "Maré Infernal", every: HOUR, len: 55 * MIN, at: Date.UTC(2026, 11, 1, 18) },
      hellx: { n: "Maré Infernal da expansão", every: HOUR, len: 55 * MIN, at: Date.UTC(2026, 11, 1, 17, 30) },
      boss: { n: "Chefe mundial", every: 210 * MIN, len: 15 * MIN, at: Date.UTC(2026, 9, 24, 4) },
      legion: { n: "Legião", every: 25 * MIN, len: 5 * MIN, at: Date.UTC(2026, 9, 24, 2) },
    },
    // hellx: a Blizzard anunciou que há sempre uma Maré em Nahantu ou Skovos; um print do jogo de 24/12 às 10:09 confirma a que começou às 09:30
    HELL: ["fractured", "scosglen", "steppes", "kehjistan", "hawezar"], HELL_PIN: [Date.UTC(2026, 11, 1, 18), 1],
    BOSSES: ["Ashava", "Azmodan", "Morte Errante", "Avareza"],
    ORDER: [0, 1, 1, 2, 2, 3, 3, 0, 0, 1, 1, 2, 2, 3, 0], BOSS_PIN: { at: Date.UTC(2026, 11, 1, 19, 30), i: 0 },
    // De quantos em quantos segundos vem um segundo chefe, e em que ponto dessa volta
    SECOND: [50400, 10800],
    // Legião: um lugar de um destes dois grupos, que se alternam, e um da expansão, em ordem fixa.
    // Conferido no print do jogo da Legião de 24/12 às 12:05: Haunted Wreckage e Viz-jun, como a regra dizia
    // O terceiro nome é o lugar no mapa, quando o evento se chama de outro jeito
    SITES: [
      [["Kor Dragan", "fractured"], ["Carrowcrest Ruins", "scosglen"], ["Dilapidated Aqueducts", "kehjistan"], ["Alcarnus", "kehjistan"]],
      [["Haunted Wreckage", "hawezar"], ["Crusaders' Monument", "hawezar"], ["Norgoi Vigil", "steppes"], ["Temple of Rot", "steppes"]],
    ], SITE_PIN: Date.UTC(2026, 2, 18, 5, 20),
    SITES_X: [["Siege of Chakhir Ruins", "nahantu", "Chakhir"], ["Of Souls and Spirits", "nahantu", "Viz-jun"], ["Cosmic Archives", "skovos"], ["Pirate Invasion", "skovos", "Cetos"]], SITE_X_PIN: Date.UTC(2026, 9, 24, 22),
  };
  if (typeof module !== "undefined" && module.exports) module.exports = EVDATA; else root.EVDATA = EVDATA;
})(typeof self !== "undefined" ? self : this);
