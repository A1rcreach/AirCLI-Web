"""Editable airflow rig for the AirCreach optical ribbons.

The rest mesh defines the design viewed on frame 121. Center and tangent are
in mesh coordinates. All fields are POINT attributes, constant across each
cross-section. Phase locates an event within the loop in turns (0.5 = f121),
flow is a normalized arc length, and weight anchors sensitive features.
"""
from math import radians, tau

import bpy


_FIELDS = {
    "center": "FLOAT_VECTOR",
    "tangent": "FLOAT_VECTOR",
    "flow": "FLOAT",
    "phase": "FLOAT",
    "weight": "FLOAT",
}


class _Graph:
    def __init__(self, name):
        self.tree = bpy.data.node_groups.new(name, "GeometryNodeTree")

    def socket(self, name, kind, direction="INPUT", default=None, description=""):
        socket = self.tree.interface.new_socket(
            name=name, in_out=direction, socket_type=kind, description=description
        )
        if default is not None:
            socket.default_value = default
        return socket

    def node(self, kind, label, x, y):
        node = self.tree.nodes.new(kind)
        node.location = (x, y)
        node.label = label
        node.width = 176
        return node

    def set(self, socket, value):
        if isinstance(value, bpy.types.NodeSocket):
            self.tree.links.new(value, socket)
        else:
            socket.default_value = value

    def math(self, op, label, x, y, *inputs):
        node = self.node("ShaderNodeMath", label, x, y)
        node.operation = op
        for index, value in enumerate(inputs):
            self.set(node.inputs[index], value)
        return node.outputs[0]

    def vector(self, op, label, x, y, a, b):
        node = self.node("ShaderNodeVectorMath", label, x, y)
        node.operation = op
        self.set(node.inputs[0], a)
        self.set(node.inputs["Scale"] if op == "SCALE" else node.inputs[1], b)
        return node.outputs[0]

    def subgroup(self, tree, label, x, y, **values):
        node = self.node("GeometryNodeGroup", label, x, y)
        node.node_tree = tree
        for name, value in values.items():
            self.set(node.inputs[name], value)
        return node.outputs


def _cycle_signals():
    """Smooth periodic field of traveling twist, expansion and follow-through."""
    name = "AC · Airflow waveforms"
    if name in bpy.data.node_groups:
        return bpy.data.node_groups[name]
    g = _Graph(name)
    for label in ("Turns from rest", "Phase", "Flow"):
        g.socket(label, "NodeSocketFloat")
    for label in ("Curl", "Lift", "Wake"):
        g.socket(label, "NodeSocketFloat", "OUTPUT")
    s = g.node("NodeGroupInput", "Local timing", 0, 0).outputs
    # An event travels towards increasing Phase, and the second harmonic follows
    # the actual normalized arc length. Subtracting the neutral value lets the
    # wave pass through the exact reference silhouette, with nonzero velocity.
    then_turns = g.math("SUBTRACT", "Reference phase", 220, -240, 0.5, s["Phase"])
    then = g.math("MULTIPLY", "Phase angle", 440, -240, then_turns, tau)
    now_shift = g.math("MULTIPLY", "Angular time", 220, 0, s["Turns from rest"], tau)
    now = g.math("ADD", "Traveling phase", 660, 0, then, now_shift)

    def change(name, op, current, baseline, y):
        a = g.math(op, name + " in motion", 880, y, current)
        b = g.math(op, name + " at rest", 880, y - 200, baseline)
        d = g.math("SUBTRACT", "Remove rest value", 1100, y, a, b)
        return g.math("MULTIPLY", "Bound to ±1", 1320, y, d, 0.5)

    curl = change("Curl", "SINE", now, then, 0)
    lift = change("Lift", "COSINE", now, then, -400)
    base_wake = g.math("MULTIPLY_ADD", "Arc length phase", 220, -800, s["Flow"], -tau, 0.57)
    shift_wake = g.math("MULTIPLY", "Second harmonic", 440, -1000, now_shift, 2)
    wake_angle = g.math("ADD", "Traveling wake", 660, -800, base_wake, shift_wake)
    wake = change("Wake", "SINE", wake_angle, base_wake, -800)
    out = g.node("NodeGroupOutput", "Bounded airflow", 1540, 0).inputs
    for label, value in (("Curl", curl), ("Lift", lift), ("Wake", wake)):
        g.set(out[label], value)
    return g.tree


