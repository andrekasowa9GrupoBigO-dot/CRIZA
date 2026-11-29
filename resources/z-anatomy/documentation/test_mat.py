import bpy, os

def show_all_layers(lc):
    lc.exclude = False
    lc.hide_viewport = False
    for ch in lc.children:
        show_all_layers(ch)

show_all_layers(bpy.context.view_layer.layer_collection)
for c in bpy.data.collections:
    c.hide_viewport = False
    c.hide_render = False
for o in bpy.data.objects:
    try: o.hide_set(False)
    except Exception: pass
    o.hide_viewport = False
    o.hide_select = False
bpy.context.view_layer.update()

def name_color(n):
    n = (n or '').lower()
    if 'bone' in n: return (0.88, 0.84, 0.74, 1.0)
    if 'nerve' in n: return (0.92, 0.70, 0.03, 1.0)
    if 'artery' in n: return (0.78, 0.16, 0.16, 1.0)
    if 'trapezius' in n: return (0.62, 0.16, 0.16, 1.0)
    return (0.72, 0.72, 0.74, 1.0)

def ensure(mat):
    if not mat.use_nodes:
        mat.use_nodes = True
    nt = mat.node_tree
    col = name_color(mat.name)
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    pr = nt.nodes.new('ShaderNodeBsdfPrincipled')
    pr.inputs['Base Color'].default_value = col
    pr.inputs['Roughness'].default_value = 0.55
    pr.inputs['Metallic'].default_value = 0.0
    if 'Emission Strength' in pr.inputs:
        try: pr.inputs['Emission Strength'].default_value = 0.0
        except Exception: pass
    nt.links.new(pr.outputs['BSDF'], out.inputs['Surface'])

for m in bpy.data.materials:
    if m.users > 0 and (m.name in {'Bone', 'Bone-1', 'Trapezius', 'Nerve', 'Artery', 'Organ', 'Bronchi'}):
        ensure(m)
        print('FIXED', m.name)

wanted = {'Bone', 'Bone-1', 'Trapezius', 'Nerve', 'Artery', 'Organ', 'Bronchi'}
for o in bpy.context.view_layer.objects:
    try: o.select_set(False)
    except Exception: pass
sel = 0
for o in bpy.data.objects:
    if o.type != 'MESH':
        continue
    if any(m and m.name in wanted for m in o.data.materials):
        try:
            o.select_set(True)
            sel += 1
        except Exception:
            pass
print('SELECTED', sel)
bpy.ops.export_scene.gltf(filepath=r'C:\Projetos\CRIZA\resources\z-anatomy\documentation\_mat_test.glb',
                          export_format='GLB', use_selection=True, export_materials='EXPORT', export_yup=True)
print('TEST_EXPORTED')
