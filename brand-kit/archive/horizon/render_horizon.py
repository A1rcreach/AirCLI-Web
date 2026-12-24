"""Save the editable scene, render three views and export the web symbol."""

import argparse
import runpy
import sys
from pathlib import Path

import bpy


HERE = Path(__file__).resolve().parent


def render(heading, scene, destination, camera, size, samples, transparent=False):
    print(heading, flush=True)
    scene.camera = camera
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.cycles.samples = samples
    scene.render.film_transparent = transparent
    scene.render.filepath = str(destination)
    bpy.ops.render.render(write_still=True)


def web_material():
    mat = bpy.data.materials.new('WEB • Optical glass')
    tree = mat.node_tree
    shader = next(node for node in tree.nodes if node.type == 'BSDF_PRINCIPLED')
    shader.inputs['Transmission Weight'].default_value = .32
    shader.inputs['Roughness'].default_value = .20
    shader.inputs['IOR'].default_value = 1.465
    shader.inputs['Emission Color'].default_value = (.035, .056, .17, 1)
    shader.inputs['Emission Strength'].default_value = .32
    color = tree.nodes.new('ShaderNodeVertexColor')
    color.layer_name = 'Web color'
    tree.links.new(color.outputs['Color'], shader.inputs['Base Color'])
    return mat


def export_model(scene, symbol, out):
    web = web_material()
    overrides = []
    try:
        for obj in scene.objects:
            obj.select_set(False)
        for obj in symbol.objects:
            obj.select_set(True)
            if obj.type == 'MESH' and obj.data.color_attributes.get('Web color'):
                overrides.append((obj, obj.data.materials[0]))
                obj.data.materials[0] = web
        bpy.ops.export_scene.gltf(
            filepath=str(out),
            export_format='GLB',
            use_selection=True,
            export_apply=True,
            export_texcoords=False,
            export_cameras=False,
            export_lights=False,
            export_animations=False,
            export_normals=True,
        )
    finally:
        for obj, original in overrides:
            obj.data.materials[0] = original
        for obj in symbol.objects:
            obj.select_set(False)


def run(args):
    if args.source:
        with bpy.data.libraries.load(str(args.source)) as (library, local):
            local.scenes = [name for name in library.scenes if name.startswith('AirCreach')]
        scene = local.scenes[0]
    else:
        scene = runpy.run_path(str(HERE/'build_horizon.py'))['create_scene']()
    bpy.context.window.scene = scene
    for other in list(bpy.data.scenes):
        if other != scene:
            bpy.data.scenes.remove(other)
    by_prefix = lambda prefix: next(obj for obj in scene.objects if obj.name.startswith(prefix))
    hero = by_prefix('CAM • Signature')
    angle = by_prefix('CAM • Three-quarter')
    detail = by_prefix('CAM • Symbol')
    caption = by_prefix('WORDMARK • Tagline')
    # Save only the glyph outlines for portability. The text remains in the source recipe.
    wordmark = next(c for c in scene.collection.children if c.name.startswith('02'))
    symbol = next(c for c in scene.collection.children if c.name.startswith('01'))
    backdrop = by_prefix('STAGE • Black backdrop')
    bpy.ops.object.select_all(action='DESELECT')
    caption.select_set(True)
    bpy.context.view_layer.objects.active = caption
    bpy.ops.object.convert(target='MESH')
    bpy.ops.object.select_all(action='DESELECT')
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    scene.render.resolution_x, scene.render.resolution_y = (2240, 1260)
    scene.render.resolution_percentage = 100
    scene.render.filepath = '//aircreach-horizon.png'
    scene.camera = hero
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 96
    scene.cycles.adaptive_threshold = .034
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                area.spaces.active.region_3d.view_perspective = 'CAMERA'
                area.spaces.active.overlay.show_overlays = False
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'aircreach-horizon.blend'), compress=True)

    if not args.cpu:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'CUDA'
        prefs.refresh_devices()
        for device in prefs.devices:
            device.use = device.type == 'CUDA'
        if any(device.type == 'CUDA' for device in prefs.devices):
            scene.cycles.device = 'GPU'
    render('Horizon / Signature', scene, HERE/'aircreach-horizon.png', hero, (2240,1260),96)

    for obj in wordmark.objects:
        obj.hide_render = True
    render('Horizon / Three-quarter study', scene, HERE/'aircreach-horizon-angle.png',
           angle, (1440,840),52)
    backdrop.hide_render = True
    scene.render.use_compositing = False
    detail.data.ortho_scale = 13.18
    render('Horizon / Transparent symbol', scene, HERE/'aircreach-horizon-transparent.png',
           detail, (1760,780),64,True)
    export_model(scene, symbol, HERE/'aircreach-horizon.glb')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, help='Use the scene written by the live Blender session')
    parser.add_argument('--cpu', action='store_true')
    run(parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []))
