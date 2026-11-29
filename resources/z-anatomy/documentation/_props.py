import bpy
props = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
for p in props:
    if 'hierarch' in p or 'parent' in p or 'flatten' in p or 'apply' in p:
        print("PROP", p)
