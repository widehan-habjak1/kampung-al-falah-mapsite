"""PKAF exterior. Run via Blender Lab MCP with PKAF_ROOT set to checkout.
All trim dimensions are visual interpretations in metres, not measurements.
"""
import bpy, json, math
from pathlib import Path
from mathutils import Vector

root = Path(PKAF_ROOT)
data = json.loads((root / "src/map/mosqueLod4.json").read_text())
# Use a new isolated scene even when a previous revision is open.
scene = bpy.data.scenes.new("PKAF Al-Falah")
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
        m.node_tree.links.new(t.outputs['Color'], shader.inputs['Base Color'])
    materials[name] = m

finish("Masonry","ad624c","brick.png")
finish("AlFalahSign","257789","sign.png")
finish("AlFalahSignAnnex","ffffff","annex.png")
finish("BlueRoof","437e9b")
finish("CISS","ffffff","../../../public/assets/ciss.jpg")
for key, color in dict(Limestone="e4d8bd", Shadow="413c39", Metal="879b93",
                       Roof="79ad96", Glazing="477283", Linen="adc4bd",
                       Plinth="84756c", Door="eeeae0", Steel="343b40", Silver="bec6c6", Ivory="f7f1e3", Canvas="e3cf9c", Bronze="d6a55d").items():
    finish(key,color)

# Local Blender X east, Y north. Detail coordinates along and into street face.
lon, lat = data['origin']
k = 6378137 * math.cos(math.radians(lat))
def merc(y):
    return math.log(math.tan(math.pi/4+math.radians(y)/2))
verts = [Vector((k*math.radians(a-lon),k*(merc(b)-merc(lat)),z))
         for a,b,z in data['positions']]
along = Vector((.68,-.733,0)).normalized()
inside = Vector((-along.y,along.x,0))
Z = Vector((0,0,1))
parts = {}
def face(group, material, vs, uv=None):
    if uv is None:
        uv = [(0,0)]*len(vs)
    parts.setdefault(group,[]).append((material,vs,uv))

ix = data['indices']
for i in range(0,len(ix),3):
    vs = [verts[j] for j in ix[i:i+3]]
    a,b,c = vs
    normal = (b-a).cross(c-a).normalized()
    axis = Z.cross(normal).normalized()
    material = ("Limestone" if min(v.z for v in vs)>8.5 and max(v.z for v in vs)>8.6
                else "Roof" if normal.z>.7 else "Plinth" if normal.z<-.7 else "Masonry")
    face("PKAF_Mosque_41920581",material,vs,
         [(v.dot(axis)/2.24,v.z/2.24) for v in vs])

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
    for z,h,d,mat in [(.23,.44,.065,"Plinth"),(.48,.07,.09,"Limestone"),
                      (7.62,.06,.105,"Shadow"),(7.74,.18,.19,"Ivory"),
                      (8.51,.065,.19,"Metal")]:
        if group in ("Bay","Annex"):
            continue
        box(mat,length/2,z,length+.025,h,d,.025)
    return box,length

def opening(box,x,z,w,h,count,bars=False):
    box("Shadow",x,z,w+.14,h+.16,.1,.052)
    for i in range(count):
        px = x-w/2+w/count*(i+.5)
        box("Glazing",px,z,w/count-.042,h,.035,.119)
        box("Linen",px,z-.09,w/count-.095,h-.26,.017,.144)
        for j in [-1,0,1]:
            box("Metal",px+j*w/count*.22,z-.09,.014,h-.26,.013,.161)
    for y in [z-h/2,z+h/2]:
        box("Shadow",x,y,w+.13,.065,.075,.139)
    box("Limestone",x,z-h/2-.085,w+.26,.083,.23,.081)
    if bars:
        for i in range(9):
            box("Shadow",x+w*(i/8-.5),z,.024,h+.06,.024,.21)
        box("Shadow",x,z,w,.036,.024,.21)

