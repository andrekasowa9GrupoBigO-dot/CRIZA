import bpy, math, os, re
from mathutils import Vector
base = r"C:\Projetos\CRIZA\frontend\public\models\anatomy"
ess = [
 ("skeletal/skeleton_axial.glb","skeletal"),
 ("muscular/muscles_trunk.glb","muscular"),
 ("muscular/muscles_limbs.glb","muscular"),
 ("cardiovascular/heart_detailed.glb","cardio"),
 ("nervous/brain_cortex.glb","nervous"),
 ("visceral/digestive_tract.glb","visceral"),
 ("visceral/respiratory_system.glb","visceral"),
]
def hexc(h): return (h[0]/255.0,h[1]/255.0,h[2]/255.0,1.0)
def col_for(sub, n):
    n=n.lower()
    if sub=='muscular':
        if re.search(r'fascia|tendon|aponeurosis|aponeurotic|retinaculum',n): return (226,232,240)
        return (158,42,43)
    if sub=='skeletal': return (232,222,200)
    if sub=='cardio':
        if re.search(r'vein|vena|venous',n): return (29,78,216)
        return (193,18,31)
    if sub=='nervous':
        if re.search(r'cortex|cerebr|cerebell|brain|hemisphere|gyrus|sulcus|lobe|thalam|hippocamp|amygdala|encephal',n): return (216,180,160)
        return (234,179,8)
    if sub=='visceral':
        if re.search(r'liver|hepat',n): return (127,29,29)
        if re.search(r'kidney|renal|adrenal|suprarenal',n): return (139,58,58)
        if re.search(r'lung|bronch|trachea|pleura|alveol',n): return (217,119,127)
        if re.search(r'stomach|gaster|intestin|colon|jejun|ileum|duoden|caec|cecum|rectum|oesophag|esophag|appendix',n): return (217,119,127)
        return (192,106,90)
    return (180,190,205)
bpy.ops.wm.read_factory_settings(use_empty=True)
for f,sub in ess:
    bpy.ops.import_scene.gltf(filepath=os.path.join(base,f))
    for o in bpy.context.selected_objects:
        if o.type!='MESH': continue
        m=bpy.data.materials.new(o.name+"_c"); m.use_nodes=False
        m.diffuse_color=hexc(col_for(sub,o.name))
        o.data.materials.clear(); o.data.materials.append(m)
mn=Vector((1e18,1e18,1e18)); mx=Vector((-1e18,-1e18,-1e18))
for o in bpy.context.scene.objects:
    if o.type!='MESH': continue
    for c in o.bound_box:
        w=o.matrix_world@Vector(c)
        for i in range(3):
            mn[i]=min(mn[i],w[i]); mx[i]=max(mx[i],w[i])
ctr=(mn+mx)/2; size=mx-mn
cam_data=bpy.data.cameras.new("cam"); cam=bpy.data.objects.new("cam",cam_data)
bpy.context.scene.collection.objects.link(cam)
cam_data.type='ORTHO'; cam_data.ortho_scale=max(size.x,size.z)*1.12
cam.location=(ctr.x, mn.y-5, ctr.z); cam.rotation_euler=(math.radians(90),0,0)
bpy.context.scene.camera=cam
sc=bpy.context.scene
sc.render.engine='BLENDER_WORKBENCH'
sc.render.resolution_x=600; sc.render.resolution_y=900
sc.display.shading.light='STUDIO'; sc.display.shading.color_type='MATERIAL'
sc.render.filepath=r"C:\Projetos\CRIZA\resources\z-anatomy\documentation\_color_render.png"
bpy.ops.render.render(write_still=True)
print("COLOR_RENDER_DONE")
