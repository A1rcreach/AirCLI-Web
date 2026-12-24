"""Light Trail. Fine glints, orbital wake, logotype, layered lens effects and project."""
from math import pi, sin, cos, exp
from mathutils import Vector
import lettering, motion
from sculpt import mesh
glints=group('02    Cut edge   /   light filaments')
accents=group('03    Flight   /   star and wake')
word=group('07    AIRCREACH   /   custom lettering')
for label in ('Guiding point','Outer trail'):
    a=bpy.context.view_layer.aovs.add(); a.name=label
bpy.context.view_layer.update_render_passes()

def accent_shader(name,tint,strength,passname=None):
    m,e=emit(name,tint,strength)
    nt=m.node_tree
    attr=nt.nodes.new('ShaderNodeVertexColor');attr.layer_name='Spectrum';attr.location=(-510,140)
    nt.links.new(attr.outputs['Color'],e.inputs[0])
    if passname:
        n=nt.nodes.new('ShaderNodeOutputAOV');n.aov_name=passname;n.location=(280,-205)
        color=nt.nodes.new('ShaderNodeVectorMath');color.operation='SCALE';color.location=(0,-190)
        color.inputs['Scale'].default_value=strength
        nt.links.new(attr.outputs['Color'],color.inputs[0])
        nt.links.new(color.outputs[0],n.inputs['Color'])
    return m,e

def tube(col,name,coords,radii,colors,mat,source=None,indices=None,kind='A',sides=6,closed=False):
    pts=[];fs=[];n=len(coords)
    for i,p in enumerate(coords):
        prev=coords[i-1 if closed else max(0,i-1)]
        nex=coords[(i+1)%n if closed else min(i+1,n-1)]
        tangent=(nex-prev).normalized()
        a=tangent.cross(Vector((0,0,1))).normalized()
        b=tangent.cross(a).normalized()
        for j in range(sides):
            u=tau*j/sides
            pts.append(tuple(p+radii[i]*(a*cos(u)+b*sin(u))))
            if closed or i<n-1:
                row=i*sides;row2=(i+1)%n*sides
                fs.append((row+j,row+(j+1)%sides,row2+(j+1)%sides,row2+j))
    if not closed:
        fs.extend((tuple(reversed(range(sides))),tuple(range((n-1)*sides,n*sides))))
    o=mesh(col,name,pts,fs,mat)
    color=o.data.color_attributes.new(name='Spectrum',type='FLOAT_COLOR',domain='POINT')
    color.data.foreach_set('color',[v for rgb in colors for j in range(sides) for v in (*rgb,1)])
    if source is not None:
        for label in ('center','tangent','flow','phase','weight'):
            src=source.data.attributes[label]
            a=o.data.attributes.new(label,src.data_type,'POINT')
            if src.data_type=='FLOAT_VECTOR':
                a.data.foreach_set('vector',[v for i in indices for j in range(sides) for v in src.data[i].vector])
            else:a.data.foreach_set('value',[src.data[i].value for i in indices for j in range(sides)])
        motion.attach(o,kind)
    o.visible_shadow=False;o.visible_diffuse=False;o.visible_glossy=False
    return o

def g(x,u,w):return exp(-((x-u)/w)**2)
def rim(obj,ni,which,width,kind,level):
    # Glints model the narrow specular highlights on the hard boundary. Their
    # actual centerlines are the section vertices, with the same GN air rig.
    count=len(obj.data.vertices)//ni
    ix=[i*ni+which for i in range(count)]
    coords=[obj.data.vertices[i].co.copy() for i in ix]
    radii=[];tints=[]
    for i,u in enumerate(ix):
        t=obj.data.attributes['flow'].data[u].value
        # Temper both ends, letting long portions of the edge recede.
        fall=(sin(pi*i/(len(ix)-1))**.45 if obj!=objs[1] else 1)
        k=.115+.76*(.5+.5*cos(t*tau*3+which*.075))**2+.78*g(t,.484,.105)
        if obj==objs[2]:k+=1.54*g(t,.61,.21)+.88*g(t,.37,.21)
        if obj==objs[1]:k+=1.09*g(t,.04,.075)+.44*g(t,.74,.08)
        radii.append(max(.00015,width*fall*(.89+.11*sin(4*pi*t))))
        fade=min(1.,max(0.,.54+.46*cos(tau*2*t)))
        hue=(.72+.26*fade,.7-.19*fade,1.) if which else (.67,.76,1.)
        if obj==objs[2]:hue=(1.,.31+.25*fade,.90) if which==0 else (.69,.64,1.)
        tints.append(tuple(k*v*level for v in hue))
    tube(glints,'Edge light   /   '+obj.name[:2]+(' · B' if which else ' · A'),coords,radii,tints,polish,
         obj,ix,kind)
