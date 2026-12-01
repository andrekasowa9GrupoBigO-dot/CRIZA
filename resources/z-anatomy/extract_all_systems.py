import argparse
import os
import sys
import time

import bpy

SYSTEMS = [
    (1, "SYS1_Skeletal", "1: Skeletal system", "skeletal"),
    (2, "SYS2_Muscular_Insertions", "2: Muscular insertions", "insertions"),
    (3, "SYS3_Joints", "3: Joints", "joints"),
    (4, "SYS4_Muscular", "4: Muscular system", "muscular"),
    (5, "SYS5_Cardiovascular", "5: Cardiovascular system", "cardiovascular"),
    (6, "SYS6_Lymphoid", "6: Lymphoid organs", "lymphatic"),
    (7, "SYS7_Nervous", "7: Nervous system & Sense organs", "nervous"),
    (8, "SYS8_Visceral", "8: Visceral systems", "visceral"),
    (9, "SYS9_Regions", "9: Regions of human body", "regions"),
]

DEFAULT_OUTPUT = r"C:\Projetos\CRIZA\frontend\public\models\z-anatomy-complete.glb"

ANNOTATION_TOKENS = ("text", "label", "line", "arrow", "plane", "camera", "light", "empty")


def log(message):
    print(f"[extract] {message}", flush=True)


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", default=DEFAULT_OUTPUT)
    parser.add_argument("--systems", default="")
    parser.add_argument("--no-draco", action="store_true")
    return parser.parse_args(argv)


def unhide_layer_collection(layer_collection):
    layer_collection.exclude = False
    layer_collection.hide_viewport = False
    for child in layer_collection.children:
        unhide_layer_collection(child)


def unhide_all():
    unhide_layer_collection(bpy.context.view_layer.layer_collection)
    for collection in bpy.data.collections:
        collection.hide_viewport = False
        collection.hide_render = False
    for obj in bpy.data.objects:
        obj.hide_viewport = False
        obj.hide_render = False
        try:
            obj.hide_set(False)
        except Exception:
            pass
    bpy.context.view_layer.update()


def is_candidate(obj):
    if obj.type not in {"MESH", "CURVE"}:
        return False
    lower = obj.name.lower()
    if any(token in lower for token in ANNOTATION_TOKENS):
        return False
    if obj.name.endswith((".g", ".j", ".i")):
        return False
    if not obj.data:
        return False
    if obj.type == "MESH" and len(obj.data.polygons) == 0:
        return False
    if obj.type == "CURVE" and len(obj.data.splines) == 0:
        return False
    return True


def collect_systems(selected):
    collected = {}
    for index, new_name, source_name, subsystem in SYSTEMS:
        if selected and index not in selected:
            continue
        collection = bpy.data.collections.get(source_name)
        if not collection:
            log(f"missing collection: {source_name}")
            collected[index] = []
            continue
        candidates = [obj for obj in collection.objects if is_candidate(obj)]
        collected[index] = candidates
        log(f"system {index}: {len(candidates)} candidates kept")
    return collected


def move_to_collections(collected):
    all_objects = []
    for index, new_name, source_name, subsystem in SYSTEMS:
        objects = collected.get(index)
        if not objects:
            continue
        collection = bpy.data.collections.new(new_name)
        bpy.context.scene.collection.children.link(collection)
        for obj in objects:
            for owner in list(obj.users_collection):
                owner.objects.unlink(obj)
            collection.objects.link(obj)
            original_name = obj.name
            obj.name = f"SYS{index}_{original_name}"
            obj["system_index"] = index
            obj["system_name"] = source_name
            obj["system_subsystem"] = subsystem
            obj["source_name"] = original_name
            all_objects.append(obj)
        log(f"moved {len(objects)} objects to {collection.name}")
    return all_objects


