"use strict";
// Sons dos alarmes, feitos na hora pelo próprio navegador da janela: não há arquivo de som.
const SOUND_NAMES = { sino: "Sino", trompa: "Trompa de guerra", tambor: "Tambor", toque: "Toque curto" };
let audio = null;
// Uma nota: parciais (vezes a frequência, força), duração e tipo de onda
function tone(out, at, hz, secs, { parts = [[1, 1]], wave = "sine", rise = 0.005, drop = 1, cut = 0 } = {}) {
  let to = out; if (cut) { to = audio.createBiquadFilter(); to.type = "lowpass"; to.frequency.value = cut; to.connect(out); }
  for (const [m, g] of parts) {
    const o = audio.createOscillator(), v = audio.createGain(); o.type = wave; o.frequency.setValueAtTime(hz * m, at); if (drop !== 1) o.frequency.exponentialRampToValueAtTime(hz * m * drop, at + secs * 0.5);
    v.gain.setValueAtTime(0.0001, at); v.gain.exponentialRampToValueAtTime(g, at + rise); v.gain.exponentialRampToValueAtTime(0.0001, at + secs / Math.sqrt(m)); o.connect(v).connect(to); o.start(at); o.stop(at + secs + 0.05);
  }
}
const SOUND_PLAY = {
  sino: (o, t) => { for (const d of [0, 1.1]) tone(o, t + d, 392, 2.2, { parts: [[0.5, 0.25], [1, 0.5], [1.19, 0.2], [2, 0.22], [2.74, 0.12], [3.76, 0.06]] }); },
  trompa: (o, t) => { tone(o, t, 146.8, 0.7, { wave: "sawtooth", rise: 0.09, cut: 900, parts: [[1, 0.42], [1.5, 0.16]] }); tone(o, t + 0.55, 220, 1.7, { wave: "sawtooth", rise: 0.12, cut: 1200, parts: [[1, 0.42], [1.5, 0.18]] }); },
  tambor: (o, t) => { for (const d of [0, 0.32, 0.64, 1.15]) tone(o, t + d, d > 1 ? 82 : 98, 0.55, { drop: 0.45, parts: [[1, 0.95], [2.3, 0.2]] }); },
  toque: (o, t) => { for (const [d, hz] of [[0, 880], [0.16, 1174.7]]) tone(o, t + d, hz, 0.35, { parts: [[1, 0.5], [2, 0.12]] }); },
};
// Toca e devolve true. Sem saída de som ou com o som barrado pela janela, devolve false, e o aviso usa o som do Windows
async function playSound(kind, vol) {
  if (!SOUND_PLAY[kind] || !(vol > 0)) return true; // escolheu não ouvir
  try {
    audio ||= new AudioContext(); if (audio.state !== "running") await Promise.race([audio.resume(), new Promise((r) => setTimeout(r, 400))]); if (audio.state !== "running") return false;
    const out = audio.createGain(); out.gain.value = 0.9 * Math.min(1, vol / 100) ** 1.6; out.connect(audio.destination); SOUND_PLAY[kind](out, audio.currentTime + 0.03);
    // Parada, a saída de som não gasta nada
    clearTimeout(playSound.t); playSound.t = setTimeout(() => audio.suspend().catch(() => {}), 6000); return true;
  } catch (e) { console.error(e); audio = null; return false; }
}