def _center_drift():
    name = "AC · Centerline displacement"
    if name in bpy.data.node_groups:
        return bpy.data.node_groups[name]
    g = _Graph(name)
    for label in ("Curl", "Lift", "Wake", "Strength"):
        g.socket(label, "NodeSocketFloat")
    g.socket("Offset", "NodeSocketVector", "OUTPUT")
    s = g.node("NodeGroupInput", "Airflow and anchoring", 0, 0).outputs
    xyz = g.node("ShaderNodeCombineXYZ", "Centerline motion", 880, 0)

    for i, (axis, a, b, ratio, limit) in enumerate(
        (("X", "Lift", "Curl", 0.60, 0.09),
         ("Y", "Lift", "Wake", 0.78, 0.14),
         ("Z", "Curl", "Wake", 0.66, 0.14))
    ):
        y = -i * 420
        p = g.math("MULTIPLY", a, 220, y, s[a], ratio * limit)
        q = g.math("MULTIPLY", b, 220, y - 210, s[b], (1 - ratio) * limit)
        g.set(xyz.inputs[axis], g.math("ADD", f"{axis} displacement", 440, y, p, q))
    offset = g.vector("SCALE", "Damp sensitive points", 1100, 0, xyz.outputs[0], s["Strength"])
    g.set(g.node("NodeGroupOutput", "Centerline displacement", 1320, 0).inputs[0], offset)
    return g.tree


def _section_turn():
    name = "AC · Section roll and expansion"
    if name in bpy.data.node_groups:
        return bpy.data.node_groups[name]
    g = _Graph(name)
    for label in ("Center", "Tangent"):
        g.socket(label, "NodeSocketVector")
    for label in ("Curl", "Lift", "Wake", "Strength"):
        g.socket(label, "NodeSocketFloat")
    g.socket("Max Roll", "NodeSocketFloat").subtype = "ANGLE"
    g.socket("Offset", "NodeSocketVector", "OUTPUT")
    s = g.node("NodeGroupInput", "Section controls", 0, 0).outputs
    p = g.node("GeometryNodeInputPosition", "Rest position", 0, 200).outputs[0]
    radial = g.vector("SUBTRACT", "Rest section radius", 220, 200, p, s["Center"])
    curl = g.math("MULTIPLY", "Main roll", 220, -200, s["Curl"], 0.84)
    wake = g.math("MULTIPLY", "Secondary roll", 220, -410, s["Wake"], 0.16)
    mixed = g.math("ADD", "Combined roll", 440, -200, curl, wake)
    roll = g.math("MULTIPLY", "Roll limit", 660, -200, mixed, s["Max Roll"])
    angle = g.math("MULTIPLY", "Point roll", 880, -200, roll, s["Strength"])

    rotate = g.node("ShaderNodeVectorRotate", "Roll about tangent", 1100, 200)
    rotate.rotation_type = "AXIS_ANGLE"
    g.set(rotate.inputs["Vector"], radial)
    g.set(rotate.inputs["Axis"], s["Tangent"])
    g.set(rotate.inputs["Angle"], angle)

    expansion = g.math("MULTIPLY", "Lift amplitude", 220, -620, s["Lift"], 0.08)
    local = g.math("MULTIPLY", "Damp at anchors", 440, -600, expansion, s["Strength"])
    scale = g.math("ADD", "Section scale", 660, -600, 1.0, local)
    turned = g.vector("SCALE", "Expand the section", 1320, 200, rotate.outputs[0], scale)
    offset = g.vector("SUBTRACT", "Offset from rest section", 1540, 200, turned, radial)
    g.set(g.node("NodeGroupOutput", "Section displacement", 1760, 200).inputs[0], offset)
    return g.tree


