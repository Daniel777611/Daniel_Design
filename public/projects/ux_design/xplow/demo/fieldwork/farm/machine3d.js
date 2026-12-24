import * as THREE from 'three';
import { MeshoptDecoder } from '/projects/industrial_design/project4/experience/vendor/meshopt_decoder.js';
import { GLTFLoader } from '../vendor/three/GLTFLoader.js';
import { keyShotSurfaceMaterial } from './keyshot-materials.js';
import { loadKeyShotLighting } from './keyshot-lighting.js';

const modelUrl = new URL('../assets/murobotix/eelite-keyshot-packed1.glb', import.meta.url);
const frontTurnUrl = new URL('../assets/murobotix/eelite-front-turn.glb', import.meta.url);
const sourceOrigin = new THREE.Vector3(951.3096,-476.182,5.6367);
const sourceScale = 3.4/(2893.517+994.409);
const turnSignalAmber = new THREE.Color(0xffb31a);

// Source coordinate system: millimetres, Y-up, hood along +X.
// The scene uses metres and the vehicle drives along local -Z.
function tractorPoint(x,y,z,scale=sourceScale) {
  return new THREE.Vector3(z-sourceOrigin.z,y-sourceOrigin.y,sourceOrigin.x-x).multiplyScalar(scale);
}

// Operate the authored emitter surfaces, never surrogate floating lights.
// Both source 179 (front turn) and 198 (rear amber) span the source Z axis:
// Z < 0 is the driver's left, before the wrapper's +90 degree Y rotation.
function vehicleTurnSignals(body) {
  const emission=new THREE.Vector2();
  body.traverse(node=>{
    if(!node.isMesh||![179,198].includes(node.material?.userData.sourceMaterialId)) return;
    const original=node.material;
    const material=original.clone();
    // The final vehicle specifies amber at the front and rear. Retain the
    // native emitter meshes and the original material IDs for both sides.
    material.emissive.copy(turnSignalAmber);
    const compile=original.onBeforeCompile;
    const cache=original.customProgramCacheKey();
    material.customProgramCacheKey=()=>`${cache}:source-turn-sides-v1:${node.scale.z}:${node.position.z}`;
    material.onBeforeCompile=function(shader,renderer) {
      compile.call(this,shader,renderer);
      shader.uniforms.eoTurnSignals={value:emission};
      shader.vertexShader=`varying float vEOTurnSide;\n${shader.vertexShader}`.replace('#include <begin_vertex>',
        `#include <begin_vertex>\nvEOTurnSide=position.z*${Number(node.scale.z).toFixed(9)}+${Number(node.position.z).toFixed(9)};`);
      shader.fragmentShader=`uniform vec2 eoTurnSignals;\nvarying float vEOTurnSide;\n${shader.fragmentShader}`.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vEOTurnSide < 0.0 ? eoTurnSignals.x : eoTurnSignals.y;');
    };
    node.material=material;
  });
  return {signalEmission:emission,signalColor:turnSignalAmber,setTurnSignals(signals={},phase=true) {
    emission.set(Number(!!signals.left&&phase),Number(!!signals.right&&phase));
  }};
}

// Original KeyShot surfaces and the same assignments as the native tractor.
// 199 is the passive rear reflector. The separate turn emitters remain under
// vehicleTurnSignals, and the green vehicle status lamps retain their source state.
const sourceLampControls = new Map([
  [177,'front'], [178,'front'], [186,'rear'], [196,'reverse'], [197,'front'], [199,null],
]);

function vehicleLampControl(body) {
  const isolated = new Map();
  const emitters = [];
  const isolate = original => {
    const control = sourceLampControls.get(original.userData.sourceMaterialId);
    if (control === undefined || !original.emissive) return original;
    if (isolated.has(original)) return isolated.get(original);

    const material = original.clone();
    material.onBeforeCompile = original.onBeforeCompile;
    material.customProgramCacheKey = original.customProgramCacheKey;
    material.emissiveIntensity = 0;
    isolated.set(original, material);
    if (control !== null) emitters.push({material, control, rated: original.emissiveIntensity});
    return material;
  };
  body.traverse(node => {
    if (!node.isMesh) return;
    node.material = Array.isArray(node.material) ? node.material.map(isolate) : isolate(node.material);
  });
  return (lights, reversing) => {
    for (const {material, control, rated} of emitters) {
      const enabled = control === 'reverse' ? reversing : lights[control];
      material.emissiveIntensity = enabled ? rated : 0;
    }
  };
}

