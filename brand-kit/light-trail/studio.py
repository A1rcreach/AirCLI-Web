"""Studio, glass, cameras and final output. Executed by build.py after geometry."""
from math import sin,cos,pi,tau
import numpy as np
import bpy
bw=args.mode=='bw'
shader.inputs['Base Color'].default_value=(1,1,1,1) if bw else (.963,.970,1,1)
shader.inputs['Roughness'].default_value=.017
shader.inputs['Metallic'].default_value=0
shader.inputs['Transmission Weight'].default_value=1
shader.inputs['IOR'].default_value=1.48
shader.inputs['Emission Strength'].default_value=0
shader.inputs['Thin Film Thickness'].default_value=0
nt=mat.node_tree
output=next(n for n in nt.nodes if n.type=='OUTPUT_MATERIAL')
# A restrained ballistic component gives the second surface more visibility.
thin=nt.nodes.new('ShaderNodeBsdfTransparent')
thin.location=(10,-620)
mix=nt.nodes.new('ShaderNodeMixShader')
mix.location=(360,0);output.location=(620,0)
mix.inputs[0].default_value=.11
nt.links.new(shader.outputs[0],mix.inputs[1]);nt.links.new(thin.outputs[0],mix.inputs[2])
nt.links.new(mix.outputs[0],output.inputs[0])
absorb=nt.nodes.new('ShaderNodeVolumeAbsorption')
absorb.location=(40,-800)
absorb.inputs[0].default_value=(.5,.56,1,1) if not bw else (.8,.8,.8,1)
absorb.inputs[1].default_value=.24
nt.links.new(absorb.outputs[0],output.inputs['Volume'])
rig=group('04    Dark field   /   reflection cards')
lights=group('05    Backlight   /   spectral banks')
stage=group('06    Stage')
def emit(name,color=(1,1,1),power=1.):
    m=bpy.data.materials.new(name)
    t=m.node_tree;t.nodes.clear()
    em=t.nodes.new('ShaderNodeEmission')
    em.inputs[0].default_value=(*color,1)
    em.inputs[1].default_value=power
    out=t.nodes.new('ShaderNodeOutputMaterial');out.location=(280,0)
    t.links.new(em.outputs[0],out.inputs['Surface'])
    if hasattr(m.cycles,'emission_sampling'):m.cycles.emission_sampling='NONE'
    return m,em
def freeze(o,mode):
    o.visible_camera=mode=='camera'
    o.visible_glossy=mode=='mirror'
    o.visible_transmission=mode=='pass'
    o.visible_diffuse=False;o.visible_shadow=False;o.visible_volume_scatter=False
    if mode!='camera':o.hide_set(True)
    o.display_type='WIRE'

def animate(ob,attr,fn,steps=24):
    for k in range(-steps,2*steps+1):
        q=k/steps
        setattr(ob,attr,fn(q))
        ob.keyframe_insert(data_path=attr,frame=1+240*q)

def mirror(label,pos,wh,deg,tint,power,delta=(0.,0.,0.),peak=0.):
    w,h=wh
    color=tint if not bw else (1.,1.,1.)
    m,em=emit('Reflector  /  '+label,color,power)
    ob=sculpt.mesh(rig,label,[(-w/2,-h/2,0),(w/2,-h/2,0),(w/2,h/2,0),(-w/2,h/2,0)],[(0,1,2,3)],m)
    ob.location=pos
    ob.rotation_euler=tuple(math.radians(u) for u in deg)
    freeze(ob,'mirror')
    if any(delta):
        animate(ob,'location',lambda q:Vector(pos)+Vector(delta)*(cos(tau*(q-peak))-cos(tau*(.5-peak))))
    return ob

# Dark field. Every visible colour on the glass is seen through reflection or transmission.
mirror('North   /   silk',(.33,3.8,2.7),(4.0,.48),(24,0,-32),(.84,.86,1),8,(.28,.21,.12),.35)
mirror('North   /   edge',(-.4,3.05,2.72),(4.2,.065),(24,0,-32),(.92,.91,1),26)
mirror('Port   /   arctic',(-4.48,.8,1.7),(4.03,.43),(0,-45,-52),(.23,.51,1),6,(.05,.37,.03),.15)
mirror('Port   /   silver',(-4.7,.39,1.87),(4,.076),(0,-45,-52),(.86,.91,1),20)
mirror('Starboard   /   iris',(4.9,-1.52,2.0),(4.5,.36),(10,28,41),(.68,.30,1),9,(.23,-.22,.17),.68)
mirror('Starboard   /   edge',(4.68,-1.32,2.04),(4.8,.092),(10,28,41),(.89,.84,1),24)
mirror('Beam   /   pearl',(.2,-3.5,1.34),(5.2,.15),(-30,0,16),(.95,.8,1),18)
mirror('Rose   /   rim',(.4,-.65,3.2),(2.0,.09),(-14,4,18),(1,.43,.71),12,(.06,.27,.03),.5)
mirror('Crown   /   diagonal',(.25,3.1,-.31),(2.42,.064),(11,4,-44),(.91,.82,1),21)
mirror('Leading edge   /   orchid',(.26,.18,2.41),(3.26,.081),(30,0,11),(.89,.32,1),18)
mirror('Flag   /   crown',(-1.35,1.4,2.25),(1.3,.79),(-17,0,30),(0.,0.,0.),0)
mirror('Flag   /   wing',(1.63,.92,1.99),(1.7,1.),(5,0,34),(0.,0.,0.),0)

