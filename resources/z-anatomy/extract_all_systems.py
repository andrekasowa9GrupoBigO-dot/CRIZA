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
    if obj.name.endswith(".g"):
        return False
    if obj.type == "MESH":
        if not obj.data or len(obj.data.polygons) == 0:
            return False
    return True


def convert_curves(curves):
    if not curves:
        return 0
    log(f"converting {len(curves)} curves")
    for obj in curves:
        try:
            obj.hide_set(False)
        except Exception:
            pass
    bpy.ops.object.select_all(action="DESELECT")
    for obj in curves:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = curves[0]
    try:
        bpy.ops.object.convert(target="MESH")
    except Exception as exc:
        log(f"batch conversion failed: {exc}")
    converted = 0
    for obj in curves:
        if obj.type == "MESH":
            converted += 1
            continue
        try:
            bpy.ops.object.select_all(action="DESELECT")
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.convert(target="MESH")
            if obj.type == "MESH":
                converted += 1
        except Exception as exc:
            log(f"curve conversion failed for {obj.name}: {exc}")
    return converted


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
        curves = [obj for obj in candidates if obj.type == "CURVE"]
        converted = convert_curves(curves)
        meshes = [
            obj for obj in candidates
            if obj.type == "MESH" and obj.data and len(obj.data.polygons) > 0
        ]
        collected[index] = meshes
        log(
            f"system {index}: {len(candidates)} candidates, "
            f"{converted} curves converted, {len(meshes)} meshes kept"
        )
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


def prepare_objects(objects):
    log(f"preparing {len(objects)} meshes")
    for index, obj in enumerate(objects):
        if obj.type != "MESH" or not obj.data:
            continue
        if obj.data.users > 1:
            obj.data = obj.data.copy()
        world = obj.matrix_world.copy()
        determinant = world.determinant()
        obj.parent = None
        obj.matrix_world = world
        obj.data.transform(world)
        if determinant < 0:
            obj.data.flip_normals()
        obj.matrix_world.identity()
        obj.data.update()
        if index and index % 500 == 0:
            log(f"prepared {index}/{len(objects)}")
    bpy.context.view_layer.update()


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
    prepare_objects(objects)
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
