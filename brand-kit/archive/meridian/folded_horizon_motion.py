"""Looping shape-key deformation and light transport for Meridian."""

import math
from collections import defaultdict

import bpy
from mathutils import Quaternion, Vector


TAU=math.tau
START=1
FRAMES=180
FPS=30


def gauss(x,width):
    return math.exp(-(x/width)**2)


def smooth(a,b,x):
    q=max(0.,min(1.,(x-a)/(b-a)))
    return q*q*(3.-2.*q)


def key(samples,data,path):
    for turn,value in samples:
        data.default_value=value
        data.keyframe_insert(path,frame=START+FRAMES*turn)


def smooth_curves(block):
    action=block.animation_data.action
    for layer in action.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                for fcurve in bag.fcurves:
                    for point in fcurve.keyframe_points:
                        point.interpolation='BEZIER'
                        point.handle_left_type='AUTO_CLAMPED'
                        point.handle_right_type='AUTO_CLAMPED'


def distort(t,p,radial,tangent,kind,turn):
    # Shared world-space bend lets the left flight and foot move together.
    envelope=gauss(p.x+2.6,1.14)*gauss(p.y+1.1,.87)
    w=math.cos(turn-p.x*1.32)
    drift=Vector((.065*w,.156*w,.22*math.sin(turn-p.x*1.32)))*envelope
    if kind:
        phase=turn-TAU*2*t+.8
        wing=gauss(p.x-2.22,1.70)*(.55+.45*gauss(p.y-.27,1.1))
        drift+=Vector((.24,.42,.54))*math.cos(phase)*wing
        roll=(.22+.84*wing)*math.cos(phase)
        stretch=1+.30*wing*math.sin(phase)
    else:
        phase=turn-TAU*t*1.76+.7
        ends=.22+.78*math.sin(math.pi*t)**.7
        crest=1-.45*gauss(t-.50,.115)
        freeside=gauss(t-.85,.13)
        drift+=Vector((.095,.29,.48))*math.cos(phase)*ends*crest
        roll=(.26+.60*freeside)*math.cos(phase)*crest
        stretch=1+.19*math.sin(phase)*crest
    # Small-angle harmonic basis preserves curvature and continuous velocity.
    return p+drift+Quaternion(tangent,roll)@(radial*stretch)


def ribbon_motion(obj,field,kind):
    basis=obj.shape_key_add(name='Rest')
    for phase,name in ((0,'Flow · crest'),(math.pi*.5,'Flow · trough')):
        pose=obj.shape_key_add(name=name)
        pose.slider_min=-1
        pose.slider_max=1
        for i,(t,p,radial,tangent) in enumerate(field):
            pose.data[i].co=basis.data[i].co+(distort(t,p,radial,tangent,kind,phase)-(p+radial))
        for i in range(25):
            q=i/24
            pose.value=(math.cos(q*TAU-.7) if phase==0 else math.sin(q*TAU-.7))
            pose.keyframe_insert('value',frame=START+FRAMES*q,group='Continuous deformation')
    smooth_curves(obj.data.shape_keys)

    param={}
    widths=defaultdict(float)
    for t,p,radial,_ in field:
        param[t]=p
        widths[t]=max(widths[t],radial.length)
    times=sorted(param)
    positions=[param[t] for t in times]
    distance=[0.]
    for p,q in zip(positions,positions[1:]):
        distance.append(distance[-1]+(q-p).length)
    total=distance[-1]+((positions[-1]-positions[0]).length if kind==1 else 0)
    along=dict(zip(times,(d/total for d in distance),strict=True))
    layer=obj.data.color_attributes.new(name='Traveling light',type='FLOAT_COLOR',domain='POINT')
    for datum,(t,_,radial,_) in zip(layer.data,field,strict=True):
        q=along[t]*TAU
        edge=radial.length/max(widths[t],.001)
        datum.color=(.5+.5*math.cos(q),.5+.5*math.sin(q),min(1.,.30+.64*edge),1.)
    crossing=min(along,key=lambda t:abs(t-.52))
    flash=.465
    start_at=along[crossing]-flash
    traveling_light(obj.data.materials[0],start_at,kind)


