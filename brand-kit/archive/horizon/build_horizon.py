"""Construct the AirCreach Horizon mark in Blender 5.3."""

import math
import os
from pathlib import Path

import bpy
from mathutils import Matrix, Vector


HERE = Path(__file__).resolve().parent
TAU = math.tau


def rgba(value):
    channels = [int(value[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return (*[c / 12.92 if c < .04045 else ((c + .055) / 1.055) ** 2.4 for c in channels], 1)


def gaussian(x, center, width):
    return math.exp(-((x - center) / width) ** 2)


def mix(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def bezier(segments, t):
    d = min(max(t, 0), 1) * len(segments)
    i = min(int(d), len(segments) - 1)
    t = d - i
    s = 1 - t
    a, b, c, e = map(Vector, segments[i])
    return a * s**3 + b * (3 * s*s*t) + c * (3*s*t*t) + e * t**3


# Separate outer and inner surfaces in projection preserve the hollow arch
# and the asymmetrical, pointed feet seen in the visual reference.
OUTER = [
    [(51, 339), (158, 335), (225, 236), (296, 131)],
    [(296, 131), (350, 50), (387, 8), (414, 11)],
    [(414, 11), (463, 14), (524, 146), (591, 235)],
    [(591, 235), (673, 352), (738, 378), (791, 378)],
]
INNER = [
    [(52, 339), (137, 383), (206, 372), (275, 290)],
    [(275, 290), (344, 211), (363, 99), (414, 103)],
    [(414, 103), (474, 104), (503, 226), (555, 308)],
    [(555, 308), (604, 382), (718, 379), (790, 378)],
]


def photo(point, z):
    return Vector(((point.x - 414) / 100, (216 - point.y) / 100, z))


def arch_frame(t):
    a = photo(bezier(OUTER, t), .30 + .19*math.sin(TAU*(t-.13)))
    b = photo(bezier(INNER, t), .29 + .47*math.sin(TAU*(t+.25)))
    return a.lerp(b, .5), (b-a) * .5


# One loop with an inverted cross section at its join. The join sits in
# the near edge-on part of the track, immediately before the right turn.
FLIGHT = [
    [(653, 107, -.43), (745, 87, -.37), (826, 89, -.10), (795, 133, .03)],
    [(795, 133, .03), (752, 200, .20), (656, 254, .46), (582, 283, .42)],
    [(582, 283, .42), (494, 318, .37), (465, 233, .08), (406, 203, -.38)],
    [(406, 203, -.38), (285, 143, -.84), (88, 172, -.57), (39, 252, -.14)],
    [(39, 252, -.14), (-10, 333, .31), (62, 340, .63), (170, 286, .79)],
    [(170, 286, .79), (307, 216, .99), (500, 129, .91), (653, 107, -.43)],
]


def flight_frame(t):
    p = bezier(FLIGHT, t)
    lo, hi = bezier(FLIGHT, (t - .0003) % 1), bezier(FLIGHT, (t + .0003) % 1)
    tangent = (photo(hi, hi.z) - photo(lo, lo.z)).normalized()
    side = Vector((-tangent.y, tangent.x, 0)).normalized()
    normal = tangent.cross(side).normalized()
    twist = math.pi*t + .74*math.sin(TAU*t) - .69
    width = (.044 + .219*gaussian(t, .122, .068) + .240*gaussian(t, .740, .103)
             + .097*gaussian(t, .328, .090))
    return photo(p, p.z), (side*math.cos(twist) + normal*math.sin(twist)) * width


def glass(name, emission):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (.14, .27, .64, 1)
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    shader = next(node for node in nodes if node.type == 'BSDF_PRINCIPLED')
    shader.inputs['Base Color'].default_value = rgba('c9d7ff')
    shader.inputs['Roughness'].default_value = .047
    shader.inputs['Transmission Weight'].default_value = .94
    shader.inputs['IOR'].default_value = 1.465
    shader.inputs['Transmission Dispersion Scale'].default_value = .055
    shader.inputs['Transmission Dispersion Abbe Number'].default_value = 29
    shader.inputs['Thin Film IOR'].default_value = 1.34
    shader.inputs['Coat Weight'].default_value = .09
    shader.inputs['Coat Roughness'].default_value = .042
    shader.inputs['Emission Strength'].default_value = emission
    spectral = nodes.new('ShaderNodeVertexColor')
    spectral.layer_name = 'Spectral light'
    spectral.location = (-270, 280)
    links.new(spectral.outputs['Color'], shader.inputs['Emission Color'])
    uv = nodes.new('ShaderNodeTexCoord')
    uv.location = (-810, -150)
    noise = nodes.new('ShaderNodeTexNoise')
    noise.location = (-600, -150)
    noise.inputs['Scale'].default_value = 5.2
    noise.inputs['Detail'].default_value = 1.2
    links.new(uv.outputs['UV'], noise.inputs['Vector'])
    thickness = nodes.new('ShaderNodeMapRange')
    thickness.location = (-360, -180)
    thickness.inputs['To Min'].default_value = 140
    thickness.inputs['To Max'].default_value = 450
    links.new(noise.outputs['Fac'], thickness.inputs['Value'])
    links.new(thickness.outputs['Result'], shader.inputs['Thin Film Thickness'])
    return mat


def luminous(name, color, strength, metallic=0, roughness=.16):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = rgba(color)
    shader = next(node for node in mat.node_tree.nodes if node.type == 'BSDF_PRINCIPLED')
    shader.inputs['Base Color'].default_value = mat.diffuse_color
    shader.inputs['Metallic'].default_value = metallic
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Emission Color'].default_value = mat.diffuse_color
    shader.inputs['Emission Strength'].default_value = strength
    return mat


INK = [rgba(s) for s in ('385bff', '39aaff', '8a64f4', 'eda0ff', 'e0edff')]
FLASHES = (
    ((.173, .26, .080, .24, 1.05, 1), (.340, -.39, .043, .21, .66, 1),
     (.494, -.65, .042, .18, .64, 4), (.544, .55, .052, .24, .76, 2),
     (.806, .34, .060, .27, .94, 1), (.886, .53, .054, .22, .96, 3)),
    ((.115, .39, .049, .29, 1.17, 4), (.285, .40, .054, .26, .75, 1),
     (.653, -.31, .074, .23, .62, 2), (.727, .32, .059, .29, 1.12, 1),
     (.777, .59, .028, .30, .94, 4), (.855, .05, .068, .27, .74, 3)),
)


def optics(t, v, side, kind):
    p = t if not kind else t % 1
    distortion = .23*math.sin(p*32 + .8) + .12*math.sin(p*73 + v*4)
    caustic = v + distortion + .11*math.sin(v*7 - p*102)
    color = [0.001, .002, .010]
    for center, width, along, across, strength, hue in FLASHES[kind]:
        lobe = gaussian(p, center, along)*gaussian(caustic, width, across)
        fringe = gaussian(p, center+.013, along*.74)*gaussian(caustic, width-.25, across*.31)
        for k in range(3):
            color[k] += strength*(lobe*INK[hue][k] + .21*fringe*INK[(hue+1) % 4][k])
    # Narrow, curved bands of color follow the thickness of the optical film.
    for j, hue in enumerate((0, 1, 2)):
        phase = (math.sin(p*(21+j*5) + j*2.12)*.58 + math.sin(p*83+j)*.18)
        line = gaussian(v, phase, .055+j*.028) * (.09 + .17*math.sin(p*(13+j*3)+j)**4)
        for k in range(3):
            color[k] += line*INK[hue][k]
    edge = abs(v)**38
    edge_color = mix(INK[0] if v < 0 else INK[2], INK[4], .47+.43*math.sin(p*39+v))
    for k in range(3):
        color[k] += edge*(.17+.30*math.sin(p*37+v)**4)*edge_color[k]
    fade = 1 if not kind else min(1.0, .12 + 13*min(p, 1-p))
    return tuple(c * fade * (1 if side >= 0 else .73) for c in color) + (1,)


def mesh_object(collection, name, vertices, faces, material, smooth=True):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    for face in mesh.polygons:
        face.use_smooth = smooth
    return obj


def ribbon(collection, name, frame, material, kind):
    # Sample a flattened oval cross-section. Doubling and reversing the
    # section at the flight seam closes the thickened Möbius surface cleanly.
    length, around = (360, 52)
    vertices, colors, web, uv, faces = [], [], [], [], []
    for i in range(length + (not kind)):
        t = i / length
        center, cross = frame(t)
        forward = (frame(min(1, t+.0002))[0] - frame(max(0, t-.0002))[0]).normalized()
        normal = forward.cross(cross).normalized()
        thickness = min(.026 if not kind else .013, cross.length*.29)
        for j in range(around):
            theta = TAU*j/around
            v, side = math.cos(theta), math.sin(theta)
            camber = (.019 if not kind else .009)*(1-v*v)
            position = center + cross*v + normal*(side*thickness + camber*(not kind))
            vertices.append(tuple(position))
            raw = optics(t, v, side, kind)
            colors.append(tuple(min(1, a) for a in raw))
            brightest = max(raw[:3])
            web.append(mix(rgba('182b61'), tuple(max(0, x)**.66 for x in raw[:3])+(1,), min(.9, .20+brightest)))
            uv.append((t, (v+1)*.5))
    def at(i, j):
        return i*around + j % around
    for i in range(length):
        for j in range(around):
            if kind and i == length-1:
                n, k = 0, j+around//2
            else:
                n, k = i+1, j
            faces.append((at(i,j), at(i,j+1), at(n,k+1), at(n,k)))
    if not kind:
        faces.extend([tuple(at(0,j) for j in range(around-1,-1,-1)),
                      tuple(at(length,j) for j in range(around))])
    obj = mesh_object(collection, name, vertices, faces, material)
    # Orient the enclosed glass volume outwards for Cycles transmission.
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    if bm.calc_volume(signed=True) < 0:
        bmesh.ops.reverse_faces(bm, faces=list(bm.faces))
    bm.to_mesh(obj.data)
    bm.free()
    for label, values in (('Spectral light', colors), ('Web color', web)):
        layer = obj.data.color_attributes.new(name=label, type='FLOAT_COLOR', domain='POINT')
        for item, value in zip(layer.data, values):
            item.color = value
    channel = obj.data.uv_layers.new(name='Optical film')
    for loop in obj.data.loops:
        channel.uv[loop.index].vector = uv[loop.vertex_index]
    return obj


def curve(collection, name, points, material, radius, profile=None, sides=3):
    data = bpy.data.curves.new(name, 'CURVE')
    data.dimensions = '3D'
    data.bevel_depth = radius
    data.bevel_resolution = sides
    data.use_fill_caps = True
    spline = data.splines.new('POLY')
    spline.points.add(len(points)-1)
    for i, p in enumerate(points):
        spline.points[i].co = (*p, 1)
        if profile:
            spline.points[i].radius = max(.008, profile(i/(len(points)-1)))
    obj = bpy.data.objects.new(name, data)
    collection.objects.link(obj)
    data.materials.append(material)
    return obj


def trajectory(collection):
    ice = luminous('MAT • Blue-white trajectory', '8baaff', .88, 1, .09)
    # The A cross stroke is a grazing orbit of its own, from starboard
    # back towards the left foot, with barely visible tapered ends.
    stroke = [[(60, 304, .48), (250, 248, .72), (491, 107, 1.16), (691, 176, .72)]]
    curve(collection, 'GEO • A crossing — grazing light', [photo(p, p.z) for p in
          (bezier(stroke, i/160) for i in range(161))], ice, .012, lambda t: math.sin(math.pi*t)**1.05)
    coordinates = []
    a = math.radians(15)
    for i in range(361):
        t = TAU*(i/360-.46)
        x, y = 6.30*math.cos(t), .94*math.sin(t)
        coordinates.append((x*math.cos(a)-y*math.sin(a), x*math.sin(a)+y*math.cos(a)+.22,
                            -.30-.55*math.sin(t)))
    faint = luminous('MAT • Distant ion trail', '4659c6', .20)
    def trail(t):
        return (.16+.72*gaussian(t,.27,.17)+.61*gaussian(t,.66,.057))*math.sin(math.pi*t)**.4
    curve(collection, 'GEO • Long-range flight path', coordinates, faint, .006, trail, 1)
    start, end = 224, 282
    curve(collection, 'GEO • Light caught on the flight path', coordinates[start:end], ice, .007,
          lambda t: math.sin(math.pi*t)**2, 1)


def optical_edges(collection):
    ice = luminous('MAT • Polished facets — ice', 'c3daff', 1.55, 1, .07)
    iris = luminous('MAT • Polished facets — iris', '9671ff', .80, 1, .09)
    for label, start, end, side, radius, material in (
        ('Crest', .405,.594,-1,.008,ice),
        ('Ascent', .273,.440,-1,.005,ice),
        ('Left toe', .069,.258,1,.007,ice),
        ('Descent', .755,.966,1,.009,ice),
        ('Right toe', .812,.986,-1,.005,iris),
    ):
        points = []
        for i in range(97):
            t = start+(end-start)*i/96
            center, cross = arch_frame(t)
            points.append(tuple(center+cross*side+Vector((0,0,.004))))
        curve(collection, 'GEO • Polished edge — '+label, points, material, radius,
              lambda t: math.sin(math.pi*t)**.62, 1)


def star(collection):
    center = photo(Vector((407, 180)), 1.21)
    material = luminous('MAT • Star — white violet', 'edcfff', 8.2)
    arms = [
        [(0,.175),(.009,.045),(.018,.014),(.191,0)],
        [(.191,0),(.018,-.014),(.009,-.044),(0,-.153)],
        [(0,-.153),(-.009,-.044),(-.018,-.014),(-.159,0)],
        [(-.159,0),(-.018,.014),(-.009,.045),(0,.175)],
    ]
    n = 96
    points = [tuple(center+Vector((*bezier(arms,i/n),0))) for i in range(n)]
    obj = mesh_object(collection, 'GEO • Guiding star', points, [tuple(range(n))], material)
    shell = obj.modifiers.new('Optical depth', 'SOLIDIFY')
    shell.thickness = .008


GLYPHS = {
    'A': [[(0,0),(.54,1),(1.08,0)]],
    'I': [[(.05,0),(.05,1)]],
    'R': [[(0,1),(.63,1),(.78,.97),(.89,.87),(.91,.74),(.88,.62),(.77,.54),(.62,.52),(0,.52),(0,0)],
          [(.55,.52),(.99,0)]],
    'C': [[(.93,1),(.46,1),(.28,.97),(.13,.86),(.045,.70),(0,.5),(.045,.30),(.13,.14),(.28,.03),(.46,0),(.93,0)]],
    'E': [[(.84,1),(0,1),(0,0),(.84,0)],[(0,.52),(.75,.52)]],
    'H': [[(0,0),(0,1)],[(.87,0),(.87,1)],[(0,.52),(.87,.52)]],
}


def smoothline(points, rounds):
    for _ in range(rounds):
        points = [points[0], *[q for p,n in zip(points,points[1:])
                 for q in (p.lerp(n,.22), p.lerp(n,.78))], points[-1]]
    return points


def title(scene, collection):
    chrome = luminous('MAT • Wordmark — polished platinum', 'bccfff', .15, 1, .15)
    rim = luminous('MAT • Wordmark — edge highlight', 'dde7ff', .50, 1, .10)
    widths = [1.08,.10,.99,.93,.99,.84,1.08,.93,.87]
    height, pad, stretch = .46, .565, 1.16
    width = sum(widths)*height*stretch+8*pad
    x, y = -width/2, -2.45
    for i, (letter, w) in enumerate(zip('AIRCREACH', widths)):
        if i == 0:
            # The leading A repeats the silhouette of the master emblem,
            # with compressed thickness and no secondary orbit.
            mini = glass('MAT • Wordmark A — spectral glass', .88)
            def miniature(t):
                center, axis = arch_frame(t)
                return (Vector((x+(center.x+3.64)*.077, y+(center.y+1.62)*.131, .21+center.z*.09)),
                        Vector((axis.x*.077, axis.y*.131, axis.z*.14)))
            ribbon(collection, 'WORDMARK • 01 A / optical ribbon', miniature, mini, 0)
            x += w*height*stretch+pad
            continue
        for k, segments in enumerate(GLYPHS[letter]):
            pts = [Vector((x+px*height*stretch, y+py*height, .20)) for px,py in segments]
            if letter in 'RC' and k == 0:
                pts = smoothline(pts, 3)
            curve(collection, f'WORDMARK • {i+1:02} {letter} / {k+1}', pts, chrome, .019, sides=4)
            curve(collection, f'WORDMARK • {i+1:02} {letter} / edge {k+1}',
                  [p+Vector((-.009,.004,.015)) for p in pts], rim, .006, sides=2)
        x += w*height+pad
    font = Path(os.environ.get('WINDIR', 'C:/Windows'))/'Fonts/segoeuil.ttf'
    caption = bpy.data.curves.new('BEYOND EVERY HORIZON', 'FONT')
    caption.body = 'B E Y O N D    E V E R Y    H O R I Z O N'
    if font.is_file():
        caption.font = bpy.data.fonts.load(str(font), check_existing=True)
    caption.size = .172
    caption.space_character = 1.65
    caption.align_x = 'CENTER'
    obj = bpy.data.objects.new('WORDMARK • Tagline', caption)
    collection.objects.link(obj)
    obj.location = (0,-2.95,.2)
    obj.scale.x = 1.13
    satin = luminous('MAT • Tagline — pale silver', 'b1bad4', .60)
    caption.materials.append(satin)
    for sign in (-1,1):
        points = [(sign*(2.64+i/80*1.83),-2.90,.2) for i in range(81)]
        curve(collection, f'WORDMARK • Rule {sign}', points, satin, .0034,
              lambda t: (1-t)**.75, 1)


def atmosphere(collection):
    mat = bpy.data.materials.new('MAT • Backdrop — midnight')
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    shader = next(node for node in nodes if node.type == 'BSDF_PRINCIPLED')
    shader.inputs['Base Color'].default_value = (0,0,0,1)
    shader.inputs['Specular IOR Level'].default_value = 0
    shader.inputs['Emission Color'].default_value = (.027,.062,.24,1)
    tex = nodes.new('ShaderNodeTexCoord')
    distance = nodes.new('ShaderNodeVectorMath')
    distance.operation = 'DISTANCE'
    distance.inputs[1].default_value = (.50,.40,0)
    links.new(tex.outputs['Generated'], distance.inputs[0])
    falloff = nodes.new('ShaderNodeMapRange')
    falloff.interpolation_type = 'SMOOTHERSTEP'
    falloff.inputs['From Min'].default_value = .015
    falloff.inputs['From Max'].default_value = .30
    falloff.inputs['To Min'].default_value = .043
    falloff.inputs['To Max'].default_value = .0004
    links.new(distance.outputs['Value'], falloff.inputs['Value'])
    links.new(falloff.outputs['Result'], shader.inputs['Emission Strength'])
    obj = mesh_object(collection, 'STAGE • Black backdrop', [(-10,-7,-3),(10,-7,-3),(10,7,-3),(-10,7,-3)],
                      [(0,1,2,3)], mat)
    obj.visible_glossy = False
    obj.visible_transmission = False


def area(collection, name, position, target, size, energy, tint, roll=0):
    light = bpy.data.lights.new(name, 'AREA')
    light.shape = 'RECTANGLE'
    light.size, light.size_y = size
    light.energy, light.color = energy, tint
    obj = bpy.data.objects.new(name, light)
    collection.objects.link(obj)
    obj.location = position
    obj.rotation_euler = (Vector(target)-Vector(position)).to_track_quat('-Z','Y').to_euler()
    obj.rotation_euler.rotate_axis('Z', math.radians(roll))


def camera(collection, name, position, target, scale):
    data = bpy.data.cameras.new(name)
    data.type = 'ORTHO'
    data.ortho_scale = scale
    obj = bpy.data.objects.new(name, data)
    collection.objects.link(obj)
    obj.location = position
    obj.rotation_euler = camera_rotation(position, target)
    return obj


def camera_rotation(position, target):
    back = (Vector(position) - Vector(target)).normalized()
    right = Vector((0,1,0)).cross(back).normalized()
    up = back.cross(right)
    return Matrix((right, up, back)).transposed().to_euler()


def compositor(scene):
    tree = bpy.data.node_groups.new('AirCreach • Optics', 'CompositorNodeTree')
    scene.compositing_node_group = tree
    tree.interface.new_socket(name='Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    render = tree.nodes.new('CompositorNodeRLayers')
    render.scene = scene
    render.location = (0,0)
    glare = tree.nodes.new('CompositorNodeGlare')
    glare.location = (270,0)
    glare.inputs['Type'].default_value = 'Fog Glow'
    glare.inputs['Threshold'].default_value = .68
    glare.inputs['Strength'].default_value = .60
    glare.inputs['Size'].default_value = .37
    tree.links.new(render.outputs['Image'], glare.inputs['Image'])
    output = tree.nodes.new('NodeGroupOutput')
    output.location = (530,0)
    tree.links.new(glare.outputs['Image'], output.inputs[0])


def create_scene():
    scene = bpy.data.scenes.new('AirCreach • Horizon')
    symbol = bpy.data.collections.new('01 • Symbol')
    lettering = bpy.data.collections.new('02 • Wordmark')
    stage = bpy.data.collections.new('03 • Optical studio')
    for collection in (symbol, lettering, stage):
        scene.collection.children.link(collection)
    ribbon(symbol, 'GEO • A — swept optical glass', arch_frame, glass('MAT • A — spectral glass', 1.03), 0)
    ribbon(symbol, 'GEO • Flight — Möbius ribbon', flight_frame, glass('MAT • Flight — spectral glass', .86), 1)
    optical_edges(symbol)
    trajectory(symbol)
    star(symbol)
    title(scene, lettering)
    atmosphere(stage)
    hero = camera(stage, 'CAM • Signature', (.05,-.52,16), (.05,-.52,0), 13.55)
    detail = camera(stage, 'CAM • Symbol', (.05,.25,16), (.05,.25,0), 13.35)
    angle = camera(stage, 'CAM • Three-quarter', (5.65,-3.35,12), (0,.19,0), 11.9)
    scene.camera = hero
    area(stage,'LGT • Long white strip',(-1.8,3.25,4.1),(-.5,.25,0),(5.7,.31),240,(.84,.90,1),-32)
    area(stage,'LGT • Pale blue strip',(2.3,-2.2,3.3),(1,.3,0),(4.3,.30),140,(.22,.47,1),52)
    area(stage,'LGT • Violet strip',(-3.3,-1.0,2.1),(-1,.25,0),(2.7,.32),110,(.59,.24,1),-29)
    area(stage,'LGT • Rear frost',(3.8,2.1,-2.3),(.6,.20,0),(3.5,.53),132,(.38,.55,1),22)
    area(stage,'LGT • Lettering strip',(0,-2.03,2.5),(0,-2.7,0),(10.2,.23),175,(.83,.89,1),0)
    world = bpy.data.worlds.new('WORLD • Near-black blue')
    world.use_nodes = True
    world.node_tree.nodes.get('Background').inputs['Color'].default_value = (.008,.018,.067,1)
    world.node_tree.nodes.get('Background').inputs['Strength'].default_value = .22
    scene.world = world
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 64
    scene.cycles.adaptive_threshold = .032
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 16
    scene.cycles.transmission_bounces = 12
    scene.cycles.sample_clamp_indirect = 3.0
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.compression = 60
    compositor(scene)
    scene['Design'] = 'AIRCREACH / HORIZON. Swept glass A, one half-twist flight ribbon, one guiding star.'
    return scene


if __name__ == '__main__':
    create_scene()