def field(name,col,mode,z,bounds,nx,ny,colour):
    # Radiance of broad studio panels. Sampled at vertices of the card, never on the glass.
    x0,y0,x1,y1=bounds
    x,y=np.meshgrid(np.linspace(x0,x1,nx),np.linspace(y0,y1,ny))
    coldata=colour(x,y)
    if bw:
        lum=coldata[:,:,:3]@np.array([.2126,.7152,.0722])
        coldata[:,:,:3]=lum[:,:,None]
    verts=np.stack(((x-836)*.01,(327-y)*.01,np.full_like(x,z)),axis=-1).reshape(-1,3)
    idx=np.arange(nx*ny).reshape(ny,nx)[:-1,:-1].flatten()
    faces=np.stack((idx,idx+nx,idx+nx+1,idx+1),axis=-1)
    m,e=emit('Field  /  '+name)
    t=m.node_tree
    v=t.nodes.new('ShaderNodeVertexColor');v.layer_name='Radiance';v.location=(-260,0)
    t.links.new(v.outputs['Color'],e.inputs['Color'])
    ob=sculpt.mesh(col,name,verts.tolist(),faces.tolist(),m)
    color=ob.data.color_attributes.new(name='Radiance',type='FLOAT_COLOR',domain='POINT')
    color.data.foreach_set('color',np.asarray(coldata,dtype='f').ravel())
    freeze(ob,mode)
    return ob

def backdrop(x,y):
    blue=np.exp(-((x-830)/640)**2-((y-438)/240)**2)
    soft=np.exp(-((x-1001)/340)**2-((y-205)/183)**2)
    return np.stack((.00054+.00065*blue+.00066*soft,.00055+.00095*blue+.00085*soft,
                       .0017+.0046*blue+.0058*soft,np.ones_like(x)),axis=-1)

