"""
CRIZA LAB — Fase 2: Pipeline de Exportação e Otimização Modular dos Modelos (.GLB)
Executa em Blender headless com Draco compression, saneamento geométrico e índice semântico TA2.
"""
import bpy
import os
import json
import re
import csv
from collections import defaultdict
from mathutils import Vector

blend_path = r"C:\Projetos\CRIZA\resources\z-anatomy\extracted\Z-Anatomy\Z-Anatomy\Startup.blend"
ta2_path = r"C:\Projetos\CRIZA\resources\z-anatomy\extracted\TA2.csv"
export_base = r"C:\Projetos\CRIZA\resources\z-anatomy\exports"
doc_dir = r"C:\Projetos\CRIZA\resources\z-anatomy\documentation"

# 1. Carrega base TA2
print("=== 1. Carregando base Terminologia Anatomica (TA2) ===")
ta2_dict = {}
with open(ta2_path, "r", encoding="utf-8", errors="ignore") as f:
    for line in f:
        line = line.strip().strip('"')
        if not line:
            continue
        parts = line.split(";")
        if len(parts) >= 6 and parts[0] != "TA2ID":
            tid, en, la, fr, es, pt = parts[0].strip(), parts[1].strip(), parts[2].strip(), parts[3].strip(), parts[4].strip(), parts[5].strip()
            ta2_dict[en.lower()] = {
                "id": tid, "en": en, "la": la, "pt": pt, "es": es, "fr": fr
            }
print(f"Total termos TA2 indexados: {len(ta2_dict)}")

# 2. Inspeciona nomes de objetos do blend
print("=== 2. Lendo nomes e tipos de objetos do Startup.blend ===")
with bpy.data.libraries.load(blend_path) as (df, dt):
    all_obj_names = list(df.objects)

print(f"Total de objetos no blend: {len(all_obj_names)}")

