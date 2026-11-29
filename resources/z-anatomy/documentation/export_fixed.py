"""
CRIZA LAB - Re-exportacao COMPLETA (Fase 2B):
 - Activa TODAS as coleccoes anatomicas (hide_viewport/hide_render/exclude = False).
 - Converte as CURVES (arterias/veias/nervos modelados como splines) em MESH.
 - Garante um BSDF Principled ligado ao Material Output em TODOS os materiais,
   com cores fisiologicas reais gravadas no glTF.
 - Exporta por sistema/sub-grupo preservando as posicoes anatomicas.

Mantem fora: textos/labels/marcadores auxiliares (objects .j/.o/.i/.t/-txt).
"""
import bpy
import os
import re
import json
from collections import defaultdict

STAGE = r"C:\Projetos\CRIZA\resources\z-anatomy\exports_fixed"
REPORT = r"C:\Projetos\CRIZA\resources\z-anatomy\documentation\_export_fixed_report.json"

os.makedirs(STAGE, exist_ok=True)

# ============================================================ 1. VISIBILIDADE
def show_all_layers(lc):
    lc.exclude = False
    lc.hide_viewport = False
    for ch in lc.children:
        show_all_layers(ch)

show_all_layers(bpy.context.view_layer.layer_collection)

for c in bpy.data.collections:
    c.hide_viewport = False
    c.hide_render = False
    try:
        c.hide_select = False
    except Exception:
        pass

for obj in bpy.data.objects:
    try:
        obj.hide_set(False)
    except Exception:
        pass
    obj.hide_viewport = False
    obj.hide_render = False
    obj.hide_select = False

bpy.context.view_layer.update()

# ============================================================ 2. HIERARQUIA
parent_of = {}
for c in bpy.data.collections:
    for ch in c.children:
        parent_of[ch.name] = c.name

def ancestors_lower(obj):
    names = set()
    for c in obj.users_collection:
        names.add(c.name.lower())
        p = c.name
        seen = 0
        while p in parent_of and seen < 80:
            p = parent_of[p]
            names.add(p.lower())
            seen += 1
    return names

HELPER_RE = re.compile(r'\.(j|o|i|or|ol|ir|il|t|g)$', re.IGNORECASE)

def is_helper(name):
    if HELPER_RE.search(name):
        return True
    if name.lower().endswith('-txt'):
        return True
    return False

# ============================================================ 3. SISTEMA
SIS_TOKENS = {
    'skeletal': 'skeletal system',
    'muscular': 'muscular system',
    'cardio': 'cardiovascular system',
    'nervous': 'nervous system',
    'visceral': 'visceral systems',
}

def system_of(obj):
    joined = ' || '.join(ancestors_lower(obj))
    if 'skeletal system' in joined:
        return 'skeletal'
    if 'cardiovascular system' in joined:
        return 'cardio'
    if 'nervous system' in joined:
        return 'nervous'
    if 'visceral systems' in joined:
        return 'visceral'
    if 'muscular system' in joined:
        return 'muscular'
    return None

# ============================================================ 4. CURVES -> MESH
def convert_curves_to_mesh():
    targets = [o for o in bpy.data.objects
               if o.type == 'CURVE' and not is_helper(o.name) and system_of(o) is not None]
    for o in targets:
        try:
            o.hide_set(False)
        except Exception:
            pass
        o.hide_viewport = False
        o.hide_render = False
        o.hide_select = False
    for o in bpy.context.view_layer.objects:
        try:
            o.select_set(False)
        except Exception:
            pass
    sel = []
    for o in targets:
        try:
            o.select_set(True)
            sel.append(o)
        except Exception:
            pass
    if sel:
        bpy.context.view_layer.objects.active = sel[0]
        try:
            bpy.ops.object.convert(target='MESH')
        except Exception as exc:
            print('CONVERT_FALLBACK', exc)
            depsgraph = bpy.context.evaluated_depsgraph_get()
            for o in list(sel):
                try:
                    ev = o.evaluated_get(depsgraph)
                    me = bpy.data.meshes.new_from_object(ev, depsgraph=depsgraph)
                    o.data = me
                    o.type = 'MESH'
                except Exception as exc2:
                    print('CONVERT_SKIP', o.name, exc2)
    print('CONVERTED_CURVES %d / %d' % (len(sel), len(targets)))
    return len(sel)

