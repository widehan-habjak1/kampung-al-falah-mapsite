"""Street furniture and vegetation prototypes for the Singil ENU frame.

Run headless from the PKAF root (or through the official Blender MCP with PKAF_ROOT set):

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup \
      --python-exit-code 1 --python blender/scripts/singil_streetscape.py

Every prototype is modelled once in metres with its base at z=0. Local +X follows
the street direction and the carriageway lies on local -Y, matching the yaw stored
in blender/references/singil/streetscape.json. The GLB only carries prototypes;
the web instances them from the JSON layout (one draw call per material).
The Layout collection repeats the same placements as linked duplicates so the
.blend stays editable and reviewable, but it is never exported.
"""
import bpy, bmesh, json, math, os
from pathlib import Path

root = Path(globals().get("PKAF_ROOT") or os.environ.get("PKAF_ROOT") or os.getcwd())
layout = json.loads((root / "blender/references/singil/streetscape.json").read_text())

# KAF miniature palette. Foliage matches the diorama park trees.
PALETTE = dict(
    Bark="745034", Leaf="3c7b2a", LeafLight="72a329", LeafDark="285e31", Soil="5b4632",
    Planter="e9e1cf", Terracotta="b9653e", PetalRed="d9434f", PetalPink="f08cb4",
    PetalYellow="f2c230", Concrete="c9c4b8", Hazard="f2c230", HazardDark="2b2b2b",
    Wire="3a3f42", Steel="8f979b", SignBlue="1f5fa8", SignWhite="f4f4ef",
    MirrorRim="e8742a", Mirror="d9e3e8", FenceGreen="2f6b45", FenceMesh="3e8a5a",
)

for block in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.collections):
    for item in list(block):
        block.remove(item)
scene = bpy.context.scene
scene.name = "PKAF Singil Streetscape"
scene.unit_settings.system = "METRIC"

materials = {}
def material(name):
    if name in materials:
        return materials[name]
    m = bpy.data.materials.new("Street" + name)
    rgb = tuple((v / 255) ** 2.2 for v in bytes.fromhex(PALETTE[name]))
    m.diffuse_color = rgb + (1,)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgb + (1,)
    bsdf.inputs["Roughness"].default_value = 0.35 if name == "Mirror" else 0.9
    bsdf.inputs["Metallic"].default_value = 0.8 if name in ("Mirror", "Steel") else 0
    if name == "FenceMesh":
        bsdf.inputs["Alpha"].default_value = 0.45
        m.surface_render_method = "BLENDED"
    materials[name] = m
    return m

class Part:
    """Collects primitives for one prototype and joins them into one mesh."""
    def __init__(self, kind):
        self.kind, self.bm, self.mats = kind, bmesh.new(), []

    def _slot(self, name):
        if name not in self.mats:
            self.mats.append(name)
        return self.mats.index(name)

    def add(self, maker, mat, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), **kw):
        tmp = bmesh.new()
        maker(tmp, **kw)
        from mathutils import Matrix, Euler, Vector
        m = Matrix.LocRotScale(Vector(loc), Euler(rot), Vector(scale))
        bmesh.ops.transform(tmp, matrix=m, verts=tmp.verts)
        slot = self._slot(mat)
        for f in tmp.faces:
            f.material_index = slot
        mesh = bpy.data.meshes.new("tmp")
        tmp.to_mesh(mesh)
        tmp.free()
        self.bm.from_mesh(mesh)
        bpy.data.meshes.remove(mesh)

    def build(self, collection):
        mesh = bpy.data.meshes.new("Street" + self.kind.title())
        self.bm.to_mesh(mesh)
        self.bm.free()
        for f in mesh.polygons:
            f.use_smooth = False
        for name in self.mats:
            mesh.materials.append(material(name))
        obj = bpy.data.objects.new(mesh.name, mesh)
        obj["streetKind"] = self.kind
        obj["source"] = "Interpretasi KAF dari Naver Street View 2025 / Kakao Roadview 2026"
        collection.objects.link(obj)
        return obj

def cyl(bm, r=1, h=1, n=8, r2=None):
    bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h)
    bmesh.ops.translate(bm, vec=(0, 0, h / 2), verts=bm.verts)

def box(bm, x=1, y=1, z=1):
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(x, y, z), verts=bm.verts)
    bmesh.ops.translate(bm, vec=(0, 0, z / 2), verts=bm.verts)

def blob(bm, r=1):
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r)

protos = bpy.data.collections.new("Prototypes")
scene.collection.children.link(protos)

# Street tree (radius 1.83 m in the layout).
p = Part("tree")
p.add(box, "Soil", scale=(1, 1, 1), x=1.1, y=1.1, z=0.05)
p.add(cyl, "Bark", r=0.17, h=2.9, n=7, r2=0.12)
for (x, y, z, r, mat) in [(0, 0, 3.75, 1.25, "Leaf"), (0.7, 0.35, 3.15, 0.85, "LeafLight"),
                          (-0.65, -0.3, 3.25, 0.9, "LeafDark"), (0.1, -0.55, 4.45, 0.75, "LeafLight")]:
    p.add(blob, mat, loc=(x, y, z), scale=(1, 1, 1.12), r=r)
p.build(protos)

# Low shrub in a concrete edge planter (radius 0.79 m).
p = Part("bush")
p.add(box, "Concrete", x=1.3, y=0.7, z=0.22)
for (x, z, r, mat) in [(-0.35, 0.5, 0.36, "Leaf"), (0.28, 0.52, 0.38, "LeafDark"), (0, 0.72, 0.3, "LeafLight")]:
    p.add(blob, mat, loc=(x, 0, z), r=r)