# 3. Classificação dos módulos de destino
# 11 ficheiros modulares organizados em 5 subsistemas
MODULE_FILES = {
    "skeletal/skeleton_axial.glb": {
        "keywords": ["skull", "cranium", "mandible", "maxilla", "vertebra", "rib", "sternum", "xiphoid", "hyoid", "sphenoid", "ethmoid", "frontal bone", "parietal bone", "occipital bone", "temporal bone", "nasal bone", "lacrimal bone", "zygomatic bone", "palatine bone", "vomer", "costal cartilage", "sacrum", "coccyx", "atlas", "axis", "c1", "c2", "c3", "c4", "c5", "c6", "c7", "t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8", "t9", "t10", "t11", "t12", "l1", "l2", "l3", "l4", "l5", "s1", "s2", "s3", "s4", "s5"]
    },
    "skeletal/skeleton_appendicular.glb": {
        "keywords": ["scapula", "clavicle", "humerus", "radius", "ulna", "carpal", "metacarpal", "phalanx of hand", "pelvis", "ilium", "ischium", "pubis", "hip bone", "acetabulum", "femur", "patella", "tibia", "fibula", "tarsal", "metatarsal", "phalanx of foot", "calcaneus", "talus", "navicular", "cuboid", "cuneiform", "trapezium", "trapezoid", "capitate", "hamate", "scaphoid", "lunate", "triquetrum", "pisiform", "meniscus", "disc", "labrum"]
    },
    "muscular/muscles_head_neck.glb": {
        "keywords": ["temporalis", "masseter", "pterygoid", "frontalis", "occipitalis", "orbicularis", "zygomaticus", "buccinator", "levator labii", "depressor", "mentalis", "risorius", "platysma", "sternocleidomastoid", "scalene", "digastric", "mylohyoid", "geniohyoid", "sternohyoid", "omohyoid", "thyrohyoid", "trapezius (cervical", "splenius capitis", "semispinalis capitis", "longus colli", "longus capitis", "pharyngeal constrictor"]
    },
    "muscular/muscles_trunk.glb": {
        "keywords": ["pectoralis", "subclavius", "serratus", "intercostal", "diaphragm", "rectus abdominis", "external abdominal oblique", "internal abdominal oblique", "transversus abdominis", "pyramidalis", "quadratus lumborum", "erector spinae", "iliocostalis", "longissimus", "spinalis", "multifidus", "rotatores", "trapezius", "latissimus dorsi", "rhomboid", "levator scapulae", "perineal", "levator ani", "coccygeus"]
    },
    "muscular/muscles_limbs.glb": {
        "keywords": ["deltoid", "supraspinatus", "infraspinatus", "teres major", "teres minor", "subscapularis", "coracobrachialis", "biceps brachii", "brachialis", "triceps brachii", "anconeus", "pronator", "supinator", "flexor carpi", "extensor carpi", "flexor digitorum", "extensor digitorum", "brachioradialis", "thenar", "hypothenar", "lumbrical", "interossei", "gluteus", "piriformis", "obturator", "gemellus", "quadratus femoris", "tensor fasciae latae", "iliopsoas", "psoas", "iliacus", "sartorius", "pectineus", "adductor", "gracilis", "quadriceps", "rectus femoris", "vastus", "biceps femoris", "semitendinosus", "semimembranosus", "tibialis", "extensor hallucis", "flexor hallucis", "fibularis", "peroneus", "gastrocnemius", "soleus", "plantaris", "popliteus", "iliotibial"]
    },
    "nervous/brain_cortex.glb": {
        "keywords": ["brain", "cerebrum", "cerebral", "cortex", "frontal lobe", "temporal lobe", "parietal lobe", "occipital lobe", "insula", "cerebellum", "brainstem", "midbrain", "pons", "medulla oblongata", "thalamus", "hypothalamus", "epithalamus", "ventricle", "choroid plexus", "white matter", "grey matter", "hippocampus", "amygdala", "corpus callosum", "internal capsule", "basal ganglia", "caudate", "putamen", "globus pallidus", "substantia nigra", "dura mater", "pia mater", "arachnoid", "falx"]
    },
    "nervous/peripheral_nerves.glb": {
        "keywords": ["nerve", "cranial nerve", "olfactory", "optic nerve", "oculomotor", "trochlear", "trigeminal", "abducens", "facial nerve", "vestibulocochlear", "glossopharyngeal", "vagus", "accessory nerve", "hypoglossal", "plexus", "cervical plexus", "brachial plexus", "radial nerve", "median nerve", "ulnar nerve", "musculocutaneous", "axillary nerve", "lumbosacral plexus", "femoral nerve", "obturator nerve", "sciatic nerve", "tibial nerve", "common fibular", "intercostal nerve", "phrenic nerve", "sympathetic trunk", "splanchnic"]
    },
    "cardiovascular/heart_detailed.glb": {
        "keywords": ["heart", "atrium", "ventricle of heart", "myocardium", "epicardium", "endocardium", "pericardium", "mitral valve", "tricuspid valve", "aortic valve", "pulmonary valve", "interatrial septum", "interventricular septum", "coronary artery", "cardiac vein", "coronary sinus", "fossa ovalis", "chordae tendineae", "papillary muscle", "pulmonary trunk", "ascending aorta", "sinus node"]
    },
    "cardiovascular/systemic_vessels.glb": {
        "keywords": ["aorta", "carotid artery", "vertebral artery", "subclavian artery", "brachial artery", "radial artery", "ulnar artery", "iliac artery", "femoral artery", "popliteal artery", "tibial artery", "fibular artery", "celiac trunk", "mesenteric artery", "renal artery", "jugular vein", "subclavian vein", "brachiocephalic vein", "superior vena cava", "inferior vena cava", "azygos", "iliac vein", "femoral vein", "saphenous vein", "portal vein", "splenic vein", "renal vein", "pulmonary vein"]
    },
    "visceral/respiratory_system.glb": {
        "keywords": ["lung", "bronchus", "bronchi", "bronchial", "trachea", "larynx", "epiglottis", "thyroid cartilage", "cricoid cartilage", "arytenoid", "vocal fold", "pleura", "pulmonary lobe", "alveolar", "nasal concha", "nasal septum"]
    },
    "visceral/digestive_tract.glb": {
        "keywords": ["esophagus", "stomach", "cardia", "fundus", "pylorus", "duodenum", "jejunum", "ileum", "caecum", "cecum", "appendix", "colon", "ascending colon", "transverse colon", "descending colon", "sigmoid colon", "rectum", "anal canal", "liver", "hepatic lobe", "gallbladder", "cystic duct", "bile duct", "pancreas", "pancreatic duct", "parotid gland", "submandibular gland", "sublingual gland", "tongue", "tooth", "teeth", "palate", "pharynx"]
    },
    "visceral/urogenital_system.glb": {
        "keywords": ["kidney", "renal", "ureter", "urinary bladder", "urethra", "testis", "epididymis", "ductus deferens", "vas deferens", "seminal vesicle", "prostate", "penis", "scrotum", "ovary", "uterine tube", "fallopian", "uterus", "cervix", "vagina", "vulva", "suprarenal gland", "adrenal gland"]
    }
}

