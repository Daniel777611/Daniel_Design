import * as THREE from 'three';
import {texture} from './dusk-sky.js';

// The exported UE yard uses one material slot per finish. Project metre-scale
// coordinates on each face so the grain is continuous across the different bays.
function yardFinishes(buildings) {
  // texture, span (m), diffuse, relief, metalness
  const finish={
    '8c6043':['weathered_planks',2.85,0xcfa98a,.029,0],
    '3c4a46':['roof_slates_02',4.2,0x93989c,.042,.22],
    '594741':['roof_slates_02',3.2,0xb39681,.052,.05],
    'aaaba1':['weathered_planks',3.5,0xe7e7db,.009,0],
    'd2cabb':['rough_wood',2.2,0xf8f1dc,.015,0],
    'abbbbe':['rock_face_03',5.1,0xc0b7a6,.046,0],
    '625c51':['forest_ground_04',4.3,0xbaa891,.025,0],
  };
  buildings.traverse(mesh=>{
    if(!mesh.isMesh)return;
    mesh.castShadow=mesh.receiveShadow=true;
    const slot=mesh.material.name.replace('Yard_Material_','');
    if(slot==='57717a'){
      mesh.material=new THREE.MeshStandardMaterial({color:0x354048,roughness:.18,
        emissive:0xffb669,emissiveIntensity:.082,metalness:.52});
      return;
    }
    if(!finish[slot])return;
    const [name,span,color,bumpScale,metalness]=finish[slot];
    const map=texture(name);
    const {position,uv,normal}=mesh.geometry.attributes;
    for(let i=0;i<position.count;i++) {
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
      const horizontal=Math.abs(normal.getY(i))>.65;
      const wall=Math.abs(normal.getX(i))>.65 ? z : x;
      uv.setXY(i,(horizontal ? x : wall)/span,(horizontal ? z : y)/span);
    }
    uv.needsUpdate=true;
    mesh.material=new THREE.MeshStandardMaterial({name:mesh.material.name,map,color,bumpMap:map,
      bumpScale,metalness,roughness:metalness>.1?.58:.88});
  });
}


const garage = {x:-8.5,z:3.6,w:15,d:11,h:4.7};
const office = {x:8.65,z:-5.5,w:11,d:7,h:3.15};
const farmhouse = {x:10.2,z:7.35,w:11.7,d:8.2,h:4.18};

