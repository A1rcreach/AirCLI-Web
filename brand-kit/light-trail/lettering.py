"""Custom AIRCREACH letterforms in registered reference space.

XY is drawn in source pixels. Mesh depth, bevels and the reflection card
turn the individually drawn outlines into a shallow metal relief.
"""
import math

import bpy
from mathutils import Vector
from mathutils.geometry import tessellate_polygon


def xyz(p, z=0.0):
    return ((p[0] - 836.0) / 100.0, (327.0 - p[1]) / 100.0, z)


def cubic(a, h1, h2, b, n=20):
    return [tuple((1-t)**3*x + 3*(1-t)**2*t*y + 3*(1-t)*t*t*z + t**3*w
                  for x,y,z,w in zip(a,h1,h2,b))
            for t in (i/n for i in range(n+1))]


def join(*curves):
    """Join contiguous segments once, preserving purposeful corners."""
    p = []
    for c in curves:
        for v in c:
            if not p or math.dist(p[-1], v) > 0.00001:
                p.append(v)
    return p


def alloy(name, color, roughness, metal=1.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color,1)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color,1)
    bsdf.inputs['Metallic'].default_value = metal
    bsdf.inputs['Roughness'].default_value = roughness
    return mat


def mesh_object(col, name, vs, fs, materials):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vs, [], fs)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    for m in materials:
        mesh.materials.append(m)
    return obj


def _triangles(ring):
    return tessellate_polygon([tuple(Vector((x,y)) for x,y in ring)])


def outline(col, name, pts, mats, bevel=1.95, depth=0.036, zoff=0.0):
    """Five steps across the chamfer, with unrounded stops at cut terminals."""
    if math.dist(pts[0], pts[-1]) < 0.00001:
        pts = pts[:-1]
    pts = [Vector(p) for p in pts]
    conv = sum(a.x*b.y - a.y*b.x for a,b in zip(pts,pts[1:]+pts[:1]))
    if conv > 0:
        pts.reverse()
    npts = len(pts)
    normals = []
    for j,pt in enumerate(pts):
        tang0 = (pt - pts[(j-1) % npts]).normalized()
        tang1 = (pts[(j+1) % npts] - pt).normalized()
        norm0 = Vector((tang0.y,-tang0.x))
        norm1 = Vector((tang1.y,-tang1.x))
        bisect = (norm0 + norm1).normalized()
        normals.append(bisect / max(0.26, bisect.dot(norm1)))
    sections = [(0.58,-depth*0.60), (0.0,-depth*0.42), (0.0,0.0),
                (0.16,depth*0.12), (0.48,depth*0.24), (1.0,depth*0.34)]
    vs = [xyz(p + (factor*bevel)*n, zoff+height)
          for factor,height in sections for p,n in zip(pts,normals)]
    fs = []
    for i in range(len(sections)-1):
        for j in range(npts):
            k = (j+1) % npts
            fs.append((i*npts+j, i*npts+k, (i+1)*npts+k, (i+1)*npts+j))
    back = _triangles([v[:2] for v in vs[:npts]])
    front_idx = (len(sections)-1)*npts
    front = _triangles([v[:2] for v in vs[front_idx:]])
    # Blender's tessellator returns integer indices in current versions.
    fs += [tuple(reversed(face)) for face in back]
    fs += [tuple(front_idx+j for j in face) for face in front]
    obj = mesh_object(col,name,vs,fs,mats)
    for p in obj.data.polygons:
        if p.index < npts*(len(sections)-1):
            section = p.index // npts
            p.material_index = 1 if section <= 2 else 0
    return obj


