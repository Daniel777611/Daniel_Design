import * as T from 'three';
import {mergeGeometries} from '../vendor/three/BufferGeometryUtils.js';

// Dimensions in metres. Share the riverbank mesh with the authoring level.
export function cabinParts() {
  const batches = new Map();
  function add(kind,geo,x,y,z,rx=0,ry=0,rz=0) {
    if (!batches.has(kind)) batches.set(kind,[]);
    geo.rotateX(rx); geo.rotateY(ry); geo.rotateZ(rz);
    geo.translate(x,y,z);
    batches.get(kind).push(geo);
  }
  function box(kind,x,y,z,w,h,d,rx=0,ry=0,rz=0) {
    const g=new T.BoxGeometry(w,h,d);
    const {uv,normal}=g.attributes;
    for(let i=0;i<uv.count;i++){
      const side=Math.abs(normal.getX(i))>.5, top=Math.abs(normal.getY(i))>.5;
      const u=uv.getX(i)*(side?d:w), v=uv.getY(i)*(top?d:h);
      const flip=kind!=='roof' && (side?d:w)>(top?d:h);
      const k=kind==='roof' ? 4 : 2.1;
      uv.setXY(i,(flip?v:u)/k+x*.57,(flip?u:v)/k+z*.39);
    }
    add(kind,g,x,y,z,rx,ry,rz);
  }
  function log(x,y,z,length,side,r,i) {
    const g=new T.CylinderGeometry(r,r*.99,length,12,1);
    const uv=g.attributes.uv;
    for(let v=0;v<uv.count;v++) uv.setXY(v,uv.getX(v)*r*3+i*.17,uv.getY(v)*length/3+i*.437);
    add('logs',g,x,y,z,side?Math.PI*.5:0,0,side?0:Math.PI*.5);
  }
  box('stone',0,.21,0,7.85,.49,8.72);
  box('timber',0,1.91,0,7.58,3.04,8.38);
  for(let i=0;i<22;i++){
    const y=.49+.252*i;
    const reach=i<13 ? 4.13 : (5.96-y)*1.57;
    for(const s of [-1,1]){
      log(0,y,4.27*s,2*reach+.08*Math.sin(i*45+s),false,.145,i);
      if(i<13) log(s*3.89,y+.088,0,9.03+.087*Math.sin(i+s),true,.144,i);
    }
  }
  for(const s of [-1,1]){
    const pitch=-s*Math.atan(.59);
    box('roof',s*2.27,4.60,0,5.4,.18,10.22,0,0,pitch);
    for(const end of [-1,1]) box('timber',s*2.27,4.49,5.08*end,5.41,.24,.15,0,0,pitch);
    box('beams',s*4.51,3.14,0,.18,.22,10.24);
    for(let i=-4.8;i<=4.85;i+=.75) box('timber',s*4.08,3.29,i,.95,.20,.105,0,0,pitch);
  }
  box('beams',0,5.97,0,.26,.15,10.27);
  box('stone',1.39,5.84,-1.7,.73,2.68,.84);
  for(const y of [6.93,7.13])box('beams',1.39,y,-1.7,.91,.12,1.03);
  for(let i=0;i<8;i++)box('stone',1.39,5.46+.19*i,-1.7,.77,.176,.88);
  // Recessed glazing, a deep sill and exterior casing on each elevation.
  for(const [x,z,yaw] of [[0,4.47,0],[1.35,-4.47,Math.PI],[4.08,1.8,Math.PI/2],[4.08,-1.78,Math.PI/2],[-4.08,1.5,-Math.PI/2]]){
    function trim(k,u,v,a,w,h,d){
      box(k,x+u*Math.cos(yaw)+a*Math.sin(yaw),v,z-u*Math.sin(yaw)+a*Math.cos(yaw),w,h,d,0,yaw);
    }
    trim('beams',0,1.97,0,1.54,1.61,.19);
    trim('glass',0,1.97,.107,1.32,1.37,.056);
    for(const u of [-.69,0,.69])trim('casing',u,1.96,.167,u===0?.052:.108,1.55,.092);
    for(const v of [1.24,1.74,2.20,2.69])trim('casing',0,v,.16,1.50,v===2.69?.12:.052,.079);
    trim('casing',0,1.195,.202,1.86,.124,.34);
    trim('beams',0,2.78,.13,1.81,.10,.27);
  }
  for(let i=-2;i<=2;i++)box('beams',i*.166,4.403,4.441,.115,.39,.064);
  box('timber',-4.09,1.51,-1.31,.13,2.34,1.30);
  box('casing',-4.16,2.73,-1.31,.22,.14,1.55);
  box('brass',-4.2,1.43,-.86,.15,.085,.09);
  for(let i=0;i<14;i++)box('timber',-4.15-i*.193,.41,0,.184,.124,9.3);
  for(const z of [-4.47,-1.51,1.52,4.47]){
    box('beams',-6.47,1.57,z,.215,3.03,.214);
    box('stone',-6.47,.235,z,.41,.49,.44);
    box('timber',-6.04,2.46,z,1.37,.113,.133,0,0,.73);
    box('timber',-5.41,2.989,z,3.18,.16,.15,0,0,.20);
  }
  box('roof',-5.5,3.08,0,3.4,.145,9.88,0,0,.20);
  box('beams',-6.71,2.66,0,.21,.24,9.72);
  for(const y of [.69,1.24]) box('beams',-6.5,y,1.60,.11,.105,5.89);
  for(let i=0;i<3;i++)box('timber',-5.54,.34-i*.131,4.8+i*.325,2.42,.13,.32);
  // Low timber landing and weathered farm fence down to the meadow.
  for(let i=0;i<46;i++)box('timber',-11.45-i*.255,-.46,1.35,.244,.13,2.09);
  for(let i=0;i<4;i++)for(const side of [-1,1])
    add('logs',new T.CylinderGeometry(.097,.119,6.2,10),-14.4-i*2.73,-2.71,1.35+side*1.06);
  for(const side of [-1,1])box('beams',-17.2,-.63,1.35+side*.86,11.78,.23,.15);
  for(let i=0;i<6;i++)box('timber',-9.82-i*.28,-.04-i*.073,1.35,.28,.14,2.16);
  for(let i=0;i<12;i++){
    const z=7.5+i*3.1, x=6.31+i*.34;
    box('logs',x,.69,z,.16,1.42+.08*Math.sin(i),.15,0,.08,.031*Math.cos(i));
    if(i<11)for(const y of [.64,1.16]) box('beams',x+.17,y,z+1.55,.078,.125,3.15,0,.109);
  }
  const output={};
  for(const [kind,geos] of batches){
    output[kind]=mergeGeometries(geos);
    for(const g of geos)g.dispose();
  }
  return output;
}