polish,_=accent_shader('Cut light   /   silver edge',(.6,.76,1),1.75)
for ob,n,w,kind,p in zip(objs,[48,48,32,32],[.0029,.0030,.0042,.0021],['A','orbit','orbit','orbit'],[1.30,1.62,2.95,.91]):
    for half in (0,n//2):rim(ob,n,half,w,kind,p)

# The outer path is an orbit inclined to the picture plane. The near section
# rolls out of shadow and then dissolves into the very long return path.
far=[
 (139,436),(136,386,259,313,448,250),(645,184,867,124,1101,84),
 (1300,49,1507,32,1525,106),(1540,167,1400,251,1262,299),
 (1136,343,946,368,774,403),(647,429,430,447,295,476),(199,488,142,473,139,436)]
flight_pts=[];flight_col=[];flight_radius=[]
for i in range(len(far)-1):
    for j in range(130):
        t=j/130;u=(i+t)/7
        x,y=sculpt.bez(far,i,t)
        r=g(u,4/7,.03)
        near=.5+.5*math.cos(tau*(u-.656))
        z=2.55*math.cos(tau*(u-.663))
        flight_pts.append(point(x,y,z))
        flight_radius.append(.0032+.0024*near+.0048*r)
        blue=.027+.095*near+.28*g(u,.36,.061)+1.32*g(u,.564,.055)+21*r**28+.68*g(u,.856,.022)
        blue*=1-.945*g(u,.726,.11)
        flight_col.append((blue*(.149+.095*r),blue*(.185+.22*r),blue))
wake,bright=accent_shader('Atmosphere   /   arctic wake',(.26,.6,1),1.02,'Outer trail')
trail=tube(accents,'Far passage   /   inclined orbit',flight_pts,flight_radius,flight_col,wake,closed=True)
animate(bright.inputs[1],'default_value',lambda q:.54+.51*(.5+.5*cos(tau*(q-.875)))**6+.37*(.5-.5*cos(tau*q)))
# Crossing anchor sits exactly at the lower edge of the leading facet (knot 2).
vertex=(2*52-1)*32
anchor=bpy.data.objects.new('Star   /   bound to crossing',None)
accents.objects.link(anchor);anchor.empty_display_size=.045
anchor.parent=objs[2];anchor.parent_type='VERTEX';anchor.parent_vertices=(vertex,0,0)
anchor.location=(0,0,.027)
star_m,star_e=accent_shader('Star   /   white fire',(1,.82,.96),45,'Guiding point')
c=Vector((0,0,0))
core_pts=[Vector((0,0,j*.00086)) for j in range(-18,19)]
bead=tube(accents,'Sirius   /   core',core_pts,[.022*max(.009,1-(j/18)**2)**.5 for j in range(-18,19)],
          [(1,.76,.96)]*37,star_m,sides=28)
# Replace the axial tube with a correctly oriented sphere of revolution.
for i,v in enumerate(bead.data.vertices):
    a,b=divmod(i,28)
    r=.023*max(.002,1-((a-18)/18)**2)**.5
    v.co=(r*cos(tau*b/28),r*sin(tau*b/28),.023*(a-18)/18)
bead.parent=anchor
def breathe(em,fn):
    animate(em.inputs[1],'default_value',fn,48)
    tree=em.id_data
    scale=next(n for n in tree.nodes if n.type=='VECT_MATH')
    animate(scale.inputs['Scale'],'default_value',fn,48)
breathe(star_e,lambda q:4.7+95*(.5-.5*cos(tau*q))**26)
diffraction,flux=accent_shader('Star   /   diffraction',(1,.45,.88),1.2,'Guiding point')
for k,(angle,extent,scale) in enumerate([(0,.52,1.12),(pi/2,.58,1.0),(.435,.255,.52),(-.393,.275,.55)]):
    axis=Vector((cos(angle),sin(angle),0.))
    px=[];rr=[];cc=[]
    for j in range(-75,76):
        f=j/75
        px.append(axis*f*extent)
        w=(1-abs(f))**2
        rr.append(.00025+scale*(.0068*w+.032*exp(-abs(f)*21)))
        cc.append((w,w*.62,w*.94))
    ray=tube(accents,'Star   /   ray '+str(k+1),px,rr,cc,diffraction)
    ray.parent=anchor
breathe(flux,lambda q:.88+14*(.5-.5*cos(tau*q))**21)
d=bpy.data.lights.new('Guiding point   /   bounce','POINT')
d.color=(1.,.5,.89);d.shadow_soft_size=.078
lamp=bpy.data.objects.new('Guiding point   /   local light',d)
accents.objects.link(lamp);lamp.parent=anchor;lamp.location=(0.,0.,.12)
animate(d,'energy',lambda q:.016+.42*(.5-.5*cos(tau*q))**16)
for obj in lettering.build(word):
    if not obj.visible_camera: obj.hide_set(True)


def lens():
    tree=bpy.data.node_groups.new('AirCreach   /   Three optical layers','CompositorNodeTree')
    sc.compositing_node_group=tree
    tree.interface.new_socket(name='Image',in_out='OUTPUT',socket_type='NodeSocketColor')
    layers=tree.nodes.new('CompositorNodeRLayers');layers.scene=sc;layers.location=(-840,200)
    def glow(output,label,y,kind,amount,thresh,size,tint):
        n=tree.nodes.new('CompositorNodeGlare');n.location=(-535,y);n.label=label
        n.inputs['Type'].default_value=kind
        n.inputs['Threshold'].default_value=thresh
        n.inputs['Quality'].default_value='High'
        n.inputs['Size'].default_value=size
        n.inputs['Strength'].default_value=amount
        n.inputs['Tint'].default_value=(*tint,1.)
        if kind=='Streaks':
            n.inputs['Streaks'].default_value=4;n.inputs['Iterations'].default_value=3
            n.inputs['Color Modulation'].default_value=.03;n.inputs['Fade'].default_value=.81
        tree.links.new(layers.outputs[output],n.inputs['Image'])
        return n.outputs['Glare']
    total=layers.outputs['Image']
    for i,part in enumerate((
        glow('Image','Glass   /   optical scattering',550,'Fog Glow',1.12,.95,.36,(.82,.79,1)),
        glow('Guiding point','Star   /   rose aureole',-90,'Fog Glow',5.35,.35,.42,(1,.58,.94)),
        glow('Guiding point','Star   /   axial diffraction',-720,'Streaks',.055,.95,.23,(1,.85,1)),
        glow('Outer trail','Wake   /   blue atmospheric bloom',-1350,'Fog Glow',3.06,.13,.45,(.24,.48,1)))):
        mix=tree.nodes.new('ShaderNodeMix');mix.data_type='RGBA';mix.blend_type='ADD'
        mix.inputs[0].default_value=1.;mix.location=(-190+i*215,350-i*240)
        tree.links.new(total,mix.inputs[6]);tree.links.new(part,mix.inputs[7])
        total=mix.outputs[2]
    end=tree.nodes.new('NodeGroupOutput');end.location=(760,-370)
    tree.links.new(total,end.inputs[0])
lens()
for fr,title in [(1,'Air'),(30,'Intake'),(79,'Rise'),(121,'Light · signature'),(172,'Right bank'),(211,'Release'),(241,'Seam')]:
    sc.timeline_markers.new(title,frame=fr)
sc.frame_set(121);bpy.context.view_layer.update()
print('Anchor:',anchor.matrix_world.translation,'Reference:',point(838,271,1.547),flush=True)
assert (anchor.matrix_world.translation-point(838,271,1.547)).length<.002
if args.mode=='test':
    render(sig,'studies/'+args.tag+'.png',(1672,654),args.sample,args.frame)
else:
    exec(compile((ROOT/'output.py').read_text(encoding='utf-8-sig'),'output.py','exec'))

