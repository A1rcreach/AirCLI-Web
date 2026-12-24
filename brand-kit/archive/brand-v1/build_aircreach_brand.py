"""Build and render the AirCreach three-dimensional brand mark in Blender."""

from __future__ import annotations

import math
import shutil
from pathlib import Path

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parent
BLEND_FILE = ROOT / "aircreach-brand.blend"
GLB_FILE = ROOT / "aircreach-brand.glb"
PNG_TRANSPARENT = ROOT / "aircreach-brand-transparent.png"
PNG_MARK = ROOT / "aircreach-mark-transparent.png"
PNG_PREVIEW = ROOT / "aircreach-brand-preview.png"
WEB_ASSETS = ROOT.parents[2] / "src" / "assets" / "brand"

MAIN_SEGMENTS = [
    ((-3.55, -0.70, 0.02), (-2.75, -1.65, 0.00), (-1.92, -1.18, 0.12), (-1.42, -0.42, 0.24)),
    ((-1.42, -0.42, 0.24), (-0.91, 0.58, 0.34), (-0.51, 2.25, 0.14), (0.04, 2.34, 0.18)),
    ((0.04, 2.34, 0.18), (0.72, 2.35, 0.10), (1.17, 0.63, 0.00), (1.67, -0.39, -0.10)),
    ((1.67, -0.39, -0.10), (2.21, -1.32, -0.04), (2.96, -1.43, 0.11), (3.62, -1.12, 0.18)),
]


def hex_color(value: str, alpha: float = 1.0):
    value = value.removeprefix("#")
    return (int(value[0:2], 16) / 255, int(value[2:4], 16) / 255, int(value[4:6], 16) / 255, alpha)


def srgb_to_linear(channel: float) -> float:
    if channel <= 0.04045:
        return channel / 12.92
    return ((channel + 0.055) / 1.055) ** 2.4


def linear_color(value: str):
    r, g, b, a = hex_color(value)
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b), a)


def mix_color(a, b, factor: float):
    return tuple(a[index] * (1.0 - factor) + b[index] * factor for index in range(4))


def color_at(position: float, stops):
    position = max(0.0, min(1.0, position))
    for index in range(1, len(stops)):
        right_position, right_color = stops[index]
        left_position, left_color = stops[index - 1]
        if position <= right_position:
            factor = (position - left_position) / max(0.00001, right_position - left_position)
            return mix_color(linear_color(left_color), linear_color(right_color), factor)
    return linear_color(stops[-1][1])


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for collection in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
        for datablock in list(collection):
            if datablock.users == 0:
                collection.remove(datablock)


def create_surface_material(name: str, metallic: float, roughness: float, transmission: float, emission: float):
    material = bpy.data.materials.new(name)
    material.diffuse_color = hex_color("729DFF")
    material.use_nodes = True
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    nodes.clear()

    color = nodes.new("ShaderNodeVertexColor")
    color.layer_name = "Aurora"
    color.location = (-340, 80)
    shader = nodes.new("ShaderNodeBsdfPrincipled")
    shader.location = (-50, 80)
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["IOR"].default_value = 1.42
    if "Transmission Weight" in shader.inputs:
        shader.inputs["Transmission Weight"].default_value = transmission
    if "Coat Weight" in shader.inputs:
        shader.inputs["Coat Weight"].default_value = 0.42
    if "Coat Roughness" in shader.inputs:
        shader.inputs["Coat Roughness"].default_value = 0.13
    if "Emission Color" in shader.inputs:
        links.new(color.outputs["Color"], shader.inputs["Emission Color"])
    else:
        links.new(color.outputs["Color"], shader.inputs["Emission"])
    shader.inputs["Emission Strength"].default_value = emission
    links.new(color.outputs["Color"], shader.inputs["Base Color"])
    output = nodes.new("ShaderNodeOutputMaterial")
    output.location = (240, 80)
    links.new(shader.outputs["BSDF"], output.inputs["Surface"])
    return material


