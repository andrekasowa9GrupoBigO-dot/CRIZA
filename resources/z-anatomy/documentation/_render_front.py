import bpy, math, os
from mathutils import Vector
base = r"C:\Projetos\CRIZA\frontend\public\models\anatomy"
files = ["skeletal/skeleton_axial.glb","muscular/muscles_trunk.glb","muscular/muscles_limbs.glb","nervous/brain_cortex.glb","cardiovascular/heart_detailed.glb","visceral/digestive_tract.glb"]
bpy.ops.wm.read_factory_settings(use_empty=True)
for f in files:
    bpy.ops.import_scene.gltf(filepath=os.path.join(base,f))
# bbox
mn=Vector((1e18,1e18,1e18)); mx=Vector((-1e18,-1e18,-1e18))
for o in bpy.context.scene.objects:
    if o.type!='MESH': continue
    for c in o.bound_box:
        w=o.matrix_world@Vector(c)
        for i in range(3):
            mn[i]=min(mn[i],w[i]); mx[i]=max(mx[i],w[i])
ctr=(mn+mx)/2
size=mx-mn
# camera looking +Y (three +Z = blender -Y). Place at -Y.
cam_data=bpy.data.cameras.new("cam"); cam=bpy.data.objects.new("cam",cam_data)
bpy.context.scene.collection.objects.link(cam)
cam_data.type='ORTHO'; cam_data.ortho_scale=max(size.x,size.z)*1.15
cam.location=(ctr.x, mn.y-5, ctr.z)
cam.rotation_euler=(math.radians(90),0,0)
bpy.context.scene.camera=cam
sc=bpy.context.scene
sc.render.engine='BLENDER_WORKBENCH'
sc.render.resolution_x=600; sc.render.resolution_y=900
sc.render.film_transparent=False
sc.display.shading.light='STUDIO'
sc.display.shading.color_type='SINGLE'
sc.display.shading.single_color=(0.8,0.8,0.8)
sc.render.filepath=r"C:\Projetos\CRIZA\resources\z-anatomy\documentation\_front_render.png"
bpy.ops.render.render(write_still=True)
print("RENDERED bbox_dims",[round(v,3) for v in size],"center",[round(v,3) for v in ctr])
