"use strict";
const test = require("node:test"), assert = require("node:assert"), path = require("path");
const K = require("../web/saber.js"), cat = require("../web/catalog.json");
const list = K.prepare([
  ...cat.uniques.map((x) => ({ kind: "unique", x, n: x.e === "Harlequin Crest" ? [x.p, x.e, "Shako"] : [x.p, x.e], alone: true })),
  ...cat.aspects.map((x) => ({ kind: "aspect", x, n: [x.p, x.e] })),
  ...cat.skills.filter((s) => s.c === 0).map((x) => ({ kind: "skill", x, n: [x.p, x.e] , alone: true })),
]);
const names = (q) => K.cited(q, list).map((o) => o.kind + ":" + o.x.e);
test("nomes citados na pergunta, com acento faltando, erro de digitação e em inglês", () => {
  for (const [q, want] of [
    ["onde eu consigo o brasao da arlequim?", "unique:Harlequin Crest"], ["Shako vale a pena?", "unique:Harlequin Crest"], ["harlequin crest dropa onde", "unique:Harlequin Crest"],
    ["como funciona o açoite do arco", "skill:Arc Lash"], ["coloco ponto em bola de fgo?", "skill:Fireball"], ["o que faz nevasca", "skill:Blizzard"], ["o que faz o aspecto Covarde?", "aspect:" + cat.aspects.find((x) => x.p === "Covarde").e],
  ]) assert.ok(names(q).includes(want), `${q}: ${names(q)}`);
});
test("pergunta comum não vira nome do jogo", () => {
  for (const q of ["o que eu faço agora?", "qual peça minha é a mais fraca?", "que horas é o próximo chefe mundial?", "posso vender o que tenho no inventário?", "como eu subo de nível mais rápido?", "essa bota é boa?", "sou covarde demais para esse chefe"]) assert.deepEqual(names(q), [], q);
});
test("assuntos e espaços do corpo", () => {
  const has = (q, ...t) => { for (const k of t) assert.ok(K.topics(q).includes(k), `${q}: falta ${k} em ${K.topics(q)}`); };
  has("O que eu faço agora?", "next"); const not = (q, ...t) => { for (const k of t) assert.ok(!K.topics(q).includes(k), `${q}: sobra ${k}`); };
  not("Quando é o próximo chefe mundial?", "next", "boss"); not("onde coloco o próximo ponto?", "next"); not("o que falta na minha luva?", "next"); has("como melhoro minha build?", "gear"); has("o que falta para a build?", "gear");
  assert.deepEqual(K.events("quando é o próximo chefe mundial?"), ["boss"]); assert.deepEqual(K.events("que evento tem agora?"), ["hell", "hellx", "boss", "legion"]);
  const ask = (q, ...l) => assert.deepEqual(K.asks(q), l, q);
  ask("O que eu faço agora?", "next"); ask("quando é o próximo chefe mundial?", "events"); ask("esse item presta?", "item"); ask("posso vender essa bota?", "item"); ask("o que falta na minha luva?", "gear"); ask("Qual peça minha é a mais fraca?", "gear"); ask("O que posso vender?", "sell");
  ask("que chefe eu enfrento?", "boss"); ask("em que gasto meus óbolos?", "obol"); ask("quais glifos eu uso?", "paragon"); ask("onde coloco o próximo ponto?", "skills"); ask("qual mercenário eu contrato?", "merc"); ask("quais encantamentos eu uso?", "mech");
  for (const q of ["por que a luva é a pior?", "como subo de nível mais rápido?", "como mato a Ashava?", "vale mais a pena maré ou legião?", "me explica a excelência", "obrigado", "qual o sentido da vida?"]) ask(q);
  has("Que horas começa a Maré Infernal?", "events"); has("quando é a próxima legião", "events"); has("Esse item presta?", "item"); has("vale a pena guardar essa bota?", "item", "gear", "sell");
  has("onde consigo o Brasão da Arlequim", "boss"); has("quais glifos eu uso?", "paragon"); has("onde coloco o próximo ponto?", "skills"); has("em que gasto meus óbolos", "obol"); has("qual mercenário eu contrato?", "merc"); has("o que posso vender?", "sell");
  assert.deepEqual(K.slots("o que falta na minha luva e no anel?"), ["gloves", "ring1", "ring2"]); assert.deepEqual(K.slots("oi"), []);
  assert.ok(K.follows("e onde fica?")); assert.ok(K.follows("por quê?")); assert.ok(!K.follows("o que eu preciso fazer para melhorar o meu equipamento?"));
});