curves_converted = convert_curves_to_mesh()

# ============================================================ 5. MATERIAIS
def _name_color(name):
    n = (name or '').lower()
    if 'pulmonary artery' in n:
        return (0.39, 0.23, 0.78, 1.0)
    if 'pulmonary vein' in n:
        return (0.78, 0.23, 0.31, 1.0)
    if 'artery' in n or 'arterial' in n or 'aorta' in n:
        return (0.78, 0.16, 0.16, 1.0)
    if 'vein' in n or 'venous' in n or 'sinus' in n:
        return (0.19, 0.17, 0.78, 1.0)
    if ('nerve' in n or 'nerv' in n or 'plexus' in n or 'ganglion' in n
            or 'ganglia' in n):
        return (0.92, 0.70, 0.03, 1.0)
    if 'bone' in n or 'osseous' in n or 'skeletal' in n or 'cartilage' in n:
        return (0.70, 0.62, 0.57, 1.0) if 'cartilage' in n else (0.91, 0.87, 0.78, 1.0)
    if ('ligament' in n or 'tendon' in n or 'fascia' in n or 'aponeuro' in n
            or 'retinaculum' in n):
        return (0.85, 0.82, 0.72, 1.0)
    if 'liver' in n or 'hepat' in n:
        return (0.50, 0.11, 0.11, 1.0)
    if 'kidney' in n or 'renal' in n:
        return (0.55, 0.23, 0.23, 1.0)
    if 'lung' in n or 'pleura' in n or 'bronch' in n or 'trachea' in n:
        return (0.85, 0.47, 0.50, 1.0)
    if 'brain' in n or 'cortex' in n or 'cerebr' in n or 'cerebell' in n:
        return (0.85, 0.71, 0.63, 1.0)
    if 'fat' in n or 'adipose' in n:
        return (0.90, 0.82, 0.55, 1.0)
    if 'skin' in n or 'derm' in n:
        return (0.82, 0.66, 0.55, 1.0)
    if 'muscle' in n or 'muscular' in n:
        return (0.62, 0.16, 0.16, 1.0)
    if 'suture' in n or 'teeth' in n or 'dentine' in n or 'enamel' in n or 'tooth' in n:
        return (0.88, 0.84, 0.74, 1.0)
    if 'white matter' in n:
        return (0.82, 0.80, 0.76, 1.0)
    if 'grey matter' in n or 'gray matter' in n:
        return (0.58, 0.56, 0.54, 1.0)
    if 'lcr' in n or 'csf' in n or 'cerebrospinal' in n:
        return (0.86, 0.88, 0.78, 1.0)
    if 'brain-inner' in n:
        return (0.86, 0.66, 0.52, 1.0)
    if 'mucosa' in n or 'mucous' in n:
        return (0.72, 0.30, 0.34, 1.0)
    if 'gland' in n:
        return (0.80, 0.40, 0.24, 1.0)
    if 'iris' in n:
        return (0.10, 0.08, 0.08, 1.0)
    if 'cornea' in n or 'eye' in n:
        return (0.80, 0.82, 0.84, 1.0)
    if 'viscus' in n or 'organ' in n or 'visceral' in n:
        return (0.75, 0.42, 0.36, 1.0)
    return None

