"""Acrescenta ao web/catalog.json o desenho dos tabuleiros de excelência e os nomes das habilidades.
Rode depois de gerar_catalogo.py. A pasta tem data.json, ptbr.json e enus.json (dados do jogo usados pelo planner).
Uso: python tools/acrescentar_jogo.py PASTA
"""
import json, re, sys
from pathlib import Path

src, dst = Path(sys.argv[1]), Path(__file__).parent.parent / "web" / "catalog.json"
data, pt, en = (json.loads((src / f"{n}.json").read_text(encoding="utf-8")) for n in ("data", "ptbr", "enus"))
cat = json.loads(dst.read_text(encoding="utf-8"))
KINDS = [("Gate", "g"), ("Socket", "s"), ("Start", "x"), ("Legendary", "l"), ("Rare", "r"), ("Magic", "m")]
def draw(nodes): return "".join("." if not n else next((k for w, k in KINDS if w in n), "n") for n in nodes)
for b in cat["boards"]: b["l"] = [draw(data["paragonBoards"][i]["nodes"]) for i in b["i"]]
CLASSES = ["sorcerer", "druid", "barbarian", "rogue", "necromancer", "spiritborn", "paladin", "warlock"]
skills = []
for c, name in enumerate(CLASSES):
    tree = next(v for k, v in data["skillTrees"].items() if k.lower().startswith(name))
    seen = set()
    for n in tree["nodes"]:
        r = data["skillTreeRewards"].get(n.get("rewardId")) or {}
        p = r.get("power")
        if r.get("type") != 0 or not p or p in seen or not en["skills"].get(p, {}).get("name"): continue
        seen.add(p); tidy = lambda s: re.sub(r"\{[^}]*\}", "", s or "").replace("\xa0", " ").strip()
        e = tidy(en["skills"][p]["name"]); skills.append({"p": tidy(pt["skills"].get(p, {}).get("name")) or e, "e": e, "c": c, "m": r.get("ranks", 1)})
cat["skills"] = skills
# Peças com o mesmo texto vieram juntas, com o nome de uma só. Cada uma volta a ter o próprio nome, com o único comum antes
called = lambda t, i: re.sub(r"^\[\w\w\]", "", t["items"].get(i, {}).get("name") or "").replace("\xa0", " ").strip()
fake = re.compile(r"\[PH|\(PH|\(DNS|Unique (Druid|Necro|Rogue|Sorc)|Crucible|^$", re.I)
split = []
for u in cat["uniques"]:
    names = {}
    for i in u["i"]:
        if not fake.search(called(en, i)): names.setdefault(called(en, i), []).append(i)
    if not names:
        if "Unique Druid" not in u["e"]: split.append(u)  # nome de rascunho: a peça não existe no jogo
        continue
    for e in sorted(names, key=lambda n: n.startswith("Bucrani")):
        own = names[e] + ([i for i in u["i"] if fake.search(called(en, i))] if not e.startswith("Bucrani") else [])
        if any(x["e"] == e and x is not u for x in cat["uniques"]) and len(names) > 1: continue
        split.append({**u, "i": own, "p": called(pt, names[e][0]) or e, "e": e})
cat["uniques"] = split
# Imagem de cada único e uma imagem comum por tipo de item (número do arquivo no site)
items = data["items"]
for u in cat["uniques"]:
    own = [i for i in u["i"] if i in items and not i.startswith("Talisman")] or [i for i in u["i"] if i in items]
    if own and items[own[0]].get("image"): u["g"] = items[own[0]]["image"]
    if own: u["t"] = items[own[0]]["type"]
    # Classes que podem usar a peça, pelo arquivo do jogo
    if own: u["c"] = sum(1 << c for c in range(8) if any((items[i].get("classFilter") or [1] * 8)[c] for i in own))
GEAR = "Helm ChestArmor Gloves Legs Boots Axe Sword Mace Dagger Wand Scythe Sword2H Axe2H Bow Crossbow2H Polearm Scythe2H Shield Focus Mace2H Ring Amulet OffHandTotem Staff Glaive Quarterstaff Flail HoradricSeal Charm".split()
bare = lambda s: re.sub(r"^\[\w+\]", "", s or "")
icons = {}
for want in (r"_Legendary_Generic_\d+$", r"_Legendary_", r"_Rare_Generic_\d+$", r"_(Rare|Magic|Normal)_"):
    for k, it in items.items():
        t = it.get("type")
        if t and it.get("image") and re.search(want, k) and t in GEAR and "Cosmetic" not in k: icons.setdefault(t, it["image"])