def entry(box,x):
    box("Shadow",x,1.14,1.18,2.20,.085,.05)
    box("Door",x,1.14,1.05,2.08,.045,.115)
    box("Glazing",x,2.48,1.08,.42,.05,.06)
    for i in range(6):
        box("Shadow",x-.5+i*.2,2.48,.025,.46,.05,.1)
    box("Bronze",x+.39,1.13,.09,.09,.085,.17)
    box("Limestone",x,.085,1.32,.17,.4,.16)

f,w = wall("Street",(-9.51,-.26),(.02,-.11))
entry(f,1.08)
opening(f,2.75,3.08,1.49,1.5,2)
opening(f,5.66,3.08,2.86,1.55,4)
opening(f,8.13,3.08,1.29,1.49,2,True)
opening(f,2.41,6.93,1.94,1.58,3,True)
opening(f,5.69,6.93,2.88,1.58,4)
f("Ivory",9.18,2.29,.12,4.58,.13,.18)
f("Shadow",5.91,5.36,6.33,1.13,.24,.17)
f("AlFalahSign",5.91,5.36,6.23,1.035,.018,.301)
# Singil-ro 60da-gil 21. The low entrance has its own mesh.
wall("Street",(.018,-.110),(-.049,.463))
s,v = wall("Return",(-.05,.46),(4.20,.53))
s("Steel",1.28,6.88,1.34,1.28,.09,.06)
for i in range(4):
    s("Glazing",.80+i*.32,6.88,.28,1.17,.035,.13)
s("Ivory",2.65,6.84,1.01,1.53,.11,.07)
s("Silver",2.65,6.84,.87,1.42,.05,.15)
mid,_ = wall("Bay",(.02,-.11),(4.16,-.16))
# Return the brick jambs to the recessed base, behind the projecting bay.
for x,width in [(.074,.148),(3.24,1.66)]:
    mid("Masonry",x,1.16,width,2.32,.72,-.348)
    mid("Plinth",x,.18,width,.36,.065,.035)
# Street grille and inset threshold
mid("Plinth",1.26,.085,2.32,.17,.95,-.20)
mid("Steel",1.26,2.05,2.23,3.92,.72,-.30)
for i in range(6):
    mid("Silver",.17+i*.436,2.06,.035,3.84,.053,.1)
for i in range(31):
    mid("Metal",1.26,.17+i*.126,2.22,.022,.031,.132)
mid("Bronze",1.32,1.76,.038,.36,.064,.17)
# Quarter-cylinder canopy with rolled edge and four ribs
step = math.pi/20
for i in range(10):
    t = (i+.5)*step
    for x,width,radius,mat in [(1.24,2.52,.46,"Canvas")]+[(j*.82,.043,.487,"Ivory") for j in range(4)]:
        mid(mat,x,4.03+radius*math.cos(t),width,.038,radius*step*1.01,
            .09+radius*math.sin(t),pitch=t)
mid("Silver",1.24,4.03,2.58,.05,.05,.57)
mid("Ivory",1.9,4.59,4.53,.12,.14,.18)
mid("Ivory",3.99,6.15,.088,3.2,.09,.16)
mid("Ivory",3.99,7.74,.088,.09,.84,-.21)
# Projecting CIS notice case
for x in [2.95,3.86]:
    mid("Steel",x,1.24,.052,2.42,.075,.12)
mid("Silver",3.405,2.93,1.23,1.27,.22,.14)
mid("CISS",3.405,2.93,1.11,1.11,.018,.26)
mid("Ivory",3.405,3.59,1.32,.047,.36,.16)
mid("Limestone",2.07,6.06,4.23,.105,.22,.031)
# Balcony guard and narrow steel stair up to roof
for i in range(10):
    mid("Silver",1.8+i*.255,6.43,.037,.68,.04,.013)
mid("Silver",2.945,6.78,2.35,.052,.05,.013)
# Last tread and landing finish flush with the native roof.
dx,dz = 1.74,2.455
mid("Steel",.02,8.5305,.16,.049,.52,-.31)
for i in range(12):
    mid("Steel",1.84-dx*(i+.5)/12,6.1+dz*(i+1)/12-.0245,.18,.049,.52,-.31)
