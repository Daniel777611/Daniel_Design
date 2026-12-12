import * as THREE from 'three';
import {sunDirection} from './dusk-sky.js';

// Only a few dozen pixels across in the overview. Render the actual CAD vehicle
// at its current viewing angle and cache that view while it travels in a row.
// The close camera, cab and XR always keep the original moving parts.
export function fleetDistance(renderer) {
  const portraits=new Map();
  const studio=new THREE.Scene();
  const sun=new THREE.DirectionalLight(0xffcf96,3.6);
  sun.position.copy(sunDirection);
  studio.add(sun,new THREE.HemisphereLight(0xfff5f1,0xc0a591,2.2));
  const half=2.55;
  const lens=new THREE.OrthographicCamera(-half,half,half,-half,.1,22);
  const center=new THREE.Vector3(0,1.18,0);
  const towardsEye=new THREE.Vector3(),tint=new THREE.Color();
  const inverse=new THREE.Quaternion();
  const origin=new THREE.Vector3(),orientation=new THREE.Matrix4();
  const fallbackAxis=new THREE.Vector3(0,1,0);
  function prepare(rig) {
    const target=new THREE.WebGLRenderTarget(128,128,{generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter});
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(half*2,half*2),
      new THREE.MeshBasicMaterial({map:target.texture,alphaTest:.25,side:THREE.DoubleSide}));
    mesh.position.copy(center);
    mesh.name='EELITE • distant camera cache';
    rig.root.add(mesh);
    const snapshot=rig.body.clone(true);
    // The full rig is hidden before the first distant pass. Its clone must render.
    snapshot.visible=true;
    snapshot.traverse(node=>{
      if(!node.isMesh)return;
      // This isolated render has no transmission background or shadow receiver.
      node.castShadow=node.receiveShadow=false;
      if(node.material.transmission>0) {
        node.material=node.material.clone();
        node.material.transmission=0;
        node.material.transparent=true;
        node.material.opacity=.32;
      }
    });
    const record={target,mesh,snapshot,direction:new THREE.Vector3()};
    portraits.set(rig,record);
    return record;
  }
  renderer.domElement.addEventListener('webglcontextrestored',()=>{
    for(const record of portraits.values())record.direction.set(0,0,0);
  });
  return (rigs,camera)=>{
    for(const rig of rigs.values()){
      let record=portraits.get(rig);
      towardsEye.copy(camera.position).sub(rig.root.position).sub(center);
      const distant=!renderer.xr.isPresenting && towardsEye.lengthSq()>(rig.body.visible?52:46)**2;
      rig.body.visible=rig.screen.visible=!distant;
      if(!distant){
        if(record)record.mesh.visible=false;
        continue;
      }
      record??=prepare(rig);
      const {target,mesh,snapshot,direction}=record;
      mesh.visible=true;
      inverse.copy(rig.root.quaternion).invert();
      towardsEye.normalize().applyQuaternion(inverse);
      mesh.quaternion.setFromRotationMatrix(orientation.lookAt(towardsEye,origin,fallbackAxis));
      if(direction.dot(towardsEye)>.984)continue;
      direction.copy(towardsEye);
      lens.position.copy(direction).multiplyScalar(10).add(center);
      lens.lookAt(center);
      sun.position.copy(sunDirection).applyQuaternion(inverse);
      const dest=renderer.getRenderTarget(),alpha=renderer.getClearAlpha(),shadow=renderer.shadowMap.needsUpdate;
      renderer.getClearColor(tint);
      studio.add(snapshot);
      try{
        renderer.setClearColor(0,0);
        renderer.shadowMap.needsUpdate=false;
        renderer.setRenderTarget(target);
        renderer.render(studio,lens);
      }finally{
        studio.remove(snapshot);
        renderer.setRenderTarget(dest);
        renderer.setClearColor(tint,alpha);
        renderer.shadowMap.needsUpdate=shadow;
      }
    }
  };
}
