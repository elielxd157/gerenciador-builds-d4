"""Acrescenta ao web/catalog.json as palavras que aparecem em nomes de equipamento (raros, mágicos, lendários e únicos).
Servem para saber se um nome lido da tela existe e para consertar uma letra errada.
Rode depois de engastes.py, com a mesma pasta.
Uso: python tools/nomes.py PASTA
"""
import json, re, sys
from pathlib import Path

src, dst = Path(sys.argv[1]), Path(__file__).parent.parent / "web" / "catalog.json"
data, pt, en = (json.loads((src / f"{n}.json").read_text(encoding="utf-8")) for n in ("data", "ptbr", "enus"))
cat = json.loads(dst.read_text(encoding="utf-8"))
GEAR = re.compile(r"^(Helm|ChestArmor|Gloves|Legs|Boots|Ring|Amulet|Charm|HoradricSeal|Seal|Focus|FocusBookOffHand|Shield|OffHandTotem|Sword|Axe|Mace|Dagger|Staff|Polearm|Scythe|Crossbow|Bow|Wand|Glaive|Quarterstaff|Flail)(2H)?(Druid|Sorcerer|OffHand)?$")
words = set()
def take(s):
    # "[fs]Amarga[ms]Amargo": cada gênero e número é uma palavra
    for w in re.findall(r"[^\W\d_]+(?:['’-][^\W\d_]+)*", re.sub(r"\[\w+\]", " ", s or "")):
        # O jogo em inglês escreve "Artisan's"; na leitura sobra "ARTISANS"
        for x in [*re.split(r"['’-]", w), re.sub(r"['’]", "", w)]:
            if len(x) > 2 and "-" not in x: words.add(x.lower())
def strings(o):
    if isinstance(o, str): take(o)
    elif isinstance(o, (list, dict)):
        for x in (o.values() if isinstance(o, dict) else o): strings(x)
for t in (pt, en):
    for i, v in data["items"].items():
        if GEAR.match(v.get("type") or ""): take(t["items"].get(i, {}).get("name"))
    strings(t["rareNames"])
    for a in t["affixes"].values():
        if isinstance(a, dict): take(a.get("prefix")); take(a.get("suffix"))
    for a in t["itemTypes"].values(): take(a.get("name"))
    for s in t["itemSets"].values(): take(s.get("name") if isinstance(s, dict) else "")
for k in ("aspects", "uniques"):
    for x in cat[k]: take(x["p"]); take(x["e"])
cat["words"] = " ".join(sorted(words))
dst.write_text(json.dumps(cat, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(len(words), "palavras;", len(cat["words"]), "letras")
