"""Inspecciona a estrutura de coleccoes/objetos do Startup.blend (headless)."""
import bpy
import json
from collections import defaultdict

OUT = r"C:\Projetos\CRIZA\resources\z-anatomy\documentation\_blend_inspect.json"

# Mapa coleccao -> nomes de objetos MESH
coll_meshes = defaultdict(list)
all_mesh = 0
non_identity = 0

for obj in bpy.data.objects:
    if obj.type != 'MESH':
        continue
    all_mesh += 1
    # world matrix translation
    t = obj.matrix_world.translation
    if abs(t.x) > 1e-4 or abs(t.y) > 1e-4 or abs(t.z) > 1e-4:
        non_identity += 1
    for coll in obj.users_collection:
        coll_meshes[coll.name].append(obj.name)

# Hierarquia de coleccoes
def coll_tree(coll, depth=0):
    lines = []
    direct = sum(1 for o in coll.objects if o.type == 'MESH')
    children = list(coll.children)
    lines.append({
        "name": coll.name,
        "depth": depth,
        "direct_mesh": direct,
        "children": [c.name for c in children],
    })
    for c in children:
        lines.extend(coll_tree(c, depth + 1))
    return lines

child_names = set()
for c in bpy.data.collections:
    for ch in c.children:
        child_names.add(ch.name)
roots = [c for c in bpy.data.collections if c.name not in child_names]
tree = []
for r in roots:
    tree.extend(coll_tree(r))

summary = {
    "total_objects": len(bpy.data.objects),
    "total_mesh_objects": all_mesh,
    "meshes_with_nonzero_translation": non_identity,
    "total_collections": len(bpy.data.collections),
    "collection_tree": tree,
    "collection_mesh_counts": {k: len(v) for k, v in sorted(coll_meshes.items())},
}

# Amostra de meshes (nome, world loc, dims, #materials, tem color attr)
samples = []
for obj in list(bpy.data.objects):
    if obj.type != 'MESH':
        continue
    if len(samples) >= 40:
        break
    t = obj.matrix_world.translation
    has_color = bool(getattr(obj.data, 'color_attributes', None) and len(obj.data.color_attributes) > 0)
    samples.append({
        "name": obj.name,
        "collections": [c.name for c in obj.users_collection],
        "world_loc": [round(t.x, 3), round(t.y, 3), round(t.z, 3)],
        "dims": [round(d, 3) for d in obj.dimensions],
        "materials": [m.name for m in obj.data.materials if m],
        "has_color_attr": has_color,
        "parent": obj.parent.name if obj.parent else None,
    })
summary["samples"] = samples

with open(OUT, "w", encoding="utf-8") as f:
    json.dump(summary, f, indent=2, ensure_ascii=False)

print("INSPECT_OK")
print("total_mesh_objects=", all_mesh, " non_identity=", non_identity, " collections=", len(bpy.data.collections))