p.build(protos)

# Styrofoam/ceramic flower pots seen along the facades (radius 0.62 m).
p = Part("flowers")
p.add(box, "Planter", loc=(-0.25, 0, 0), x=0.62, y=0.42, z=0.34)
p.add(cyl, "Terracotta", loc=(0.4, 0, 0), r=0.2, h=0.36, n=8, r2=0.24)
p.add(box, "Soil", loc=(-0.25, 0, 0.34), x=0.56, y=0.36, z=0.02)
for (x, y, z, r, mat) in [(-0.4, 0.05, 0.47, 0.13, "Leaf"), (-0.12, -0.05, 0.48, 0.14, "LeafLight"),
                          (0.4, 0, 0.5, 0.18, "Leaf")]:
    p.add(blob, mat, loc=(x, y, z), r=r)
for (x, y, z, mat) in [(-0.45, -0.08, 0.6, "PetalRed"), (-0.25, 0.1, 0.62, "PetalPink"),
                       (-0.05, -0.08, 0.6, "PetalYellow"), (0.36, 0.06, 0.68, "PetalPink"), (0.46, -0.07, 0.66, "PetalRed")]:
    p.add(blob, mat, loc=(x, y, z), r=0.07)
p.build(protos)

# Concrete utility pole with the yellow/black hazard sleeve from Kakao Roadview.
p = Part("pole")
p.add(cyl, "Concrete", r=0.17, h=9.2, n=8, r2=0.12)
for i in range(6):
    p.add(cyl, "Hazard" if i % 2 == 0 else "HazardDark", loc=(0, 0, 0.3 * i), r=0.185, h=0.3, n=8)
p.add(box, "Steel", loc=(0, 0, 8.3), x=0.09, y=1.7, z=0.09)
p.add(cyl, "Steel", loc=(0, 0.26, 6.9), r=0.22, h=0.75, n=8)
p.add(cyl, "Wire", loc=(0, -0.7, 8.39), r=0.03, h=0.12, n=5)
p.add(cyl, "Wire", loc=(0, 0.7, 8.39), r=0.03, h=0.12, n=5)
p.build(protos)

# School sports-court fence panel, 3.06 m between posts along local X.
p = Part("fence")
for x in (-1.53, 1.53):
    p.add(cyl, "FenceGreen", loc=(x, 0, 0), r=0.045, h=3.3, n=6)
p.add(box, "FenceGreen", loc=(0, 0, 3.25), x=3.06, y=0.05, z=0.05)
p.add(box, "FenceGreen", loc=(0, 0, 1.2), x=3.06, y=0.04, z=0.04)
p.add(box, "Concrete", x=3.1, y=0.22, z=0.18)
p.add(box, "FenceMesh", loc=(0, 0, 0.18), x=3.04, y=0.01, z=3.06)
p.build(protos)

# Blue street-name sign facing the carriageway (-Y).
p = Part("sign")
p.add(cyl, "Steel", r=0.04, h=2.9, n=6)
p.add(box, "SignBlue", loc=(0.28, -0.04, 2.45), x=0.92, y=0.03, z=0.24)
p.add(box, "SignWhite", loc=(0.28, -0.056, 2.53), x=0.84, y=0.005, z=0.025)
p.add(box, "SignWhite", loc=(-0.07, -0.056, 2.5), x=0.1, y=0.005, z=0.1)
p.build(protos)

# Convex traffic mirror on an orange post, tilted toward the lane.
p = Part("mirror")
p.add(cyl, "MirrorRim", r=0.045, h=2.75, n=6)
p.add(cyl, "MirrorRim", loc=(0, -0.08, 2.6), rot=(math.radians(80), 0, 0), r=0.43, h=0.06, n=16)
p.add(cyl, "Mirror", loc=(0, -0.14, 2.59), rot=(math.radians(80), 0, 0), r=0.37, h=0.02, n=16)
p.build(protos)

# Editable layout preview (linked duplicates, excluded from export).
proto_by_kind = {o["streetKind"]: o for o in protos.objects}
preview = bpy.data.collections.new("Layout")
scene.collection.children.link(preview)
for i, t in enumerate(layout):
    src = proto_by_kind[t["kind"]]
    o = bpy.data.objects.new(f"{src.name}.{i:03d}", src.data)
    o.location = (t["x"], t["y"], 0)
    o.rotation_euler = (0, 0, t["a"])
    preview.objects.link(o)
for o in protos.objects:
    o.hide_set(True)
# Self-contained asset: the compact layout travels in glTF scene extras.
kinds = sorted(proto_by_kind)
scene["streetKinds"] = kinds
scene["streetscape"] = json.dumps([[kinds.index(t["kind"]), t["x"], t["y"], t["a"]] for t in layout],
                                  separators=(",", ":"))
scene["source"] = "Tata letak dari prepare_streetscape.py; bentuk dan posisi aksesori bersifat ilustratif"

out = root / "public/models/mosque/singil-streetscape.glb"
layer = bpy.context.view_layer
layer.active_layer_collection = layer.layer_collection.children["Prototypes"]
assert bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", use_active_collection=True,
                                 use_visible=False, export_extras=True, export_yup=True,
                                 export_apply=True) == {"FINISHED"}
blend = root / "blender/scenes/singil-streetscape.blend"
bpy.context.preferences.filepaths.save_version = 0
assert bpy.ops.wm.save_as_mainfile(filepath=str(blend)) == {"FINISHED"}
print("PKAF streetscape", out.stat().st_size, "bytes", len(protos.objects), "prototypes", len(layout), "placements")
