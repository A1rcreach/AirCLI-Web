"""AirCreach Meridian. Parametric glass, metal lettering and a separate hero stage."""

import math
import os
import runpy
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector


HERE = Path(__file__).resolve().parent
base = runpy.run_path(str(HERE.parent / 'horizon' / 'build_horizon.py'))
bezier, photo, rgba, gauss, mesh, curve, light, camera, luminous = (
    base[key] for key in ('bezier', 'photo', 'rgba', 'gaussian', 'mesh_object',
                          'curve', 'area', 'camera', 'luminous')
)
TAU = math.tau

# Matched directions across segment boundaries keep the rolled projection smooth.
OUTSIDE = [
    [(55,338),(150,340),(228,255),(304,148)],
    [(304,148),(359,39),(414,-11),(470,8)],
    [(470,8),(520,32),(550,164),(612,282)],
    [(612,282),(704,391),(828,421),(977,389)],
]
INSIDE = [
    [(55,338),(149,382),(222,352),(282,248)],
    [(282,248),(342,140),(401,72),(470,70)],
    [(470,70),(510,90),(547,217),(576,286)],
    [(576,286),(648,320),(804,397),(977,389)],
]


def smooth(a, b, x):
    t = max(0., min(1., (x-a)/(b-a)))
    return t*t*(3-2*t)


def arch(t):
    taper = smooth(0,.13,t)*(1-smooth(.86,1,t))
    depth = .06 + .34*math.sin(TAU*(t-.10)) - .20*gauss(t,.10,.12)
    # The blade rolls at the crest and opens toward the long, low terminal.
    roll = -.25*gauss(t,.19,.12)+.86*gauss(t,.53,.14)-.56*gauss(t,.82,.14)
    a = photo(bezier(OUTSIDE,t), depth + roll*taper)
    b = photo(bezier(INSIDE,t), depth - roll*taper)
    return (a+b)*.5, (b-a)*.5


# One open folded sheet runs from the intake through the crossing to the reach.
# The offset knot depths make a single front-to-back exchange.
FLIGHT_KNOTS = (
    (72,334,-.76), (181,301,-.60), (298,254,-.45),
    (424,202,-.34), (477,192,.72), (556,239,.88),
    (690,322,.81), (837,377,.65), (922,386,.48),
)


def flight_segments():
    points=[photo(Vector((x,y)),z) for x,y,z in FLIGHT_KNOTS]
    tangents=[]
    for i,p in enumerate(points):
        if i==0:
            direction=(points[1]-p).normalized()
        elif i==len(points)-1:
            direction=(p-points[i-1]).normalized()
        else:
            direction=((p-points[i-1]).normalized()+
                       (points[i+1]-p).normalized()).normalized()
        forward_length=((points[i+1]-p).length if i<len(points)-1
                        else (p-points[i-1]).length)
        backward_length=((p-points[i-1]).length if i>0 else forward_length)
        tangents.append(direction*min(forward_length,backward_length)*.34)
    return [(p,p+tangents[i],points[i+1]-tangents[i+1],points[i+1])
            for i,p in enumerate(points[:-1])]


FLIGHT = flight_segments()


def wrapped(value, center, width):
    return gauss((value-center+.5)%1-.5,0,width)


def flight(t):
    t=max(0.,min(1.,t))
    p=bezier(FLIGHT,t)
    ta=max(0.,t-.00015)
    tb=min(1.,t+.00015)
    tangent=(bezier(FLIGHT,tb)-bezier(FLIGHT,ta)).normalized()
    left=Vector((-tangent.y,tangent.x,0)).normalized()
    lift=tangent.cross(left).normalized()
    # One clear half-turn moves through the crossing and opens into the reach.
    roll=.12+math.pi*smooth(.23,.72,t)+.12*math.sin(TAU*t)
    span=.014+.186*math.sin(math.pi*t)**.72*(.73+.42*gauss(t,.60,.14))
    return p,(left*math.cos(roll)+lift*math.sin(roll))*span


def shader(mat, kind='BSDF_PRINCIPLED'):
    return next(n for n in mat.node_tree.nodes if n.type == kind)


