"""Acrescenta ao web/catalog.json as escolhas próprias de cada classe (encantamentos do Mago, juramento do Paladino...)
e o retrato dos mercenários. Só mexe em "mechs" e nas imagens de "mercs".
Uso: python tools/mecanicas.py PASTA   (a mesma pasta do acrescentar_jogo.py)
"""
import json, re, sys
from pathlib import Path

src, dst = Path(sys.argv[1]), Path(__file__).parent.parent / "web" / "catalog.json"
data, pt, en = (json.loads((src / f"{n}.json").read_text(encoding="utf-8")) for n in ("data", "ptbr", "enus"))
cat = json.loads(dst.read_text(encoding="utf-8"))
P, C = data["skills"], data["classes"]
clean = lambda s: re.sub(r"[^\S\n]+", " ", re.sub(r"\{[^}]*\}", "", s or "").replace("\xa0", " ")).strip()

def value(expr):
    """Conta da descrição sem bônus de equipamento. None quando depende de algo que só o jogo sabe."""
    e = re.sub(r"Weapon_Expertise_Level\(\d+\)", "10", expr)
    e = re.sub(r"\b(?:Sorc_Enchantment_Potency|Bonus_\w+(?:\([^()]*\))?|(?:AffixIsEquipped|ParagonGlyphAffixIsActive|SkillMod|Affix_Value_\d|Spiritborn_Spirit_Bonus|Warlock_Pet_Potency|Power_Duration_Bonus_Pct|Paragon_Level|MythicIsEquipped)(?:\([^()]*\))?)", "0", e)
    e = re.sub(r"\bsLevel\b", "1", e)
    for _ in range(9):  # a ? b : c, de dentro para fora
        n = re.sub(r"\(([^()?:]+)\?([^()?:]+):([^()?:]+)\)", lambda m: f"({m[2]})" if value(m[1]) else f"({m[3]})", e)
        if n == e: break
        e = n
    if not re.fullmatch(r"[\d.+\-*/() ><=]+", e): return None
    try: return float(eval(e, {"__builtins__": {}}))  # só números e sinais, conferido na linha de cima
    except (SyntaxError, ZeroDivisionError, TypeError): return None

def words(key):
    s = pt["skills"].get(key, {}).get("desc") or en["skills"].get(key, {}).get("desc") or ""
    s = s.replace("\\[", "\x01").replace("\\]", "\x02").replace("{icon:bullet,1.2}", "•")
    s = re.sub(r"\{if:([^}]*)\}((?:(?!\{if:).)*?)(?:\{else\}((?:(?!\{if:).)*?))?\{/if\}", lambda m: m[2] if "Expertise_Level" in m[1] else m[3] or "", s, flags=re.S)
    cost = P[key].get("cooldown"); cost = value(cost) if isinstance(cost, str) else cost
    if cost: s = s.replace("[{cooldown time}|2?|]", f"{cost:g}")
    def number(m):
        v, how = value(m[1]), m[2]
        if v is None: return "…"
        return f"{round(v, 2):g}" + ("%" if "%" in how else "") + ("\x01x\x02" if "x" in how else "\x01+\x02" if "+" in how else "")
    s = re.sub(r"\[([^\[\]|{]+)\|([^\[\]]*)\]", number, s)
    s = re.sub(r"\(?\[\{[^\]]*\]\)?|\(\[[^\]]*\]\)|\[[^\]]*\]", "…", s)
    s = re.sub(r"(\d)\.(\d)", r"\1,\2", s)
    s = "\n".join(x for x in (clean(l) for l in re.split(r"[\r\n]+", s)) if x)
    return s.replace("\x01", "[").replace("\x02", "]").replace(" .", ".")
icon = lambda key: next((x for x in P.get(key, {}).get("icons") or [] if x), 0)
def name(key, t=pt): return clean(re.sub(r"^\[\w+\]", "", t["skills"].get(key, {}).get("name") or ""))
def opt(key, **more):
    o = {"i": [key], "p": name(key) or name(key, en), "e": name(key, en), "d": words(key)}
    if icon(key): o["g"] = icon(key)
    if "id" in P[key]: o["i"].append(str(P[key]["id"]))
    o.update({k: v for k, v in more.items() if v or k == "p"}); return o

mechs = []
# Mago: a habilidade colocada no espaço vira um bônus passivo
sorc = [opt(s["enchantment"], i=[k, s["enchantment"], str(P[s["enchantment"]]["id"])], p=name(k), e=name(k, en), g=icon(k)) for k, s in P.items() if s.get("enchantment") and k in C["0"]["skills"]]
sorc.sort(key=lambda o: (P[o["i"][0]]["category"], o["p"]))
mechs.append({"p": "Encantamentos", "d": "Uma habilidade colocada no espaço de encantamento dá um bônus passivo, mesmo que ela também esteja na barra. São 2 espaços: o primeiro abre no nível 15, e o segundo, no 30.",
    "g": [{"p": "Encantamentos", "n": 2, "q": [15, 30], "o": sorc}]})