# 4. Filtra objetos reais vs auxiliares
def is_helper(name):
    # Sufixos de auxílio / marcação
    if re.search(r'\.(j|o|i|or|ol|ir|il|t|g)$', name) or name.endswith('-txt'):
        return True
    return False

# Mapeia cada objeto real para seu módulo de destino
assigned_modules = defaultdict(list)
helper_objects = []
all_real_objects = []

for name in all_obj_names:
    if is_helper(name):
        helper_objects.append(name)
        continue
    all_real_objects.append(name)
    lower = name.lower()
    
    # Classifica no módulo mais específico
    assigned = False
    for mod_path, conf in MODULE_FILES.items():
        if any(kw in lower for kw in conf["keywords"]):
            assigned_modules[mod_path].append(name)
            assigned = True
            break
    
    # Se não combinou com palavra-chave específica, aloca por afinidade
    if not assigned:
        if "muscle" in lower or "muscul" in lower:
            assigned_modules["muscular/muscles_limbs.glb"].append(name)
        elif "bone" in lower or "cartilage" in lower:
            assigned_modules["skeletal/skeleton_appendicular.glb"].append(name)
        elif "artery" in lower or "vein" in lower or "vessel" in lower:
            assigned_modules["cardiovascular/systemic_vessels.glb"].append(name)
        elif "nerve" in lower:
            assigned_modules["nervous/peripheral_nerves.glb"].append(name)
        elif "gland" in lower:
            assigned_modules["visceral/digestive_tract.glb"].append(name)
        elif "node" in lower or "lymph" in lower:
            assigned_modules["visceral/digestive_tract.glb"].append(name)
        else:
            # Estruturas residuais associadas ao esqueleto
            assigned_modules["skeletal/skeleton_axial.glb"].append(name)

print(f"Total objetos reais alocados: {len(all_real_objects)}")
print(f"Total marcadores/auxiliares identificados: {len(helper_objects)}")
for mod, objs in assigned_modules.items():
    print(f" - {mod}: {len(objs)} objetos")

# 5. Extração de marcadores HUD e coordenadas 3D para z_anatomy_index.json
print("=== 3. Extraindo metadados semânticos e coordenadas dos marcadores (.j) ===")
# Extrai os marcadores .j (âncoras espaciais para HUD/Callouts)
j_markers = [n for n in helper_objects if n.endswith('.j')]
print(f"Marcadores anatómicos (.j): {len(j_markers)}")

# Carrega marcadores .j para extrair matrix_world/location
index_metadata = {
    "version": "1.0",
    "source": "Z-Anatomy (CC-BY-SA 4.0)",
    "modules": {},
    "markers": {},
    "organs": {}
}

# Inicializa o mapa reverso de objeto -> módulo
obj_to_module = {}
for mod_path, objs in assigned_modules.items():
    index_metadata["modules"][mod_path] = {
        "object_count": len(objs),
        "target_file": mod_path
    }
    for o in objs:
        obj_to_module[o] = mod_path

# Mapeia estruturas com TA2
for obj_name in all_real_objects:
    clean_name = re.sub(r'\.(r|l|[0-9]{3})$', '', obj_name).strip().lower()
    ta2_info = ta2_dict.get(clean_name)
    index_metadata["organs"][obj_name] = {
        "module": obj_to_module.get(obj_name, ""),
        "name_en": obj_name,
        "name_pt": ta2_info["pt"] if ta2_info else clean_name.capitalize(),
        "name_la": ta2_info["la"] if ta2_info else clean_name.capitalize(),
        "ta2_id": ta2_info["id"] if ta2_info else None
    }

# Amostra / extrai localizações dos marcadores .j carregando em lote
print("Lendo coordenadas dos marcadores (.j)...")
sample_j = j_markers[:300]  # lê os 300 principais marcadores
with bpy.data.libraries.load(blend_path) as (df, dt):
    dt.objects = sample_j

