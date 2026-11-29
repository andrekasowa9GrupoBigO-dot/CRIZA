"""Inspeccao profunda: tipos de objetos, visibilidade de coleccoes e materiais.
Foco no subsistema cardiovascular (arterias/veias) e nos shaders originais.
"""
import bpy
import json
from collections import Counter, defaultdict

OUT = r"C:\Projetos\CRIZA\resources\z-anatomy\documentation\_deep_inspect.json"

# ---- mapa pai de coleccao (Blender 5.3 nao tem Collection.parent)
parent_of = {}
for c in bpy.data.collections:
    for ch in c.children:
        parent_of[ch.name] = c.name

def ancestors(coll):
    names = [coll.name]
    p = coll.name
    seen = 0
    while p in parent_of and seen < 80:
        p = parent_of[p]
        names.append(p)
        seen += 1
    return names

# ---- flags de coleccoes (bpy.data)
coll_flags = []
for c in bpy.data.collections:
    coll_flags.append({
        "name": c.name,
        "hide_viewport": bool(c.hide_viewport),
        "hide_render": bool(c.hide_render),
        "hide_select": bool(getattr(c, "hide_select", False)),
        "objects": len(c.objects),
        "children": len(c.children),
    })

# ---- flags de layer collections (exclude/hide)
layer_flags = []
def walk_lc(lc, depth=0):
    layer_flags.append({
        "name": lc.name,
        "depth": depth,
        "exclude": bool(lc.exclude),
        "hide_viewport": bool(lc.hide_viewport),
        "collection_hide_viewport": bool(lc.collection.hide_viewport),
    })
    for ch in lc.children:
        walk_lc(ch, depth + 1)
walk_lc(bpy.context.view_layer.layer_collection)

# ---- contagem global por tipo
type_counts = Counter(o.type for o in bpy.data.objects)

# ---- objetos do subtree cardiovascular
CARDIO_KW = ["cardio", "angiolog", "arter", "vein", "vascular", "heart", "circulat"]

def in_cardio(o):
    for c in o.users_collection:
        for a in ancestors(c):
            al = a.lower()
            if any(k in al for k in CARDIO_KW):
                return True
    return False

cardio = []
for o in bpy.data.objects:
    if not in_cardio(o):
        continue
    entry = {
        "name": o.name,
        "type": o.type,
        "collections": [c.name for c in o.users_collection],
        "dims": [round(d, 4) for d in o.dimensions],
        "hide_viewport": bool(o.hide_viewport),
        "hide_render": bool(o.hide_render),
        "hide_get": bool(o.hide_get()) if hasattr(o, "hide_get") else None,
        "materials": [m.name for m in o.data.materials if m] if o.data and hasattr(o.data, "materials") else [],
        "parent": o.parent.name if o.parent else None,
    }
    if o.type == "CURVE" and o.data:
        entry["splines"] = len(o.data.splines)
        entry["bevel_depth"] = round(getattr(o.data, "bevel_depth", 0.0), 4)
    if o.type == "MESH" and o.data:
        entry["vertices"] = len(o.data.vertices)
        entry["polygons"] = len(o.data.polygons)
    cardio.append(entry)

cardio_type_counts = Counter(e["type"] for e in cardio)

# ---- materiais: setup de nodes e cores
def mat_info(m):
    info = {
        "name": m.name,
        "use_nodes": bool(m.use_nodes),
        "diffuse_color": [round(x, 4) for x in m.diffuse_color],
        "nodes": [],
        "principled": False,
        "base_color": None,
    }
    if m.use_nodes and m.node_tree:
        for n in m.node_tree.nodes:
            info["nodes"].append(n.type)
            if n.type == "BSDF_PRINCIPLED":
                info["principled"] = True
                try:
                    bc = n.inputs["Base Color"].default_value
                    info["base_color"] = [round(x, 4) for x in bc]
                except Exception:
                    pass
    return info

# apenas materiais usados por objetos do cardio + resumo global
cardio_mat_names = set()
for o in bpy.data.objects:
    if o.type in ("MESH", "CURVE") and in_cardio(o) and o.data and hasattr(o.data, "materials"):
        for m in o.data.materials:
            if m:
                cardio_mat_names.add(m.name)

cardio_materials = [mat_info(bpy.data.materials[nm]) for nm in sorted(cardio_mat_names) if nm in bpy.data.materials]

all_mat_summary = {
    "total": len(bpy.data.materials),
    "use_nodes": sum(1 for m in bpy.data.materials if m.use_nodes),
    "with_principled": 0,
    "node_type_hist": {},
}
hist = Counter()
for m in bpy.data.materials:
    if m.use_nodes and m.node_tree:
        for n in m.node_tree.nodes:
            hist[n.type] += 1
        if any(n.type == "BSDF_PRINCIPLED" for n in m.node_tree.nodes):
            all_mat_summary["with_principled"] += 1
all_mat_summary["node_type_hist"] = dict(hist.most_common(20))

# contagem de curvas por sistema (para saber quantas converter)
curve_by_coll = defaultdict(int)
for o in bpy.data.objects:
    if o.type != "CURVE":
        continue
    for c in o.users_collection:
        curve_by_coll[c.name] += 1

out = {
    "type_counts": dict(type_counts),
    "collection_flags": coll_flags,
    "layer_flags": layer_flags,
    "cardio_type_counts": dict(cardio_type_counts),
    "cardio_objects": cardio,
    "cardio_materials": cardio_materials,
    "all_mat_summary": all_mat_summary,
    "curve_by_collection": dict(sorted(curve_by_coll.items(), key=lambda kv: -kv[1])[:40]),
}

with open(OUT, "w", encoding="utf-8") as f:
    json.dump(out, f, indent=2, ensure_ascii=False)

print("DEEP_INSPECT_OK")
print("type_counts=", dict(type_counts))
print("cardio_type_counts=", dict(cardio_type_counts))
print("total_materials=", len(bpy.data.materials), "with_principled=", all_mat_summary["with_principled"])
print("total_curves=", type_counts.get("CURVE", 0))
