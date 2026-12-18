"""PKAF Singil-ro 60da-gil. Run via Blender Lab MCP with PKAF_ROOT."""
import bpy, json, math
from pathlib import Path
from mathutils import Vector

root = Path(PKAF_ROOT)
data = json.loads((root / "src/map/mosqueLod4.json").read_text())
# Use a new isolated scene even when a previous revision is open.
previous = bpy.context.window.scene
scene = bpy.data.scenes.new("PKAF Singil Lane")
bpy.context.window.scene = scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1
materials = {}
def finish(name, color, tex=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    shader = m.node_tree.nodes.get("Principled BSDF")
    rgba = tuple((v/255)**2.2 for v in bytes.fromhex(color)) + (1,)
    shader.inputs["Base Color"].default_value = m.diffuse_color = rgba
    shader.inputs["Roughness"].default_value = .28 if name == "Glazing" else .86
    if tex:
        t = m.node_tree.nodes.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(str(root / 'blender/references/mosque' / tex))
        t.image.pack()
        m.node_tree.nodes.active=t
        m.node_tree.links.new(t.outputs['Color'], shader.inputs['Base Color'])
    materials[name] = m

finish("Masonry","ad624c","brick.png")

for key,col in dict(Roof="739e8a",Blue="407fa2",Stone="d6caba",Trim="f4ebd4",
    Frame="304453",Glass="325669",Lit="85b3ba",Grey="8699a6",Canvas="707d85",
    Edge="abb4b2",Shade="646663",Ochre="eac46c",Clay="a35039",Leaf="4b874d",
    Bud="86ad52",Soil="61473d",Rose="bc8376").items():
    finish(key,col)

lon, lat = data['origin']
k = 6378137 * math.cos(math.radians(lat))
def merc(y):
    return math.log(math.tan(math.pi/4+math.radians(y)/2))

def world(pos):
    a,b,z=pos
    return Vector((k*math.radians(a-lon),k*(merc(b)-merc(lat)),z))
along = Vector((.68,-.733,0)).normalized()
inside = Vector((-along.y,along.x,0))
Z = Vector((0,0,1))
parts = {}
def face(group, material, vs, uv=None):
    if uv is None:
        uv = [(0,0)]*len(vs)
    parts.setdefault(group,[]).append((material,vs,uv))


def wall(group,start,end):
    a,b = [along*x+inside*y for x,y in (start,end)]
    u = (b-a).normalized()
    n = u.cross(Z)
    length = (b-a).length
    def box(mat,x,z,w,h,depth,offset=0,angle=0,pitch=0):
        mid = a+u*x+Z*z+n*offset
        axis = u*math.cos(angle)+Z*math.sin(angle)
        vertical = Z*math.cos(angle)-u*math.sin(angle)
        up = vertical*math.cos(pitch)+n*math.sin(pitch)
        outward = n*math.cos(pitch)-vertical*math.sin(pitch)
        vs = [mid+axis*(i*w/2)+up*(j*h/2)+outward*(l*depth/2)
              for l in (-1,1) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        for f in [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:
            corners = [vs[i] for i in f]
            uv = [(0,0),(1,0),(1,1),(0,1)]
            if mat == "Masonry":
                line = Z.cross((corners[1]-corners[0]).cross(corners[2]-corners[0])).normalized()
                uv = [(p.dot(line)/2.24,p.z/2.24) for p in corners]
            face(group,mat,corners,uv)

    return box

for i in range(3):
    finish("Sign"+str(i),"ffffff","../lane/sign%d.png"%i)
folder=root/'blender/references/lane'
def native(group,file):
    record=json.loads((folder/file).read_text())
    vs=list(map(world,record["positions"]))
    ix=record["indices"]
    for i in range(0,len(ix),3):
        pts=[vs[t] for t in ix[i:i+3]]
        a,b,c=pts
        n=(b-a).cross(c-a).normalized()
        axis=Z.cross(n).normalized()
        mat="Roof" if n.z>.7 else "Stone" if n.z<-.7 else "Masonry"
        face(group,mat,pts,[(p.dot(axis)/2.24,p.z/2.24) for p in pts])

def panes(box,x,z,w,h,count,offset=0):
    box("Frame",x,z,w+.11,h+.11,.085,offset+.05)
    for j in range(count):
        t=x+w*((j+.5)/count-.5)
        box("Lit" if j%3!=1 else "Glass",t,z,w/count-.043,h,.04,offset+.11)
        box("Edge",t,z+h*.27,w/count,.032,.04,offset+.14)
    box("Trim",x,z-h/2-.07,w+.22,.09,.21,offset+.09)

# Left bay. Preserve the native projection behind the folding canvas.
native("West","41920990.json")
w=wall("West",(-16,.86),(-9.79,.92))
w("Stone",3.1,1.14,6.2,2.28,1.03,.51)
w("Edge",3.1,.085,6.22,.17,1.4,.68)
for x in [1.15,5.05]:
    w("Grey",x,1.52,2.02,2.69,.09,1.12)
    for i in range(14):
        w("Edge",x-.94+i*.145,1.53,.025,2.66,.07,1.2)
for x in [2.66,3.61]:
    w("Frame",x,1.54,.94,2.78,.12,1.13)
    w("Grey",x,1.54,.88,2.65,.064,1.22)
    w("Glass",x,1.84,.75,1.74,.035,1.28)
    w("Trim",x+.31,1.12,.047,.36,.08,1.32)
w("Canvas",3.1,4.49,6.17,2.46,.16,1.22)
w("Shade",3.1,5.68,6.16,.09,1.29,.63)
for x in [.06,6.14]:
    w("Canvas",x,4.45,.084,2.5,1.26,.63)
    w("Frame",x,1.6,.034,3.2,.04,2.21)
w("Grey",3.1,3.76,6.24,.066,.17,1.25)
w("Grey",3.1,3.53,6.2,.10,1.14,1.71,pitch=.31)
w("Canvas",3.1,3.17,6.2,.45,.075,2.24)
w("Edge",3.1,2.96,6.2,.038,.09,2.24)
for i in range(6):
    w("Shade",.12+i*1.19,3.5,.046,.06,1.2,1.68,pitch=.31)
w("Stone",3.12,6.27,6.28,.14,.23,.08)

# Right storefront joins the mosque annex along its actual partition.
ann=json.loads((root/'src/map/mosqueAnnex.json').read_text())
points=[world([*p,0]) for p in [ann["footprint"][1],[126.9148523979,37.5130355867],
                               [126.9148979563,37.5130699684],ann["footprint"][2]]]
def plan(p): return (p.dot(along),p.dot(inside))
r=wall("East",plan(points[0]),plan(points[1]))
width=(points[1]-points[0]).length
h=ann["heightM"]
def prism(group,pts,z0,z1,mat):
    top=[p+z1*Z for p in pts]
    face(group,mat,top)
    for i,p in enumerate(pts):
        q=pts[(i+1)%len(pts)]
        axis=(q-p).normalized()
        quad=[p+z0*Z,q+z0*Z,q+z1*Z,p+z1*Z]
        face(group,mat,quad,[(v.dot(axis)/2.24,v.z/2.24) for v in quad])
prism("East",points,0,h-.18,"Masonry")
prism("East",points,h-.18,h-.026,"Blue")
for i in range(27):
    t=(i+.5)/27
    p=points[0].lerp(points[1],t)
    q=points[3].lerp(points[2],t)
    d=along*.018
    prism("East",[p-d,p+d,q+d,q-d],h-.026,h,"Blue")
r("Blue",width/2,h-.103,width,.154,.18,.09)
r("Trim",width/2,4.66,width,.47,.16,.08)
r("Frame",width/2,4.95,width,.12,.25,.1)
r("Edge",width/2,.09,width,.18,.51,.22)
r("Stone",1.07,1.59,1.16,2.88,.11,.08)
r("Trim",1.07,1.59,1,2.73,.075,.16)
r("Frame",.66,1.4,.052,.24,.08,.21)
panes(r,4.17,1.63,3.76,2.88,4)
r("Blue",4.17,3.85,4.06,1.03,.17,.09)
r("Trim",4.17,3.86,3.92,.86,.04,.2)
for i in range(6):
    r("Blue",3.1+i*.43,3.86,.19,.19,.034,.24,angle=.785)
r("Blue",4.17,3.23,4.11,.09,.81,.39,pitch=.12)
for x in [2.45,3.37,4.95,5.87]:
    r("Blue",x,1.55,.09,2.8,.07,.2)

# Opposite three-storey row and its roof volumes.
native("South","41920213.json")
o=wall("South",(-2.82,-7.33),(-14.16,-7.48))
o("Stone",5.67,1.83,11.34,3.66,.11,.06)
for x in [.08,3.66,7.31,11.24]:
    o("Stone",x,1.73,.21,3.46,.36,.17)
    o("Rose",x,6.82,.18,6.15,.19,.09)
for z in [3.69,9.88]:
    o("Trim",5.67,z,11.43,.13,.29,.12)
for i,x in enumerate([1.86,5.48,9.26]):
    panes(o,x,1.5,3.18,2.69,4,.12)
    o(["Blue","Edge","Trim"][i],x,3.22,3.55,.82,.27,.22)
    o("Sign"+str(i),x,3.22,3.49,.77,.02,.369)
    o("Frame",x+.48,1.47,.064,2.63,.06,.32)
    for z in [5.06,8.14]:
        panes(o,x,z,2.31,1.42,3)
# Continue the upper trim around the exposed chamfer beside the cross street.

for a,b in [((-.58,-11.36),(-2.82,-7.33)),((-1.15,-15.57),(-.58,-11.36)),((-14.16,-7.48),(-13.9,-14.12))]:
    side=wall("South",a,b)
    length=math.dist(a,b)
    for level in (3.69,9.88):
        side("Trim",length/2,level,length+.05,.13,.25,.096)
    side("Stone",length/2,.29,length,.56,.12,.065)
    side("Grey",.21,4.94,.09,9.8,.12,.22)
for x in [3.39,7.1]:
    o("Grey",x,4.86,.091,9.61,.108,.27)
for x in [2.57,6.75,10.45]:
    o("Stone",x,.54,.88,.67,.49,.46)
    for i in range(6):
        o("Shade",x,.34+i*.076,.7,.026,.035,.71)

# Narrow drainage strips, yellow edge lines and potted shrubs.
lane=wall("Lane",(-16,0),(15,0))
for x,length,y in [(15,30,.59),(7.5,11.1,6.94)]:
    lane("Edge",x,.012,length,.052,.44,y)
    lane("Ochre",x,.022,length,.022,.087,y+(.31 if y<1 else -.31))
    for i in range(int(length/1.22)):
        lane("Shade",x-length/2+i*1.22,.041,.017,.008,.41,y)
for x in [1,6.8,14,23,29]:
    lane("Shade",x,.041,.6,.014,.31,.58)
    for i in range(8):
        lane("Edge",x-.25+i*.071,.05,.023,.01,.29,.58)
def ring(x,y,z,r,n=9):
    return [along*(x+r*math.cos(i*math.tau/n))+inside*(y+r*math.sin(i*math.tau/n))+Z*z for i in range(n)]
for i,x in enumerate([-15.61,-14.93,-11.6,-10.86,-10.2,13.51]):
    y=-.78
    radius=.24+.034*(i%3)
    low=ring(x,y,.04,radius*.7)
    lip=ring(x,y,.46,radius)
    for j in range(9):
        face("Lane",["Clay","Frame","Blue"][i%3],[low[j-1],low[j],lip[j],lip[j-1]])
    face("Lane","Soil",lip)
    for j in range(5):
        p=x+.14*math.cos(j*2.4)
        q=y+.14*math.sin(j*2.4)
        z=.65+.093*j+.064*(i%3)
        belt=ring(p,q,z,radius*.81,6)
        for k2 in range(6):
            face("Lane","Leaf",[belt[k2],belt[k2-1],along*x+inside*y+Z*.43])
            face("Lane","Bud" if (j+k2)%4==0 else "Leaf",
                 [belt[k2-1],belt[k2],along*p+inside*q+Z*(z+.3)])

for name,records in parts.items():
    mesh = bpy.data.meshes.new(name)
    points,faces = [],[]
    keys = list(dict.fromkeys(row[0] for row in records))
    for mat,vs,uv in records:
        faces.append(tuple(range(len(points),len(points)+len(vs))))
        points.extend(vs)
    mesh.from_pydata(points,[],faces)
    for key in keys:
        mesh.materials.append(materials[key])
    layer=mesh.uv_layers.new()
    for poly,(mat,vs,uv) in zip(mesh.polygons,records):
        poly.material_index=keys.index(mat)
        for j,coord in zip(poly.loop_indices,uv):
            layer.data[j].uv=coord
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    obj['part']=name
    obj['source']={"West":"41920990","South":"41920213","East":"41920798 partial","Lane":"Roadview interpretation"}[name]
    obj.select_set(True)

bpy.context.view_layer.update()
out=root/'public/models/mosque/singil-lane.glb'
assert bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',use_active_scene=True,
    use_selection=True,export_extras=True,export_yup=True)=={'FINISHED'}
bpy.data.libraries.write(str(root/'blender/scenes/singil-lane.blend'),{scene},fake_user=True)
bpy.context.window.scene=previous
result={'objects':len(parts),'size':out.stat().st_size,'scene':scene.name}

