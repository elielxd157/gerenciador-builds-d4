"use strict";
// O que a pergunta quer saber: assuntos, espaços do corpo e nomes do jogo citados. Só contas, sem tela.
(function (root) {
  const fold = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const words = (s) => fold(s).match(/[a-z0-9]+/g) || [];
  const SMALL = new Set("a o as os um uma de do da dos das e em no na nos nas ao aos com por para que the of".split(" "));
  // Letras trocadas entre duas palavras, até o limite
  function off(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i]; let low = i;
      for (let j = 1; j <= b.length; j++) { next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])); low = Math.min(low, next[j]); }
      if (low > max) return max + 1;
      row = next;
    }
    return row[b.length];
  }
  // long: em nome de várias palavras, uma palavra curta também pode ter uma letra errada. A primeira letra tem de bater: "funciona" não é Puncionar
  const same = (a, b, long) => a === b || (b.length >= (long ? 4 : 5) && a[0] === b[0] && off(a, b, b.length >= 9 ? 2 : 1) <= (b.length >= 9 ? 2 : 1));

  // Palavras do dia a dia que também estão em nomes do jogo: "o que faço primeiro" não é o Primeiro Fôlego
  const COMMON = new Set(("abismo aberto acordo agulha alegria aliancas amanhecer ancestrais anonimo aperto artesao assassino augurio avanco banido batalha botina branca breath cacada cancao cascos castigo catalisador catedral ceifar celeste chamas chute companhia companion condenar condutor contorcida corrente corvos couraca couros crescent criadora declinio demonio desprezo destino destruidor devocao drinker emblema emissario endless escuro espada espinha estelar estrela estrelas excedente explorador ferida folego fortaleza furador garra garras gemeos golpes grande guerra harmonia herdeiro hunger hunter imortal infinita infinite infinito inscricao inspiracao investida janelas julgamento justica lealdade legacy legado linhagem lobos longing loucura lutador martelo mascara medalhao memoria memory midnight mother mundos needle nightmare noturno orfaos palavra parede partida passada passaro pendant perdicao perdida peregrinante pesadelo pingente poderio poderoso portao potencial potential praga prayer pregos presas presente primeiro primes protection protetor punhal queimadura raiva rastro reliquia resistente resolve retorcido revolta rugido ruptura sabotador salto salva sangrenta sanguinario second segunda selvagem semente senhor sermao sombras stride strike strikes supremos surra tempest terceira thousand torment tormenta trance trapaca trickery triumph triunfo troco trombeta trovao vermelha vigilia vision vorazes suplicio " +
    "acclamation accord battle beating bracers breeches dagger defesa emblem judgment justice leathers loyalty madness mighty shadow familiar o " +
    "escudo shield armadura lamina laminas congelado eletrica eletricidade correntes currents congelamento profundo freeze frozen debilitante venenoso venenosa veneno poison tempestade ataque explosao explosion explodir chamado rapido disparo sombra flecha flechas arrows arremesso fumaca espirito spirit exercito mortos prisao prison guerreiro warrior esmagadora rochas contra divina divine monstro terror fallen command mortal poderosa ground double knives falling charge chains evocacoes desafiador reforcado cadaver criatura").split(" "));
  const real = (w) => w.filter((t) => !SMALL.has(t));
  // names: [{ kind, x, n: [nomes], alone }]. alone: nome de uma palavra só vale sozinho; senão precisa do tipo por perto ("aspecto Covarde")
  function prepare(names) {
    const list = names.map((o) => ({ ...o, w: o.n.map(words).filter((w) => w.length) })), seen = new Map();
    // Palavra que só um nome tem: citar "Arlequim" basta para o Brasão da Arlequim
    for (const o of list) for (const t of new Set(o.w.flat())) if (t.length >= 6 && !COMMON.has(t)) seen.set(t, seen.has(t) && seen.get(t) !== o ? null : o);
    for (const [t, o] of seen) if (o && o.w.some((w) => w.includes(t) && real(w).length > 1)) (o.rare ||= []).push(t);
    return list;
  }
  const HINT = { aspect: /aspect/, unique: /unic|item|peca/, skill: /habilid|skill|ponto|grau/, rune: /runa/, merc: /mercen|reforco/ };
  // Os nomes citados, do mais certo para o menos
  // "jah vale quanto": falando de compra ou venda, o nome da runa basta. Estas são também palavras do português
  const DEAL = /\b(val(e|em|endo|or)|cust\w+|precos?|trade|compr\w+|vend\w+)\b/, PLAIN = new Set(["que", "cem", "tal", "tam", "ton", "gar", "met", "ner"]);
  function cited(question, list, max = 3) {
    const q = words(question), hits = [], near = (o, i) => !!HINT[o.kind] && q.slice(Math.max(0, i - 3), i).some((t) => HINT[o.kind].test(t));
    for (const o of list) {
      let best = null;
      for (const w of o.w) {
        const key = w.filter((t) => !SMALL.has(t)).join("").length;
        for (let i = 0; i + w.length <= q.length; i++) {
          let exact = 0; if (!w.every((t, j) => { if (q[i + j] === t) exact++; return same(q[i + j], t, w.length > 1 && key >= 8); })) continue;
          // Nome de uma palavra só ("da Maré", "Troco", "Jah") precisa do tipo por perto, ou ser a pergunta inteira
          const one = real(w); if (!one.length && !(near(o, i) && i + w.length === q.length)) continue; // a runa Que não é o "que" da frase
          if (one.length === 1 && (!o.alone || one[0].length < 5 || COMMON.has(one[0])) && !near(o, i) && real(q).length > 1 && !(o.kind === "rune" && !PLAIN.has(one[0]) && DEAL.test(q.join(" ")))) continue;
          const s = key * 10 + exact; if (!best || s > best.s) best = { o, s, at: i, to: i + w.length };
        }
      }
      if (!best && o.rare) for (const t of o.rare) { const i = q.indexOf(t); if (i >= 0 && (o.kind !== "aspect" || near(o, i))) best = { o, s: t.length, at: i, to: i + 1 }; }
      if (best) hits.push(best);
    }
    const out = [];
    for (const h of hits.sort((a, b) => b.s - a.s)) if (out.length < max && !out.some((k) => h.at < k.to && k.at < h.to && k.s > h.s)) out.push(h);
    return out.map((h) => h.o);
  }

  const SLOT = [
    [/^(elmos?|capacetes?)$/, ["helm"]], [/^(peitoral|peitorais|armaduras?|torso)$/, ["chest"]], [/^luvas?$/, ["gloves"]], [/^calcas?$/, ["pants"]], [/^botas?$/, ["boots"]],
    [/^(amuletos?|colar|colares)$/, ["amulet"]], [/^(anel|aneis)$/, ["ring1", "ring2"]], [/^(armas?|espadas?|machados?|macas?|cajados?|varinhas?|adagas?|arcos?|bestas?|foices?|gladios?)$/, ["weapon"]],
    [/^(escudos?|focos?|totens|totem|secundaria)$/, ["offhand"]], [/^(talisma|talismas|charms?|selos?)$/, ["charm", "seal"]],
  ];
  const slots = (question) => [...new Set(words(question).flatMap((w) => SLOT.find(([r]) => r.test(w))?.[1] || []))];

  const TOPIC = {
    events: /\b(eventos?|mare|helltide|legiao|legion|chefe (mundial|do mundo)|boss mundial|world ?boss|ashava|azmodan|avareza|morte errante)\b|\b(que horas|quando|quanto tempo)\b.*\b(chefe|boss|proxim[oa]$|comeca$)/,
    next: /\b(o que (e que )?(eu )?(faco|fazer|devo fazer|posso fazer|tenho que fazer|tem pra fazer)|proximos? passos?|priorida\w*|por onde|me ajud\w*|dicas?|recomenda\w*)\b/,
    item: /\b(ess[ea]|est[ea]|dess[ea]|dest[ea]|ness[ea]|nest[ea]) (item|peca|elmo|peitoral|armadura|luvas?|calcas?|botas?|anel|amuleto|colar|arma|escudo|foco|talisma|drop|unico|lendario)\b|\b(ultimo item|vale a pena|presta|serve pra|serve para|(e|eh) (bom|boa)|guard[oa]r?( isso)?|equip[oa]( isso)?|(vend\w+|desmanch\w+|us[oa]r?|equipar|jog\w+ fora|troc\w+) isso|acabei de (achar|pegar|dropar))\b/,
    sell: /\b(vend\w+|desmanch\w+|recicl\w+|lixo|inventario|mochila|bau|guard[oa]r?|jogar fora)\b/,
    gear: /\b(equipament\w*|equip\w*|falta\w*|melhor(o|ar|ia|ias)|pecas?|gear|itens|item|fraca|fraco|pior|afixos?|temper\w*|encant(ar|o|e)|poder do item|reciclar)\b/,
    skills: /\b(habilidades?|skills?|pontos?|arvore|upar|graus?|aprimoramentos?|nivel|niveis|leveling)\b/,
    paragon: /\b(excelencia|paragon|tabuleiros?|glifos?)\b/,
    merc: /\b(mercenari[oa]s?|reforco)\b/,
    mech: /\b(encantamentos?|bencao|bencaos|bencoes|tecnica|especializac\w+|livro dos mortos|salao|juramento|estilhacos? de alma)\b/,
    boss: /\b(chefes?|boss|bosses|chaves?|covil|covis|farm\w*|sigilo|costelinhas?|drop\w*|cai|caem|consigo|conseguir|onde (acho|encontro|pego|fica))\b/,
    obol: /\b(obol\w*|curiosidades?|provedor)\b/,
    log: /\b(mudou|mudei|mudancas?|historico|evolui\w*|progress\w*|hoje|ontem)\b/,
    sets: /\b(quais|qual|que|quant[oa]s?|falta\w*|tenho|meus?|liga\w*|ativ\w+)\b.*\bconjuntos?\b|\bconjuntos?\b.*\b(falta\w*|tenho|liga\w*|ativ\w+)\b/,
    uses: /\b(quais|qual|que)\b.*\b(aspectos|(itens )?unicos|runas?)\b.*\b(build|uso|usar|usa|pede|preciso|precisa|falta\w*|coloco|ponho)\b/,
  };
  function topics(question) {
    // "chefe mundial" é evento, não chefe de covil
    const q = words(question).join(" "), rest = q.replace(/\b(chefes? (mundia(l|is)|do mundo)|boss mundial|world ?boss)\b/g, ""), out = Object.keys(TOPIC).filter((k) => TOPIC[k].test(k === "boss" ? rest : q));
    if (slots(question).length && !out.includes("gear")) out.push("gear");
    return out;
  }
  const EVENT = { boss: /mundia|chefe do mundo|world ?boss|ashava|azmodan|avareza|morte errante|\b(que horas|quando|quanto tempo)\b.*\b(chefe|boss)\b/, legion: /legi/, hell: /\bmare\b|helltide/ };
  const events = (question) => { const q = words(question).join(" "), l = Object.keys(EVENT).filter((k) => EVENT[k].test(q)); return (l.length ? l : ["hell", "boss", "legion"]).flatMap((k) => (k === "hell" ? ["hell", "hellx"] : k)); };
  // Perguntas que o programa responde sozinho, exatas e na hora. O resto fica para a IA
  const ASK = {
    next: TOPIC.next, events: TOPIC.events, item: TOPIC.item, sell: /\b(vend\w+|desmanch\w+|recicl\w+|lixo|jogar fora|inventario|mochila)\b/,
    gear: /\b(frac[ao]s?|pior(es)?|falta\w*|trocar|troco|melhor(o|ar)|proxim[oa]s? (item|peca)|(o que|qual|quais).* us(o|ar)|equipamento)\b/,
    skills: /\b(onde|qual|quais|que|proximo|quantos)\b.*\b(pontos?|habilidades?|aprimoramentos?)\b|\bpontos?\b.*\bonde\b/, paragon: /\b(quais|qual|que|proximo|quantos)\b.*\b(glifos?|tabuleiros?|excelencia|paragon)\b/,
    merc: /\b(quais|qual|que|quem)\b.*\b(mercenari[oa]s?|reforco)\b/, mech: /\b(quais|qual|que|quando|quantos)\b.*\b(encantamentos?|bencaos?|bencoes|tecnica|especializac\w+|livro dos mortos|juramento|estilhacos?)\b/,
    boss: /\b(quais|qual|que|quem|quantas|onde)\b.*\b(chefes?|boss|bosses|chaves?|covil|covis|farm\w*|drop\w*|cai|caem)\b/, uses: /./, sets: /./, obol: TOPIC.obol, log: /\b(mudou|mudei|mudancas?|historico)\b/,
  };
  const THIS = /\b((ess|est|dess|dest|ness|nest)[ea]|isso|ultimo item|acabei)\b/;
  const OPEN = /\b(por ?que|porque|motivo|explic\w*|como|compar\w*|diferenca|melhor que|pior que|ou|vale mais|estrategia|resum\w*|e se|mas)\b/;
  // "como consigo X" é "onde consigo X"; "é melhor que o meu?" e "guardo ou vendo?" são sobre o item na mira
  const plainer = (question) => words(question).join(" ").replace(/\bcomo (que )?(eu |a gente )?(faco para |faco pra |faz pra |faz para )?(?=(consig|consegu|peg[oau]|ach[oa]|encontr|farm|arrum|ganh|drop))/g, "onde ").replace(/\b(e )?melhor (do )?que (o|a) (meu|minha)\b/g, "vale a pena").replace(/\b(guard\w+|fico|uso|equipo|vend\w+|troco) ou (nao|guard\w+|vend\w+|desmanch\w+|jog\w+ fora)\b/g, "vale a pena");
  // Os assuntos que a pergunta pede direto; vazio quando é pergunta aberta
  function asks(question) {
    const q = plainer(question); if (OPEN.test(q)) return [];
    const T = topics(q), l = T.filter((k) => ASK[k].test(q));
    // "o que falta na luva" é sobre a peça; "esse item" já traz a peça em uso
    // "quanto tempo falta pra legião" não é sobre o que falta na build
    if (l.includes("sets")) return ["sets"];
    if (l.includes("events")) return l.filter((k) => !["gear", "boss", "next"].includes(k));
    // "vale a pena trocar meu elmo?" é sobre a peça em uso, e não sobre um item na mira
    if (l.includes("item") && slots(question).length && !THIS.test(q)) return ["gear"];
    if (l.includes("uses")) return ["uses"];
    return (l.includes("item") ? l.filter((k) => !["gear", "sell"].includes(k)) : l.length || !slots(question).length ? l : ["gear"]);
  }
  const open = (question) => OPEN.test(plainer(question));
  // O que a pessoa quer, quando não é um assunto da build: cada um tem resposta própria em dados-ia.js
  const WANT = {
    hi: /^(oi+|ola|opa|e ai|eai|salve|bom dia|boa (tarde|noite)|teste|testando|alo)( (tudo bem|beleza|blz|cara|mano|ia))*$/, thanks: /^(muito )?(obrigad[oa]|valeu|vlw|brigad[oa]|tmj|show|top|perfeito|legal|beleza|blz|ok|certo|entendi)( .{0,14})?$/,
    who: /\b(quem (e|eh) (voce|vc|tu)|o que (e que )?(voce|vc|tu) (sabe|faz|consegue|pode)|(voce|vc) (sabe|consegue|pode) (fazer|responder|ajudar)|que perguntas?|como (eu )?(uso|usar) (voce|vc|isso aqui|essa ia|a ia|o programa))\b/,
    town: /^(?!.*\bcomo\b).*\b(lista da cidade|(fac\w*|faz\w*|resolv\w+|falta\w*|tenho|preciso)\b.*\b(na cidade|na vila|no ferreiro|no ocultista|no joalheiro))\b/,
    glyph: /^(?!.*\b(como|onde|o que e)\b).*(\bglifos?\b.*\b(primeiro|sub\w+|up(ar|o)|nivel|melhor\w+)\b|\b(primeiro|sub\w+|up(ar|o)|nivel)\b.*\bglifos?\b)/,
    quality: /^(?!.*\b(como|o que e|quanto)\b).*(\b(qual|que|em que|onde|primeiro|vale)\b.*\b(maximiz\w*|masterwork\w*|obducit\w*)\b|\bmaximiz\w*\b.*\b(qual|primeiro)\b)/,
    price: /\b(precos?|valor(es)?|cotacao|quanto (que )?(custa\w*|vale\w*|ta|esta|sai|cobr\w+|peco|pago|pagar)|valendo|por quanto|(custa|vale|sai|ta|esta) quanto|mais (car|barat|valios)[oa]s?|val(e|em) mais$|diablo ?trade|trade)\b/,
    tier: /\b(melhor(es)? (build|classe|personagem)s?|(build|classe)s? mais fortes?|tier ?list|qual (build|classe) (eu )?(faco|jogo|uso|escolho|pego))\b/,
    season: /\b(quando|que dia|falta|data)\b.*\b(temporada|season)\b|\b(temporada|season)\b.*\b(quando|acaba|termina|comeca)\b/,
    build: /\b(explic\w*|como (e que )?funciona|resum\w*|entend\w+)\b.*\bbuild\b|\bo que (a |essa |minha )*build (usa|pede|faz)\b/,
    order: /\b(rotacao|combo|gameplay|jogabilidade)\b|\b(ordem|sequencia)\b.*\b(us\w+|apert\w+|habilidades?|skills?)\b|\bcomo (que )?(eu |se )?(jog[oa]r?|usa|uso) (com )?(essa|esta|a|minha|a minha|as minhas?|minhas) (build|classe|habilidades|skills)\b/,
    fight: /\b(como|dicas?|estrategia|jeito|consigo)\b.*\b(mat(o|ar|a)|derrot\w+|venc\w+|venc[oe]|enfrent\w+|luto|lutar)\b/,
    stage: /\b(continu\w+|fico|sigo) (com |n|em )?essa build\b|\btroc\w+ de (build|etapa)\b|\bquando\b.*\b(troc\w+|mud\w+|pass\w+|vou|ir)\b.*\b(build|etapa|fase|endgame|proxima)\b/,
    status: /\b(minha build|essa build|a build|meu personagem|meu char|meu boneco|meu mago)\b.*\b(boa|bom|certa|certo|pronta|pronto|completa|ruim|fraca|fraco|forte)\b|\bcomo (e que )?(ta|esta|anda|vai) (o |a )?(meu|minha) (personagem|char|boneco|build|progresso)\b|\b(quant[oa]s? (por ?cento|%)|porcentagem|resum\w+ (do|da) (meu|minha))\b|\bno nivel certo$|\bfazendo (de )?errado\b|\b(fala|conta|diz) (d[oa]|sobre [oa]) (meu|minha) (personagem|char|boneco|build)\b|\bqual (e )?(o |a )?(minha classe|meu nivel)\b|\bque (nivel|classe) (que )?eu (to|tou|estou|sou)\b/,
    hurt: /\b(morr\w+|sobreviv\w+|(qual|quais) (a |e a |sao as )?(minhas? )?(resistencias?|defesas?)|(resistencias?|defesa|armadura) (\w+ ){0,3}(fraca|fracas|baixa|baixas|ruim)|(sem|pouca|mais|aument\w+|baixa) (a |minha )?(vida|defesa|armadura|resistencias?)|(minha|melhor\w+ (a )?) ?(defesa|armadura|resistencias?|vida)|apanh\w+|(tom|lev|receb)(o|ando|endo) (muito|mt|mto|tanto) dano|me mata\w*|tank\w*)\b/,
    weak: /\b(pouco|baixo|mais|aument\w+|melhor\w+|falta\w*|sem|meu) (o )?(meu )?dano\b|\bdano (baixo|fraco|pouco|ruim)\b|\bdps\b|\bmat(ar|o|ando) (mais )?(rapido|devagar|lento)\b|\bdemor\w+ (muito )?(pra|para|a) matar\b/,
    xp: /\b(xp|exp|experiencia)\b|\b(upar|upo|subir|subo|sobe)( de)?( nivel)? (mais )?(rapido|depressa)\b|\b(subir|subo|sobe|passar|passo|pegar|pego) (de )?(nivel|level)\b|\bupar( (meu )?(personagem|char|boneco|nivel))?$|\bchegar (ao|no|a) (nivel )?\d+\b/,
    gold: /\b(ouro|gold|dinheiro|grana)\b/,
  };
  const intent = (question) => { const q = words(question).join(" "); return Object.keys(WANT).find((k) => WANT[k].test(q)) || ""; };
  // Pede para explicar uma parte do jogo ("o que é o Fosso", "como faço têmpera"); weak: só pergunta onde, quando ou quantos
  const TELL = /\b(o que (e|eh|sao|faz|fazem|significa|quer dizer)|oque (e|eh|sao)|pra que serve\w*|para que serve\w*|significa|explic\w*|como (e que )?(a |o |as |os )?(\w+ ){1,3}(funciona\w*|faz)|(me )?(fala|conta) (mais )?(sobre|d[oa]s?)|como (que )?(eu |se |a gente )?(e que )?(funciona\w*|faco|faz|fazer|abr\w+|entr\w+|cheg\w+|vou|peg\w+|consig\w+|consegu\w+|ach\w+|ganh\w+|uso|usa|usar|liber\w+|desbloque\w+|troc\w+|mud\w+|coloc\w+|ponho|poe|por|imprim\w+|junt\w+|arrum\w+|consert\w+|melhor\w+|sub\w+|up\w+|contrat\w+|gast\w+))\b/;
  // Escolha entre duas coisas, ou o motivo de algo: é a IA quem compara e explica
  const picks = (question) => /\b(ou|compar\w*|diferenca|melhor que|pior que|vale mais|e se)\b/.test(plainer(question)), why = (question) => /\b(por ?que|porque|motivo)\b/.test(words(question).join(" "));
  const tells = (question) => TELL.test(words(question).join(" "));
  // As partes do guia do jogo que a pergunta cita, da mais citada para a menos
  const guide = (question, list, max = 2) => { const q = words(question).join(" "); return list.map((g) => ({ g, n: (q.match(g.re) || [""])[0].length })).filter((x) => x.n).sort((a, b) => b.n - a.n).slice(0, max).map((x) => x.g); };
  // Na ordem em que a pessoa falou, para comparar
  const inOrder = (question, l) => { const q = words(question).join(" "); return [...l].sort((a, b) => q.search(a.re) - q.search(b.re)); };
  // Pergunta curta que continua a anterior: "e o segundo?", "onde?", "por quê?"
  const follows = (question) => { const w = words(question); return w.length <= 6 && (!topics(question).length || /^(e|mas|entao|onde|por|qual|quais|quando|quanto|como)$/.test(w[0] || "")); };
  const pointed = (question) => THIS.test(words(question).join(" "));
  const api = { pointed, prepare, cited, slots, topics, events, asks, open, picks, why, intent, tells, guide, inOrder, follows, words };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.KNOW = api;
})(typeof self !== "undefined" ? self : globalThis);
