import * as T from 'three';
import {dusk} from './sunset-rig.js';

export const sunDirection = new T.Vector3(...dusk.direction).normalize();
// Keep the rock, ground and canopy silhouettes in the same layer of air.
export function valleyHaze(fragment, elevation) {
  return fragment.replace('#include <fog_fragment>', `
    #ifdef USE_FOG
      float summit=smoothstep(17.,105.,${elevation});
      vec3 air=mix(fogColor,vec3(.675,.606,.649),summit);
      float mist=smoothstep(fogNear,fogFar,vFogDepth)*(1.-.21*summit);
      gl_FragColor.rgb=mix(gl_FragColor.rgb,air,mist);
    #endif
  `);
}
const maps = new Map();
export function texture(name) {
  if (!maps.has(name)) {
    const map=new T.TextureLoader().load(new URL('../assets/farm/dusk/'+name+'.webp',import.meta.url).href);
    map.colorSpace=T.SRGBColorSpace;
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.anisotropy=/^(fir-|broadleaf|sedges)/.test(name)?1:4;
    maps.set(name,map);
  }
  return maps.get(name);
}

export function horizonMaterial(probe=false) {
  const sky=texture('belfast_sunset_puresky');
  sky.wrapT=T.ClampToEdgeWrapping;
  const mat = new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false, toneMapped:false, fog:false,
    uniforms:{sunDirection:{value:sunDirection},clouds:{value:sky},probe:{value:probe},skyTime:{value:0}},
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=p.xyww;
      }`,
    fragmentShader:`
      uniform vec3 sunDirection;
      uniform sampler2D clouds;
      uniform float skyTime;
      uniform bool probe;
      varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        float elevation=max(d.y,0.);
        float alignment=dot(d,sunDirection);
        float azimuth=atan(d.x*sunDirection.z-d.z*sunDirection.x,dot(d.xz,sunDirection.xz));
        float u=.605+azimuth*.15915494;
        float v=.515+asin(elevation)*.46;
        vec2 uv=vec2(u+skyTime*.00039*smoothstep(.035,.61,elevation),min(v,.997));
        vec3 sky=texture2D(clouds,uv).rgb;
        float horizon=exp(-elevation*5.);
        float warmth=pow(max(alignment,0.),4.);
        vec3 violet=vec3(.48,.43,.56);
        sky=sky*vec3(1.04,.97,1.05)+violet*.055;
        sky=mix(sky,vec3(.97,.53,.31),horizon*(.22+.3*warmth));
        sky=mix(sky,sky*vec3(1.26,.86,.65),warmth*.55);
        float angle=length(d-sunDirection);
        vec3 halo=vec3(1.,.52,.21)*(.22*exp(-angle*5.4)+.62*exp(-angle*23.));
        sky=sky*.87+halo+vec3(3.,2.6,1.8)*(1.-smoothstep(.009,.016,angle));
        sky=mix(vec3(.66,.49,.40),sky,smoothstep(-.12,.018,d.y));
        if(probe)sky=mix(vec3(.115,.078,.042),sky*1.36,smoothstep(-.22,.11,d.y));
        gl_FragColor=vec4(sky,1.);
        #include <colorspace_fragment>
      }`
  });
  mat.onBeforeRender=()=>{mat.uniforms.skyTime.value=performance.now()*.001;};
  return mat;
}

// A clipped mirror of the actual shoreline. Cache it when only the ripples move.
export function riverMirror(surface, material, height) {
  const camera=new T.PerspectiveCamera();
  const projection=new T.Matrix4();
  const previous=new T.Matrix4();
  const mirror=new T.WebGLRenderTarget(768,432,{type:T.HalfFloatType,depthBuffer:true});
  const up=new T.Vector3(0,1,0), direction=new T.Vector3();
  const plane=new T.Plane(), clip=new T.Vector4(), q=new T.Vector4();
  const viewProjection=new T.Matrix4();
  const uniforms=material.uniforms;
  uniforms.reflectionMap={value:mirror.texture};
  uniforms.mirrorMatrix={value:projection};
  uniforms.hasReflection={value:0};
  let last=-Infinity;
  return (renderer,scene,eye,now)=>{
    uniforms.elapsed.value=now*.001;
    if(renderer.xr.isPresenting || eye.position.y<=height || Math.abs(eye.position.x+192)>128 || eye.position.y>85) {
      uniforms.hasReflection.value=0;
      return;
    }
    eye.updateMatrixWorld();
    viewProjection.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);
    if(uniforms.hasReflection.value && (now-last<72 || (now-last<2500 && previous.equals(viewProjection))))return;
    last=now;
    previous.copy(viewProjection);
    camera.position.copy(eye.position);
    camera.position.y=height*2-eye.position.y;
    eye.getWorldDirection(direction).reflect(up);
    camera.up.set(0,1,0).applyQuaternion(eye.quaternion).reflect(up);
    camera.lookAt(direction.add(camera.position));
    camera.updateMatrixWorld();
    camera.projectionMatrix.copy(eye.projectionMatrix);
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    plane.set(up,-height).applyMatrix4(camera.matrixWorldInverse);
    clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
    const m=camera.projectionMatrix.elements;
    q.set((Math.sign(clip.x)+m[8])/m[0],(Math.sign(clip.y)+m[9])/m[5],-1,(1+m[10])/m[14]);
    clip.multiplyScalar(2/clip.dot(q));
    m[2]=clip.x; m[6]=clip.y; m[10]=clip.z+1; m[14]=clip.w;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    const target=renderer.getRenderTarget(),shadows=renderer.shadowMap.needsUpdate;
    surface.visible=false;
    try{
      renderer.shadowMap.needsUpdate=false;
      renderer.setRenderTarget(mirror);
      renderer.render(scene,camera);
      uniforms.hasReflection.value=1;
    }finally{
      renderer.setRenderTarget(target);
      renderer.shadowMap.needsUpdate=shadows;
      surface.visible=true;
    }
  };
}
