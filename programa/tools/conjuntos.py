"""Gera web/conjuntos-dados.js: os conjuntos do Talismã, os bônus deles e o que um item horádrico pode trazer.
Uso: python tools/conjuntos.py DATA.json PTBR.json ENUS.json PASTA
Os três primeiros são os dados públicos do planejador do Maxroll (os mesmos que o programa já baixa para importar uma build).
PASTA tem json/base/meta/Affix/NOME.aff.json do projeto d4data (licença MIT, versão 3.3.1.74542), um NOME.json por bônus: os números vêm de lá.
"""
import json, re, sys
from pathlib import Path

data, pt, en = (json.loads(Path(p).read_text(encoding="utf-8-sig")) for p in sys.argv[1:4])
files = Path(sys.argv[4])

def value(key, i):
    """Número fixo de um bônus. None quando o jogo calcula."""
    for a in json.loads((files / f"{key}.json").read_text(encoding="utf-8")).get("ptItemAffixAttributes") or []:
        t = a["tAttribute"]
        if t.get("__eAttribute_name__") != f"Affix_Value_{i}" or t.get("gbidFormula"): continue
        try: return float(t["szAttributeFormula"]["value"])
        except ValueError: return None

def plain(t, key=None):
    def put(m):
        e, f = m[1].replace(" ", ""), m[2]
        i = re.fullmatch(r"Affix_Value_(\d)(\*100)?(\*2)?", e); v = value(key, int(i[1])) if i and key else None
        if v is None: return "#%" if "%" in f else "#"
        v = v * (100 if i[2] else 1) * (2 if i[3] else 1)
        return f"{round(v, 1):g}".replace(".", ",") + ("%" if "%" in f else "")
    t = re.sub(r"^\s*\[(?:[mfn][sp]|n)\]", "", t or "").replace("\\[", "⟦").replace("\\]", "⟧")
    t = re.sub(r"\{icon:bullet[^{}]*\}", "• ", t)
    t = re.sub(r"\{[^{}]*\}", "", t)
    t = re.sub(r"\[([^\[\]|]*)\|([^\[\]]*)\|[^\[\]]*\]", put, t)
    t = re.sub(r"\s*\|4[^:;|]*:([^;|]*);", r" \1", t)
    t = re.sub(r"(\d)\.0+(?!\d)", r"\1", t)
    t = re.sub(r"(\d)\.(\d{1,2})(?!\d)", r"\1,\2", t)
    t = re.sub(r"\s*\([^()]*#[^()]*\)", "", t)
    return re.sub(r"\s+", " ", re.sub(r"⟦([x+])⟧", "", t)).strip()

seal = {"Sorc": "Sorcerer", "Barb": "Barbarian", "Druid": "Druid", "Rogue": "Rogue", "Necro": "Necromancer", "Spirit": "Spiritborn", "Pala": "Paladin", "Warlock": "Warlock"}
lines = {}
for k, v in data["affixes"].items():
    if not k.startswith("Talisman_SealAffix_Set_") or "PreTorment" in k: continue
    t = plain((pt["affixes"].get(k) or {}).get("desc"))
    if ":" in t: lines.setdefault(t.split(":")[0].strip(), []).append(re.sub(r"\s*\.$", "", t.split(":", 1)[1].strip()))

out = []
for k, v in data["itemSets"].items():
    p, e = plain(pt["itemSets"][k]["name"]), plain(en["itemSets"][k]["name"])
    own = [i for i, x in data["items"].items() if x.get("set") == k]
    c = 0
    for i in own: c |= sum(1 << n for n, on in enumerate(data["items"][i].get("classFilter") or []) if on)
    b = [[x["required"], re.sub(r"^• ", "", plain(pt["affixes"][x["affix"]]["desc"], x["affix"]))] for x in v["bonuses"]]
    m = sorted({plain(pt["items"][i]["name"]) for i in own} | {plain(en["items"][i]["name"]) for i in own})
    out.append({"n": v["id"], "p": p, "e": e, "c": c, "b": b, "l": lines.get(p, []), "m": m})
out.sort(key=lambda x: (x["c"] == 255, x["c"], x["p"]))

js = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"))
(Path(__file__).resolve().parent.parent / "web" / "conjuntos-dados.js").write_text('''"use strict";
// Gerado por tools/conjuntos.py: os conjuntos do Talismã. n: número no jogo, p e e: nomes, c: classes, b: bônus [quantos, texto],
// l: o que uma arma ou armadura horádrica deste conjunto pode trazer, m: nomes dos amuletos do conjunto.
(function (root) {
  const d = [
''' + ",\n".join("    " + js(x) for x in out) + '''
  ];
  if (typeof module !== "undefined") module.exports = d; else root.CONJUNTOS = d;
})(typeof window !== "undefined" ? window : globalThis);
''', encoding="utf-8")
print(len(out), "conjuntos,", sum(len(x["l"]) for x in out), "linhas")