export function addRiverCabin(scene, texture, nativeHouse) {
  const cabin = new T.Group();
  cabin.name='Riverside • log house and landing';
  cabin.position.set(-152,0,-118);
  const oak=texture('rough_wood'), slate=texture('roof_slates_02'), rock=texture('rock_face_03');
  const wood=texture('weathered_planks');
  const timber=(map,color,bumpScale=.031)=>new T.MeshStandardMaterial({map,color,bumpMap:map,bumpScale,roughness:.87});
  const mats={
    logs:timber(oak,0xbc9f88,.054),timber:timber(wood,0xe5c9a6),
    beams:timber(oak,0x7d6c60),stone:timber(rock,0x918584,.075),
    roof:timber(slate,0x584d4c,.076),casing:timber(oak,0xe6d8b6),
    brass:new T.MeshStandardMaterial({color:0x9a6f38,metalness:.39,roughness:.44}),
    glass:new T.MeshStandardMaterial({color:0x1d293b,emissive:0xffbd6c,emissiveIntensity:.018,roughness:.21}),
  };
  mats.glass.onBeforeCompile=shader=>{
    shader.uniforms.clouds={value:texture('belfast_sunset_puresky')};
    shader.fragmentShader='uniform sampler2D clouds;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 reflected=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      vec2 horizon=vec2(.1+atan(reflected.x,reflected.z)*.159,.5+asin(reflected.y)*.318);
      vec3 outdoors=texture2D(clouds,horizon).rgb;
      float branch=.023*sin(horizon.x*420.)+.012*cos(horizon.x*1187.);
      float silhouette=smoothstep(.505+branch,.508+branch,horizon.y);
      outgoingLight+=outdoors*(.04+.27*silhouette);
      #include <opaque_fragment>
    `);
  };
  if(nativeHouse){
    nativeHouse.traverse(mesh=>{
      if(!mesh.isMesh)return;
      const kind=mesh.material.name.replace('Lodge_','');
      mesh.material=mats[kind]??mats.timber;
      mesh.castShadow=mesh.receiveShadow=true;
    });
    scene.add(nativeHouse);
    return nativeHouse;
  }
  for(const [name,g] of Object.entries(cabinParts())){
    const mesh=new T.Mesh(g,mats[name]);
    mesh.castShadow=mesh.receiveShadow=true;
    mesh.name='Lodge • '+name;
    cabin.add(mesh);
  }
  scene.add(cabin);
  return cabin;
}