cat["icons"] = [{"p": bare(pt["itemTypes"][t].get("name")), "e": bare(en["itemTypes"][t].get("name")), "t": t, "g": g} for t, g in icons.items()]
# ---------- árvore de habilidades: posição, ligações e ícones ----------
clean = lambda s: re.sub(r"\s+", " ", re.sub(r"\{[^}]*\}", "", s or "").replace("\xa0", " ")).strip()
def about(s):
    """Descrição de um aprimoramento. Número que o jogo calcula na hora vira reticências."""
    s = (s or "").replace("\\[", "\x01").replace("\\]", "\x02")
    s = re.sub(r"\|\d[^:;|]*:([^;]*);", r"\1", s)
    while re.search(r"\{if:[^}]*\}", s): s = re.sub(r"\{if:[^}]*\}((?:(?!\{if:).)*?)(?:\{else\}(?:(?!\{if:).)*?)?\{/if\}", r"\1", s, count=1, flags=re.S) if "{/if}" in s else re.sub(r"\{if:[^}]*\}", "", s)
    return clean(re.sub(r"\[[^\]]*\]", "…", s)).replace("\x01", "[").replace("\x02", "]").replace(" .", ".")
index = {(s["c"], s["e"]): i for i, s in enumerate(skills)}
trees = []
SX, SY = 0.075, 0.14  # a tela do jogo estica a altura; medido em prints da árvore do Mago
for c, name in enumerate(CLASSES):
    tree = next(v for k, v in data["skillTrees"].items() if k.lower().startswith(name))
    hubs = sorted((n for n in tree["nodes"] if n.get("root") == 1), key=lambda n: n.get("requiredLevel", 0))
    cats, nodes = pt["skillCategories"].get(str(c)) or [], []
    for n in tree["nodes"]:
        o = {"x": round(n["pos"]["x"] * SX), "y": round(n["pos"]["y"] * SY)}
        r = data["skillTreeRewards"].get(n.get("rewardId"))
        if n.get("root") == 1:
            i = hubs.index(n); o.update(k="h", q=n.get("requiredLevel", 0))
            if i < len(cats): o["p"] = clean(cats[i])
        elif r:
            power = data["skills"][r["power"]]; o["s"] = index[c, clean(en["skills"][r["power"]]["name"])]
            if r["type"] == 0: o["k"] = "s"; icon = power.get("icons")
            else:
                i = next(i for i, m in enumerate(power["mods"]) if m["id"] == r["mod"]); mod = power["mods"][i]; icon = mod.get("icons") if any(mod.get("icons") or []) else power.get("icons")
                if "border" in mod: o["v"] = 1  # losango: muda a habilidade; os outros são círculos
                if n.get("requiredLevel", 0) > 2: o["q"] = n["requiredLevel"]
                names = [clean((t["skills"][r["power"]].get("mods") or [{}] * 99)[i].get("name")) for t in (pt, en)]
                o.update(k="m", p=names[0] or names[1], e=names[1])
                o["d"] = about((pt["skills"][r["power"]].get("mods") or [{}] * 99)[i].get("desc") or (en["skills"][r["power"]].get("mods") or [{}] * 99)[i].get("desc"))
            g = next((x for x in icon or [] if x), 0)
            if g: o["g"] = g
        else: o.update(k=".", q=n.get("requiredLevel", 0))
        nodes.append(o)
    links = [[l["node1"], l["node2"], *[v for q in l["corners"] for v in (round(q["x"] * SX), round(q["y"] * SY))]] for l in tree["connections"]]
    trees.append({"n": nodes, "l": links})
cat["trees"] = trees

# ---------- nós de excelência: nome, ícone e atributos ----------
def tag_hash(s):
    h = 0
    for ch in s.lower(): h = (h * 33 + ord(ch)) & 0xffffffff
    return h - (1 << 32) if h >> 31 else h
