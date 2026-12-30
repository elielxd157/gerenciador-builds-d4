"""Gera web/filtro-dados.js: os números que o filtro de loot do jogo usa para afixos, tipos de item, únicos e conjuntos.
Uso: python tools/filtro.py D4LOOTBENCH.json DATA.json PTBR.json ENUS.json
D4LOOTBENCH.json: src/D4LootBench.Core/Data/d4-data.json do projeto ThunderEagle/D4LootBench (licença MIT), com os afixos que o filtro aceita.
Os outros três são os dados públicos do planejador do Maxroll (os mesmos que o programa já baixa para importar uma build).
O jogo aceita um número só para cada afixo e descarta os outros sem avisar; por isso só entram os da lista.
"""
import json, sys
from pathlib import Path

bench, data, pt, en = (json.loads(Path(p).read_text(encoding="utf-8-sig")) for p in sys.argv[1:5])
web = Path(__file__).resolve().parent.parent / "web"
cat = json.loads((web / "catalog.json").read_text(encoding="utf-8"))
ok = {int(a["hash"], 16) for a in bench["affixes"]}
# Afixos que chegaram depois dessa lista e não têm outra versão no jogo
ok |= {data["affixes"][k]["id"] for k in ("X2_SkillRankBonus_Paladin_Category_Judicator", "X2_SkillRankBonus_Paladin_Core_Zeal") if k in data["affixes"]}

a = {}
for x in cat["affixes"]:
    hit = [int(i) for i in x["i"] if int(i) in ok]
    if len(hit) > 1: sys.exit(f"mais de um número para {x['e']}: {hit}")
    if hit: a[x["i"][0]] = hit[0]
t = {x["t"]: data["itemTypes"][x["t"]]["id"] for x in cat["icons"]}
u = {}
for x in cat["uniques"]:
    ids = [(k.startswith("Talisman_Charm"), data["items"][k]["id"]) for k in x["i"] if k in data["items"]]
    u[x["i"][0]] = [[i for c, i in ids if not c], [i for c, i in ids if c]]
s = [[pt["itemSets"][k]["name"], en["itemSets"][k]["name"], v["id"]] for k, v in data["itemSets"].items() if k in pt.get("itemSets", {}) and k in en.get("itemSets", {})]

js = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"))
(web / "filtro-dados.js").write_text(f'''"use strict";
// Gerado por tools/filtro.py: os números do filtro de loot do jogo. a: afixos, t: tipos, u: únicos [peça, amuleto do Talismã], s: conjuntos.
(function (root) {{
  const d = {{ a: {js(a)}, t: {js(t)}, u: {js(u)}, s: {js(s)} }};
  if (typeof module !== "undefined") module.exports = d; else root.FILTRO_DADOS = d;
}})(typeof window !== "undefined" ? window : globalThis);
''', encoding="utf-8")
print(len(a), "afixos,", len(t), "tipos,", len(u), "únicos,", len(s), "conjuntos")