def ribbon(col,name,side1,side2,mats,arch=False,arc=False,zbase=0):
    """Editable double-boundary loft, with a biased front ridge and flat back."""
    n = len(side1)
    vs = []
    fs = []
    if n != len(side2):
        raise ValueError("The two ribbon boundaries must have the same sample count")
    for i,(a,b) in enumerate(zip(side1,side2)):
        f = i/(n-1)
        a,b = Vector(a),Vector(b)
        span = (b-a).length
        r = 0.52 if arc else 0.80 + 0.075*math.sin(math.tau*(f-0.20))
        dep = (0.0022 if arc else (0.017 if arch else 0.023)) * min(1,span / (3.0 if arc else 9.0))
        profile = [(0,0), ((0.095 if arch else r*0.3),dep*(0.71 if arch else 0.55)), (r,dep),
                   (r+0.6*(1-r),dep*0.55), (1,0),
                   (0.96,-dep*0.72), (0.06,-dep*0.72)]
        edge_height = (0.012*math.sin(math.pi*f)**2 if arch else 0.0)
        tilt = (0.031*math.sin(math.tau*(f-0.32))*min(1,span/12.0) if arch else -0.005*min(1,span/3.0))
        for t,z in profile:
            vs.append(xyz(a.lerp(b,t), zbase+z+edge_height+tilt*(t-0.5)))
    k = 7
    for i in range(n-1):
        for j in range(k):
            fs.append((i*k+j, (i+1)*k+j, (i+1)*k+(j+1)%k, i*k+(j+1)%k))
    fs.extend([tuple(reversed(range(k))), tuple((n-1)*k+j for j in range(k))])
    obj = mesh_object(col,name,vs,fs,mats)
    # Face ordering depends on the direction of each boundary.
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    if bm.calc_volume(signed=True) < 0:
        bmesh.ops.reverse_faces(bm, faces=list(bm.faces))
    bm.to_mesh(obj.data)
    bm.free()
    for p in obj.data.polygons:
        if p.index < (n-1)*k:
            j = p.index % k
            p.material_index = (2 if arch and j == 1 else 0) if j < 4 else 1
            p.use_smooth = (j < 4 and not arch)
    # Keep the optical ridge directional without facet noise along the arc.
    return obj


def a_forms(col,mats):
    # Wide display A: the outer apex is offset from the undercut inner apex.
    a_outer = join(cubic((333.7,549.53),(349.0,549.4),(350.9,545.7),(367.7,527.4),22),
                   cubic((367.7,527.4),(410.9,479.5),(407.9,478.3),(416.8,478.3),32),
                   cubic((416.8,478.3),(426.0,478.3),(437.6,493.5),(465.7,526.5),32),
                   cubic((465.7,526.5),(477.3,541.3),(482.6,549.4),(496.75,549.53),22))
    a_inner = join(cubic((334.9,549.89),(359.4,550.7),(364.7,549.1),(382.4,526.2),22),
                   cubic((382.4,526.2),(395.6,511.8),(406.5,495.5),(416.9,495.5),32),
                   cubic((416.9,495.5),(425.6,495.5),(432.9,505.1),(449.9,526.7),32),
                   cubic((449.9,526.7),(462.1,543.75),(465.6,550.7),(495.2,549.93),22))
    ribbon(col,'GEO–01 A / display apex',a_outer,a_inner,mats,arch=True)
    a_a = join(cubic((321,541),(346,522.5),(380,514.1),(417,514.1),42),
               cubic((417,514.1),(453,514.1),(481,519.2),(509,533.8),42))
    a_b = join(cubic((321,541.08),(347.5,523.9),(380,518.05),(417,518.05),42),
               cubic((417,518.05),(453,518.05),(482,520.8),(509,533.88),42))
    ribbon(col,'GEO–01 A / bowed crossbar',a_a,a_b,mats,arc=True,zbase=0.064)

    # The second A repeats the apex and the flight arc in a smaller radius.
    a_outer = join(cubic((1028.5,549.1),(1072.9,497.5),(1073.6,492.45),(1081.55,492.45),44),
                   cubic((1081.55,492.45),(1089.3,492.45),(1092.3,499.4),(1134.0,549.1),44))
    a_inner = join(cubic((1039.0,549.1),(1067.3,518.8),(1073.0,505.65),(1081.55,505.65),44),
                   cubic((1081.55,505.65),(1089.0,505.65),(1095.5,517.35),(1122.4,549.1),44))
    ribbon(col,'GEO–07 A / secondary apex',a_outer,a_inner,mats,arch=True)
    a_a = join(cubic((1017,533.5),(1035,523.2),(1054,518.45),(1080,518.45),28),
               cubic((1080,518.45),(1100,518.45),(1122,521.65),(1138,528.1),28))
    a_b = join(cubic((1017,533.6),(1035,524.85),(1055,521.0),(1080,521.0),28),
               cubic((1080,521.0),(1100,521.0),(1122,522.2),(1138,528.2),28))
    ribbon(col,'GEO–07 A / bowed crossbar',a_a,a_b,mats,arc=True,zbase=0.064)


