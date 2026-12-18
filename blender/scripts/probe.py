"""Run in a new Blender session via MCP. Does not edit existing scene objects."""
import bpy
from pathlib import Path

root = Path(PKAF_ROOT)
name = "PKAF_Probe_North"
assert not bpy.data.objects.get(name), "Use a fresh session for the probe"
scene = bpy.data.scenes.new("PKAF Calibration")
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1
bpy.context.window.scene = scene
mesh = bpy.data.meshes.new(name)
# A ramp rising north. Local origin is the centre of the base.
mesh.from_pydata([(-1,-2,0),(1,-2,0),(1,2,0),(-1,2,0),(1,2,3),(-1,2,3)],
                 [],[(0,3,2,1),(0,1,4,5),(1,2,4),(2,3,5,4),(3,0,5)])
mesh.update()
obj = bpy.data.objects.new(name, mesh)
scene.collection.objects.link(obj)
for label, color in [('KAF Teal',(0.01,0.55,0.44,1)),('North Gold',(1,0.55,0.02,1))]:
    mat = bpy.data.materials.new(label)
    mat.diffuse_color = color
    mat.use_nodes = True
    mat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = color
    mesh.materials.append(mat)
mesh.polygons[3].material_index = 1
obj['category'] = 'calibration'
obj['source'] = 'Synthetic test only'
obj['axis'] = 'X east, Y north, Z up'
obj.select_set(True)
bpy.context.view_layer.objects.active = obj
bpy.context.view_layer.update()
assert tuple(obj.dimensions) == (2,4,3)
out = root / 'blender' / 'scenes'
out.mkdir(parents=True, exist_ok=True)
bpy.data.libraries.write(str(out / 'probe.blend'), {scene}, fake_user=True)
result = bpy.ops.export_scene.gltf(filepath=str(root/'blender'/'probe.glb'),
    export_format='GLB', use_active_scene=True, use_selection=True, export_yup=True, export_extras=True)
assert 'FINISHED' in result
print(name, tuple(obj.dimensions), result)

