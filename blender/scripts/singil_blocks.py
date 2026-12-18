"""Run through Blender Lab MCP. PKAF_ROOT is the checkout, coordinates in metres ENU.

PKAF_BLOCKS selects the neighbourhood (default "singil"); its blocks.json comes from
scripts/neighborhood/match_blocks.py. Every neighbourhood reuses the Singil atlas.
Headless: PKAF_ROOT=$PWD PKAF_BLOCKS=daesin Blender -b --factory-startup --python blender/scripts/singil_blocks.py
"""
import bpy, json, math, os
from mathutils import Vector
from pathlib import Path
from statistics import median

root = Path(globals().get("PKAF_ROOT") or os.environ["PKAF_ROOT"])
name_ = globals().get("PKAF_BLOCKS") or os.environ.get("PKAF_BLOCKS", "singil")
folder = root / "blender/references" / name_
atlas = root / "blender/references/singil"
data = json.loads((folder / "blocks.json").read_text())
title = "PKAF Singil 200m" if name_ == "singil" else f"PKAF {name_.title()} blocks"
headless = bpy.context.window is None
if headless:
    scene = bpy.context.scene
    for o in list(scene.objects):
        bpy.data.objects.remove(o)
    scene.name = title
else:
    scene = bpy.data.scenes.new(title)
scene.unit_settings.system = "METRIC"
mat = bpy.data.materials.new("Singil masonry")
mat.use_nodes = True
mat.use_backface_culling = False
nodes = mat.node_tree.nodes
shader = nodes.get("Principled BSDF")
for name, channel in [("night","Emission Color"),("day","Base Color")]:
    node = nodes.new("ShaderNodeTexImage")
    node.image = bpy.data.images.load(str(atlas / (name+".png")))
    node.image.pack()
    node.location = (-560, 300 if name=="day" else -140)
    mat.node_tree.links.new(node.outputs["Color"], shader.inputs[channel])
    nodes.active = node
shader.inputs["Emission Strength"].default_value = .25
shader.inputs["Roughness"].default_value = .85

def face(vs, uv):
    if isinstance(uv,int):
        uv = [(64+128*uv,1644)]*len(vs)
    faces.append(tuple(range(len(vertices),len(vertices)+len(vs))))
    vertices.extend(vs)
    for u,v in uv:
        tex.extend((u/2048,1-v/2048))

def commit(name, meta):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices,[],faces)
    layer = mesh.uv_layers.new()
    layer.data.foreach_set("uv",tex)
    mesh.materials.append(mat)
    mesh.update()
    obj = bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    for k,v in meta.items():
        obj[k] = v
    vertices.clear()
    faces.clear()
    tex.clear()