def color_layer(obj, name, values):
    data = obj.data.color_attributes.new(name=name,type='FLOAT_COLOR',domain='POINT')
    for datum, value in zip(data.data,values,strict=True):
        datum.color = value


def glass(label):
    mat = bpy.data.materials.new(label)
    mat.diffuse_color = rgba('535ab1')
    s = shader(mat)
    for key,val in {
        'Base Color':rgba('e3e2fb'), 'Roughness':.018, 'Transmission Weight':1.,
        'IOR':1.455, 'Specular IOR Level':.43,
        'Transmission Dispersion Scale':0., 'Transmission Dispersion Abbe Number':65,
        'Thin Film IOR':1.34, 'Thin Film Thickness':143., 'Coat Weight':.0,
        'Emission Strength':.68,
    }.items():
        s.inputs[key].default_value=val
    n = mat.node_tree.nodes.new('ShaderNodeVertexColor')
    n.layer_name='Optical section'
    mat.node_tree.links.new(n.outputs['Color'], s.inputs['Emission Color'])
    return mat


COL = {key:rgba(value) for key,value in {
    'night':'101743','violet':'7554fd','indigo':'3056ec','blue':'4d91ff',
    'ice':'a4d6ff','silver':'e5ddff','lilac':'b987ff','rose':'f6a6f3','cyan':'37caff',
}.items()}

# Slanted reflection planes in longitudinal and cross-section coordinates.
# The front and rear faces use separate intensities so the rear planes read through the glass.
ARCH_PLANES = (
    (.151,.085,-.37, .69, .45,.75,'lilac'),
    (.203,.105, .25,-.50, .58,1.10,'cyan'),
    (.246,.087,-.52, .64, .51,.89,'violet'),
    (.303,.096, .14, .63, .70,.48,'indigo'),
    (.347,.076,-.50,-.94, .47,.90,'blue'),
    (.407,.064, .36, .82, .64,.86,'ice'),
    (.462,.053,-.42,-.80, .49,.57,'indigo'),
    (.520,.098,-.34,1.08, .59,1.52,'silver'),
    (.577,.103, .51,-.79, .34,.92,'lilac'),
    (.655,.095,-.40,-1.28,.62,.35,'indigo'),
    (.741,.074, .53, .59, .46,.87,'blue'),
    (.792,.069,-.55,-.87, .63,1.13,'ice'),
    (.836,.073, .18, .95, .69,1.66,'lilac'),
    (.869,.062,-.31,-.82, .42,1.45,'rose'),
    (.905,.084, .56, .82, .38,.84,'cyan'),
)
ORBIT_PLANES = (
    (.079,.041,-.33,-.89,.66,.84,'blue'),
    (.110,.050, .40, .87,.63,1.41,'silver'),
    (.140,.052,-.37,-.54,.49,.81,'lilac'),
    (.220,.094, .24,-.72,.44,.32,'ice'),
    (.533,.067,-.42, .76,.46,.45,'indigo'),
    (.591,.063, .41, .93,.45,.86,'violet'),
    (.633,.060,-.23,-.81,.75,1.35,'ice'),
    (.680,.053, .32, .85,.67,1.63,'cyan'),
    (.759,.089,-.59, .47,.41,.67,'blue'),
    (.847,.064, .30,-.64,.32,.81,'lilac'),
)


