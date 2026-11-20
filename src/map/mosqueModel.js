import * as THREE from 'three';

// Dimensions transcribed from the user's Planner 5D screenshots (2026-10-21).
// Wall thickness, furniture sizes and per-storey height are visual approximations.
export const MOSQUE_PLAN = {
  floors: [
    {level:1, length:14.52, depth:5.28, leftDepth:4.97, wardrobeLength:3.87, wardrobeDepth:1.16},
    {level:2, length:14.9, depth:5.86, kitchenLength:4.22, serviceWidth:1.05},
  ],
  totalHeightM:5,
  heightSource:'Previous user assumption; not supplied in the floor plans',
};
function texture(draw) {
  const c=document.createElement('canvas');c.width=c.height=512;
  draw(c.getContext('2d'));
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;return t;
}
function carpet(red) {
  return texture(ctx=>{
    ctx.fillStyle=red?'#772e36':'#547c47';ctx.fillRect(0,0,512,512);
    for(let x=0;x<512;x+=8){ctx.fillStyle=red?['#cfab83','#4c3834','#ac625c'][x%3]:'#648653';ctx.fillRect(x,0,1,512);}
    if(red){ctx.fillStyle='#e2c69a';ctx.fillRect(0,0,512,4);ctx.fillRect(0,504,512,4);}
  });
}
export function createMosqueFloor(level=1) {
  const plan=MOSQUE_PLAN.floors[level-1], group=new THREE.Group();
  group.name=`Masjid Al-Falah · lantai ${level}`;
  const L=plan.length,D=plan.depth,H=2.5;
  const material=color=>new THREE.MeshStandardMaterial({color,roughness:.86});
  function box(w,h,d,x,y,z,color,map) {
    const mat=material(color);if(map)mat.map=map;
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
    mesh.position.set(x-L/2,y,z-D/2);group.add(mesh);return mesh;
  }
  function area(w,d,x,z,color,map) {return box(w,.055,d,x,.035,z,color,map);}
  const red=carpet(true),green=carpet(false);
  red.repeat.set(10,1);green.repeat.set(4,2);
  const tile=texture(ctx=>{ctx.fillStyle='#dbb980';ctx.fillRect(0,0,512,512);ctx.strokeStyle='#f7e4bd';ctx.lineWidth=8;for(let x=0;x<512;x+=128)for(let y=0;y<512;y+=128){ctx.strokeRect(x,y,128,128);ctx.beginPath();ctx.moveTo(x+64,y+12);ctx.lineTo(x+116,y+64);ctx.lineTo(x+64,y+116);ctx.lineTo(x+12,y+64);ctx.closePath();ctx.stroke();}});
  tile.repeat.set(3,3);
  const floorPoints=level===1?[[0,.31],[L,0],[L,D],[0,D]]:[[0,0],[9.45,.3],[L,.3],[L,D],[0,5.65]];
  const shape=new THREE.Shape(floorPoints.map(([x,z])=>new THREE.Vector2(x-L/2,z-D/2)));
  const geometry=new THREE.ShapeGeometry(shape);geometry.rotateX(Math.PI/2);
  const uv=geometry.attributes.uv,pos=geometry.attributes.position;
  for(let i=0;i<uv.count;i++)uv.setXY(i,(pos.getX(i)+L/2)/L,(pos.getZ(i)+D/2)/D);
  const floor=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({map:level===1?red:green,side:THREE.DoubleSide,roughness:1}));floor.position.y=.06;group.add(floor);
  box(L+.18,.15,D+.18,L/2,-.075,D/2,'#aaa69c');
  // Front/right walls are lowered only for the cutaway viewer.
  box(L,H,.14,L/2,H/2,.2,'#ebe4da');
  box(.14,H,D,0,H/2,D/2,'#eee8df');
  box(L,.55,.14,L/2,.275,D,'#985747');
  box(.14,.55,D,L,.275,D/2,'#985747');
  function partitionX(x,z1,z2,h=H) {box(.13,h,z2-z1,x,h/2,(z1+z2)/2,'#eee7df');}
  function partitionZ(z,x1,x2,h=H) {box(x2-x1,h,.13,(x1+x2)/2,h/2,z,'#eee7df');}
  function cabinet(x,z,w=1.0){box(w,.8,.4,x,.45,z,'#996139');box(.035,.22,.04,x+w*.25,.5,z+.23,'#d6c6a0');}
  function chair(x,z){box(.44,.08,.44,x,.48,z,'#414743');box(.44,.45,.08,x,.71,z-.22,'#414743');for(const dx of [-.17,.17])for(const dz of [-.17,.17])box(.035,.45,.035,x+dx,.23,z+dz,'#343938');}
  function desk(x,z,w=1.3,d=.65){box(w,.09,d,x,.79,z,'#c99764');for(const dx of [-w*.4,w*.4])box(.07,.74,.5,x+dx,.38,z,'#525650');}
  function window(x,z,w=1.5){box(w,1.12,.08,x,1.6,z,'#c3d6d2');for(const dx of [-w/2,0,w/2])box(.05,1.18,.12,x+dx,1.6,z+.02,'#f0eee4');}
  if(level===1){
    area(3.87,1.16,1.935,.89,'#668b48');
    partitionZ(1.47,0,3.87);partitionX(3.87,.31,.55);partitionX(3.87,1.3,1.47);
    // Door opening into the wardrobe and a slim open door leaf.
    box(.06,2,.8,3.58,1,.93,'#d7ddd3').rotation.y=-.8;
    box(1.6,.18,.28,7.4,1.25,.43,'#9e6740');
    for(const [x,w] of [[10.1,.42],[10.75,.82],[11.6,.8]])cabinet(x,.47,w);
    for(let i=0;i<13;i++)box(1.08,.07,.19,L-.72,.19+i*.178,3.87-i*.18,'#bc905e');
    box(1.12,.12,.62,L-.72,.13,4.15,'#b08453');
    for(const x of [1.7,5.4,9.2])window(x,.27,2.0);
  } else {
    const split=4.42,kitchen=9.45,service=13.78;
    // Left office and bedroom, with real openings instead of solid partitions.
    partitionX(split,.13,.9);partitionX(split,2.05,4.4);partitionX(split,5.45,D);
    partitionZ(3.76,0,split);
    desk(2.6,2.0,1.65,.83);
    for(const [x,z] of [[1.6,2],[3.65,2],[2.15,1.15],[3.05,1.15],[2.15,2.9],[3.05,2.9]])chair(x,z);
    for(let i=0;i<3;i++)box(.4,.45,.38,.4+i*.68,.25,.5,'#8a3034');
    box(1.94,.42,1.17,1.2,.26,4.65,'#b88c5d');box(1.8,.15,1.06,1.2,.53,4.65,'#357c80');
    box(.5,.12,.85,.65,.66,4.65,'#84b4b1');cabinet(.2,5.35,.4);
    for(const x of [5.85,7.75]){desk(x,5.4,1.3,.65);box(.5,.35,.08,x,1.01,5.35,'#454b4c');box(.45,.29,.04,x,1.02,5.29,'#d7e7df');}
    box(1.7,.16,.28,7.8,1.35,.52,'#9e6740');
    box(2.65,.045,.07,7.5,2.34,2.6,"#777b72");
    for(const x of [6.4,8.6])box(.035,.16,.035,x,2.43,2.6,"#777b72");
    for(let i=0;i<5;i++){const shade=new THREE.Mesh(new THREE.ConeGeometry(.18,.2,16),material('#75bd40'));shade.position.set(6.4+i*.55-L/2,2.1,2.6-D/2);group.add(shade);}
    area(service-kitchen,4.65,(kitchen+service)/2,2.57,'#ffffff',tile);
    area(5.09,.77,12.1,5.45,'#c8aa7b');
    for(const [x,w] of [[10.05,.42],[10.75,.8],[11.62,.8]])cabinet(x,.55,w);
    box(2.9,.9,.58,11.22,.5,4.75,'#443b38');box(2.96,.07,.64,11.22,.99,4.75,'#d6c5ad');
    box(1.07,.96,.52,9.45,.51,3.1,'#dddcd2');for(const z of [2.0,2.9,3.8])chair(8.9,z);
    partitionX(service,.3,1.9);partitionX(service,3.83,4.1);partitionX(service,4.9,D);
    partitionZ(1.9,service,L);partitionZ(3.83,service,L);partitionZ(5.05,9.45,12.75);
    area(1.05,1.6,14.34,1.08,'#66472d');area(1.05,1.93,14.34,2.86,'#eeeeeb');area(1.05,1.09,14.34,4.4,'#8b6b55');
    box(.46,.42,.66,14.42,.3,4.42,'#f0f0e7');box(.47,.67,.16,14.42,.48,4.05,'#f0f0e7');
    box(.5,.75,.42,14.4,.43,5.5,'#f2f1e9');box(.32,.04,.26,14.4,.83,5.5,'#9ab4b2');
    for(const x of [1.8,5.6,8])window(x,D-.04,1.45);
  }
  group.userData={level,planSource:'User Planner 5D screenshots, 2026-10-21',lengthM:L,depthM:D,heightAssumed:true};
  return group;
}