// Welding in the native export leaves collapsed index triples. Remove only
// triangles whose cross product is exactly zero, retaining every surface vertex.
function removeCollapsedTriangles(geometry) {
  const index=geometry.index;
  const position=geometry.getAttribute('position');
  if(!index||!position||geometry.groups.length) return;
  const indices=index.array;
  let count=0;
  for(let i=0;i<index.count;i+=3) {
    const a=indices[i],b=indices[i+1],c=indices[i+2];
    const abx=position.getX(b)-position.getX(a);
    const aby=position.getY(b)-position.getY(a);
    const abz=position.getZ(b)-position.getZ(a);
    const acx=position.getX(c)-position.getX(a);
    const acy=position.getY(c)-position.getY(a);
    const acz=position.getZ(c)-position.getZ(a);
    if(aby*acz-abz*acy===0&&abz*acx-abx*acz===0&&abx*acy-aby*acx===0) continue;
    indices[count++]=a;
    indices[count++]=b;
    indices[count++]=c;
  }
  if(count===index.count) return;
  geometry.userData.collapsedTrianglesRemoved=(index.count-count)/3;
  geometry.setIndex(new THREE.BufferAttribute(indices.subarray(0,count),1));
}

async function fetchModelBuffer(url) {
  if (typeof DecompressionStream !== 'function') {
    throw new Error('This browser cannot decompress the detailed EELITE model.');
  }
  const response = await fetch(url);
  if (!response.ok || !response.body) {
    throw new Error(`An EELITE model resource could not be loaded (${response.status}).`);
  }
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip')));
}

async function loadVehicleModel(vehicleUrl) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const sourceAssembly = vehicleUrl.pathname.endsWith('.gltf');
  if (!sourceAssembly && !vehicleUrl.pathname.endsWith('.gz')) return loader.loadAsync(vehicleUrl.href);

  const directory = new URL('.', vehicleUrl).href;
  if (!sourceAssembly) {
    const model = await fetchModelBuffer(vehicleUrl);
    return loader.parseAsync(await model.arrayBuffer(), directory);
  }

  const response = await fetch(vehicleUrl);
  if (!response.ok) throw new Error(`The EELITE assembly could not be loaded (${response.status}).`);
  const assembly = await response.json();
  if (typeof Worker !== 'undefined') MeshoptDecoder.useWorkers(2);
  const objectUrls = [];
  // Transfer the source buffers as independent compressed files. Decoding
  // changes their storage representation and keeps the CAD mesh data intact.
  try {
    const results = await Promise.allSettled(assembly.buffers.map(async buffer => {
      if (!buffer.uri?.endsWith('.gz')) return;
      const decoded = await fetchModelBuffer(new URL(buffer.uri, directory));
      const blob = await decoded.blob();
      if (blob.size !== buffer.byteLength) throw new Error('Invalid EELITE geometry buffer length.');
      buffer.uri = URL.createObjectURL(blob);
      objectUrls.push(buffer.uri);
    }));
    const failed = results.find(result => result.status === 'rejected');
    if (failed) throw failed.reason;
    return await loader.parseAsync(assembly, directory);
  } finally {
    if (typeof Worker !== 'undefined') MeshoptDecoder.useWorkers(0);
    for (const url of objectUrls) URL.revokeObjectURL(url);
  }
}

