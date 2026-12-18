"""Run in background on the generated mosque library to restore a standard editable workspace."""
import bpy
from pathlib import Path

file = Path(bpy.data.filepath)
assert bpy.app.background and file.name == "al-falah.blend"
scene, = bpy.data.scenes
assert scene.name.startswith("PKAF Al-Falah") and len(scene.objects) == 8
scene.name = "PKAF Al-Falah"
bpy.context.window.scene = scene
for collection in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.images):
    for item in collection:
        if item.name[-4:-3] == "." and item.name[-3:].isdigit():
            item.name = item.name[:-4]
for obj in scene.objects:
    obj.select_set(True)
bpy.context.view_layer.objects.active = scene.objects["PKAF_Mosque_41920581"]
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.region_3d.view_distance = 23
            view.region_3d.view_location = (0, 3.75, 4.45)
            view.region_3d.view_rotation = __import__('mathutils').Vector((10,16,-7)).to_track_quat('-Z','Y')
            view.shading.color_type = 'TEXTURE'
bpy.context.preferences.filepaths.save_version = 0
assert bpy.ops.wm.save_as_mainfile(filepath=str(file)) == {'FINISHED'}
