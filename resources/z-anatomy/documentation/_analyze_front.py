import bpy
from mathutils import Vector
p = r"C:\Projetos\CRIZA\frontend\public\models\anatomy\skeletal\skeleton_axial.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=p)

def centroid(pred):
    acc=Vector((0,0,0)); n=0; names=[]
    for o in bpy.context.scene.objects:
        if o.type!='MESH': continue
        nm=o.name.lower()
        if pred(nm):
            # world centroid = matrix @ local center approx via bound_box center
            bb=[o.matrix_world@Vector(c) for c in o.bound_box]
            c=sum(bb,Vector((0,0,0)))/8.0
            acc+=c; n+=1; names.append(o.name)
    if n==0: return None,[]
    return acc/n, names

def has(nm,kws): return any(k in nm for k in kws)

post, pn = centroid(lambda n: has(n,['occipital']))
ant, an = centroid(lambda n: has(n,['frontal','nasal','maxilla','mandible','teeth','zygomatic']))
print("POST occipital centroid:", None if not post else [round(v,3) for v in post], "count", len(pn))
print("ANT frontal/nasal centroid:", None if not ant else [round(v,3) for v in ant], "count", len(an))
if post and ant:
    d = ant - post   # Blender-space anterior direction
    print("DELTA_blender:", [round(v,3) for v in d])
    # map Blender(x,y,z) -> three(x, z, -y)
    dt = (d.x, d.z, -d.y)
    import math
    if abs(d.length)>0:
        print("DELTA_three:", [round(v,3) for v in dt])
        # dominant horizontal axis sign
        ax='X' if abs(dt[0])>abs(dt[2]) else 'Z'
        print("ANTERIOR dominant:", ax, "sign", (1 if (dt[0] if ax=='X' else dt[2])>=0 else -1))