SUBSYS_COLOR = {
    'skeletal': (0.91, 0.87, 0.78, 1.0),
    'muscular': (0.62, 0.16, 0.16, 1.0),
    'cardio': (0.78, 0.16, 0.16, 1.0),
    'nervous': (0.92, 0.70, 0.03, 1.0),
    'visceral': (0.75, 0.42, 0.36, 1.0),
}

# quais subsistemas usam cada material (para fallback por sistema)
mat_users = defaultdict(set)
for obj in bpy.data.objects:
    if obj.type not in ('MESH', 'CURVE'):
        continue
    if is_helper(obj.name):
        continue
    sysid = system_of(obj)
    if not sysid or not obj.data or not hasattr(obj.data, 'materials'):
        continue
    for m in obj.data.materials:
        if m:
            mat_users[m.name].add(sysid)

def _resolve_color(mat):
    col = _name_color(mat.name)
    if col is not None:
        return col, 'name'
    subs = mat_users.get(mat.name, set())
    for s in ('muscular', 'cardio', 'nervous', 'skeletal', 'visceral'):
        if s in subs:
            return SUBSYS_COLOR[s], 'subsystem'
    # fallback: diffuse_color (viewport) se nao for o cinza default 0.8
    d = mat.diffuse_color
    if not (abs(d[0] - 0.8) < 0.02 and abs(d[1] - 0.8) < 0.02 and abs(d[2] - 0.8) < 0.02):
        return (d[0], d[1], d[2], 1.0), 'diffuse'
    return (0.72, 0.72, 0.74, 1.0), 'default'

def ensure_principled(mat):
    if not mat.use_nodes:
        mat.use_nodes = True
def ensure_principled(mat):
    if not mat.use_nodes:
        mat.use_nodes = True
    nt = mat.node_tree
    col, reason = _resolve_color(mat)
    # Reconstroi a arvore: um unico Principled ligado directamente ao Output.
    # Garante baseColorFactor limpo no glTF (sem emissiveFactor branco nem
    # cadeias GROUP/Attribute que o exportador nao consegue converter).
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    out.location = (240, 0)
    pr = nt.nodes.new('ShaderNodeBsdfPrincipled')
    pr.location = (-200, 0)
    pr.inputs['Base Color'].default_value = col
    pr.inputs['Roughness'].default_value = 0.55
    pr.inputs['Metallic'].default_value = 0.0
    if 'Emission Strength' in pr.inputs:
        try:
            pr.inputs['Emission Strength'].default_value = 0.0
        except Exception:
            pass
    nt.links.new(pr.outputs['BSDF'], out.inputs['Surface'])
    return True, reason

