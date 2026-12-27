"""Põe em web/catalog.json os números da descrição de cada aspecto, do grau mais fraco ao mais forte.
Uso: python tools/numeros_aspectos.py CAMINHO/Diablo4Companion/D4Companion/Data PASTA
PASTA recebe json/base/meta/Affix/NOME.aff.json do projeto d4data (licença MIT), um arquivo por aspecto; o que falta é baixado.
Cada aspecto ganha "n", um valor por "#" da descrição em português: [menor, maior], [fixo] ou 0 quando depende do personagem ou não dá para saber.
"""
import json, math, re, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

data, folder = Path(sys.argv[1]), Path(sys.argv[2]); folder.mkdir(parents=True, exist_ok=True)
URL = "https://raw.githubusercontent.com/DiabloTools/d4data/master/json/base/meta/Affix/%s.aff.json"
aspects = json.loads((data / "Aspects.ptBR.json").read_text(encoding="utf-8-sig"))
name = lambda x: (x.get("IdNameList") or [x["IdName"]])[0]

def fetch(n):
    f = folder / (n + ".json")
    if not f.exists():
        with urllib.request.urlopen(URL % n, timeout=30) as r: f.write_bytes(r.read())
with ThreadPoolExecutor(10) as p: list(p.map(fetch, map(name, aspects)))

def calc(e, env):
    """Só contas simples. O que depende do personagem (dano da arma, por exemplo) devolve None."""
    for k, v in env.items(): e = re.sub(k, repr(v), e, flags=re.I)
    e = re.sub(r"\b(floor|ceil|round|min|max)\(", lambda m: m[1].lower() + "(", e, flags=re.I)
    if not re.fullmatch(r"(?:floor|ceil|round|min|max|[0-9.+\-*/(), ]|(?<=\d)e-?\d+)+", e): return None
    try: return float(eval(e, {"__builtins__": {}}, {"floor": math.floor, "ceil": math.ceil, "round": round, "min": min, "max": max}))
    except Exception: return None

def values(aff, rank):
    env = {}
    for q in aff["ptItemAffixAttributes"]:
        t = q["tAttribute"]; n = t.get("__eAttribute_name__") or ""
        # Número que diminui quando o aspecto melhora: no grau mais alto a conta chega a dar zero ou negativo, então fica sem número
        if q["bLowerIsBetter"] and "Rank" in t["szAttributeFormula"]["value"]: continue
        if re.fullmatch(r"Affix_(Flat_)?Value_\d", n):
            v = calc(t["szAttributeFormula"]["value"], {r"CurrentLegendaryRank\(\)": rank})
            if v is not None: env[r"\b%s\b" % n] = v
    for i, v in enumerate(aff["arStaticValues"]): env[r'Affix\.\s*"?Static[ _]Value[ _]%d\b"?' % i] = v
    return env

plain = lambda s: re.sub(r"[\s\xa0]+", " ", s).strip()
squash = lambda s: re.sub(r"[\s%x+\[\]]", "", s)
def numbers(x, d):
    aff = json.loads((folder / (name(x) + ".json")).read_text(encoding="utf-8")); top = aff["arMaxLegendaryRanks"]
    low, high = values(aff, 1), values(aff, max(top[0], top[2], 1)) # 0: lendário comum; 2: ancestral
    text = re.sub(r"\{[^{}]*\}", "", x["Localisation"]); part = r"\[([^\[\]|]*)((?:\|[^\[\]]*)?)\]"
    # Só vale se o texto do jogo, sem as contas, for o mesmo da descrição: aí cada # é uma conta, na ordem
    if squash(plain(re.sub(part, "#", text))) != squash(d): return None
    out = []
    for m in re.finditer(part, text):
        a, b = calc(m[1], low), calc(m[1], high)
        if a is None or b is None or text[m.end():m.end() + 1] == "*": out.append(0); continue
        digit = re.search(r"\d", m[2]); a, b = (round(v, int(digit[0]) if digit else 2) for v in (a, b))
        a, b = (int(v) if v == int(v) else v for v in (a, b)); out.append([a] if a == b else [a, b])
    return out

path = Path(__file__).parent.parent / "web" / "catalog.json"; cat = json.loads(path.read_text(encoding="utf-8"))
by = {i: x for x in aspects for i in x["IdSnoList"]}; whole = some = none = 0
for c in cat["aspects"]:
    c.pop("n", None); x = next((by[i] for i in c["i"] if i in by), None); n = numbers(x, c["d"]) if x else None
    marks = c["d"].count("#")
    if n is None or len(n) != marks:
        if marks: none += 1; print("sem números:", c["p"], "|", c["d"][:110])
        continue
    if not marks: continue
    c["n"] = n; whole += all(n); some += not all(n)
path.write_text(json.dumps(cat, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print("completos", whole, "em parte", some, "nenhum", none)
