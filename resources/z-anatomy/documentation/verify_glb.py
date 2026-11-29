"""Verifica GLBs re-importando e medindo a bounding box world (nao colapsada)."""
import bpy
import os
import json
from mathutils import Vector

STAGE = r"C:\Projetos\CRIZA\resources\z-anatomy\exports_fixed"
OUT = r"C:\Projetos\CRIZA\resources\z-anatomy\documentation\_verify_glb.json"

files = []
for root, _, fnames in os.walk(STAGE):
    for fn in fnames:
        if fn.endswith('.glb'):
            files.append(os.path.join(root, fn))

results = []
for path in sorted(files):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    try:
        bpy.ops.import_scene.gltf(filepath=path)
    except Exception as e:
        results.append({'file': os.path.relpath(path, STAGE), 'error': str(e)})
        continue
    mn = Vector((1e18, 1e18, 1e18))
    mx = Vector((-1e18, -1e18, -1e18))
    n_mesh = 0
    n_verts = 0
    for obj in bpy.context.scene.objects:
        if obj.type != 'MESH':
            continue
        n_mesh += 1
        n_verts += len(obj.data.vertices)
        for corner in obj.bound_box:
            w = obj.matrix_world @ Vector(corner)
            mn.x = min(mn.x, w.x); mn.y = min(mn.y, w.y); mn.z = min(mn.z, w.z)
            mx.x = max(mx.x, w.x); mx.y = max(mx.y, w.y); mx.z = max(mx.z, w.z)
    # glTF Y-up -> reimport Blender converts back to Z-up; report Blender-space dims
    dims = [round(mx.x - mn.x, 4), round(mx.y - mn.y, 4), round(mx.z - mn.z, 4)]
    center = [round((mx.x + mn.x) / 2, 4), round((mx.y + mn.y) / 2, 4), round((mx.z + mn.z) / 2, 4)]
    materials = len({m.name for o in bpy.context.scene.objects if o.type == 'MESH' for m in o.data.materials if m})
    results.append({
        'file': os.path.relpath(path, STAGE).replace('\\', '/'),
        'meshes': n_mesh, 'vertices': n_verts,
        'dims': dims, 'center': center,
        'materials': materials,
        'collapsed': (max(dims) < 1e-3),
    })
    print('VERIFY %s meshes=%d dims=%s mats=%d' % (os.path.basename(path), n_mesh, dims, materials))

with open(OUT, 'w', encoding='utf-8') as f:
    json.dump(results, f, indent=2)
print('VERIFY_DONE')