def _airflow_tree(kind):
    name = {"A": "AC · Crest airflow", "orbit": "AC · Orbit airflow"}[kind]
    if name in bpy.data.node_groups:
        return bpy.data.node_groups[name]

    g = _Graph(name)
    g.socket("Geometry", "NodeSocketGeometry")
    strength = g.socket("Motion Strength", "NodeSocketFloat", default=1.0,
                        description="0 freezes the reference form. 1 enables full airflow.")
    strength.min_value = 0.0
    strength.max_value = 1.0
    g.socket("Geometry", "NodeSocketGeometry", "OUTPUT")

    inp = g.node("NodeGroupInput", "Ribbon controls", 0, 250).outputs
    scene = g.node("GeometryNodeInputSceneTime", "Timeline · 30 fps", 0, -50).outputs
    from_start = g.math("SUBTRACT", "Start on frame 1", 220, -50, scene["Frame"], 1)
    clock = g.math("DIVIDE", "240 frames per loop", 440, -50, from_start, 240)
    unit_turn = g.math("FRACT", "Wrap seamlessly", 660, -50, clock)
    time = g.math("SUBTRACT", "Frame 121 = rest pose", 880, -50, unit_turn, 0.5)

    fields = {}
    for field, x, y in (
        ("center", 1100, 650), ("tangent", 1100, 440),
        ("phase", 880, -310), ("flow", 880, -520), ("weight", 660, -750),
    ):
        n = g.node("GeometryNodeInputNamedAttribute", field.capitalize(), x, y)
        n.data_type = _FIELDS[field]
        n.inputs["Name"].default_value = field
        fields[field] = n.outputs["Attribute"]
    weight = g.math("MULTIPLY", "Weighted amplitude", 880, -750,
                    fields["weight"], inp["Motion Strength"])
    signals = g.subgroup(
        _cycle_signals(), "Traveling airflow", 1100, -50,
        **{"Turns from rest": time, "Phase": fields["phase"], "Flow": fields["flow"]},
    )
    common = {label: signals[label] for label in ("Curl", "Lift", "Wake")}
    common["Strength"] = weight
    section = g.subgroup(
        _section_turn(), "Roll and expansion", 1340, -50,
        Center=fields["center"], Tangent=fields["tangent"],
        **{"Max Roll": radians(13 if kind == "A" else 20)}, **common,
    )
    drift = g.subgroup(_center_drift(), "Centerline drift", 1340, -430, **common)
    offset = g.vector("ADD", "Combine local motion", 1570, -50, section["Offset"], drift["Offset"])
    pos = g.node("GeometryNodeSetPosition", "Deform ribbon", 1790, 250)
    g.set(pos.inputs["Geometry"], inp["Geometry"])
    g.set(pos.inputs["Offset"], offset)
    g.set(g.node("NodeGroupOutput", "Animated optical ribbon", 2010, 250).inputs[0],
          pos.outputs["Geometry"])
    return g.tree


def attach(obj, kind):
    """Attach the appropriate airflow rig to a ribbon mesh and return its modifier."""
    if kind not in {"A", "orbit"}:
        raise ValueError(f"Expected an A or orbit ribbon, received {kind!r}")
    if obj.type != "MESH":
        raise TypeError(f"{obj.name} must be a mesh")
    for name, kind_type in _FIELDS.items():
        attr = obj.data.attributes.get(name)
        if attr is None or attr.domain != "POINT" or attr.data_type != kind_type:
            raise ValueError(f"{obj.name} needs a {kind_type} POINT attribute named {name}")
    mod = obj.modifiers.new("Airflow · 8 second loop", "NODES")
    mod.node_group = _airflow_tree(kind)
    return mod