def traveling_light(mat,start_at,kind):
    nodes,links=mat.node_tree.nodes,mat.node_tree.links
    principal=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
    emitter=principal.inputs['Emission Color']
    pigment=emitter.links[0].from_socket
    field=nodes.new('ShaderNodeVertexColor')
    field.layer_name='Traveling light'
    field.label='Arc length, encoded as a circular angle'
    field.location=(-1030,410)
    direction=nodes.new('ShaderNodeVectorMath')
    direction.operation='DOT_PRODUCT'
    direction.location=(-800,420)
    links.new(field.outputs['Color'],direction.inputs[0])
    path=[]
    for i in range(25):
        q=i/24
        a=TAU*(q+start_at)
        path.append((q,(math.cos(a),math.sin(a),0.0)))
    key(path,direction.inputs[1],'default_value')
    # Red/green have a .5 bias. Subtract its dot product to recover the angle.
    offset=nodes.new('ShaderNodeMath')
    offset.operation='SUBTRACT'
    offset.location=(-575,450)
    links.new(direction.outputs['Value'],offset.inputs[0])
    key([(q,.5*(v[0]+v[1])) for q,v in path],offset.inputs[1],'default_value')
    pulse=nodes.new('ShaderNodeMapRange')
    pulse.location=(-380,430)
    pulse.interpolation_type='SMOOTHERSTEP'
    pulse.inputs['From Min'].default_value=.465 if kind else .465
    pulse.inputs['From Max'].default_value=.499
    pulse.inputs['To Max'].default_value=.40 if kind else .36
    links.new(offset.outputs['Value'],pulse.inputs['Value'])
    spectral=nodes.new('ShaderNodeMixRGB')
    spectral.blend_type='ADD'
    spectral.location=(-160,380)
    spectral.label='Cold highlight traveling with the fold'
    spectral.inputs[2].default_value=(.19,.40,.97,1) if kind else (.36,.42,.89,1)
    bands=nodes.new('ShaderNodeSeparateXYZ')
    bands.location=(-800,170)
    bands.label='Distance from the middle of the ribbon'
    links.new(field.outputs['Color'],bands.inputs[0])
    edge=nodes.new('ShaderNodeMapRange')
    edge.location=(-575,164)
    edge.interpolation_type='SMOOTHERSTEP'
    edge.inputs['From Min'].default_value=.89
    edge.inputs['From Max'].default_value=.938
    links.new(bands.outputs['Z'],edge.inputs['Value'])
    strength=nodes.new('ShaderNodeMath')
    strength.operation='MULTIPLY'
    strength.location=(-363,166)
    links.new(pulse.outputs['Result'],strength.inputs[0])
    links.new(edge.outputs['Result'],strength.inputs[1])
    links.new(strength.outputs['Value'],spectral.inputs[0])
    links.new(pigment,spectral.inputs[1])
    links.new(spectral.outputs[0],emitter)
    smooth_curves(mat.node_tree)


def finish_motion(scene,symbol):
    scene.frame_start=START
    scene.frame_end=FRAMES
    scene.render.fps=FPS
    for name,frame in (('A · Left curl',1),('B · Crest',43),('C · Crossing / star',85),
                       ('D · Right turn',122),('E · Settle',155),('Loop seam',181)):
        scene.timeline_markers.new(name,frame=frame)
    star_materials={obj.data.materials[0] for obj in symbol.objects
                    if obj.name.startswith('GEO • Guiding light')}
    for mat in star_materials:
        sh=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        amount=sh.inputs['Emission Strength']
        peak=amount.default_value
        key([(0,peak*.25),(.30,peak*.25),(.418,peak*.50),(.465,peak*1.38),(.505,peak*.55),
             (.60,peak*.26),(1,peak*.25)],amount,'default_value')
        smooth_curves(mat.node_tree)
    scene.frame_set(1)