def create_simple_material(name: str, color_hex: str, metallic: float = 0.2, roughness: float = 0.25, emission: float = 0.0):
    material = bpy.data.materials.new(name)
    rgba = hex_color(color_hex)
    material.diffuse_color = rgba
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = rgba
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = roughness
    if "Emission Color" in shader.inputs:
        shader.inputs["Emission Color"].default_value = rgba
    elif "Emission" in shader.inputs:
        shader.inputs["Emission"].default_value = rgba
    shader.inputs["Emission Strength"].default_value = emission
    return material


def add_vertex_colors(mesh, values):
    colors = mesh.color_attributes.new(name="Aurora", type="FLOAT_COLOR", domain="POINT")
    for datum, color in zip(colors.data, values):
        datum.color = color


def sample_segments(segments, samples_per_segment: int = 72):
    samples = []
    for segment_index, segment in enumerate(segments):
        p0, p1, p2, p3 = [Vector(point) for point in segment]
        first_step = 0 if segment_index == 0 else 1
        for step in range(first_step, samples_per_segment + 1):
            t = step / samples_per_segment
            u = 1.0 - t
            point = u**3 * p0 + 3 * u**2 * t * p1 + 3 * u * t**2 * p2 + t**3 * p3
            tangent = 3 * u**2 * (p1 - p0) + 6 * u * t * (p2 - p1) + 3 * t**2 * (p3 - p2)
            samples.append((point, tangent.normalized()))
    return samples


def create_curve(name: str, points, bevel_depth: float, material, cyclic: bool = False):
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = 2
    curve.bevel_depth = bevel_depth
    curve.bevel_resolution = 5
    spline = curve.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for item, point in zip(spline.points, points):
        item.co = (point[0], point[1], point[2], 1.0)
    spline.use_cyclic_u = cyclic
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    curve.materials.append(material)
    return obj


def create_twisted_a_ribbon(name: str, segments, width: float, twist: float, material, edge_material):
    sampled = sample_segments(segments)
    vertices = []
    faces = []
    colors = []
    left_edge = []
    right_edge = []
    count = len(sampled)
    color_stops = [
        (0.0, "4737C7"),
        (0.18, "426CFA"),
        (0.38, "8FC4FF"),
        (0.50, "EDF4FF"),
        (0.68, "54C9F1"),
        (0.83, "4D72E8"),
        (1.0, "A16EF2"),
    ]

    for index, (point, tangent) in enumerate(sampled):
        along = index / max(1, count - 1)
        planar_normal = Vector((-tangent.y, tangent.x, 0.0)).normalized()
        twist_angle = twist * along + 0.18 * math.sin(math.pi * along)
        width_axis = planar_normal * math.cos(twist_angle) + Vector((0.0, 0.0, 1.0)) * math.sin(twist_angle)
        taper = 0.055 + 0.945 * math.sin(math.pi * along) ** 0.38
        local_width = width * taper
        edge_points = []
        for side in (-1, 1):
            edge_point = point + width_axis * (side * local_width * 0.5)
            vertices.append(tuple(edge_point))
            colors.append(color_at(along + side * 0.035, color_stops))
            edge_points.append(tuple(edge_point + Vector((0.0, 0.0, 0.014))))
        left_edge.append(edge_points[0])
        right_edge.append(edge_points[1])
        if index:
            previous = 2 * (index - 1)
            current = 2 * index
            faces.append((previous, current, current + 1, previous + 1))

    mesh = bpy.data.meshes.new(f"{name} | twisted surface")
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(material)
    mesh.update()
    add_vertex_colors(mesh, colors)
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    solidify = obj.modifiers.new("Optical glass thickness", "SOLIDIFY")
    solidify.thickness = 0.055
    solidify.offset = 0.0
    bevel = obj.modifiers.new("Polished ribbon edge", "BEVEL")
    bevel.width = 0.026
    bevel.segments = 4
    bevel.limit_method = "ANGLE"

    create_curve("A ribbon | cool edge", left_edge, 0.008, edge_material)
    create_curve("A ribbon | violet edge", right_edge, 0.008, edge_material)
    return obj