def r_outline(x):
    # Upper stroke is open at the left. A single closed outline retains a
    # flowing bowl and integrates the diagonally cut leg into the lower joint.
    points = join([(600.8,492.8),(638.3,492.8)],
                  cubic((638.3,492.8),(664.45,492.8),(664.55,524.2),(641.1,525.3),35),
                  [(641.1,525.3),(660.7,549.1),(651.8,549.1),(630.3,525.8),
                   (608.3,525.8),(608.3,549.1),(601.1,549.1),
                   (601.1,519.1),(637.2,519.1)],
                  cubic((637.2,519.1),(656.0,519.1),(656.3,499.2),(638.3,499.1),29),
                  [(638.3,499.1),(605.1,499.1)])
    return [(u+x,v) for u,v in points]


def c_outline(x):
    points = join([(768.6,492.8),(743.7,492.8)],
                  cubic((743.7,492.8),(723.5,492.8),(711.0,506.2),(711.0,521.1),20),
                  cubic((711.0,521.1),(711.0,539.5),(724.0,549.1),(743.7,549.1),20),
                  [(743.7,549.1),(768.6,549.1),(768.6,542.4),(744.4,542.4)],
                  cubic((744.4,542.4),(726.9,542.4),(718.6,534.0),(718.6,521.1),20),
                  cubic((718.6,521.1),(718.6,509.0),(727.4,499.4),(744.4,499.4),20),
                  [(744.4,499.4),(768.6,499.4)])
    return [(u+x,v) for u,v in points]


# Caption centerlines in a unit square. Cubic bowls are drawn to match
# the weight and engineering character of the larger lettering.
def caption_forms():
    c = cubic
    return {
        'B': [[(0,1),(0,0),(.53,0)] + c((.53,0),(1.04,0),(1.02,.49),(.53,.49),12)[1:] +
              [(.0,.49)], [(.40,.49),(.56,.49)] +
              c((.56,.49),(1.16,.49),(1.07,1),(.58,1),12)[1:] + [(0,1)]],
        'E': [[(1,0),(0,0),(0,1),(1,1)],[(0,.48),(.87,.48)]],
        'Y': [[(0,0),(.50,.53),(1,0)],[(.50,.53),(.50,1)]],
        'O': [[(.5+.5*math.cos(t*math.tau/32), .5+.5*math.sin(t*math.tau/32)) for t in range(33)]],
        'N': [[(0,1),(0,0),(1,1),(1,0)]],
        'D': [join([(0,1),(0,0),(.35,0)],
                   c((.35,0),(.82,0),(1,.22),(1,.5),10),
                   c((1,.5),(1,.81),(.78,1),(.35,1),10),[(0,1)])],
        'V': [[(0,0),(.5,1),(1,0)]],
        'R': [join([(0,1),(0,0),(.53,0)],
                   c((.53,0),(1.06,0),(1.09,.52),(.55,.52),14),[(0,.52)]),
              [(.53,.52),(1,1)]],
        'H': [[(0,0),(0,1)],[(.98,0),(.98,1)],[(0,.48),(.98,.48)]],
        'I': [[(.5,0),(.5,1)]],
        'Z': [[(0,0),(1,0),(0,1),(1,1)]],
    }