export function addFarmBuildings(scene, yard, roadZ, gravel, nativeBuildings) {
  const blocks = [garage,office,farmhouse].map(({x,z,w,d})=>({x:yard.x+x,z:yard.z+z,halfWidth:w/2,halfDepth:d/2}));
  if (nativeBuildings) {
    yardFinishes(nativeBuildings);
    scene.add(nativeBuildings);
    return blocks;
  }
  const group = new THREE.Group();
  group.name = 'Farm service yard, garages, office and farmhouse';
  group.position.set(yard.x, yard.y, yard.z);
  group.rotation.y = yard.yaw;
  scene.add(group);

  const material = (color, roughness = .85, metalness = 0) => new THREE.MeshStandardMaterial({color, roughness, metalness});
  const siding = material(0xaaaba1);
  const whitewash = material(0xd2cabb);
  const timber = material(0x8c6043);
  const workshopRoof = material(0x3c4a46, .64, .38);
  const houseRoof = material(0x594741, .83);
  const roofTrim = material(0x454b43, .83, .2);
  const door = material(0x69726d, .69, .3);
  const seam = material(0x434843, .74, .28);
  const concrete = material(0x969187, .96);
  const pavement = material(0x625c51, .98);
  const trim = material(0xd4d1c6);
  const black = material(0x282b29);
  const glass = new THREE.MeshPhysicalMaterial({color:0x57717a, roughness:.24, metalness:.18, clearcoat:.65});
  const gravelTint = material(0xabbbbe, .98);
  if (gravel) {
    gravelTint.map = gravel.map;
    gravelTint.bumpMap = gravel.bumpMap;
    gravelTint.bumpScale = .08;
  }

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const boxes = new Map();
  function box(type, x, y, z, w, h, d) {
    if (!boxes.has(type)) boxes.set(type, []);
    boxes.get(type).push({x,y,z,w,h,d});
  }

  function slab(type, w, d, x, z, y = .035, repeat = 1) {
    const geometry = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
    const uv = geometry.attributes.uv;
    for (let index=0;index<uv.count;index++) uv.setXY(index,uv.getX(index)*repeat,uv.getY(index)*repeat);
    const mesh = new THREE.Mesh(geometry, type);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  function shell(x,z,w,d,h,rise,wall,roof) {
    box(concrete,x,.17,z,w+.36,.34,d+.36);
    box(wall,x,h/2+.25,z,w,h,d);
    const eaves = h + .25;
    const gable = new THREE.Shape();
    gable.moveTo(-d/2,0);
    gable.lineTo(d/2,0);
    gable.lineTo(0,rise);
    gable.closePath();
    const geometry = new THREE.ExtrudeGeometry(gable,{depth:w,bevelEnabled:false});
    geometry.rotateY(Math.PI/2);
    const gables = new THREE.Mesh(geometry,wall);
    gables.position.set(x-w/2,eaves,z);
    gables.castShadow = true;
    gables.receiveShadow = true;
    group.add(gables);

    const slope = Math.atan2(rise,d/2);
    const rafters = Math.hypot(rise,d/2) + .5;
    for (const side of [-1,1]) {
      const roofGeometry = new THREE.BoxGeometry(w+.85,.16,rafters);
      const roofPane = new THREE.Mesh(roofGeometry,roof);
      roofPane.position.set(x,eaves+rise/2-.035,z+side*(d/4+.18));
      roofPane.rotation.x = side*slope;
      roofPane.castShadow = true;
      roofPane.receiveShadow = true;
      group.add(roofPane);
      const ribGeometry = new THREE.BoxGeometry(.028,.032,rafters);
      for (let cx = x-w/2-.22; cx <= x+w/2; cx += .68) {
        const rib = new THREE.Mesh(ribGeometry,roofTrim);
        rib.position.set(cx,roofPane.position.y+.093,roofPane.position.z);
        rib.rotation.x = roofPane.rotation.x;
        group.add(rib);
      }
      box(roofTrim,x,eaves-.01,z+side*(d/2+.41),w+.84,.16,.22);
    }
    box(roofTrim,x,eaves+rise+.065,z,w+.92,.14,.24);
  }

  function pane(x,y,z,w,h) {
    box(black,x,y,z,w+.16,h+.16,.11);
    box(glass,x,y,z-.065,w,h,.035);
    box(trim,x,y,z-.09,.064,h,.044);
    box(trim,x,y,z-.09,w,.064,.044);
    box(trim,x,y-h/2-.04,z-.13,w+.21,.075,.22);
  }

  function label(text,x,y,z,w) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#34453c';
    ctx.fillRect(0,0,512,96);
    ctx.fillStyle = '#ece9d9';
    ctx.font = '600 45px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text,256,51);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(w,w*96/512),new THREE.MeshStandardMaterial({map,roughness:.84}));
    sign.rotation.y = Math.PI;
    sign.position.set(x,y,z);
    group.add(sign);
  }

  const driveX = -5;
  const roadEdge = roadZ(yard.x+driveX) - yard.z + 3.2;
  const gateY = -yard.depth / 2 + .6;
  if (roadEdge < gateY) slab(pavement,6.5,gateY-roadEdge,driveX,(roadEdge+gateY)/2,.045);
  slab(gravelTint,yard.width-.8,yard.depth-.6,0,0,.035,8);
  slab(concrete,16.8,4,-8.5,-4.1,.047);

  shell(garage.x,garage.z,garage.w,garage.d,garage.h,1.56,siding,workshopRoof);
  const garageFront = garage.z-garage.d/2;
  for (let x = garage.x-7.1; x <= garage.x+7.3; x += .44) {
    box(trim,x,2.65,garageFront-.013,.028,4.55,.033);
  }
  for (const x of [garage.x-3.55,garage.x+3.55]) {
    box(seam,x,1.98,garageFront-.044,5.95,3.75,.15);
    box(door,x,1.95,garageFront-.13,5.66,3.54,.074);
    for (let y=.42;y<3.65;y+=.26) box(seam,x,y,garageFront-.174,5.62,.028,.024);
    for (const offset of [-1.65,0,1.65]) box(glass,x+offset,2.94,garageFront-.18,1.13,.26,.03);
    box(black,x,1.03,garageFront-.186,.28,.09,.05);
    for (const offset of [-3.08,3.08]) box(timber,x+offset,.45,garageFront-.8,.13,.9,.13);
  }
  label('EQUIPMENT GARAGE',garage.x,4.37,garageFront-.13,4.45);

  shell(office.x,office.z,office.w,office.d,office.h,1.13,timber,workshopRoof);
  const officeFront = -9;
  slab(concrete,11.4,1.65,8.65,-9.78,.075);
  pane(5.75,1.93,officeFront-.02,1.9,1.22);
  pane(11.75,1.93,officeFront-.02,2.18,1.22);
  box(roofTrim,8.55,1.23,officeFront-.055,1.06,2.18,.12);
  box(glass,8.55,1.72,officeFront-.132,.74,.92,.05);
  box(trim,8.91,1.13,officeFront-.15,.14,.05,.06);
  box(workshopRoof,8.65,2.63,officeFront-.45,4.2,.14,1.1);
  label('FARM OFFICE',8.65,2.95,officeFront-.11,2.85);

  shell(farmhouse.x,farmhouse.z,farmhouse.w,farmhouse.d,farmhouse.h,1.66,whitewash,houseRoof);
  const houseFront = 3.25;
  pane(6.65,1.85,houseFront-.04,1.5,1.36);
  pane(13.5,1.85,houseFront-.04,1.5,1.36);
  pane(10.2,3.47,houseFront-.04,1.1,.77);
  box(timber,10.2,1.23,houseFront-.058,1.12,2.05,.12);
  box(houseRoof,10.2,2.69,houseFront-.48,3.85,.16,1.22);
  box(trim,8.47,1.4,houseFront-.98,.12,2.44,.12);
  box(trim,11.93,1.4,houseFront-.98,.12,2.44,.12);
  box(concrete,10.2,.15,houseFront-.68,3.93,.3,1.74);
  box(timber,13.48,5.96,8.26,.63,2.12,.67);
  box(black,13.48,7.03,8.26,.74,.11,.78);

  // Yard fence and wheel stops leave the driveway free for equipment.
  for (const [start,end] of [[-17.2,-9.0],[-1.7,17.2]]) {
    for (let x=start;x<=end;x+=2.45) box(timber,x,.56,gateY,.12,1.12,.13);
    for (const y of [.42,.82]) box(timber,(start+end)/2,y,gateY,end-start,.088,.08);
  }
  for (let x=2.8;x<=15;x+=3.05) box(trim,x,.062,.49,.085,.02,2.9);
  for (const x of [-15.2,16.05]) box(timber,x,.58,-8.1,.13,1.16,.14);

  const placement = new THREE.Object3D();
  for (const [kind,items] of boxes) {
    const mesh = new THREE.InstancedMesh(unitBox,kind,items.length);
    for (const [index,item] of items.entries()) {
      placement.position.set(item.x,item.y,item.z);
      placement.scale.set(item.w,item.h,item.d);
      placement.updateMatrix();
      mesh.setMatrixAt(index,placement.matrix);
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  return blocks;
}