def mobius_point(t: float, side: float, rx: float, ry: float, rotation: float, width: float, center_z: float):
    angle = math.radians(rotation)
    raw = Vector((rx * math.cos(t), ry * math.sin(t), 0.0))
    tangent = Vector((-rx * math.sin(t), ry * math.cos(t), 0.0))
    rotate = lambda value: Vector((value.x * math.cos(angle) - value.y * math.sin(angle), value.x * math.sin(angle) + value.y * math.cos(angle), value.z))
    center = rotate(raw) + Vector((0.0, -0.02, center_z + 0.18 * math.sin(t + 0.24)))
    tangent = rotate(tangent).normalized()
    normal = Vector((-tangent.y, tangent.x, 0.0)).normalized()
    twist_angle = t * 0.5 + 0.10 * math.sin(t * 2.0)
    width_axis = normal * math.cos(twist_angle) + Vector((0.0, 0.0, 1.0)) * math.sin(twist_angle)
    return center + width_axis * (side * width * 0.5)


def create_mobius_trajectory(material, edge_material):
    steps = 192
    across = 10
    rx = 4.12
    ry = 1.16
    width = 0.18
    rotation = -17.0
    vertices = []
    colors = []
    faces = []
    color_stops = [
        (0.0, "4437A4"),
        (0.18, "2F70E5"),
        (0.36, "62BDF2"),
        (0.50, "E5EEFF"),
        (0.68, "4F8EF0"),
        (0.86, "9567F4"),
        (1.0, "4437A4"),
    ]

    for step in range(steps):
        t = 2.0 * math.pi * step / steps
        along = step / steps
        for across_index in range(across + 1):
            side = -1.0 + 2.0 * across_index / across
            vertices.append(tuple(mobius_point(t, side, rx, ry, rotation, width, 0.02)))
            colors.append(color_at(along + side * 0.08, color_stops))

    def index(step, strip_index):
        return step * (across + 1) + strip_index

    for step in range(steps):
        next_step = (step + 1) % steps
        for strip_index in range(across):
            if next_step:
                faces.append((index(step, strip_index), index(next_step, strip_index), index(next_step, strip_index + 1), index(step, strip_index + 1)))
            else:
                faces.append((index(step, strip_index), index(0, across - strip_index), index(0, across - strip_index - 1), index(step, strip_index + 1)))

    mesh = bpy.data.meshes.new("Mobius trajectory | half-twist surface")
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(material)
    mesh.update()
    add_vertex_colors(mesh, colors)
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    obj = bpy.data.objects.new("Mobius trajectory | continuous half-twist", mesh)
    bpy.context.collection.objects.link(obj)
    solidify = obj.modifiers.new("Membrane thickness", "SOLIDIFY")
    solidify.thickness = 0.024
    solidify.offset = 0.0
    bevel = obj.modifiers.new("Soft membrane edge", "BEVEL")
    bevel.width = 0.006
    bevel.segments = 3

    # Both sides trace one continuous boundary because the strip reverses at the seam.
    boundary = []
    for step in range(steps + 1):
        boundary.append(tuple(mobius_point(2.0 * math.pi * step / steps, 1.0, rx, ry, rotation, width, 0.02)))
    for step in range(1, steps + 1):
        boundary.append(tuple(mobius_point(2.0 * math.pi * step / steps, -1.0, rx, ry, rotation, width, 0.02)))
    create_curve("Mobius | single luminous boundary", boundary, 0.005, edge_material, cyclic=True)
    return obj