export async function loadVehicleFactory(renderer,world,{vehicleUrl=modelUrl,studioEnvironment=true}={}) {
  const sourceAssembly = vehicleUrl.pathname.endsWith('.gltf');
  const modelScale = sourceAssembly ? .001 : sourceScale;
  const modelPoint = (x,y,z) => tractorPoint(x,y,z,modelScale);
  const studioLighting=studioEnvironment ? loadKeyShotLighting(renderer,null,{sourceEnvironment:true}).catch(error=>{
    console.warn('Source vehicle environment unavailable; using direct light.',error);
    return ()=>{};
  }) : Promise.resolve(()=>{});
  const [{scene:source},applyLighting,applyStudioLighting,{scene:frontTurn}]=await Promise.all([
    loadVehicleModel(vehicleUrl),
    world?.reflectionScene?loadKeyShotLighting(renderer,world.reflectionScene).catch(error=>{
      console.warn('Vehicle reflection map unavailable; using direct light.',error);
      return ()=>{};
    }):studioLighting,
    studioLighting,
    new GLTFLoader().loadAsync(frontTurnUrl.href),
  ]);
  // Supplemental source asset is baked in metres, whereas the compact tractor
  // is in millimetres. This unit conversion retains the original shared origin.
  frontTurn.name='前组合灯 · 发光 · 转向灯 · source 179';
  frontTurn.traverse(node=>{
    if(!node.isMesh) return;
    node.geometry.scale(1000,1000,1000);
  });
  source.add(frontTurn);
  source.rotation.y=Math.PI/2;
  source.scale.setScalar(modelScale);
  source.position.copy(modelPoint(0,0,0));
  source.updateMatrixWorld(true);
  const materials=new Set();
  source.traverse(node=>{
    if (!node.isMesh) return;
    const castsWithinBudget=(node.geometry.index?.count??0)<900000;
    if (!sourceAssembly) removeCollapsedTriangles(node.geometry);
    node.receiveShadow=true;
    const surfaces=Array.isArray(node.material)?node.material:[node.material];
    const opaque=surfaces.some(material=>!material.transmission&&(!material.transparent||material.opacity===1));
    node.castShadow=opaque&&castsWithinBudget;
    const rest=node.position.clone();
    if(node.parent?.name.startsWith('axle-')) rest.add(node.parent.position);
    rest.multiplyScalar(.001);
    const convert=original=>{
      const material=keyShotSurfaceMaterial(original,node.scale.x*.001,rest,modelScale*1000);
      materials.add(material);
      return material;
    };
    node.material=Array.isArray(node.material)?node.material.map(convert):convert(node.material);
  });
  for(const material of materials) applyLighting(material);
  for(const axle of ['axle-1900','axle-0']) {
    const pivot=source.getObjectByName(axle);
    const tire=pivot?.children.find(node=>node.material?.userData.sourceMaterialId===210);
    if(!tire) continue;
    tire.geometry.computeBoundingBox();
    const bounds=tire.geometry.boundingBox;
    pivot.userData.rollingRadius=(bounds.max.y-bounds.min.y)*.5*tire.scale.y*modelScale;
  }

  return ({studio=false}={}) => {
    const root=new THREE.Group();
    root.name='EO Light · KeyShot final assembly';
    const body=source.clone(true);
    body.name='EELITE · 光影';
    if(studio) {
      const studioMaterials=new Map();
      const studioMaterial=material=>{
        if(!studioMaterials.has(material)) {
          const copy=material.clone();
          copy.onBeforeCompile=material.onBeforeCompile;
          copy.customProgramCacheKey=material.customProgramCacheKey;
          applyStudioLighting(copy);
          studioMaterials.set(material,copy);
        }
        return studioMaterials.get(material);
      };
      body.traverse(node=>{
        if(node.isMesh) node.material=Array.isArray(node.material)?node.material.map(studioMaterial):studioMaterial(node.material);
      });
    }

    const corner=modelPoint(1202.7944,1023.1468,206.9611);
    const across=modelPoint(1187.6831,1012.5645,468.4311).sub(corner);
    const up=modelPoint(1247.4777,1180.8955,215.9280).sub(corner);
    const screenNormal=new THREE.Vector3().crossVectors(across,up).normalize();
    const screen=new THREE.Mesh(new THREE.PlaneGeometry(across.length(),up.length()),
      new THREE.MeshBasicMaterial({color:0x141714,toneMapped:false}));
    screen.name='TracTouch display';
    screen.position.copy(corner).addScaledVector(across,.5).addScaledVector(up,.5).addScaledVector(screenNormal,.0018);
    screen.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(across.normalize(),up.normalize(),screenNormal));
    root.add(body,screen);
    const wheels=[body.getObjectByName('axle-1900'),body.getObjectByName('axle-0')].filter(Boolean);
    const turnSignals=vehicleTurnSignals(body);
    const setVehicleLamps=studio ? ()=>{} : vehicleLampControl(body);
    const rollWheels=distance=>{
      for(const pivot of wheels) pivot.rotateZ(-distance/(pivot.userData.rollingRadius??.405));
    };
    return {root,body,screen,wheels,rollWheels,setVehicleLamps,...turnSignals,seat:modelPoint(555,1470,0),entry:new THREE.Vector3(-.88,0,.2)};
  };
}