def _thin_stroke(col,name,points,material,radius=0.0063,z=0.0009):
    cu = bpy.data.curves.new(name,'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = 3
    cu.use_fill_caps = True
    cyclic = math.dist(points[0],points[-1]) < 0.00001
    if cyclic:
        points = points[:-1]
    s = cu.splines.new('POLY')
    s.points.add(len(points)-1)
    for a,p in zip(s.points,points):
        a.co = (*xyz(p,z),1)
    s.use_cyclic_u = cyclic
    ob = bpy.data.objects.new(name,cu)
    col.objects.link(ob)
    cu.materials.append(material)
    return ob


def caption(col, satin, rule):
    forms = caption_forms()
    spans = [(556.8,566.3),(586.9,594.8),(614.5,624.1),(643.6,655.1),
             (676.0,684.7),(707.0,716.9),(760.4,768.6),(787.6,797.6),
             (817.9,826.4),(847.5,856.0),(875.8,885.7),(930.8,939.6),
             (959.8,972.5),(993.0,1001.2),(1022.6,1023.0),(1044.0,1052.4),
             (1071.9,1083.5),(1104.5,1113.6)]
    for i, (letter,(x0,x1)) in enumerate(zip('BEYONDEVERYHORIZON',spans),1):
        for j,path in enumerate(forms[letter],1):
            points = [(x0+u*(x1-x0),588.6+v*12.35) for u,v in path]
            _thin_stroke(col,f'GEO–Caption {i:02d} {letter} {j}',points,satin)
    for name,a,b in [('left',334.1,523.4),('right',1148.3,1339.1)]:
        p = [(a,593.85),(a+1,593.85),(b-1,593.85),(b,593.85)]
        o = _thin_stroke(col,f'GEO–Caption rule {name}',p,rule,radius=0.0051)
        o.data.splines[0].points[0].radius = .4
        o.data.splines[0].points[-1].radius = .22


def reflector(col):
    """A localized radiation card, absent from the camera and refracted rays."""
    name = 'LGT–Wordmark / optical strip reflector'
    mat = bpy.data.materials.new('MAT–Wordmark / graduated strip box')
    mat.use_nodes = True
    mat.cycles.emission_sampling = 'NONE'
    nd,lk = mat.node_tree.nodes,mat.node_tree.links
    nd.clear()
    uv = nd.new('ShaderNodeTexCoord')
    uv.location = (-850,100)
    sep = nd.new('ShaderNodeSeparateXYZ')
    sep.location = (-650,100)
    lk.new(uv.outputs['UV'],sep.inputs[0])
    ramp = nd.new('ShaderNodeValToRGB')
    ramp.label = 'Blue-black fields, violet silk, daylight strip'
    ramp.location = (-360,110)
    stops = [
        (0.000,(0.015,0.015,0.03)), (0.082,(0.050,0.047,0.075)),
        (0.168,(1.24,1.21,1.40)), (0.288,(1.5,1.48,1.68)),
        (0.361,(0.068,0.043,0.12)), (0.398,(0.54,0.38,0.74)),
        (0.441,(0.021,0.028,0.068)), (0.456,(0.70,0.52,0.98)),
        (0.488,(0.32,0.28,0.57)), (0.531,(0.085,0.075,0.22)),
        (0.576,(0.040,0.045,0.14)), (0.605,(0.40,0.44,0.74)),
        (0.644,(0.08,0.069,0.21)), (0.668,(0.55,0.56,0.82)),
        (0.701,(0.89,0.91,0.98)), (0.716,(0.15,0.18,0.32)),
        (0.754,(0.34,0.36,0.68)), (0.786,(2.0,2.2,3.5)),
        (0.813,(5.5,5.6,6.2)), (0.843,(0.79,0.87,1.46)),
        (0.875,(0.42,0.46,1.14)), (0.930,(4.86,5.0,5.8)),
        (1.000,(0.055,0.061,0.16)),
    ]
    for i,(at,rgb) in enumerate(stops):
        el = ramp.color_ramp.elements[i] if i < 2 else ramp.color_ramp.elements.new(at)
        el.position = at
        el.color = (*rgb,1)
    ramp.color_ramp.interpolation = 'EASE'
    wave = nd.new('ShaderNodeTexWave')
    wave.location = (-650,-190)
    wave.wave_type = 'BANDS'
    wave.bands_direction = 'X'
    wave.inputs['Scale'].default_value = 10.6
    wave.inputs['Distortion'].default_value = 3.6
    wave.inputs['Detail Scale'].default_value = 1.1
    lk.new(uv.outputs['UV'],wave.inputs['Vector'])
    strength = nd.new('ShaderNodeMapRange')
    strength.location=(-340,-200)
    strength.inputs['To Min'].default_value = .34
    strength.inputs['To Max'].default_value = 1.60
    lk.new(wave.outputs['Fac'],strength.inputs['Value'])
    emit = nd.new('ShaderNodeEmission')
    emit.location = (-35,100)
    lk.new(sep.outputs['Y'],ramp.inputs['Fac'])
    lk.new(ramp.outputs['Color'],emit.inputs['Color'])
    lk.new(strength.outputs[0],emit.inputs['Strength'])
    output = nd.new('ShaderNodeOutputMaterial')
    output.location = (180,100)
    lk.new(emit.outputs[0],output.inputs['Surface'])

    ls = [(280,643),(1390,643),(1390,454),(280,454)]
    obj = mesh_object(col,name,[xyz(p,0.209) for p in ls],[(0,1,2,3)],[mat])
    uvs = obj.data.uv_layers.new(name='Strip gradient')
    for i,coord in enumerate([(0,0),(1,0),(1,1),(0,1)]):
        uvs.data[i].uv = coord
    obj.visible_camera = False
    obj.visible_diffuse = False
    obj.visible_transmission = False
    obj.visible_volume_scatter = False
    obj.visible_shadow = False
    obj.display_type = 'WIRE'
    return obj


def build(collection):
    """Build into a caller-owned collection and return the new objects."""
    old = set(collection.objects)
    steel = alloy('MAT–Wordmark / polished palladium',(.78,.80,.86),.058)
    shoulder = alloy('MAT–Wordmark / indigo cut edge',(.52,.47,.70),.089)
    satin = alloy('MAT–Caption / pale satin platinum',(.82,.81,.86),.21)
    rule = alloy('MAT–Caption / smoked platinum',(.20,.20,.26),.26)
    spectrum = alloy('MAT–Wordmark / A spectral front',(.60,.55,.82),.071)
    mats = (steel,shoulder,spectrum)
    a_forms(collection,mats)
    outline(collection,'GEO–02 I',[(534.1,492.9),(541.2,492.9),(541.2,549.1),(534.1,549.1)],mats)
    outline(collection,'GEO–03 R',r_outline(0.0),mats)
    outline(collection,'GEO–04 C',c_outline(0.0),mats)
    outline(collection,'GEO–05 R',r_outline(218.6),mats)
    outline(collection,'GEO–06 E',[(936.0,492.9),(987.8,492.9),(987.8,499.4),
            (943.2,499.4),(943.2,517.7),(983.8,517.7),(983.8,524.0),
            (943.2,524.0),(943.2,542.5),(987.8,542.5),(987.8,549.1),(936.0,549.1)],mats)
    outline(collection,'GEO–08 C',c_outline(459.3),mats)
    outline(collection,'GEO–09 H',[(1280.6,492.9),(1287.4,492.9),(1287.4,517.6),
            (1330.4,517.6),(1330.4,492.9),(1338.2,492.9),(1338.2,549.1),
            (1330.4,549.1),(1330.4,524.0),(1287.4,524.0),(1287.4,549.1),(1280.6,549.1)],mats)
    caption(collection,satin,rule)
    reflector(collection)
    return tuple(o for o in collection.objects if o not in old)