tags = {tag_hash(k): v.get("name") for k, v in pt["skillTags"].items()}
power_name = {v["id"]: pt["skills"].get(k, {}).get("name") for k, v in data["skills"].items() if "id" in v}
DAMAGE = ["Físico", "Fogo", "Raio", "Gelo", "Veneno", "Sombra", "Sagrado"]
def stat(a):
    """Texto de um atributo do nó, ou None quando o dado não basta para escrever com certeza."""
    info = data["attributes"][str(a["id"])]; text = pt["attributeDescriptions"].get(info["name"])
    raw = a.get("value", (data["attributeFormulas"].get(a.get("formula")) or [{}])[0].get("formula"))
    try: value = float(raw)
    except (TypeError, ValueError): return None
    if not text or "levelScaling" in a: return None
    who = {33: tags, 5: power_name}.get(info.get("paramType"), {}).get(a.get("param"))
    if info.get("paramType") == 0 and 0 <= a.get("param", -1) < len(DAMAGE): who = DAMAGE[a["param"]].lower()
    if "{value1}" in text and "param" in a:
        if not who: return None
        text = text.replace("{value1}", who)
    def number(m):
        n = value * float(m[2] or 1); n = f"{round(n, 2):g}".replace(".", ",")
        return n + ("%" if "%" in m[3] else "")
    return clean(re.sub(r"\[\{(value\d?)\}(?:\*(\d+))?\|([^\]]*)\]", number, text))
STATS = {"Strength": "Força", "Intelligence": "Inteligência", "Willpower": "Determinação", "Dexterity": "Destreza"}
defs, order, lost = [], {}, 0
def node(k):
    global lost
    if k in order: return order[k]
    v = data["paragonNodes"].get(k) or {}; o = {"k": next((x for w, x in KINDS if w in k), "n")}
    if v.get("iconMask") or v.get("icon"): o["g"] = v.get("iconMask") or v["icon"]
    if o["k"] in "rlg" and pt["paragonNodes"].get(k, {}).get("name"): o["p"] = clean(pt["paragonNodes"][k]["name"])
    lines = [stat(a) for a in v.get("attributes", [])]
    if None in lines: lost += 1; lines = [x for x in lines if x] + ["Mais um bônus: veja no jogo"]
    for t in v.get("thresholds", []):
        w = next((n for e, n in STATS.items() if t.lower().startswith(e.lower())), None)
        if w: lines.append(f"Bônus extra com {w} suficiente")
    power = pt["skills"].get(v.get("power"), {}).get("desc") if v.get("power") else None
    if power:
        power = re.sub(r"\s*\{c_number\}\s*\(\[[^\]]*\]\)\{/c\}", "", power).replace("\\[", "[").replace("\\]", "]"); power = clean(power)
        lines.append(power if not re.search(r"[|]|\*|\(\)", power) else "Poder lendário: veja no jogo")
    if lines: o["d"] = lines
    order[k] = len(defs); defs.append(o); return order[k]
for b in cat["boards"]: b["d"] = [node(k) for k in data["paragonBoards"][b["i"][0]]["nodes"] if k]
cat["nodes"] = defs
for g in cat["glyphs"]:
    own = next((v for i, v in data["paragonGlyphs"].items() if clean(en["paragonGlyphs"].get(i, {}).get("name")) == g["e"]), {})
    icon = [x for x in own.get("icon", []) if x]
    if icon: g["g"] = icon[-1]
# ---------- mercenários: árvore, nomes e descrições ----------
clean_spaces = lambda t: re.sub(r"\{c_number\}\s*\{/c\}", "", t)
def words(key, power):
    """Descrição de um poder, sem as fórmulas de dano (o jogo mostra uma palavra no lugar delas)."""
    t = pt["skills"].get(key, {}).get("desc") or en["skills"].get(key, {}).get("desc") or ""
    t = re.sub(r"\{if:[^}]*\}(.*?)(?:\{else\}(.*?))?\{/if\}", lambda m: m[2] or "", t, flags=re.S)
    if power.get("cooldown"): t = t.replace("[{cooldown time}|2?|]", f"{power['cooldown']:g}".replace(".", ","))
    lasts = {b["id"]: b.get("duration") for b in power.get("buffs", [])}
    t = re.sub(r"\[\{buffduration:([^}]*)\}[^\]]*\]", lambda m: f"{lasts.get(tag_hash(m[1]), lasts.get(tag_hash(m[1]) & 0xffffffff)) or 'alguns'}".replace(".", ","), t)
    t = re.sub(r"(?<!\\)\[\{[^\]]*\]", "", t).replace("\\[", "[").replace("\\]", "]")
    t = re.sub(r"causando +de dano", "causando dano", clean_spaces(t))
    lines = [clean(x) for x in re.split(r"[\r\n]+", t)]
    return "\n".join(re.sub(r"(\d)\.(\d)", r"\1,\2", x) for x in lines if x and not x.endswith(":"))