# Druida
beasts = ["Cervo", "Águia", "Lobo", "Cobra"]
mechs.append({"p": "Bênçãos Espirituais", "d": "Cada animal dá 1 bênção ativa. O vínculo espiritual, que abre quando todas estão liberadas, deixa ativar mais uma de um animal à sua escolha. As bênçãos são liberadas com oferendas em Túr Dúlra.",
    "g": [{"p": beasts[i], "n": 1, "x": 1, "q": [15], "o": [opt(x["power"]) for x in g]} for i, g in enumerate(C["1"]["druidSpirits"])]})
# Bárbaro
mechs.append({"p": "Técnica de armas", "d": "Escolha a perícia de uma arma para valer sempre, mesmo sem usar essa arma. Os números são da perícia no grau 10.",
    "g": [{"p": "Técnica", "n": 1, "q": [15], "o": [opt(x["power"]) for x in C["2"]["weaponExpertise"]]}]})
# Renegado
mechs.append({"p": "Especialização", "d": "Escolha 1 das 3.", "g": [{"p": "Especialização", "n": 1, "o": sorted((opt(x["power"], q=x["level"]) for x in C["3"]["roguePassives"]), key=lambda o: o["q"])}]})
# Necromante: para cada lacaio, um tipo, e nele uma melhoria ou o sacrifício
army = []
for k, m in enumerate(C["4"]["minionPowers"]):
    t = pt["classes"]["4"]["minionPowers"][k]; opts = []
    for j, y in enumerate(m["types"]):
        kind = clean(t["types"][j]["name"])
        for n, key in enumerate([*y["upgrades"], y["sacrifice"]]):
            opts.append(opt(key, p=f"{kind}: {'sacrifício' if n == 2 else 'melhoria ' + '12'[n]}", e="", g=y["icon"], q=y["level"], t=j, s=int(n == 2)))
    army.append({"p": clean(t["name"]), "n": 1, "o": opts, "t": [clean(y["name"]) for y in t["types"]]})
mechs.append({"p": "Livro dos Mortos", "d": "Para cada grupo de lacaios, escolha o tipo e, nele, uma melhoria. Ou sacrifique o grupo: ele some, e o bônus passa para você.", "g": army})
# Natispírito
spirits = [clean(pt["skillTags"][x["primaryTag"]]["name"]) for x in C["5"]["spiritbornSpirits"]]
mechs.append({"p": "Salão Espiritual", "d": "Escolha um espírito primário, no nível 15, e um secundário, no nível 30.",
    "g": [{"p": f"Espírito {w}", "n": 1, "q": [q], "o": [opt(x[k], p=spirits[i], e=clean(en["skillTags"][x["primaryTag"]]["name"]), g=x["icon"]) for i, x in enumerate(C["5"]["spiritbornSpirits"])]} for w, k, q in (("primário", "primary", 15), ("secundário", "secondary", 30))]})
# Paladino
oaths = [clean(x["name"]) for x in pt["classes"]["6"]["paladinOaths"]]
mechs.append({"p": "Juramento", "d": "Escolha 1 dos 4.", "g": [{"p": "Juramento", "n": 1, "q": [15], "o": [opt(x["power"], p=oaths[i], e=e) for i, (x, e) in enumerate(zip(C["6"]["paladinOaths"], ("Zealot", "Juggernaut", "Judicator", "Disciple")))]}]})
# Bruxo: o fragmento é do estilhaço escolhido
shards = C["7"]["warlockShards"]
mechs.append({"p": "Estilhaços de Alma", "d": "Escolha 1 estilhaço, que dá um demônio para evocar, e 1 dos 3 fragmentos dele.",
    "g": [{"p": "Estilhaço", "n": 1, "q": [15], "o": [opt(x["power"], g=icon(x["summon"])) for x in shards]}, {"p": "Fragmento", "n": 1, "q": [30], "o": [opt(f, u=x["power"], g=icon(x["summon"])) for x in shards for f in x["fragments"]]}]})
cat["mechs"] = mechs

# Retrato de cada mercenário: hPortrait do arquivo MercenaryClass do jogo (DiabloTools/d4data)
FACES = {"MercenaryClass_ShieldBearer": 368947344, "MercenaryClass_BerserkerCrone": 2084470855, "MercenaryClass_CursedChild": 4012941160, "MercenaryClass_BountyHunter": 3642488718}
for m in cat["mercs"]:
    m["g"] = FACES[m["id"]]; root = data["skillTrees"][data["mercenaries"][m["id"]]["tree"]]["rootSkill"]
    if icon(root): m["r"]["g"] = icon(root)
dst.write_text(json.dumps(cat, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
if __name__ == "__main__":
    for m in mechs:
        print("==", m["p"], "|", m["d"])
        for g in m["g"]:
            print("  --", g["p"], g["n"], g.get("q"))
            for o in g["o"]: print("    ", o["p"], "|", o["e"], "|", o.get("g"), o.get("q"), o["i"], "|", o["d"].replace("\n", " / "))
    print([(m["p"], m["g"], m["r"]) for m in cat["mercs"]])