def create_star_node(location, material):
    vertices = []
    faces = []
    for index in range(8):
        angle = math.pi / 2 + index * math.pi / 4
        radius = 0.145 if index % 2 == 0 else 0.028
        vertices.append((location[0] + math.cos(angle) * radius * 0.70, location[1] + math.sin(angle) * radius, location[2]))
    faces.append(tuple(range(len(vertices))))
    mesh = bpy.data.meshes.new("Spirit node | four-point geometry")
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(material)
    mesh.update()
    obj = bpy.data.objects.new("Spirit node | quiet star", mesh)
    bpy.context.collection.objects.link(obj)
    thickness = obj.modifiers.new("Star foil", "SOLIDIFY")
    thickness.thickness = 0.012
    bevel = obj.modifiers.new("Star edge", "BEVEL")
    bevel.width = 0.008
    bevel.segments = 3
    return obj


def create_text(name: str, body: str, location, size: float, character_spacing: float, material, font):
    curve = bpy.data.curves.new(name, "FONT")
    curve.body = body
    curve.font = font
    curve.size = size
    curve.space_character = character_spacing
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    curve.extrude = 0.004 if size > 0.3 else 0.001
    curve.bevel_depth = 0.0015 if size > 0.3 else 0.0005
    curve.bevel_resolution = 2
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    obj.data.materials.append(material)
    return obj


def load_brand_font():
    paths = [Path("C:/Windows/Fonts/segoeuil.ttf"), Path("C:/Windows/Fonts/bahnschrift.ttf")]
    for path in paths:
        if path.exists():
            return bpy.data.fonts.load(str(path))
    return bpy.data.fonts.get("Bfont")


def add_area_light(name: str, location, color, power: float, size: float):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = power
    data.color = color
    data.shape = "DISK"
    data.size = size
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = (Vector((0.0, 0.0, 0.0)) - obj.location).to_track_quat("-Z", "Y").to_euler()
    return obj


def configure_scene():
    scene = bpy.context.scene
    bpy.context.preferences.filepaths.save_version = 0
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 2400
    scene.render.resolution_y = 1400
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"
    scene.render.image_settings.compression = 18
    scene.render.film_transparent = True
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.world.use_nodes = True
    world = scene.world.node_tree.nodes.get("Background")
    world.inputs["Color"].default_value = hex_color("070A17")
    world.inputs["Strength"].default_value = 0.22

    camera_data = bpy.data.cameras.new("Brand camera | orthographic")
    camera_data.type = "ORTHO"
    camera_data.ortho_scale = 11.8
    camera = bpy.data.objects.new("Brand camera | orthographic", camera_data)
    bpy.context.collection.objects.link(camera)
    camera.location = (0.0, -0.18, 18.0)
    camera.rotation_euler = (0.0, 0.0, 0.0)
    scene.camera = camera

    add_area_light("Key | arctic silk", (-1.7, 3.8, 5.0), (0.45, 0.62, 1.0), 420, 4.8)
    add_area_light("Fill | electric blue", (-4.5, 0.0, 3.2), (0.14, 0.31, 1.0), 360, 3.4)
    add_area_light("Rim | violet horizon", (4.1, 1.8, 3.8), (0.50, 0.24, 1.0), 390, 3.2)
    add_area_light("Edge | ice white", (0.0, -3.0, 4.0), (0.46, 0.62, 1.0), 250, 3.8)
    return scene


