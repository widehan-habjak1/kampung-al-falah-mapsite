"""Create independent Singil road surfaces in the mosque's ENU frame."""
import bpy, math, json
from pathlib import Path
root=Path(PKAF_ROOT)
ref=json.loads((root/'blender/references/singil/paving.json').read_text())
scene=bpy.data.scenes.new("PKAF Singil Paving")
scene.unit_settings.system="METRIC"
palette=dict(asphalt="979895",apron="d8cbb6",curb="ede2c9",gutter="b5b6ae",
             joint="808682",iron="525f62",rim="a5aaa3",dark="343f44")
surfaces={k:[] for k in palette}
for key,z in dict(asphalt=.002,apron=.047,curb=.063,gutter=.013).items():
    for tri in ref[key]:
        surfaces[key].append([(x,y,z) for x,y in tri])

def plaque(key,dx,dy,w,h,z):
    u,v=math.cos(angle),math.sin(angle)
    surfaces[key].append([(x+u*(dx+i*w)-v*(dy+j*h), y+v*(dx+i*w)+u*(dy+j*h),z)
        for i,j in [(-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5)]])
for x,y,angle in ref["joints"]:
    plaque("joint",0,0,.024,.305,.019)
for x,y,angle in ref["grates"]:
    plaque("iron",0,0,.57,.225,.021)
    plaque("dark",0,0,.52,.18,.025)
    for i in range(8):
        plaque("rim",-.224+i*.064,0,.021,.18,.03)
for x,y in ref["covers"]:
    for mat,r,z in [("dark",.348,.009),("rim",.321,.015),("iron",.293,.021)]:
        surfaces[mat].append([(x+r*math.cos(i*math.pi/10),y+r*math.sin(i*math.pi/10),z) for i in range(20)])
    angle=.68
    for i in range(-2,3):
        plaque("joint",0,.083*i,.49-.05*abs(i),.022,.028)
for name,records in surfaces.items():
    if not records:continue
    mesh=bpy.data.meshes.new(name)
    points=[];faces=[]
    for vs in records:
        faces.append(tuple(range(len(points),len(points)+len(vs))))
        points.extend(vs)
    mesh.from_pydata(points,[],faces)
    mesh.update()
    material=bpy.data.materials.new(name)
    material.diffuse_color=tuple((v/255)**2.2 for v in bytes.fromhex(palette[name]))+(1,)
    material.use_nodes=True
    bsdf=material.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value=material.diffuse_color
    bsdf.inputs["Roughness"].default_value=.91
    mesh.materials.append(material)
    obj=bpy.data.objects.new(name,mesh)
    obj['paving']=name
    scene.collection.objects.link(obj)
prev=bpy.context.window.scene
try:
    bpy.context.window.scene=scene
    out=root/'public/models/mosque/singil-paving.glb'
    assert bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',use_active_scene=True,
        export_extras=True,export_yup=True)=={'FINISHED'}
    bpy.data.libraries.write(str(root/'blender/scenes/singil-paving.blend'),{scene},fake_user=True)
    result=dict(size=out.stat().st_size,count=len(scene.objects))
finally:
    bpy.context.window.scene=prev