def bake_objects(objects):
    """Single-user, bake modifiers, detach parents and apply transforms."""
    log(f"baking {len(objects)} objects")
    if bpy.context.object and bpy.context.object.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")
    select_objects(objects)
    try:
        bpy.ops.object.make_single_user(type="SELECTED_OBJECTS", object=True, obdata=True)
        log("made mesh data single-user")
    except Exception as exc:
        log(f"make_single_user failed: {exc}")
        for obj in objects:
            if obj.data and obj.data.users > 1:
                obj.data = obj.data.copy()

    safe = [obj for obj in objects if "oesophagus" not in obj.name.lower()]
    skipped = len(objects) - len(safe)
    if skipped:
        log(f"skipping {skipped} cyclic oesophagus objects (modifiers baked by export_apply)")
    converted = 0
    for start in range(0, len(safe), 150):
        batch = [obj for obj in safe[start:start + 150] if obj.name in bpy.data.objects]
        select_objects(batch)
        try:
            bpy.ops.object.convert(target="MESH")
            converted += len(batch)
        except Exception as exc:
            log(f"modifier bake failed for batch {start}: {exc}")
        if start and start % 1500 == 0:
            log(f"modifier bake {start}/{len(safe)}")
    log(f"baked modifiers for {converted} objects; remaining baked by export_apply")

    objects = [
        obj for obj in bpy.data.objects
        if obj.name.startswith("SYS") and obj.type in {"MESH", "CURVE"} and obj.data
    ]
    log(f"{len(objects)} objects ready")
    for start in range(0, len(objects), 300):
        select_objects(objects[start:start + 300])
        try:
            bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
        except Exception as exc:
            log(f"parent_clear failed for batch {start}: {exc}")
        try:
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        except Exception as exc:
            log(f"transform_apply failed for batch {start}: {exc}")
    log("cleared parents and applied transforms in batches")

    for obj in objects:
        try:
            obj.matrix_parent_inverse.identity()
            if obj.matrix_world.determinant() < 0:
                obj.data.flip_normals()
            obj.data.update()
        except Exception:
            pass
    bpy.context.view_layer.update()
    return objects


def select_objects(objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    if objects:
        bpy.context.view_layer.objects.active = objects[0]
    bpy.context.view_layer.update()


def export_glb(output, use_draco):
    temp = output.replace(".glb", ".tmp.glb")
    if os.path.exists(temp):
        os.remove(temp)
    props = {prop.identifier for prop in bpy.ops.export_scene.gltf.get_rna_type().properties}
    desired = {
        "filepath": temp,
        "export_format": "GLB",
        "use_selection": True,
        "export_apply": True,
        "export_yup": True,
        "export_extras": True,
        "export_cameras": False,
        "export_lights": False,
        "export_animations": False,
        "export_skins": False,
        "export_materials": "NONE",
        "export_normals": True,
        "export_texcoords": False,
        "export_tangents": False,
        "export_colors": False,
        "export_attributes": False,
        "export_draco_mesh_compression_enable": use_draco,
        "export_draco_mesh_compression_level": 6,
        "export_draco_position_quantization": 14,
        "export_draco_normal_quantization": 10,
        "export_draco_texcoord_quantization": 12,
        "export_draco_color_quantization": 10,
        "export_draco_generic_quantization": 12,
    }
    kwargs = {key: value for key, value in desired.items() if key in props}
    log(f"exporting with draco={use_draco} kwargs={sorted(kwargs)}")
    result = bpy.ops.export_scene.gltf(**kwargs)
    if result != {"FINISHED"} or not os.path.exists(temp) or os.path.getsize(temp) == 0:
        if os.path.exists(temp):
            os.remove(temp)
        return False
    os.replace(temp, output)
    return True


def main():
    args = parse_args()
    selected = set()
    if args.systems:
        selected = {int(value.strip()) for value in args.systems.split(",") if value.strip()}
    log(f"blend={bpy.data.filepath}")
    log(f"output={args.output}")
    start = time.time()
    unhide_all()
    collected = collect_systems(selected)
    objects = move_to_collections(collected)
    if not objects:
        log("no objects collected")
        return
    objects = bake_objects(objects)
    select_objects(objects)
    output_dir = os.path.dirname(args.output)
    if output_dir and not os.path.isdir(output_dir):
        os.makedirs(output_dir, exist_ok=True)
    use_draco = not args.no_draco
    if not export_glb(args.output, use_draco):
        log("draco export failed or produced no file, retrying without draco")
        if not export_glb(args.output, False):
            log("export failed")
            return
    size = os.path.getsize(args.output)
    log(f"done in {time.time() - start:.1f}s: {args.output} ({size / 1024 / 1024:.2f} MB)")


main()