def build_brand_scene():
    clear_scene()
    WEB_ASSETS.mkdir(parents=True, exist_ok=True)
    scene = configure_scene()

    glass = create_surface_material("Aurora glass | dichroic ribbon", 0.28, 0.16, 0.18, 0.16)
    mobius_glass = create_surface_material("Mobius | spectral membrane", 0.42, 0.19, 0.12, 0.12)
    edge = create_simple_material("Trajectory edge | frost blue", "8DD4FF", metallic=0.45, roughness=0.17, emission=0.22)
    violet_edge = create_simple_material("Trajectory edge | nebula", "9874FF", metallic=0.4, roughness=0.2, emission=0.16)
    silver = create_simple_material("Wordmark | satin titanium", "D9E3FF", metallic=0.42, roughness=0.24, emission=0.08)
    star = create_simple_material("Spirit node | restrained frost", "DDEBFF", metallic=0.15, roughness=0.16, emission=0.52)

    create_curve("Outer path | horizon trace", [
        (4.48 * math.cos(2 * math.pi * i / 256), 1.38 * math.sin(2 * math.pi * i / 256) - 0.02, -0.30)
        for i in range(256)
    ], 0.008, violet_edge, cyclic=True)
    create_mobius_trajectory(mobius_glass, edge)
    create_twisted_a_ribbon("A | continuous ascending ribbon", MAIN_SEGMENTS, 0.40, math.pi * 1.25, glass, edge)

    crossbar_segment = [
        ((-1.42, -0.42, 0.48), (-0.88, -0.12, 0.52), (0.89, -0.12, 0.52), (1.67, -0.39, 0.47)),
    ]
    crossbar = [tuple(point) for point, _ in sample_segments(crossbar_segment, 48)]
    create_curve("A | inner crossing path", crossbar, 0.022, edge)
    create_star_node((0.04, -0.10, 0.72), star)

    font = load_brand_font()
    create_text("AIRCREACH | wordmark", "AIRCREACH", (0.0, -2.22, 0.04), 0.66, 1.78, silver, font)
    create_text("Beyond every horizon | signature", "BEYOND EVERY HORIZON", (0.0, -2.96, 0.04), 0.145, 1.85, silver, font)
    create_curve("Signature rule | left", [(-3.0, -2.96, 0.06), (-1.95, -2.96, 0.06)], 0.006, edge)
    create_curve("Signature rule | right", [(1.95, -2.96, 0.06), (3.0, -2.96, 0.06)], 0.006, edge)

    # Pack the selected font into the native project.
    bpy.ops.file.pack_all()
    return scene


def export_web_model():
    bpy.ops.export_scene.gltf(
        filepath=str(GLB_FILE),
        export_format="GLB",
        export_cameras=False,
        export_lights=False,
        export_apply=True,
        export_materials="EXPORT",
        export_texcoords=True,
        export_normals=True,
    )


def render_deliverables(scene):
    scene.render.filepath = str(PNG_TRANSPARENT)
    scene.render.film_transparent = True
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_FILE))
    bpy.ops.render.render(write_still=True)
    shutil.copy2(PNG_TRANSPARENT, WEB_ASSETS / "aircreach-brand-transparent.png")
    shutil.copy2(GLB_FILE, WEB_ASSETS / "aircreach-brand.glb")

    # Render a symbol-only crop for compact browser placements.
    text_objects = [obj for obj in scene.objects if obj.type == "FONT" or obj.name.startswith("Signature rule")]
    for obj in text_objects:
        obj.hide_render = True
    camera = scene.camera
    scene.render.resolution_x = 1800
    scene.render.resolution_y = 1100
    camera.data.ortho_scale = 9.6
    camera.location.y = 0.28
    scene.render.filepath = str(PNG_MARK)
    bpy.ops.render.render(write_still=True)
    shutil.copy2(PNG_MARK, WEB_ASSETS / "aircreach-mark-transparent.png")
    for obj in text_objects:
        obj.hide_render = False

    scene.render.filepath = str(PNG_PREVIEW)
    scene.render.resolution_x = 2400
    scene.render.resolution_y = 1400
    camera.data.ortho_scale = 11.8
    camera.location.y = -0.18
    scene.render.film_transparent = False
    bpy.ops.render.render(write_still=True)

    scene.render.filepath = str(PNG_TRANSPARENT)
    scene.render.film_transparent = True
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_FILE))


if __name__ == "__main__":
    scene = build_brand_scene()
    export_web_model()
    render_deliverables(scene)
    print(f"Created {BLEND_FILE}")
    print(f"Created {GLB_FILE}")
    print(f"Created {PNG_TRANSPARENT}")
    print(f"Created {PNG_MARK}")
    print(f"Created {PNG_PREVIEW}")
