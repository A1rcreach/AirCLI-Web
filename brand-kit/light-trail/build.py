"""AirCreach / Light Trail · Blender 5.3. Use a clean background instance."""
import sys,os,math,runpy,argparse
from pathlib import Path
import bpy
from mathutils import Vector
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
sys.dont_write_bytecode=True
import sculpt
from sculpt import point

def group(name):
    col=bpy.data.collections.new(name)
    sc.collection.children.link(col)
    return col

def cam(name,co,look,scale):
    d=bpy.data.cameras.new(name)
    d.type='ORTHO';d.ortho_scale=scale
    o=bpy.data.objects.new(name,d)
    cameras.objects.link(o)
    o.location=co
    from mathutils import Matrix
    z=(Vector(co)-Vector(look)).normalized()
    x=Vector((0,1,0)).cross(z).normalized()
    y=z.cross(x).normalized()
    o.rotation_euler=Matrix((x,y,z)).transposed().to_euler()
    return o

def area(c,name,p,target,w,h,power,rgb,rot=0):
    d=bpy.data.lights.new(name,'AREA')
    d.shape='RECTANGLE'; d.size=w; d.size_y=h
    d.energy=power;d.color=rgb
    o=bpy.data.objects.new(name,d)
    c.objects.link(o);o.location=p
    o.rotation_euler=(Vector(target)-Vector(p)).to_track_quat('-Z','Y').to_euler()
    o.rotation_euler.rotate_axis('Z',math.radians(rot))
    return o

def render(camera,dest,size,samples=16,frame=121):
    sc.frame_set(frame)
    sc.camera=camera
    sc.render.resolution_x,sc.render.resolution_y=size
    sc.cycles.samples=samples
    sc.render.filepath=str(ROOT/dest)
    print('Rendering',dest,flush=True)
    bpy.ops.render.render(write_still=True)

def device():
    pref=bpy.context.preferences.addons['cycles'].preferences
    try:
        pref.compute_device_type='CUDA';pref.refresh_devices()
        if any(d.type=='CUDA' for d in pref.devices):
            for d in pref.devices:d.use=d.type=='CUDA'
            sc.cycles.device='GPU'
    except (TypeError,RuntimeError):sc.cycles.device='CPU'

def view_only():
    for screen in bpy.data.screens:
        for a in screen.areas:
            if a.type=='VIEW_3D':
                v=a.spaces.active
                v.region_3d.view_perspective='CAMERA'
                v.region_3d.view_camera_zoom=12
                v.overlay.show_overlays=False
                v.shading.light='STUDIO'
                v.shading.color_type='MATERIAL'
                v.shading.show_cavity=True

parser=argparse.ArgumentParser()
parser.add_argument('mode',choices=['clay','matte','test','detail','bw','save','final','poses','check'])
parser.add_argument('--sample',type=int,default=14)
parser.add_argument('--frame',type=int,default=121)
parser.add_argument('--tag',default='study')
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
if not bpy.app.background:raise RuntimeError('Use an isolated background process')
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.name='AirCreach   /   Light Trail'
sc.render.engine='CYCLES'
sc.frame_start=1;sc.frame_end=240;sc.render.fps=30
sc.render.resolution_percentage=100
sc.render.resolution_x,sc.render.resolution_y=3344,1308
sc.render.image_settings.file_format='PNG'
sc.render.image_settings.color_mode='RGB'
sc.render.image_settings.compression=24
sc.cycles.samples=96;sc.cycles.use_denoising=True
sc.cycles.max_bounces=22;sc.cycles.transmission_bounces=16
sc.cycles.glossy_bounces=6
sc.cycles.adaptive_threshold=.023
sc.cycles.sample_clamp_indirect=30.
sc.view_settings.view_transform='AgX'
sc.view_settings.look='AgX - Medium High Contrast'
world=bpy.data.worlds.new('Midnight')
sc.world=world
sky=next(n for n in world.node_tree.nodes if n.type=='BACKGROUND')
sky.inputs[0].default_value=(.0009,.0014,.005,1)
cameras=group('08    Cameras')
sig=cam('01   Signature   /   Master',(0,0,22),(0,0,0),16.72)
front=cam('02   Sculpt   /   Orthographic',(.08,.68,22),(.08,.68,0),9.65)
side=cam('03   Sculpt   /   28 degrees',(5.65,2.75,12),(.08,.68,0),10.25)
sc.camera=sig
core=group('01    Optical sculpture')
mat=bpy.data.materials.new('A  /  Optical glass')
mat.diffuse_color=(.49,.58,.90,1)
shader=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
objs=sculpt.build(core,mat)
sc.frame_set(121)
device()
if args.mode in {'matte','clay'}:
    sc.cycles.use_denoising=False
    sc.cycles.pixel_filter_type='BOX'
    sc.view_settings.view_transform='Standard';sc.view_settings.look='None'
    sky.inputs[0].default_value=(0,0,0,1)
    shader.inputs['Base Color'].default_value=(0,0,0,1)
    shader.inputs['Emission Color'].default_value=(1,1,1,1)
    shader.inputs['Emission Strength'].default_value=1
    render(sig,'validation/matte.png',(1672,654),5)
    if args.mode=='clay':
        sc.cycles.use_denoising=True
        sc.cycles.pixel_filter_type="BLACKMAN_HARRIS"
        sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast'
        shader.inputs['Emission Strength'].default_value=0.
        shader.inputs['Base Color'].default_value=(.80,.80,.8,1)
        shader.inputs['Roughness'].default_value=.40
        sky.inputs[0].default_value=(.020,.020,.020,1)
        bench=group('White studio')
        area(bench,'Top',(-2,6,5),(0,.5,0),5,2.5,780,(1,1,1),-28)
        area(bench,'Rim',(3,.6,-4),(0,.5,0),5,1,620,(1,1,1),21)
        area(bench,'Soft',(-4,-3,1.7),(-2,.5,0),3,.7,115,(1,1,1),50)
        render(front,'studies/02-white.png',(1440,720),24)
        render(side,'studies/03-depth.png',(1200,600),16)
elif args.mode=='check':
    exec(compile((ROOT/'audit.py').read_text(encoding='utf-8-sig'),'audit.py','exec'))
else:
    exec(compile((ROOT/'studio.py').read_text(encoding='utf-8-sig'),'studio.py','exec'))