def bank(x,y):
    # Coloured softboxes and parallel blade banks. All dimensions are in projected px.
    out=np.empty((*x.shape,4));out[:]=(.003,.005,.023,1.)
    def box(cx,cy,a,b,angle,rgb,w,hard=1):
        t=math.radians(angle)
        u=((x-cx)*cos(t)+(y-cy)*sin(t))/a
        v=((y-cy)*cos(t)-(x-cx)*sin(t))/b
        power=w*np.exp(-(u*u+np.power(v,2*hard)))
        out[:,:,:3]+=power[:,:,None]*np.array(rgb)
    box(810,213,372,131,-10,(.08,.10,1),.050)
    box(871,111,78,22,48,(.83,.82,1),4.,2)
    box(874,140,64,9,49,(1,.83,.96),.92,2)
    box(862,175,85,19,40,(.17,.34,1),1.8)
    box(908,179,69,25,46,(.30,.13,1),.57,2)
    box(783,188,88,17,-45,(.21,.55,1),1.3)
    box(741,221,115,5,-46,(.9,.96,1),3.0)
    box(655,349,109,24,-41,(.06,.12,1),.82,2)
    box(627,398,75,17,-21,(.025,.67,1),2.7)
    box(605,413,34,10,-21,(.37,.81,1),6.)
    box(499,365,41,18,-26,(.60,.51,1),5.)
    box(523,330,57,16,-36,(.08,.18,1),1.60)
    box(542,387,90,10,-26,(.8,.22,1),1.4)
    box(523,371,85,5,-26,(.38,.91,1),4.4)
    box(560,402,65,13,13,(.15,.08,.98),.77)
    box(704,261,83,8,-48,(.31,.52,1),2.4)
    box(875,260,110,10,-16,(1,.35,.86),1.4)
    box(804,283,60,7,-14,(.43,.31,.93),.58)
    box(961,238,53,12,-12,(.67,.33,1),1.56)
    box(1003,314,99,19,50,(.18,.34,1),.96)
    box(1004,346,50,14,51,(.17,.38,.98),1.63)
    box(1027,388,125,13,35,(.63,.55,1),3.9)
    box(976,360,91,8,18,(.94,.82,1),3.1)
    box(1010,414,105,10,15,(.83,.34,1),4.5)
    box(1071,424,74,17,12,(.26,.18,1),1.52)
    box(1122,435,39,6,12,(.33,.65,1),4.45)
    box(1134,267,74,10,-45,(.07,.42,1),1.13)
    box(1206,176,56,14,22,(.15,.27,1),2.)
    box(1225,193,31,8,-45,(.95,.79,.95),8)
    box(1191,174,48,4,15,(.28,.76,1),2.9)
    # Feathered shutters clip the broad sources. A hard side and a long
    # gradation are what distinguish the bright wing from its dark back.
    def flag(cx,cy,a,b,angle,amount,edge):
        t=math.radians(angle)
        u=((x-cx)*cos(t)+(y-cy)*sin(t))/a
        v=((y-cy)*cos(t)-(x-cx)*sin(t))/b
        fade=np.clip((1-np.abs(v))/edge,0,1)*np.exp(-np.power(u,4))
        out[:,:,:3]*=(1-amount*fade[:,:,None])
    flag(789,112,98,39,47,.986,.15)
    flag(813,143,69,14,-40,.92,.19)
    flag(901,177,92,25,41,.80,.35)
    flag(867,203,79,14,40,.84,.20)
    flag(750,198,79,22,-48,.95,.29)
    flag(650,315,89,29,-51,.75,.46)
    flag(584,374,67,14,-37,.88,.31)
    flag(490,337,51,21,-47,.96,.41)
    flag(482,389,37,11,-11,.9,.51)
    flag(935,333,105,21,31,.96,.41)
    flag(974,299,73,18,55,.82,.16)
    flag(1069,393,110,16,28,.87,.32)
    flag(1201,206,62,14,-32,.94,.35)
    flag(1178,163,51,18,27,.85,.45)
    out[:,:,:3]*=np.array([.62,.64,.92])
    box(863,115,60,13,47,(.79,.78,1),4.3,3)
    box(833,125,34,4,81,(.26,.44,1),1.4,2)
    box(909,188,50,8,39,(.22,.15,1),.64,2)
    box(743,213,99,5,-44,(.33,.54,1),2.28)
    box(616,399,58,17,-26,(.02,.34,1),1.15)
    box(599,411,30,6,-13,(.19,.72,1),3.7)
    box(515,375,39,6,-25,(.34,.54,1),3.67)
    box(504,353,30,4,-40,(.85,.66,1),2.67)
    box(947,242,75,6,-12,(.92,.32,1),2.93)
    box(1024,358,64,10,52,(.085,.29,1),1.39,2)
    box(971,358,81,7,27,(1,.47,.78),1.5)
    box(1027,412,98,5,21,(1,.46,.98),6.12)
    box(1098,419,44,8,15,(.28,.21,1),1.29)
    box(1227,193,24,6,-33,(1,.68,.65),5)
    box(1204,163,33,4,9,(.29,.60,1),3)
    # Tinted kickers at the four edges of the optical sweep.
    flag(857,151,58,22,39,.89,.28)
    flag(608,382,61,22,-20,.76,.23)
    flag(978,398,105,17,14,.90,.37)
    flag(873,305,69,22,27,.93,.22)
    flag(1214,198,36,9,-25,.86,.28)
    out[:,:,:3]*=np.array([.74,.58,.91])
    box(864,91,62,18,43,(1,.84,1),5.38,2)
    box(865,114,60,7,57,(1,.90,1),2.95,3)
    box(843,148,36,6,86,(.20,.49,1),2.1)
    box(805,153,46,9,-41,(.25,.21,1),.79,2)
    box(882,140,84,11,43,(.26,.46,1),1.52,2)
    box(910,180,76,16,52,(.37,.21,1),.45)
    box(719,244,45,9,-39,(.24,.71,1),6.87)
    box(675,326,69,15,-49,(.25,.11,1),.56)
    box(610,401,45,11,-21,(.018,.32,1),1.63,2)
    box(602,409,21,8,3,(.09,.92,1),5.45)
    box(543,364,48,14,-20,(.045,.30,1),2.15,2)
    box(490,346,34,8,-40,(.5,.22,1),2.26)
    box(490,377,30,22,13,(.34,.16,1),1.14)
    box(504,374,16,13,-15,(.95,.88,1),13.3)
    box(835,264,63,8,-15,(1,.38,.73),1.8)
    box(946,235,40,5,-13,(1,.47,.94),4.5)
    box(979,332,69,19,61,(.32,.38,1),.78,2)
    box(976,359,56,11,37,(.56,.60,1),2.75)
    box(1029,398,79,15,30,(.29,.29,1),1.74,2)
    box(1033,419,25,9,17,(1,.57,.89),6.7)
    box(1091,426,67,11,18,(.20,.17,1),1.39)
    box(1152,437,26,4,12,(.29,.81,1),3.62)
    box(1193,168,52,10,15,(.04,.20,1),1.82)
    box(1211,177,28,6,32,(.16,.66,1),2.01)
    box(1226,195,14,8,-33,(1,.82,.91),10.3)
    flag(839,135,90,24,53,.94,.24)
    flag(924,223,60,22,43,.87,.26)
    flag(998,316,74,11,43,.84,.26)
    flag(501,369,57,22,-37,.91,.37)
    flag(593,388,75,21,-31,.85,.17)
    flag(1061,406,62,16,43,.92,.33)
    flag(1197,188,44,18,-40,.91,.23)
    out[:,:,:3]*=np.array([.61,.55,.89])
    box(860,81,72,12,52,(1,.85,1),6.45,3)
    box(860,109,57,10,51,(.96,.83,1),4.35,2)
    box(845,156,42,11,28,(.19,.42,1),1.86,2)
    box(791,176,48,13,-48,(.32,.27,.91),.56)
    box(731,236,51,5,-41,(.50,.66,1),4.86,2)
    box(704,248,15,9,20,(.46,.77,1),6.53)
    box(689,285,63,10,-58,(.12,.21,1),.68)
    box(664,343,59,10,-52,(.11,.13,1),.72)
    box(614,392,40,9,-26,(.02,.36,1),2.15,2)
    box(611,411,37,9,-16,(.10,.85,1),4.76,2)
    box(516,369,46,7,-23,(.14,.56,1),3.42)
    box(499,371,23,9,-2,(.83,.58,1),4.)
    box(478,373,25,11,-40,(.46,.27,1),1.95,2)
    box(490,346,16,12,14,(.31,.42,1),2.46)
    box(964,236,42,5,-10,(.69,.32,1),5.0)
    box(1020,350,59,9,52,(.18,.31,1),1.2,2)
    box(978,358,77,6,6,(.77,.57,1),4.23,2)
    box(1026,415,55,6,23,(1,.44,.9),5.04)
    box(1119,427,47,6,16,(.089,.39,1),1.58,2)
    box(1191,169,54,10,16,(.082,.24,1),1.07,2)
    box(1211,184,21,9,-21,(.18,.40,1),1.64,2)
    box(1228,192,12,8,-31,(.98,.71,.92),7.1)
    # Small concentrated light pools over the leading bevels. These are
    # behind the model and are only visible on transmission paths.
    flag(836,136,41,33,-17,.87,.23)
    flag(554,357,88,21,-37,.62,.40)
    flag(1084,389,117,17,44,.79,.25)
    out[:,:,:3]*=np.array([.74,.80,1.04])
    box(862,82,40,15,44,(1,.87,1),8,2)
    box(871,120,45,10,50,(1,.95,1),5.0,2)
    box(825,148,42,9,-46,(.25,.22,1),.48,2)
    box(756,195,43,13,-52,(.32,.35,1),.70,2)
    box(713,247,39,5.8,-39,(.71,.84,1),7.6)
    box(666,312,83,9,-53,(.08,.16,1),.89,2)
    box(545,383,64,14,-27,(.15,.21,1),1.12)
    box(519,359,35,9,-21,(.13,.54,1),2.59,2)
    box(604,419,28,10,13,(.07,.91,1),6.6)
    box(961,246,37,8,-10,(.85,.21,1),1.52,2)
    box(985,320,46,19,47,(.19,.36,1),.57,2)
    box(1033,382,45,10,52,(.30,.45,1),2.03,2)
    box(1033,423,45,7,20,(1,.26,.97),6.78)
    box(1214,181,33,5,21,(.21,.37,1),2.,2)
    box(1231,196,21,5,-34,(1,.67,.79),12.8)
    return out
field('Backdrop   /   blue black',stage,'camera',-5,(-520,-571,2230,1250),128,72,backdrop)
panel=field('Transmission   /   spectrum',lights,'pass',-2.58,(210,-155,1440,672),421,283,bank)
animate(panel,'location',lambda q:(.062*math.sin(tau*q),.046*(math.cos(tau*q)+1),0))
# A neutral fill seen in reflections enhances edge contrast.
sky.inputs[0].default_value=(.062,.062,.062,1) if bw else (.056,.045,.157,1)
sky.inputs[1].default_value=.43
sc.frame_set(121)
if args.mode=='bw':
    render(front,'studies/04-monochrome.png',(1440,720),28)
elif args.mode=='detail':
    render(front,'studies/'+args.tag+'.png',(1320,660),args.sample,args.frame)
else:
    exec(compile((ROOT/'signature.py').read_text(encoding='utf-8-sig'),'signature.py','exec'))