cat["mercs"] = []
for k, m in data["mercenaries"].items():
    tree, nodes = data["skillTrees"][m["tree"]], []
    for n in tree["nodes"]:
        o = {"i": n["id"], "x": round(n["pos"]["x"] / 10), "y": round(n["pos"]["y"] / 10)}
        r = data["skillTreeRewards"].get(n.get("rewardId"))
        if r:
            key, power = r["power"], data["skills"].get(r["power"], {})
            o.update(k="s" if r["type"] == 0 else "p", id=key, e=clean(en["skills"][key]["name"]), d=words(key, power))
            o["p"] = clean(pt["skills"].get(key, {}).get("name")) or o["e"]
            g = next((x for x in power.get("icons") or [] if x), 0)
            if g: o["g"] = g
        else: o["k"] = "."
        nodes.append(o)
    root = tree["rootSkill"]
    cat["mercs"].append({"id": k, "p": bare(pt["mercenaries"][k]["name"]), "n": nodes, "r": {"p": clean(pt["skills"][root]["name"]), "d": words(root, data["skills"].get(root, {}))},
        "l": [[l["node1"], l["node2"], *[round(v / 10) for q in l["corners"] for v in (q["x"], q["y"])]] for l in tree["connections"]]})

# ---------- bônus em % que vieram juntos com o de número, porque o texto só muda no sinal: "+# de vida máxima" e "#% de vida máxima" ----------
affix_of = {str(v["id"]): v for v in data["affixes"].values()}
def attr_text(t, i):
    a = (affix_of.get(i) or {}).get("attributes") or []
    d = t["attributeDescriptions"].get(data["attributes"][str(a[0]["id"])]["name"]) if len(a) == 1 else ""
    return re.sub(r"\s+", " ", re.sub(r"\{[^}]*\}", "", re.sub(r"\[[^\[\]|]*\|([^|\]]*)\|[^\]]*\]", lambda m: "#%" if "%" in m[1] else "#", d or ""))).strip()
apart = []
for a in cat["affixes"]:
    apart.append(a)
    if "%" in a["p"]: continue
    pct = [i for i in a["i"] if "#%" in attr_text(en, i)]
    if not pct or len(pct) == len(a["i"]): continue
    a["i"] = [i for i in a["i"] if i not in pct]
    apart.append({"i": pct, "p": attr_text(pt, pct[0]), "e": attr_text(en, pct[0]), "c": a["c"], "v": 1})
cat["affixes"] = apart

# ---------- em português, colar e peça do Talismã se chamam "Amuleto": z = 1 bônus só do Talismã, 2 só de colar ----------
CHARM, AMULET = set(data["itemTypes"]["Charm"]["itemLabels"]), set(data["itemTypes"]["Amulet"]["itemLabels"])
where, by_id = {}, {str(v["id"]): (k, v) for k, v in data["affixes"].items()}
flat = lambda a: re.sub(r"\W+", " ", a["p"].lower()).strip()
for a in cat["affixes"]:
    for k, v in (by_id[i] for i in a["i"] if i in by_id):
        w, has = where.setdefault(flat(a), set()), set(v.get("itemLabels") or [])
        if has & CHARM: w.add(1)
        if has & AMULET and not re.search("UNIQUE|UBER", k): w.add(2)
for a in cat["affixes"]:
    a.pop("z", None); w = where.get(flat(a), set())
    if len(w) == 1: a["z"] = min(w)

dst.write_text(json.dumps(cat, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(sum("g" in u for u in cat["uniques"]), "unicos com imagem;", [(x["t"], x["p"], x["e"]) for x in cat["icons"]])
print(len(skills), "habilidades", [sum(s["c"] == i for s in skills) for i in range(8)], {s["m"] for s in skills}, dst.stat().st_size)
print(len(defs), "nos;", lost, "com texto incompleto;", [x["d"] for x in defs if x["k"] == "l"][:6], [x for x in defs if x["k"] in "rm"][:4])