def optical_color(t,v,face,kind):
    layers=ORBIT_PLANES if kind else ARCH_PLANES
    color=[.00020,.00042,.0023]
    for center,radius,across,slope,width,power,ink in layers:
        u=(t-center)/radius
        if abs(u)>1.27:
            continue
        p=v-across-slope*u-.19*u*u
        # Each section has a crisp diagonal rim and a tail that fades into the glass.
        bend=max(0.,1.-abs(u)*.83)
        upper=width*bend
        lower=-width*bend*.70
        spread=smooth(-1.09,-.61,u)*(1-smooth(.48,1.11,u))
        panel=smooth(lower-.11,lower+.085,p)*(1-smooth(upper*.63,upper+.15,p))*spread
        rim=gauss(p,lower+.055,.070)*spread
        inner=gauss(p,upper*.71,.091)*smooth(-.37,.10,u)*(1-smooth(.35,.99,u))
        for j in range(3):
            color[j]+=power*(panel*.43*COL[ink][j]+rim*.29*COL['ice'][j]+inner*.105*COL['lilac'][j])
    edge=abs(v)**25*(.09+.55*gauss(t,.49,.15)+.42*gauss(t,.82,.17))
    if kind:
        edge=abs(v)**20*(.21+.44*wrapped(t,.107,.055)+.46*wrapped(t,.644,.09))
    tone=COL['silver'] if v<0 else COL['blue']
    ramp=1.0 if kind else smooth(.005,.115,t)*(1-smooth(.870,1.,t))
    facing=(.76+.24*math.cos(TAU*(t-.10))) if kind else (1 if face<0 else .61)
    for j in range(3):
        color[j]=(color[j]+edge*tone[j])*ramp*facing
    return (*color,1.)


def shell(collection, label, frame, mat, kind, resolution=(410,56)):
    length, around = resolution
    points, faces, tint, web, field = [],[],[],[],[]
    for i in (range(length) if kind else range(1,length)):
        t=i/length
        c,axis=frame(t)
        forward=(frame(t+.0002)[0]-frame(t-.0002)[0]).normalized()
        normal=forward.cross(axis).normalized()
        for j in range(around):
            theta=TAU*j/around
            v,f=math.cos(theta),math.sin(theta)
            density=math.copysign(abs(f)**.46,f)
            crease=v-.35*math.sin(TAU*(t-.066))+.34*math.sin(TAU*3*t-.17)
            sector=.45+.55*math.sin(math.pi*t)**2
            facet=.028*(1-abs(v-.10))+.071*(1-abs(crease))*(1-v*v)*sector
            # The folded reach carries one recessed channel and an off-centre keel.
            if kind==2:
                keel_center=.31*math.sin(TAU*t-.35)
                keel= .118*(1-abs(v-keel_center))*(1-v*v)
                facet=keel
            # Both ends share a single vertex and the curvature shrinks with the section.
            bulge=axis.length*facet if kind in (0,2) else 0
            thickness=min(.028 if kind==2 else .021 if not kind else .012,
                          axis.length*(.27 if kind==2 else .20))
            offset=(density*thickness+bulge)*(1-.18*v if kind==2 else 1-.12*v if not kind else 1)
            points.append(tuple(c+axis*v+normal*offset))
            field.append((t,c,axis*v+normal*offset,forward))
            col=optical_color(t,v,f,kind)
            tint.append(col)
            web.append(tuple(min(1.,.022+(.60*ch)**.64) for ch in col[:3])+(1,))
    def at(i,j):
        return i*around+j%around
    closed=kind==1
    n_rings=length if kind else length-1
    for i in range(n_rings if closed else n_rings-1):
        nxt=(i+1)%n_rings if closed else i+1
        shift=around//2 if closed and not nxt else 0
        for j in range(around):
            faces.append((at(i,j),at(i,j+1),at(nxt,j+1+shift),at(nxt,j+shift)))
    if kind in (0,2):
        for t,i,reverse in ((0,0,False),(1,n_rings-1,True)):
            tip=len(points)
            points.append(tuple(frame(t)[0]))
            field.append((t,frame(t)[0],Vector((0,0,0)),Vector((1,0,0))))
            tint.append((.008,.014,.034,1.))
            web.append((.032,.046,.085,1.))
            for j in range(around):
                f=(tip,at(i,j+1),at(i,j))
                faces.append(f[::-1] if reverse else f)
    obj=mesh(collection,label,points,faces,mat)
    bm=bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    if bm.calc_volume(signed=True)<0:
        bmesh.ops.reverse_faces(bm,faces=list(bm.faces))
    assert all(e.is_manifold for e in bm.edges) and all(f.calc_area()>1e-12 for f in bm.faces), label
    bm.to_mesh(obj.data)
    bm.free()
    color_layer(obj,'Optical section',tint)
    color_layer(obj,'Web color',web)
    # Reuse the local section frame for both procedural shape-key harmonics.
    from_motion = runpy.run_path(str(HERE/'folded_horizon_motion.py'))
    from_motion['ribbon_motion'](obj,field,kind)
    return obj


