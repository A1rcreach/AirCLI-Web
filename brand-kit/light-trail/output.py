"""Project and review outputs. No changes to any other scene or frontend."""
import os
import tempfile
project=ROOT/'AirCreach - Light Trail.blend'
study=ROOT/'studies'
folder=Path(tempfile.gettempdir())/'aircreach-prism'
folder.mkdir(exist_ok=True)
sc.render.filepath='//AirCreach.png'
sc.frame_set(121)
sc.camera=sig
sc.render.fps=30
sc.render.resolution_x=3344
sc.render.resolution_y=1308
sc.render.image_settings.compression=45
sc.cycles.samples=96
sc.cycles.adaptive_threshold=.018
sc['Title']='AirCreach · 光之航迹'
sc['Design']='Optical crest, a solid half-twisted flight loop, leading lip and refractive return facet.'
sc['Pose']='121 / registered signature   ·   1–240 at 30 fps   ·   241 closes the cycle'
sc['Sculpture']='In camera 02, isolate collections 01–03. The cards remain active for rendering.'
sc['Calibration']='Use the orthographic framing at 1672 × 654 or any integer multiple.'
# All optics and graph evaluation are native Blender data. No startup script is needed.
for obj in list(cameras.objects):
    obj.hide_set(True)
for coll in (stage,rig,lights):
    for obj in coll.objects:obj.hide_set(True)
for obj in glints.objects:obj.hide_set(True)
for obj in accents.objects:
    if obj.type in ('LIGHT','EMPTY'):obj.hide_set(True)
for obj in objs:
    obj.color=(.53,.68,.98,1)
for obj in bpy.context.selected_objects:obj.select_set(False)
bpy.context.view_layer.objects.active=objs[0]
view_only()
guide=bpy.data.texts.new('START HERE  ·  光之航迹')
guide.write("""AirCreach   /   光之航迹
标准正视图在第 121 帧，F12 使用 Cycles 渲染。
时间轴为 1–240 帧，30 fps。第 241 帧与第 1 帧重合。
空格播放。打开文件时为实体模式，便于直接观察真实的几何变化。

01  主体玻璃  /  四个可以单独编辑的闭合实体。
    01  A 主形。02  连续半扭转双回环。03  穿过星点的薄翼。04  后侧的下折面。
    Airflow 修改器的 Motion Strength 设为 0 可回到标准姿态。
    同一条边上的反光丝有匹配的几何节点。编辑网格后可关闭集合 02。
02  独立棱边反光。03  星点、衍射线、局部点灯和远航迹。
04–06  反射板、透射渐变光幕和暗背景。灯板在实体视图隐藏，仍参与渲染。
07  金属字标及标语。08  三个正交相机。可通过场景属性切换。

Camera 01: signature     02: sculpture front     03: angled inspection
Use a 2:1 frame for the two sculpture cameras and mute 07 for isolated views.
Use the compositor to grade the three optical layers separately.
The studio has no external dependencies. No Python auto-execution is required.
""")
bpy.context.preferences.filepaths.save_version=0
if args.mode in ('save','final'):
    bpy.ops.wm.save_as_mainfile(filepath=str(project),compress=True)
    if args.mode=='final':
        render(sig,'AirCreach.png',(3344,1308),args.sample)
        word.hide_render=True
        trail.hide_render=True
        render(front,'AirCreach - Symbol.png',(2000,1000),max(36,args.sample//2))
        render(side,'AirCreach - Oblique.png',(1720,860),max(32,args.sample//2))
elif args.mode=='poses':
    word.hide_render=True
    sc.render.use_persistent_data=True
    sc.cycles.adaptive_threshold=.036
    for fr in (1,31,79,121,172,211):
        render(front,folder/('frame-%03d.png'%fr),(960,480),args.sample,fr)