vertices,faces,tex = [],[],[]
Z=Vector((0,0,1))
for gid,m in data["buildings"].items():
    seed=sum(map(ord,m["model"]))
    triangles=[]
    roofs=[]
    walls=[]
    for vs,c in m["faces"]:
        a,b,d=map(Vector,vs)
        n=(b-a).cross(d-a)
        if n.length<.00001:continue
        n.normalize()
        triangles.append(([a,b,d],n))
        if n.z>.6:roofs.append(c)
        elif abs(n.z)<.2:walls.append(c)
    def color(samples):
        return [median(row) for row in zip(*(samples or [[120,120,120]]))]
    r,g,b=color(roofs)
    roof=1 if b>r+22 and b>g+2 else 0 if g>r+4 else 2 if r>120 else 3
    r,g,b=color(walls)
    tone=3 if r>155 and r-b<32 else 2 if r>145 else 0 if r>104 else 1
    cx,cy,_=triangles[0][0][0]
    for pts,n in triangles:
        if abs(n.z)>.65:
            face(pts,roof if n.z>0 else 10)
        else:
            axis=Z.cross(n).normalized()
            face(pts,[(768*(tone%2)+384+max(-372,min(372,((p.x-cx)*axis.x+(p.y-cy)*axis.y)*17)),
                       768*(tone//2)+752-min(736,p.z*32)) for p in pts])
    shell=len(faces)
    for x,y,u,v,width,trim,openings in m["walls"]:
        def point(s,z,d):
            return (x+s*u+d*v,y+s*v-d*u,z)
        def panel(a,b,w,h,d,uv):
            face([point(a,b,d),point(a+w,b,d),point(a+w,b+h,d),point(a,b+h,d)],uv)
        if trim:
            panel(0,trim-.1,width,.13,.038,4)
        for j,(a,b,w,h,style) in enumerate(openings):
            l=1536+256*int((seed+j*7+int(x))%5<2)+2
            t=style*256+2
            panel(a-w/2,b,w,h,.055,[(l,t+252),(l+252,t+252),(l+252,t),(l,t)])
            if style==2 or (style==1 and m["r"]<90):
                z=b+h+.04 if style==2 else b
                depth=.45 if style==2 else .14
                left,right=a-w/2-.08,a+w/2+.08
                face([point(left,z,depth),point(right,z,depth),point(right,z,0),point(left,z,0)],1 if style==2 else 4)
                panel(left,z-.072,right-left,.072,depth,5 if style==2 else 4)
    commit(name_.title()+" "+m["model"],dict(laneId=gid,modelId=m["model"],heightM=m["height"],radiusM=m["r"],shellTriangles=shell))

# Faceted shrubs, only where the street and adjoining footprint leave clearance.
for i,(x,y) in enumerate(data["pots"]):
    def ring(r,z):
        return [(x+r*math.cos(j*math.pi/4),y+r*math.sin(j*math.pi/4),z) for j in range(8)]
    def connect(a,b,tone):
        for j in range(8):
            face([a[j-1],a[j],b[j],b[j-1]],tone)
    lip=ring(.26,.43)
    connect(ring(.19,0),lip,7)
    connect(lip,ring(.26,.48),4)
    face(ring(.26,.48),10)
    connect(ring(.045,.48),ring(.045,.86),7)
    h=1.05+.09*(i%4)
    crown=ring(.34,h)
    connect(ring(.21,.68),crown,8)
    connect(crown,ring(.18,h+.32),9)
    face(ring(.18,h+.32),9)

for line in data["edges"]:
    for a,b in zip(line,line[1:]):
        p,q=Vector((*a,.036)),Vector((*b,.036))
        n=Z.cross(q-p).normalized()
        face([p-n*.055,q-n*.055,q+n*.055,p+n*.055],6)
        face([p+n*.12,q+n*.12,q+n*.22,p+n*.22],11)
commit(name_.title()+" markings",dict(source="LT_L_SPRD"))
out=root/f"public/models/mosque/{name_}-blocks.glb"
blend=root/f"blender/scenes/{name_}-blocks.blend"
if headless:
    assert bpy.ops.export_scene.gltf(filepath=str(out),export_format="GLB",use_active_scene=True,
        export_extras=True,export_yup=True,export_cameras=False,export_lights=False)=={"FINISHED"}
    bpy.context.preferences.filepaths.save_version = 0
    assert bpy.ops.wm.save_as_mainfile(filepath=str(blend))=={"FINISHED"}
    print("PKAF blocks", name_, len(scene.objects), out.stat().st_size)
    raise SystemExit(0)
previous=bpy.context.window.scene
try:
    bpy.context.window.scene=scene
    assert bpy.ops.export_scene.gltf(filepath=str(out),export_format="GLB",use_active_scene=True,
        export_extras=True,export_yup=True,export_cameras=False,export_lights=False)=={"FINISHED"}
    bpy.data.libraries.write(str(blend),{scene},fake_user=True)
    result=dict(objects=len(scene.objects),size=out.stat().st_size,source=previous.name)
finally:
    bpy.context.window.scene=previous