def traces(symbol):
    trail=luminous('MAT • Distant wake','6785ec',1.2,0,.2)
    flare=luminous('MAT • Wake glint','87caff',3.7)
    a=math.radians(18.5)
    def point(t):
        v=TAU*(t-.48)
        x,y=6.21*math.cos(v), .66*math.sin(v)
        return (x*math.cos(a)-y*math.sin(a),x*math.sin(a)+y*math.cos(a)-.015,-1.03-.37*math.sin(v))
    # A broken, low-contrast arc quietens the return plane.
    runs=((.045,.250,.0028),(.353,.712,.0051),(.743,.959,.0023))
    for i,(start,end,width) in enumerate(runs):
        pts=[point(start+(end-start)*j/175) for j in range(176)]
        curve(symbol,f'GEO • Distant wake {i+1}',pts,trail,width,lambda t:math.sin(math.pi*t)**1.55,1)
    pts=[point(.250+.087*j/90) for j in range(91)]
    curve(symbol,'GEO • Grazing wake glint',pts,flare,.0058,lambda t:math.sin(math.pi*t)**2,1)


def guiding_light(symbol):
    # The guiding point sits just behind the crossing and peeks through one seam.
    t=.52
    c,_=flight(t)
    c.z+=.022
    core=luminous('MAT • White-violet point','f7e3ff',8.)
    obj=mesh(symbol,'GEO • Hidden guiding point',
             [tuple(c+Vector((.013*math.cos(i*TAU/32),.013*math.sin(i*TAU/32),0))) for i in range(32)],
             [tuple(range(32))],core)
    filament=luminous('MAT • Diffraction filament','b9b5ff',1.8)
    for i,(angle,size) in enumerate(((0.,.115),(math.pi*.5,.142),(math.pi*.226,.058))):
        direction=Vector((math.cos(angle),math.sin(angle),.005))
        pts=[tuple(c+direction*(size*(j/80-.5)*2)) for j in range(81)]
        curve(symbol,f'GEO • Crossing glint {i+1}',pts,filament,.0045,
              lambda t:math.sin(math.pi*t)**5,1)


def stroke(collection, label, points, width, face, edge, profile=None):
    pts,fs=[],[]
    section=((-1,-.48),(-1,.08),(-.63,.43),(.53,.43),(1,.06),(1,-.48))
    sides=len(section)
    for i,p in enumerate(points):
        tangent=(points[min(len(points)-1,i+1)]-points[max(0,i-1)]).normalized()
        n=Vector((-tangent.y,tangent.x,0))
        scale = profile(i/(len(points)-1)) if profile else 1
        for x,z in section:
            pts.append(tuple(p+scale*width*(n*x+Vector((0,0,z)))))
    mats=[]
    for i in range(len(points)-1):
        for j in range(sides):
            k=(j+1)%sides
            fs.append((i*sides+j,i*sides+k,(i+1)*sides+k,(i+1)*sides+j))
            mats.append(j in (1,3))
    fs+=[tuple(range(sides-1,-1,-1)),tuple((len(points)-1)*sides+j for j in range(sides))]
    obj=mesh(collection,label,pts,fs,face,False)
    obj.data.materials.append(edge)
    for f,i in zip(obj.data.polygons,list(mats)+[0,0]):
        f.material_index=int(i)
    return obj