for ob in dt.objects:
    if ob:
        pos = [round(ob.location.x, 4), round(ob.location.y, 4), round(ob.location.z, 4)]
        clean = re.sub(r'\.j$', '', ob.name).strip().lower()
        ta2_info = ta2_dict.get(clean)
        index_metadata["markers"][ob.name] = {
            "position": pos,
            "target": re.sub(r'\.j$', '', ob.name),
            "label_pt": ta2_info["pt"] if ta2_info else clean.capitalize(),
            "label_la": ta2_info["la"] if ta2_info else clean.capitalize()
        }

# Salva z_anatomy_index.json
metadata_path = os.path.join(export_base, "metadata", "z_anatomy_index.json")
with open(metadata_path, "w", encoding="utf-8") as f:
    json.dump(index_metadata, f, indent=2, ensure_ascii=False)
print(f"Salvo: {metadata_path} com {len(index_metadata['organs'])} órgãos e {len(index_metadata['markers'])} marcadores!")

# 6. Execução da Exportação dos 11 Módulos .GLB
print("=== 4. Iniciando Exportação dos 11 Módulos .GLB com Compressão Draco ===")
export_results = []

for mod_path, obj_list in assigned_modules.items():
    target_filepath = os.path.join(export_base, mod_path)
    os.makedirs(os.path.dirname(target_filepath), exist_ok=True)
    
    print(f"\n---> Processando {mod_path} ({len(obj_list)} objetos)...")
    
    # Limpa a cena atual
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for mesh in list(bpy.data.meshes):
        bpy.data.meshes.remove(mesh, do_unlink=True)
    
    # Carrega os objetos deste módulo do blend
    with bpy.data.libraries.load(blend_path) as (df, dt):
        dt.objects = [o for o in df.objects if o in obj_list]
    
    # Processa cada objeto (saneamento, unparent, decimação)
    mod_polygons = 0
    mod_vertices = 0
    valid_objects = []
    
    for ob in dt.objects:
        if not ob or ob.type != 'MESH':
            continue
        
        # Linka à coleção da cena
        bpy.context.collection.objects.link(ob)
        
        # Preserva matriz global e desvincula pais (unparent)
        mw = ob.matrix_world.copy()
        ob.parent = None
        ob.matrix_world = mw
        
        # Garante visibilidade ativa para o exporter
        ob.hide_viewport = False
        ob.hide_render = False
        
        # Estatísticas de geometria
        poly_count = len(ob.data.polygons) if ob.data else 0
        vert_count = len(ob.data.vertices) if ob.data else 0
        
        # Decimação Seletiva em estruturas com > 20.000 polígonos
        if poly_count > 20000:
            mod = ob.modifiers.new(name="Decimate_LOD", type="DECIMATE")
            mod.ratio = 0.55
            print(f"  [Decimação LOD] {ob.name}: {poly_count} -> ~{int(poly_count * 0.55)} polys")
            poly_count = int(poly_count * 0.55)
            vert_count = int(vert_count * 0.55)
            
        mod_polygons += poly_count
        mod_vertices += vert_count
        valid_objects.append(ob)
    
    # Exporta com Draco
    if valid_objects:
        bpy.ops.export_scene.gltf(
            filepath=target_filepath,
            export_format='GLB',
            use_selection=False,
            export_draco_mesh_compression_enable=True,
            export_draco_mesh_compression_level=7,
            export_draco_position_quantization=14,
            export_draco_normal_quantization=10,
            export_draco_texcoord_quantization=12
        )
        file_size_mb = round(os.path.getsize(target_filepath) / (1024 * 1024), 2)
        print(f"  Concluído: {target_filepath} | {file_size_mb} MB | {mod_polygons:,} polígonos")
        export_results.append({
            "module": mod_path,
            "size_mb": file_size_mb,
            "objects": len(valid_objects),
            "polygons": mod_polygons,
            "vertices": mod_vertices
        })
    else:
        print(f"  Aviso: Nenhum objeto válido para {mod_path}")

# Salva resumo da Fase 2
summary_fase2 = {
    "total_modules": len(export_results),
    "total_exported_mb": round(sum(r["size_mb"] for r in export_results), 2),
    "total_polygons": sum(r["polygons"] for r in export_results),
    "results": export_results
}

with open(os.path.join(doc_dir, "RELATORIO_FASE_2_EXPORTACAO.json"), "w", encoding="utf-8") as f:
    json.dump(summary_fase2, f, indent=2)

print("\n=== PIPELINE DA FASE 2 CONCLUÍDO COM SUCESSO! ===")

