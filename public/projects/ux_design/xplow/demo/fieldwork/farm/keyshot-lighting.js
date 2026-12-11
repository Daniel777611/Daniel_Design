import * as THREE from 'three';
import { HDRLoader } from '../vendor/three/HDRLoader.js';

// The last-active environment in 车库.bip points to the 6K edition. The
// installed 3K edition of the same HDRMaps panorama supplies the RGBE pixels.
// The BIP's user rotation is a world-to-map transform, hence the inverse
// when setting Three.js's map-to-world Euler. Only vehicle PBR uses this map.
const garage = Object.freeze({ gain:1.223999977, gamma:.92588985, rotation:168.5 });
const environmentUrl = new URL('../assets/murobotix/keyshot-storehouse.hdr', import.meta.url);

export async function loadKeyShotLighting(renderer,reflectionScene,{sourceEnvironment=false}={}) {
  if(reflectionScene&&!sourceEnvironment) {
    const generator=new THREE.PMREMGenerator(renderer);
    let map;
    try {
      map=generator.fromScene(reflectionScene,.025,.05,10,{size:256}).texture;
      map.name='FIELDWORK · World reflection studio';
    } finally {
      generator.dispose();
    }
    return material=>{
      if(!material.isMeshStandardMaterial) return;
      material.envMap=map;
      material.envMapIntensity=1;
      material.envMapRotation.set(0,0,0);
      material.needsUpdate=true;
    };
  }
  const image=await new HDRLoader().setDataType(THREE.FloatType).loadAsync(environmentUrl.href);
  const {data}=image.image;
  const inverseGamma=1/garage.gamma;
  for(let i=0;i<data.length;i+=4) {
    data[i]=Math.pow(data[i],inverseGamma);
    data[i+1]=Math.pow(data[i+1],inverseGamma);
    data[i+2]=Math.pow(data[i+2],inverseGamma);
  }
  image.mapping=THREE.EquirectangularReflectionMapping;
  const generator=new THREE.PMREMGenerator(renderer);
  try {
    const map=generator.fromEquirectangular(image).texture;
    map.name='车库 · HDRMaps Empty Modern Storehouse';
    return material=>{
      if(!material.isMeshStandardMaterial) return;
      material.envMap=map;
      material.envMapIntensity=garage.gain;
      material.envMapRotation.y=THREE.MathUtils.degToRad(-garage.rotation);
      material.needsUpdate=true;
    };
  } finally {
    generator.dispose();
    image.dispose();
  }
}