def lettering(collection):
    face=luminous('MAT • Wordmark satin silver','abb6d6',.23,1,.25)
    edge=luminous('MAT • Wordmark bright bevel','e0e6ff',.54,1,.16)
    width={'A':1.21,'I':.09,'R':.99,'C':.93,'E':.84,'H':.87}
    text='AIRCREACH'
    h, sx, tracking=.421, .59, .402
    x=-.5*(sum(width[c]*sx for c in text)+8*tracking)
    y=-3.12
    for index,c in enumerate(text):
        if c=='A':
            a=[[(0,0),(.22,0),(.34,.52),(.48,.92)],[(.48,.92),(.62,1.22),(.73,.20),(1.21,0)]]
            symbols=[[(float(p.x),float(p.y)) for p in (bezier(a,j/72) for j in range(73))]]
        else:
            symbols=base['GLYPHS'][c]
        for k,line in enumerate(symbols):
            pts=[Vector((x+l[0]*sx,y+l[1]*h,.15)) for l in line]
            if c in 'RC' and k==0:
                pts=base['smoothline'](pts,3)
            profile=(lambda t:.12+.88*math.sin(math.pi*t)**.58) if c=='A' else None
            stroke(collection,f'WORDMARK • {index+1:02} {c} / {k+1}',pts,.023 if c=='A' else .020,face,edge,profile)
        x+=width[c]*sx+tracking
    caption=bpy.data.curves.new('BEYOND EVERY HORIZON','FONT')
    caption.body='BEYOND EVERY HORIZON'
    font=Path(os.environ.get('WINDIR','C:/Windows'))/'Fonts/segoeuil.ttf'
    if font.is_file():
        caption.font=bpy.data.fonts.load(str(font),check_existing=True)
    caption.size=.22
    caption.space_character=2.48
    caption.align_x='CENTER'
    obj=bpy.data.objects.new('WORDMARK • Tagline',caption)
    obj.location=(0,-3.60,.14)
    collection.objects.link(obj)
    satin=luminous('MAT • Tagline','bfc6da',.90,0,.75)
    caption.materials.append(satin)
    rule=luminous('MAT • Rules','566a98',.60)
    for sign in (-1,1):
        pts=[(sign*(2.05+i/80*1.70),-3.88,.14) for i in range(81)]
        curve(collection,f'WORDMARK • Rule {sign}',pts,rule,.0038,lambda t:(1-t)**.66,1)


def stage_field(collection, name, position, y_positions, color):
    vertices,tint,faces=[],[],[]
    nx=170
    for i in range(nx+1):
        x=-13+26*i/nx
        for j in range(len(y_positions)):
            y=y_positions[j]
            px,py,pz=position(x,y)
            vertices.append((px,py,pz))
            tint.append((*color(x,y),1.))
    ny=len(y_positions)
    for i in range(nx):
        for j in range(ny-1):
            n=i*ny+j
            faces.append((n,n+ny,n+ny+1,n+1))
    mat=bpy.data.materials.new(name)
    s=shader(mat)
    s.inputs['Base Color'].default_value=(0,0,0,1)
    s.inputs['Specular IOR Level'].default_value=0
    s.inputs['Emission Strength'].default_value=1
    attr=mat.node_tree.nodes.new('ShaderNodeVertexColor')
    attr.layer_name='Air'
    mat.node_tree.links.new(attr.outputs['Color'],s.inputs['Emission Color'])
    obj=mesh(collection,name,vertices,faces,mat,False)
    color_layer(obj,'Air',tint)
    obj.visible_glossy=False
    obj.visible_transmission=False
    obj.visible_diffuse=False
    obj.visible_shadow=False


def backdrop(collection):
    def tone(x,y):
        p=gauss(x,1.35,6.5)*gauss(y,-2.9,2.8)
        q=gauss(x,-2.4,2.8)*gauss(y,.2,2.0)
        return (.00055+.0019*p+.0007*q,.00076+.0033*p+.0007*q,.0015+.012*p+.005*q)
    stage_field(collection,'STAGE • Midnight air',lambda x,y:(x,y,-3.9),
                [-9+i*18/70 for i in range(71)],tone)


