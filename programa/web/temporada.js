"use strict";
// De quando são os dados do jogo. Eles podem chegar pela internet sem trocar o programa: veja dados.go e tools/dados.sh.
const TEMPORADA = {
  v: "202701011928", // versão dos dados, AAAAMMDDhhmm; tools/dados.sh escreve aqui
  n: 16, desde: "2026-12-01", // número e começo da temporada
  visto: "2026-12-30", // última conferência
  // O jogo recusa todo código de filtro de loot desde a virada da temporada. Corrigiram? É só trocar para false
  filtro: { quebrado: true, desde: "2026-12-01", visto: "2026-12-26" },
};