material_report = []
for mat in bpy.data.materials:
    if mat.users == 0:
        continue
    created, reason = ensure_principled(mat)
    bc = next((list(n.inputs['Base Color'].default_value)
               for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    material_report.append({
        'material': mat.name,
        'color': [round(x, 3) for x in bc] if bc else None,
        'created_principled': created,
        'reason': reason,
        'users_subsystems': sorted(mat_users.get(mat.name, set())),
    })

created_count = sum(1 for m in material_report if m['created_principled'])
print('MATERIALS_FIXED %d criados / %d usados' % (created_count, len(material_report)))

# ============================================================ 6. AGRUPAMENTO
AXIAL_KW = ['skull', 'cranium', 'cranial', 'mandible', 'maxilla', 'vertebra', 'vertebral',
            'rib', 'sternum', 'xiphoid', 'hyoid', 'sphenoid', 'ethmoid', 'frontal bone',
            'parietal', 'occipital', 'temporal bone', 'nasal', 'lacrimal', 'zygomatic',
            'palatine', 'vomer', 'sacrum', 'coccyx', 'atlas', 'axis', 'intervertebral',
            'costal cartilage', 'thoracic skeleton']
VERT_RE = re.compile(r'\b(c[1-7]|t(?:1[0-2]|[1-9])|l[1-5]|s[1-5])\b')

def skel_group(obj):
    anc = ancestors_lower(obj)
    n = obj.name.lower()
    if 'axial skeleton' in anc:
        return 'axial'
    if 'appendicular skeleton' in anc:
        return 'appendicular'
    if any(k in n for k in AXIAL_KW):
        return 'axial'
    blob = ' '.join(anc)
    if 'axial skeleton' in blob or 'vertebral column' in blob or 'thoracic skeleton' in blob:
        return 'axial'
    if VERT_RE.search(n):
        return 'axial'
    return 'appendicular'

HEADNECK = {'muscles of head', 'muscles of neck'}
LIMB_MUS = {'muscles of upper limb', 'muscles of lower limb', 'muscles of hand', 'muscles of foot'}
LOW_LIMB = {'left upper limb', 'right upper limb', 'left lower limb', 'right lower limb'}

def mus_group(obj):
    anc = ancestors_lower(obj)
    if anc & HEADNECK:
        return 'headneck'
    if anc & LIMB_MUS or anc & LOW_LIMB:
        return 'limbs'
    if 'head' in anc or 'neck' in anc:
        return 'headneck'
    return 'trunk'

HEART_KW = ['heart', 'atrium', 'ventricle of heart', 'myocard', 'epicard', 'endocard',
            'pericard', 'mitral', 'tricuspid', 'aortic valve', 'pulmonary valve', 'coronary',
            'cardiac', 'fossa ovalis', 'chordae', 'papillary', 'pulmonary trunk', 'sinus node',
            'interventricular', 'interatrial']

def cardio_group(obj):
    anc = ancestors_lower(obj)
    n = obj.name.lower()
    if 'heart' in anc:
        return 'heart'
    if any(k in n for k in HEART_KW):
        return 'heart'
    return 'vessels'

BRAIN_COLLS = {'brain', 'cerebrum', 'cerebral hemisphere', 'left cerebral hemisphere',
               'right cerebral hemisphere', 'neo-cortex', 'telencephalon', 'diencephalon',
               'cerebellum', 'brainstem', 'mesencephalon', 'pons', 'medulla oblongata',
               'limbic lobe', 'basal ganglia', 'corpus callosum', 'amygdala', 'hippocampus',
               'thalamus'}
BRAIN_KW = ['brain', 'cerebr', 'cortex', 'cerebell', 'thalam', 'hypothalam', 'hippocamp',
            'amygdala', 'corpus callosum', 'brainstem', 'medulla oblongata', 'pons',
            'midbrain', 'basal ganglia', 'caudate', 'putamen', 'globus pallidus',
            'substantia nigra']

def nerv_group(obj):
    anc = ancestors_lower(obj)
    n = obj.name.lower()
    if anc & BRAIN_COLLS:
        return 'brain'
    if any(k in n for k in BRAIN_KW):
        return 'brain'
    return 'nerves'

RESP_KW = ['lung', 'bronch', 'trachea', 'larynx', 'epiglottis', 'pleura', 'alveol',
           'nasal concha', 'nasal septum', 'thyroid cartilage', 'cricoid']
DIG_KW = ['esophagus', 'oesophagus', 'stomach', 'duoden', 'jejun', 'ileum', 'caec', 'cecum',
          'appendix', 'colon', 'rectum', 'anal', 'liver', 'hepatic', 'gallbladder', 'bile',
          'pancrea', 'parotid', 'submandibular', 'sublingual', 'tongue', 'tooth', 'teeth',
          'palate', 'pharynx']
URO_KW = ['kidney', 'renal', 'ureter', 'bladder', 'urethra', 'testis', 'epididym', 'deferens',
          'seminal', 'prostate', 'penis', 'scrotum', 'ovary', 'uterine', 'fallopian', 'uterus',
          'cervix', 'vagina', 'vulva', 'adrenal', 'suprarenal']

def visc_group(obj):
    anc = ancestors_lower(obj)
    n = obj.name.lower()
    if 'respiratory system' in anc or any(k in n for k in RESP_KW):
        return 'resp'
    if 'digestive system' in anc or 'digestive canal' in anc or any(k in n for k in DIG_KW):
        return 'dig'
    if ('urinary system' in anc or 'genital system' in anc or 'endocrine glands' in anc
            or any(k in n for k in URO_KW)):
        return 'uro'
    return 'dig'

GROUPERS = {
    'skeletal': skel_group,
    'muscular': mus_group,
    'cardio': cardio_group,
    'nervous': nerv_group,
    'visceral': visc_group,
}

TARGETS = {
    'skeletal': {'axial': 'skeletal/skeleton_axial.glb',
                 'appendicular': 'skeletal/skeleton_appendicular.glb'},
    'muscular': {'headneck': 'muscular/muscles_head_neck.glb',
                 'limbs': 'muscular/muscles_limbs.glb',
                 'trunk': 'muscular/muscles_trunk.glb'},
    'cardio': {'heart': 'cardiovascular/heart_detailed.glb',
               'vessels': 'cardiovascular/systemic_vessels.glb'},
    'nervous': {'brain': 'nervous/brain_cortex.glb',
                'nerves': 'nervous/peripheral_nerves.glb'},
    'visceral': {'resp': 'visceral/respiratory_system.glb',
                 'dig': 'visceral/digestive_tract.glb',
                 'uro': 'visceral/urogenital_system.glb'},
}

# ============================================================ 7. ATRIBUICAO
buckets = {}
helper_skipped = 0
no_system = 0
for obj in bpy.data.objects:
    if obj.type != 'MESH':
        continue
    if is_helper(obj.name):
        helper_skipped += 1
        continue
    sysid = system_of(obj)
    if not sysid:
        no_system += 1
        continue
    grp = GROUPERS[sysid](obj)
    key = TARGETS[sysid][grp]
    buckets.setdefault(key, []).append(obj)

print('ATTR helper_skipped=%d no_system=%d curves_converted=%d' % (helper_skipped, no_system, curves_converted))
for k in sorted(buckets):
    print('  bucket %s -> %d meshes' % (k, len(buckets[k])))

# ============================================================ 8. EXPORTACAO
def export_group(rel, objs):
    for o in bpy.context.view_layer.objects:
        try:
            o.select_set(False)
        except Exception:
            pass
    count = 0
    for o in objs:
        try:
            o.hide_set(False)
        except Exception:
            pass
        o.hide_viewport = False
        o.hide_render = False
        o.hide_select = False
        try:
            o.select_set(True)
            count += 1
        except Exception:
            pass
    if count == 0 or not objs:
        print('SKIP(empty) %s' % rel)
        return None
    bpy.context.view_layer.objects.active = objs[0]
    path = os.path.join(STAGE, rel.replace('/', os.sep))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        use_selection=True,
        export_apply=False,
        export_materials='EXPORT',
        export_yup=True,
        export_hierarchy_flatten_objs=True,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=12,
    )
    size = os.path.getsize(path) if os.path.exists(path) else 0
    print('EXPORTED %s meshes=%d (selected=%d) size=%d' % (rel, len(objs), count, size))
    return {'file': rel, 'meshes': len(objs), 'selected': count, 'bytes': size}

report = {'total_mesh': 0, 'helper_skipped': helper_skipped, 'no_system': no_system,
          'curves_converted': curves_converted, 'materials_fixed': material_report,
          'files': []}
for rel in sorted(set(sum([list(v.values()) for v in TARGETS.values()], []))):
    objs = buckets.get(rel, [])
    r = export_group(rel, objs)
    if r:
        report['files'].append(r)
    report['total_mesh'] += len(objs)

with open(REPORT, 'w', encoding='utf-8') as f:
    json.dump(report, f, indent=2)

print('EXPORT_PIPELINE_DONE total_mesh=%d' % report['total_mesh'])