def planet(collection):
    # The planet rim is compositional artwork on the hero layer only.
    offs=[-3,-1.3,-.8,-.4,-.22,-.12,-.064,-.033,-.014,0,.012,.028,.054,
          .09,.145,.22,.33,.50,.72,1.03,1.45,2.05,3.3,5,7,12]
    def position(x,d):
        return x,-4.15-(x+.65)**2*.019+d,-3.75
    def color(x,d):
        spread=gauss(x,1.4,7.25)
        edge=gauss(x,2.62,4.05)*gauss(d,.008,.019)
        glow=spread*math.exp(-max(0.,d)*6.3)*(.5+.5*gauss(x,2.9,4.4)) if d>=0 else gauss(d,0,.068)*spread
        air=tone_space(x,d)
        shade=.17+.83*smooth(-.32,.03,d)
        return tuple(c*shade+f*edge+g*glow for c,f,g in zip(air,(.112,.179,.52),(.005,.010,.035)))
    stage_field(collection,'STAGE • Atmospheric horizon',position,offs,color)


def tone_space(x,d):
    p=gauss(x,1.35,6.5)*gauss(d,1.2,2.8)
    return (.00055+.0019*p,.00076+.0033*p,.0015+.012*p)


def create_scene():
    scene=bpy.data.scenes.new('AirCreach • Folded Horizon')
    symbol,wordmark,studio,hero=[bpy.data.collections.new(n) for n in (
        '01 • Folded crest','02 • Wordmark','03 • Studio','04 • Atmosphere')]
    for c in (symbol,wordmark,studio,hero):
        scene.collection.children.link(c)
    shell(symbol,'GEO • A — swept optical glass',arch,glass('MAT • Crown — spectral glass'),0)
    shell(symbol,'GEO • Flight — folded reach',flight,glass('MAT • Flight — spectral glass'),2)
    guiding_light(symbol)
    lettering(wordmark)
    backdrop(studio)
    scene.camera=camera(studio,'CAM • Signature',(0,-.87,16),(0,-.87,0),14.92)
    camera(studio,'CAM • Symbol',(0,.15,16),(0,.15,0),13.7)
    camera(studio,'CAM • Three-quarter',(5,-2.45,12),(0,-1.45,0),15.1)
    light(studio,'LGT • Crest / silver',(.64,3.25,4.0),(.33,1.53,0),(2.4,.12),124,(.85,.79,1),-32)
    light(studio,'LGT • Left turn / electric',(-3.65,.18,2.45),(-2.25,-.68,0),(1.65,.095),69,(.14,.47,1),-49)
    light(studio,'LGT • Starboard / violet',(3.38,-2.7,2.41),(1.8,-.75,0),(2.18,.093),85,(.57,.26,1),44)
    light(studio,'LGT • Rear strip',(1.85,1.8,-1.91),(.58,.45,0),(2.63,.094),66,(.29,.42,1),24)
    light(studio,'LGT • Wordmark',(0,-2.17,2.1),(0,-2.7,0),(10.1,.22),98,(.88,.93,1),0)
    world=bpy.data.worlds.new('WORLD • Optical black')
    scene.world=world
    sky=world.node_tree.nodes.get('Background')
    sky.inputs['Color'].default_value=(.008,.014,.040,1)
    sky.inputs['Strength'].default_value=.18
    scene.render.engine='CYCLES'
    scene.cycles.samples=96
    scene.cycles.use_denoising=True
    scene.cycles.max_bounces=15
    scene.cycles.transmission_bounces=12
    scene.cycles.sample_clamp_indirect=3.5
    scene.cycles.adaptive_threshold=.030
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    scene.render.resolution_x,scene.render.resolution_y=(2240,1260)
    scene.render.image_settings.file_format='PNG'
    scene.render.image_settings.color_mode='RGBA'
    scene.render.image_settings.compression=55
    base['compositor'](scene)
    glare=next(n for n in scene.compositing_node_group.nodes if n.type=='GLARE')
    glare.inputs['Threshold'].default_value=1.05
    glare.inputs['Strength'].default_value=.66
    glare.inputs['Size'].default_value=.42
    scene['Design']='AirCreach. An asymmetric atmospheric crest with one folded reach blade, a single depth exchange and a restrained guiding point.'
    runpy.run_path(str(HERE/'folded_horizon_motion.py'))['finish_motion'](scene,symbol)
    return scene
