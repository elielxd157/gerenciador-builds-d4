"use strict";
// Ícones do mapa, desenhados à mão no traço dos ícones do jogo. Cada um fica centrado em 0,0 e mede uns 30 por 30.
// Camadas: [forma, cor] pinta; [forma, cor, largura] risca, e com 1 no fim o risco também ganha contorno. O contorno escuro sai das mesmas formas.
const MAPART = (() => {
  const INK = "#14100e", BONE = "#fbf3e4", RED = "#b4181d", ROSE = "#ea6d70", CYAN = "#7df1fb", PALE = "#e6feff", DEEP = "#1f93a8";
  const N = (n) => String(Math.round(n * 100) / 100), at = (r, deg) => { const a = (deg * Math.PI) / 180; return `${N(r * Math.sin(a))} ${N(-r * Math.cos(a))}`; };
  const flip = (d) => d + d.replace(/([MLCQ])([^MLCQZ]*)/g, (_, c, v) => { let i = 0; return c + v.replace(/-?\d*\.?\d+/g, (n) => (i++ % 2 ? " " + n : " " + N(-n))); });
  const ring = (r, x = 0, y = 0) => `M${N(x - r)} ${y}A${r} ${r} 0 1 1 ${N(x + r)} ${y}A${r} ${r} 0 1 1 ${N(x - r)} ${y}Z`;
  // Estrela de pontas curvas, a moldura dos sussurros
  const burst = (n, r, dip, r2 = r) => { let d = "M" + at(r, 0); for (let i = 1; i <= n; i++) d += `Q${at(dip, (360 / n) * (i - 0.5))} ${at(i % 2 ? r2 : r, (360 / n) * i)}`; return d + "Z"; };
  // Pontas de lança em volta do anel dos teletransportes
  const spikes = (n) => Array.from({ length: n }, (_, i) => { const a = (360 / n) * i; return `M${at(10.6, a - 17)}L${at(16.6, a)} ${at(10.6, a + 17)}Z`; }).join("");
  const beads = (n, r, s) => Array.from({ length: n }, (_, i) => { const a = (((360 / n) * i) * Math.PI) / 180; return ring(s, N(r * Math.sin(a)) * 1, N(-r * Math.cos(a)) * 1); }).join("");
  const skull = (y, k = 1) => { const p = (l) => l.map((v, i) => (i % 2 ? N(v * k + y) : N(v * k))).join(" "); return { bone: `M${p([0, -5])}C${p([3.4, -5, 5, -2.8, 4.9, -0.2])}C${p([4.8, 1.4, 5, 2.8, 3.9, 3.6])}L${p([2.9, 4.4, 2.5, 7.4, 1.1, 6.5, 0, 7.8, -1.1, 6.5, -2.5, 7.4, -2.9, 4.4, -3.9, 3.6])}C${p([-5, 2.8, -4.8, 1.4, -4.9, -0.2])}C${p([-5, -2.8, -3.4, -5, 0, -5])}Z`, face: `M${p([-3.7, 0.2])}L${p([-0.9, 1.3, -1.5, 2.8, -3.1, 2.6])}ZM${p([3.7, 0.2])}L${p([0.9, 1.3, 1.5, 2.8, 3.1, 2.6])}ZM${p([0, 3])}L${p([0.8, 4.5, -0.8, 4.5])}Z` }; };
  const head = skull(3.6), low = skull(6.6, 0.92), GATE = "M-5.8 8V-2C-5.8-5.8-3.4-7.8 0-7.8S5.8-5.8 5.8-2V8M-8-2.2H8M-2.1-7V4.8M2.1-7V4.8M-5.8 3.4H5.8M-7.2 8H-4.4M4.4 8H7.2", DOME = "M-5.8 8V-2C-5.8-5.8-3.4-7.8 0-7.8S5.8-5.8 5.8-2V8L3.6 5.6 2 7 0 5.4-2 7-3.6 5.6Z";
  const FLAME = "M-.6-16.4C-.2-12.4 5.2-11.4 4.8-6.4C4.6-3.6 2.8-2.4 0-2.4S-4.6-3.6-4.8-6.6C-4.8-9.2-2.6-9.4-3.1-12-1.1-11.2-.2-13.4-.6-16.4Z", BOWL = flip("M0-1.4C-3-1.2-6-2.4-7-5.4C-7.8-1-6 2.2-2.4 3L0 3Z"), TAIL = "M-11 11.2L-4.8 9 0 14 4.8 9 11 11.2 4.4 13.4 0 16.6-4.4 13.4Z";
  const RINGS = [[ring(10.2), PALE, 1.5], [beads(3, 10.2, 1.1), DEEP]];
  const ART = {
    wp: [[ring(11.6) + spikes(3), CYAN], [ring(8.9), DEEP], ...RINGS, ["M0-9.6L8.3 4.8H-8.3Z", CYAN], ["M0-7.4L6.4 3.7H-6.4Z", "#2fb2c8"], ["M0-4.2L4.2 3H-4.2Z", "#fff"], ["M-5.2 7H5.2", PALE, 1.3]],
    city: [[ring(11.6) + spikes(6), CYAN], [ring(8.9), DEEP], ...RINGS, ["M-5.9-6.6H-3.7V-4.9H-1.1V-6.6H1.1V-4.9H3.7V-6.6H5.9V-1.6H4.6V6H1.7V2.4C1.7-.2-1.7-.2-1.7 2.4V6H-4.6V-1.6H-5.9Z", "#fff"]],
    altar: [["M-8 14.4L-6 10.4H6L8 14.4Z" + flip("M0 10.8L-3.6 10.8C-4.6 6.4-2.4 3.6-3 .6L-7.6 3.4-10.4 8.2C-11.4 2-9.4-1.6-5.2-3L-1.8-3.8 0-3.8Z"), "#a9423c"], [flip("M0-11.6C-3-11.8-5-10.6-7.4-10.8C-10-11.2-11.2-13-10.8-16.2C-12.8-13.4-13-9.8-10.6-7.8C-8.4-6.2-5.4-6.8-3.2-6.6L-2-3.6 0-1.6Z"), "#f7dccb"], ["M-2-7.2L-.6-6.4M2-7.2L.6-6.4M0 1.6V9M-2.4 3L0 5 2.4 3", INK, 0.9]],
    relic: [["M-6.6 13V-7.6C-6.6-12 -3.4-14 0-14S6.6-12 6.6-7.6V13Z", "#d8b46a"], ["M-9 13.4H9V10.4H-9Z", "#a9834a"], ["M0-9.8V6M-3.4-5.6H3.4M-3.4-1H3.4M-2.4 3.4H2.4", INK, 1.2], [ring(1.9, 0, -9.4), "#fff2c4"]],
    camp: [[flip("M-7-10.4L-5.6-12-5.6 9.6-6.4 11-7 9.6Z") + "M-7.4 1L-6.6-4.6-4.8-3.8-3.8-8.8-2-5.4 0-9.8 2-5.4 3.8-8.8 4.8-3.8 6.6-4.6 7.4 1C5.4-1.6 3-3 0-3S-5.4-1.6-7.4 1Z", "#f2454b"], [flip("M-6.4 1.6C-10 .4-12.2-3-12.8-10.6M-11.6-4.4L-9.2-11.2M-9.8-.4L-12.6 2.8"), "#f2454b", 1.7, 1], [head.bone, "#ff5a5f"], [head.face, INK]],
    lair: [[DOME, "#2b2320"], [GATE, BONE, 1.7, 1], ["M0-17.4L1.7-12.4 9-11.7 3-9.6 4.4-6.4 0-8.2-4.4-6.4-3-9.6-9-11.7-1.7-12.4Z", BONE], [ring(0.9, 0, -10.8), INK]],
    dgn: [[DOME, "#2b2320"], [GATE, BONE, 1.7, 1]],
    cellar: [["M-8.6 7.4L-6-5.4H6L8.6 7.4Z", "#c89b67"], ["M-3.4 7L-2.4-5M3.4 7L2.4-5M0 7.2V-5.2", "#5b3b20", 1.1], ["M-8.2 4.2H8.2M-6.9-2H6.9", "#fbe2b8", 1.5], [ring(1.7, 0, 1.2), INK, 0.9]],
    shop: [[ring(10.8), "#6d4fa8"], [ring(8.6), "#d9c6ff", 1.4], ["M-5.4-3.4C-3-6.8 3-6.8 5.4-3.4L3 5.4C1.6 7.4-1.6 7.4-3 5.4Z", "#efe6ff"], ["M-3.6-1.8L-.8-.6M3.6-1.8L.8-.6M-1.7 3.4C-.6 4.4.6 4.4 1.7 3.4", INK, 1.3]],
    under: [[burst(6, 17, 9.6), ROSE], [burst(6, 15.4, 9), "#ffb6b2", 0.9], [FLAME + BOWL + TAIL + low.bone, INK, 2.2], [FLAME, BONE], [TAIL, BONE], [BOWL, INK, 1.6], [BOWL, BONE], [low.bone, INK, 1.6], [low.bone, BONE], ["M0-10C1.6-7.8 2.2-6.4 0-4.4-2.2-6.2-1.4-7.8 0-10Z" + low.face, INK]],
    pit: [["M-8.6 14L-6.4 9.4H6.4L8.6 14Z", "#8a7a63"], ["M0-16L4.4-11.4 5.4 9.6H-5.4L-4.4-11.4Z", "#e9dcc0"], ["M0-10.6L2.2-6.6 0-2.6-2.2-6.6Z", RED], ["M0 0V6.4M-2.4 1.6H2.4M-2 4.6H2", INK, 1.1]],
    train: [["M-1.2 3H1.2V14H-1.2ZM-5.6 14.6L-4.4 12.2H4.4L5.6 14.6Z", "#a07a4d"], ["M-11-5.4H11V-2.4H-11Z", "#c79a63"], ["M-4.6-6.6H4.6L3.6 6H-3.6Z", "#e8cf9c"], [ring(4.2, 0, -11), "#e8cf9c"], [ring(2.9, 0, -1), RED, 1.3], [ring(0.9, 0, -1), RED]],
    arena: [[burst(8, 16.8, 9.4, 18), RED], [burst(8, 15, 8.9, 16), "#ef5257", 0.9], ["M0-9.4L9.4 0 0 9.4-9.4 0Z", BONE], [["-7-7", "7-7", "7 7", "-7 7"].map((c) => `M${c}m0-1.7l1.7 1.7-1.7 1.7-1.7-1.7Z`).join(""), BONE], ["M0-6L6 0 0 6-6 0Z", INK, 1.5], [ring(1), INK]],
    legion: [[burst(6, 18.4, 10.6), ROSE], [burst(6, 16.6, 10), "#ffb6b2", 0.9], [ring(9.4), BONE], [beads(3, 11.4, 2), BONE], [ring(5.4), "#c43c44"], ["M-3.6-5.4L-2-2.6 0 1.4 2-2.6 3.6-5.4Z", BONE]],
    maiden: [["M0-15L1.9-12.8 .9-10.8V-8.4H4.8V-6.2H1.9V8L0 11.6-1.9 8V-6.2H-4.8V-8.4H-.9V-10.8L-1.9-12.8Z" + flip("M-3 9C-6 9.4-7.4 9-9.4 11C-9.6 7.6-9.4 5.4-7.8 3.4L-7.4 5C-7.2 1.8-7.6-.4-6-3.4C-5.8.2-4.6 1-4.4 3.4L-3.4 1.6C-2.8 4.4-2.6 6.4-3 9Z"), "#f0383d"]],
    dot: [[ring(3.3), BONE]],
  };
  // Dois passos: primeiro o contorno de tudo, depois as cores por cima
  const make = (k) => { const l = ART[k], solid = l.filter((s) => s[2] === undefined).map((s) => s[0]).join(""), g = svg("g", { id: "mi-" + k });
    g.append(svg("path", { d: solid, class: "edge" }), ...l.filter((s) => s[3]).map((s) => svg("path", { d: s[0], class: "edge line", style: `--w:${s[2]}` })), ...l.map(([d, c, w]) => svg("path", w === undefined ? { d, fill: c } : { d, fill: "none", stroke: c, "stroke-width": w, "stroke-linecap": "round", "stroke-linejoin": "round" }))); return g; };
  let ready = false;
  // Os desenhos entram uma vez só na página; cada ponto do mapa apenas aponta para o seu
  function put() { if (ready) return; ready = true; document.body.append(svg("svg", { width: 0, height: 0, class: "mapart", "aria-hidden": "true" }, svg("defs", {}, ...Object.keys(ART).map(make)))); }
  return { ART, has: (k) => k in ART, use: (k, cls = "dot") => { put(); return svg("use", { href: "#mi-" + k, class: cls }); }, icon: (k, size = 26) => { put(); return svg("svg", { viewBox: "-19 -19 38 38", width: size, height: size, class: "mi", "aria-hidden": "true" }, svg("use", { href: "#mi-" + k })); } };
})();
