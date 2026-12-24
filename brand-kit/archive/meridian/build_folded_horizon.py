"""Build the animated Folded Horizon Blender model and two design review renders."""

import runpy
from pathlib import Path

import bpy


HERE=Path(__file__).resolve().parent
scene=runpy.run_path(str(HERE/'build_folded_horizon_scene.py'))['create_scene']()
scene.name='AirCreach • Folded Horizon'
bpy.context.window.scene=scene
for other in list(bpy.data.scenes):
    if other!=scene:
        bpy.data.scenes.remove(other)

for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            area.spaces.active.region_3d.view_perspective='CAMERA'
            area.spaces.active.overlay.show_overlays=False

bpy.context.preferences.filepaths.save_version=0
scene.render.filepath='//aircreach-folded-horizon.png'
bpy.ops.file.pack_all()
scene.frame_set(1)
project=HERE/'aircreach-folded-horizon.blend'
bpy.ops.wm.save_as_mainfile(filepath=str(project),compress=True)

renderer=runpy.run_path(str(HERE.parent/'horizon'/'render_horizon.py'))
prefs=bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type='CUDA'
prefs.refresh_devices()
has_cuda=any(device.type=='CUDA' for device in prefs.devices)
for device in prefs.devices:
    device.use=(device.type=='CUDA')
scene.cycles.device='GPU' if has_cuda else 'CPU'

hero=next(o for o in scene.objects if o.name.startswith('CAM • Signature'))
angle=next(o for o in scene.objects if o.name.startswith('CAM • Three-quarter'))
scene.frame_set(85)
renderer['render']('Folded Horizon / Signature',scene,HERE/'aircreach-folded-horizon.png',hero,(1920,1080),64)
scene.frame_set(85)
renderer['render']('Folded Horizon / Sculptural angle',scene,HERE/'aircreach-folded-horizon-angle.png',angle,(1600,900),48)
print(f'Created {project}')
