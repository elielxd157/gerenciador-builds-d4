"""Gera web/catalog.json a partir da pasta Data do Diablo4Companion (MIT).
Uso: python tools/gerar_catalogo.py CAMINHO/Diablo4Companion/D4Companion/Data
"""
import json, re, sys
from pathlib import Path

src = Path(sys.argv[1])
def load(n, l): return json.loads((src / f"{n}.{l}.json").read_text(encoding="utf-8-sig"))
def clean(s): return re.sub(r"\s+", " ", (s or "").replace("\xa0", " ")).strip()
def mask(a): return sum(1 << i for i, v in enumerate(a.get("AllowedForPlayerClass") or []) if v)

def values(a):
    """Marca com 1 os afixos cujo valor é fração (0.1 = 10%)."""
    return int(any(re.search(r"\*\s*100", x.get("Localisation") or "") for x in a["AffixAttributes"]))

def merge(name, build):
    # Casa pt/en por qualquer id em comum: o agrupamento de ids pode variar entre idiomas.
    en = {}
    for e in load(name, "enUS"):
        for i in e.get("IdNameList") or [e["IdName"]]: en[i] = e
    out = []
    for p in load(name, "ptBR"):
        ids = p.get("IdNameList") or [p["IdName"]]
        e = next((en[i] for i in ids if i in en), p)
        out.append(build(p, e))
    return out

cat = {
    "affixes": merge("Affixes", lambda p, e: {"i": p["IdSnoList"], "p": clean(p["Description"]), "e": clean(e["Description"]), "c": mask(p), "v": values(p)}),
    "aspects": merge("Aspects", lambda p, e: {"i": p["IdSnoList"], "p": clean(p["Name"]), "e": clean(e["Name"]), "c": mask(p), "d": clean(p["Description"]), "de": clean(e["Description"])}),
    "uniques": merge("Uniques", lambda p, e: {"i": p["IdNameItemList"], "p": clean(p["Name"]), "e": clean(e["Name"]), "c": mask(p), "d": clean(p["Description"]), "de": clean(e["Description"])}),
    "runes": merge("Runes", lambda p, e: {"i": [p["IdName"]], "p": clean(p["Name"]), "e": clean(e["Name"]), "d": clean(p["Description"]), "de": clean(e["Description"])}),
    "boards": merge("ParagonBoards", lambda p, e: {"i": [p["IdName"]], "p": clean(p["Name"]), "e": clean(e["Name"])}),
    "glyphs": merge("ParagonGlyphs", lambda p, e: {"i": [p["IdName"]], "p": clean(p["Name"]), "e": clean(e["Name"])}),
}
out = Path(__file__).parent.parent / "web" / "catalog.json"
out.write_text(json.dumps(cat, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print({k: len(v) for k, v in cat.items()}, out.stat().st_size)
