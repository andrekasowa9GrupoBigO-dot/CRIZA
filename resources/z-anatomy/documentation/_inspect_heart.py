import bpy, os
from mathutils import Vector
p = r"C:\Projetos\CRIZA\resources\z-anatomy\exports_fixed\cardiovascular\heart_detailed.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=p)
rows=[]
for o in bpy.context.scene.objects:
    if o.type!='MESH': continue
    mn=Vector((1e18,1e18,1e18)); mx=Vector((-1e18,-1e18,-1e18))
    for c in o.bound_box:
        w=o.matrix_world@Vector(c)
        for i in range(3):
            mn[i]=min(mn[i],w[i]); mx[i]=max(mx[i],w[i])
    d=[round(mx[i]-mn[i],3) for i in range(3)]
    ctr=[round((mx[i]+mn[i])/2,3) for i in range(3)]
    rows.append((max(d), o.name, d, ctr))
rows.sort(reverse=True)
for r in rows:
    print("MESH", r[1], "dims", r[2], "ctr", r[3])
