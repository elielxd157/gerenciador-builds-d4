"""Acrescenta ao web/catalog.json as gemas (nome, imagem e efeito em arma, armadura e joia) e a imagem das runas.
Rode depois de acrescentar_jogo.py, com a mesma pasta.
Uso: python tools/engastes.py PASTA
"""
import json, re, sys
from pathlib import Path

src, dst = Path(sys.argv[1]), Path(__file__).parent.parent / "web" / "catalog.json"
data, pt, en = (json.loads((src / f"{n}.json").read_text(encoding="utf-8")) for n in ("data", "ptbr", "enus"))
cat = json.loads(dst.read_text(encoding="utf-8"))
items = data["items"]
bare = lambda s: re.sub(r"^\[\w+\]", "", s or "").replace("\xa0", " ").strip()
name = lambda t, i: bare(t["items"].get(i, {}).get("name"))
def label(t, i, n):
    """'x[{value}*100|%|] de multiplicador' vira 'x#% de multiplicador'"""
    s = t["items"][i]["socketedEffects"][n]["label"]
    return re.sub(r"\[[^\]]*\]", lambda m: "#%" if "%" in m[0] else "#", s).replace("\xa0", " ").strip()
gems = []
for k in ("Ruby", "Emerald", "Topaz", "Sapphire", "Amethyst", "Skull", "Diamond"):
    ids = [f"Gem_{k}_{n:02}" for n in range(2, 10)]  # a _01 é uma versão antiga, com o nome da _02
    assert [e["type"] for e in items[ids[0]]["socketedEffects"]] == [0, 1, 2]  # arma, armadura, joia
    t = [[label(pt, ids[0], n), label(en, ids[0], n)] for n in range(3)]
    assert all([label(pt, i, n), label(en, i, n)] == t[n] for i in ids for n in range(3))
    value = lambda i, n: round(items[i]["socketedEffects"][n]["attributes"][0]["value"] * (100 if "%" in t[n][0] else 1), 2)
    gems.append({"k": k, "t": t, "l": [{"p": name(pt, i), "e": name(en, i), "g": items[i]["image"], "v": [value(i, n) for n in range(3)]} for i in ids]})
gems.append({"k": "Mythic", "t": [], "l": [{"p": name(pt, "Gem_Mythic_01"), "e": name(en, "Gem_Mythic_01"), "g": items["Gem_Mythic_01"]["image"], "v": []}]})
cat["gems"] = gems
runes = {name(en, i): i for i, v in items.items() if v.get("type") in ("ConditionRune", "EffectRune") and name(en, i)}
for r in cat["runes"]:
    i = r["i"][0].removeprefix("Item_"); i = i if i in items else runes.get(r["e"])
    r.pop("g", None); r.pop("k", None)
    if i and items[i].get("image"): r["g"] = items[i]["image"]
    if i: r["k"] = "r" if items[i]["type"] == "ConditionRune" else "i"  # ritual ou invocação
dst.write_text(json.dumps(cat, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(sum(len(g["l"]) for g in gems), "gemas;", sum("g" in r for r in cat["runes"]), "de", len(cat["runes"]), "runas com imagem;", [r["e"] for r in cat["runes"] if "g" not in r or "k" not in r], dst.stat().st_size)