// Perguntas de jogadores que já receberam resposta sem sentido
const G = require("node:vm").runInNewContext(require("fs").readFileSync(path.join(__dirname, "../web/guia-jogo.js"), "utf8") + "\nGUIA"), all = K.prepare([...cat.uniques.map((x) => ({ kind: "unique", x, n: [x.p, x.e], alone: true })), ...cat.aspects.map((x) => ({ kind: "aspect", x, n: [x.p, x.e] })), ...cat.runes.map((x) => ({ kind: "rune", x, n: [x.p, x.e] })), ...cat.skills.map((x) => ({ kind: "skill", x, n: [x.p, x.e], alone: true }))]);
test("palavra comum não vira nome de item, aspecto ou runa", () => {
  for (const q of ["o que é suplício", "o que é têmpera", "o que é códice do poder", "como funciona a maré", "o que faço primeiro", "qual a segunda peça que eu troco", "como faço planos de guerra", "como entro na masmorra do pesadelo", "como melhorar minha defesa", "quando eu troco de build", "qual espada eu uso", "qual a runa que eu uso", "o que é vulnerável", "como upar mais rápido", "to sem armadura", "como aumento meu ataque", "quando libera excelência"]) assert.deepEqual(K.cited(q, all).map((o) => o.x.p), [], q);
  for (const [q, n] of [["qual o valor de uma runa de jah no diablo trade ?", "Jah"], ["jah", "Jah"], ["preço da runa bac", "Bac"], ["o que faz o aspecto da maré", "da Maré"], ["qual o efeito da runa que", "Que"]]) assert.ok(K.cited(q, all).some((o) => o.x.p === n), q);
});
test("o que a pessoa quer", () => {
  for (const [q, w] of [["qual o valor de uma runa de jah no diablo trade ?", "price"], ["quanto ta valendo o shako", "price"], ["jah vale quanto", "price"], ["qual a runa mais cara", "price"], ["que runa vale mais", "price"], ["por quanto eu vendo essa bota", "price"], ["oi", "hi"], ["valeu", "thanks"], ["o que você sabe fazer?", "who"], ["qual a melhor build de mago", "tier"], ["quando sai a próxima temporada", "season"],
    ["qual a rotação de habilidades", "order"], ["minha build ta boa?", "status"], ["que nivel eu to", "status"], ["por que eu to morrendo muito", "hurt"], ["qual resistência minha está fraca?", "hurt"], ["minha armadura está baixa?", "hurt"], ["qual peça minha é a mais fraca?", ""], ["to dando pouco dano", "weak"], ["como upar mais rápido", "xp"], ["qual o melhor lugar pra farmar xp", "xp"], ["onde farmar ouro", "gold"], ["quando eu passo pra próxima etapa", "stage"], ["devo continuar nessa build ou trocar?", "stage"], ["como mato a Ashava", "fight"], ["me explica como a minha build funciona", "build"],
    ["o que eu faço agora?", ""], ["que chefe eu enfrento?", ""], ["o que falta na minha luva?", ""], ["vale a pena guardar essa bota?", ""], ["quando é o próximo chefe mundial?", ""], ["quais glifos eu uso?", ""], ["onde consigo o Brasão da Arlequim", ""]]) assert.equal(K.intent(q), w, q);
});
test("guia do jogo: acha o assunto e só explica quando pedem", () => {
  const g = (q) => K.guide(q, G)[0]?.t || "";
  for (const [q, t] of [["o que é suplício", "SUPLÍCIO"], ["como faço têmpera", "TÊMPERA"], ["onde fica o ferreiro", "FERREIRO"], ["o que é códice do poder", "CÓDICE DO PODER"], ["como funciona a excelência", "EXCELÊNCIA"], ["o que é maré infernal", "MARÉ INFERNAL"], ["quantas runas eu posso usar", "RUNAS"], ["como entro na masmorra do pesadelo", "MASMORRAS DO PESADELO"], ["qual o sentido da vida", ""]]) assert.equal(g(q), t, q);
  for (const q of ["o que é suplício", "como faço têmpera", "me explica a excelência", "como entro no fosso", "como a legião funciona"]) assert.ok(K.tells(q), q); for (const q of ["quais glifos eu uso?", "onde tá a maré", "por que a luva é a pior?", "como mato a Ashava"]) assert.ok(!K.tells(q), q);
  for (const x of G) { assert.ok(x.re.source && x.t && x.l.length, x.t); assert.ok(x.l.join("\n").length < 620, "comprido demais para o aviso: " + x.t); assert.ok(!(x.at >= x.l.length), x.t); }
});
test("assuntos, com as perguntas que saíam trocadas", () => {
  const ask = (q, ...l) => assert.deepEqual(K.asks(q), l, q);
  ask("quanto tempo falta pra legião", "events"); ask("quanto tempo dura a build"); ask("quanto tempo dura o elixir"); ask("quando é o próximo?", "events"); ask("que horas é o boss", "events"); assert.deepEqual(K.events("que horas é o boss"), ["boss"]); ask("vale a pena trocar meu elmo?", "gear"); ask("esse anel é melhor que o meu?", "item"); ask("guardo ou vendo?", "item"); ask("posso desmanchar isso", "item"); ask("quais aspectos a build usa", "uses"); ask("quais runas eu uso", "uses"); ask("o que eu tenho no inventario", "sell"); ask("coloco ponto onde", "skills");
  assert.ok(!K.open("como consigo o brasão da arlequim")); assert.ok(K.open("como subo de nível")); assert.ok(K.picks("maré ou fosso?")); assert.ok(!K.picks("como abre o suplício"));
});

test("falando de compra ou venda, o nome da runa basta", () => {
  const cat = JSON.parse(require("node:fs").readFileSync(require("node:path").join(__dirname, "../web/catalog.json"), "utf8")), l = K.prepare(cat.runes.map((x) => ({ kind: "rune", x, n: [x.p, x.e] })));
  const names = (t) => K.cited(t, l).map((o) => o.x.p);
  assert.deepEqual(names("jah vale quanto"), ["Jah"]); assert.deepEqual(names("quanto custa bac"), ["Bac"]);
  for (const t of ["quanto vale esse item que eu achei", "vale mais que cem mil?", "que tal vender o elmo"]) assert.deepEqual(names(t), [], t);
});