for off in [-.045,-.575]:
    for rise in [.03,.65]:
        mid("Steel",.97,6.10+dz/2+rise,math.hypot(dx,dz),.066,.047,off,
            angle=-math.atan2(dz,dx))
    for i in range(5):
        mid("Steel",1.84-dx*i/4,6.46+dz*i/4,.041,.68,.045,off)
    mid("Steel",.00,9.21,.23,.045,.047,off)
    mid("Steel",-.10,8.88,.045,.68,.047,off)
# The far wall is occluded. Carry the visible masonry and cornice around it.
for name,a,b in [('SouthEast',(4.20,.53),(4.02,5.41)),
                 ('Rear',(4.02,5.41),(-9.54,5.62)),
                 ('NorthWest',(-9.54,5.62),(-9.51,-.26))]:
    wall(name,a,b)

# The white entrance occupies only the first storefront of a shared row.
annex = json.loads((root / "src/map/mosqueAnnex.json").read_text())
def plan(point):
    a,b = point
    v = Vector((k*math.radians(a-lon), k*(merc(b)-merc(lat)), 0))
    return (v.dot(along),v.dot(inside))
a,b,c,d = map(plan,annex["footprint"])
gate,width = wall("Annex",a,b)
# Preserve the skew between the adjacent LoD4 front and rear edges.
outline = [along*x+inside*y for x,y in (a,b,c,d)]
def slab(plan,mat,lower,upper):
    bottom = [p+Z*lower for p in plan]
    top = [p+Z*upper for p in plan]
    face("Annex",mat,top)
    face("Annex",mat,bottom[::-1])
    for i in range(4):
        j = (i+1)%4
        axis = (plan[j]-plan[i]).normalized()
        points = [bottom[i],bottom[j],top[j],top[i]]
        face("Annex",mat,points,[(v.dot(axis)/2.24,v.z/2.24) for v in points])

h = annex["heightM"]
cx = width/2
slab(outline,"Masonry",0,h-.18)
slab(outline,"BlueRoof",h-.18,h-.026)
gate("BlueRoof",cx,h-.103,width,.154,.18,.09)
delta = (outline[1]-outline[0]).normalized()*.018
for i in range(14):
    t = (i+.5)/14
    front = outline[0].lerp(outline[1],t)
    back = outline[3].lerp(outline[2],t)
    slab([front-delta,front+delta,back+delta,back-delta],"BlueRoof",h-.026,h)
gate("Steel",cx,h-.19,width,.11,.22,.085)
gate("Ivory",cx,4.67,width,.42,.085,.061)
gate("Silver",cx,4.43,width,.095,.17,.084)
gate("Plinth",cx,.073,width,.146,.43,.16)
gate("Steel",cx,2.25,3.12,4.24,.13,.084)
gate("AlFalahSignAnnex",cx,2.25,2.96,4.18,.02,.167)
# Stainless jambs and header, raised door frame and push bar
for x in [cx-1.515,cx+1.515]:
    gate("Silver",x,2.24,.082,4.25,.19,.21)
for x in [cx-.525,cx+.525]:
    gate("Steel",x,1.64,.056,2.96,.069,.214)
    gate("Silver",x,1.64,.027,2.96,.034,.26)
for z in [.175,2.865,3.14,4.34]:
    gate("Silver",cx,z,1.04 if z==2.865 else 3.11,.059,.1,.22)
gate("Metal",cx,3.255,3.1,.183,.26,.24)
gate("Steel",cx,3.166,3.14,.034,.31,.25)
gate("Steel",cx-.433,1.38,.092,.32,.084,.236)
gate("Silver",cx-.14,1.38,.66,.052,.053,.31)
gate("Limestone",cx,.078,1.16,.156,.58,.31)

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
    obj['source']=data['tileUrl'] if name.startswith('PKAF') else 'KAF interpretation'
    obj['category']='mosque'
    obj.select_set(True)

bpy.context.view_layer.update()
out=root/'public/models/mosque/al-falah.glb'
assert bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',use_active_scene=True,
    use_selection=True,export_extras=True,export_yup=True)=={'FINISHED'}
bpy.data.libraries.write(str(root/'blender/scenes/al-falah.blend'),{scene},fake_user=True)
result={'objects':len(parts),'size':out.stat().st_size,'scene':scene.name}

