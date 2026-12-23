import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { MeshoptDecoder } from 'meshoptimizer/decoder';

// Radiance in linear light. Wide softboxes shape the hull, thin strips trace the rails.
function studioMap(renderer) {
  const room=new T.Scene();
  room.background=new T.Color(.055,.063,.078);
  for(const [x,y,z,w,h,power,tint] of [
    [2,5,-1,7,4,3.8,0xfff6ec],[-4,2,2,2,6,3.0,0xd0e4ff],
    [2,1,5,5,.8,5,0xffffff],[3,-2,-4,5,.7,2.2,0xc5d5e9],
    [-2.5,-3,1,4,2,.85,0xe2efff],[5,1,1,.45,4,5.5,0xffffff],
  ]) {
    const light=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(tint).multiplyScalar(power),side:T.DoubleSide}));
    light.position.set(x,y,z);light.lookAt(0,0,0);room.add(light);
  }
  const gen=new T.PMREMGenerator(renderer);
  const env=gen.fromScene(room,.025,.1,20);
  gen.dispose();
  room.children.forEach(m=>{m.geometry.dispose();m.material.dispose()});
  return env;
}

const offsets={
  board:{body:[0,.12,0],mast:[0,0,0],drive:[0,-.065,0],wing:[0,-.13,0]},
  remote:{cover:[0,.052,0],screen:[0,.025,0],body:[0,-.012,0],trigger:[0,-.033,-.028]},
  motor:{grip:[.11,.08,0],clamp:[.21,0,0],drive:[0,-.16,0]},
  craft:{FrontFoil:[0,-.34,.1],RearFoil:[0,-.34,-.1],Shell:[0,.14,0]},
};

function finish(mesh,model) {
  const mat=mesh.material;
  const [,number,group]=mat.name.split('_');
  const id=parseInt(number,10);
  if(model==='open'||model==='closed'){mat.color.multiplyScalar(1.65);mat.roughness=.38}
  if(model==='craft'){
    if(id===89 || id===320 || id===302){
      mat.color.set(0xa4a6aa);mat.metalness=.84;mat.roughness=.32;
      if(mat.isMeshPhysicalMaterial){mat.clearcoat=.22;mat.clearcoatRoughness=.35;}
    } else if(id===423 || id===430) {
      mat.color.set(0xaa1005);mat.emissive.set(0xff1906);mat.emissiveIntensity=1.4;
    } else if(id!==476){
      mat.color.set([267,274].includes(id)?0x292929:0x181a1d);
      mat.roughness=id===124?.8:([267,274].includes(id)?.57:.4);
      mat.metalness=.12;
    }
  }
  if(mat.transparent){mat.depthWrite=false;mesh.renderOrder=id===891?2:1}
  const graphic=['master','coral'].includes(model) && [11,13,14,15,16,17,18,88,89,90,91].includes(id);
  if(group==='wing'){mat.roughness=.37;mat.color.multiplyScalar(1.26)}
  if(graphic) {
    mat.polygonOffset=true;mat.polygonOffsetFactor=-1.3;mat.polygonOffsetUnits=-6;
  }
  // Fine grain stays attached to the actual surface during orbit. Fade it below pixel size.
  if(!mat.transparent && !graphic && id!==480) {
    const density=model==='remote'?1200:620;
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 vFinish;\n'+shader.vertexShader.replace('#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvFinish=(modelMatrix*vec4(transformed,1.)).xyz;');
      shader.fragmentShader='varying vec3 vFinish;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
          vec3 grainCoord = vFinish * ${density}.0;
          float visibleGrain=1.-smoothstep(.4,2.8,length(fwidth(grainCoord)));
          vec3 cell=fract(floor(grainCoord)*vec3(.1031,.103,.0973));
          cell+=dot(cell,cell.yzx+33.33);
          float grain=(fract((cell.x+cell.y)*cell.z)-.5)*visibleGrain;
          roughnessFactor=clamp(roughnessFactor+grain*.12,.1,1.);
          diffuseColor.rgb*=1.+grain*.12;`);
      const edge = group==='wing' || group==='mast' || model==='open' || model==='closed';
      if(edge) shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
        'float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.); outgoingLight+=vec3(.095,.121,.16)*rim;\n#include <opaque_fragment>');
    };
    mat.customProgramCacheKey=()=>model+'-grain-'+group;
  }
  return group;
}

export async function mount(host,files,model,signal,onError) {
  const res=await fetch(files+model+'.glb',{signal});
  if(!res.ok)throw new Error('Model '+res.status);
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const {scene:asset}=await loader.parseAsync(await res.arrayBuffer(),files);
  const release=()=>asset.traverse(m=>{if(m.isMesh){m.geometry.dispose();m.material.map?.dispose();m.material.dispose()}});
  if(signal.aborted){release();return}
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'});
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1;
  const canvas=renderer.domElement;
  host.append(canvas);canvas.tabIndex=0;canvas.setAttribute('aria-label','3D model. Drag or use the arrow keys to rotate.');
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(29,1,.18,60);
  const environment=studioMap(renderer);scene.environment=environment.texture;scene.environmentIntensity=.92;
  const lights=[[3,5,2,1.25,0xfff4eb],[-3,2,-4,2,0xe1eeff],[0,-3,4,.65,0xc8ddff]];
  for(const [x,y,z,strength,color] of lights){const l=new T.DirectionalLight(color,strength);l.position.set(x,y,z);scene.add(l)}
  const rig=new T.Group();scene.add(rig);rig.add(asset);
  const bounds=new T.Box3().setFromObject(asset,true),size=bounds.getSize(new T.Vector3());
  const scale=2/Math.max(size.x,size.y,size.z);
  asset.position.copy(bounds.getCenter(new T.Vector3())).negate();rig.scale.setScalar(scale);
  const isMotor=['open','closed'].includes(model), is75=['master','coral'].includes(model);
  if(is75) {
    const key=new T.DirectionalLight(0xfff8f1,2.45);
    key.position.set(-3,-2.7,4);scene.add(key);
    const edge=new T.DirectionalLight(0xc4d9ff,1.05);
    edge.position.set(-4,2,3);scene.add(edge);
    rig.position.set(.075,-.30,0);
  }
  const type=isMotor?'motor':model==='craft'||model==='remote'?model:'board';
  const moves=[],samples=[];
  if(is75){
    // Look across the keel so both wing profiles clear the orange underside.
    const z=new T.Vector3(.55,-.64,.88).normalize();
    const y=new T.Vector3().crossVectors(z,new T.Vector3(.82,.58,-.1)).normalize();
    const x=new T.Vector3().crossVectors(y,z);
    rig.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z).transpose());
  }
  if(model==='pro'||model==='max')rig.rotation.z=-.26;
  if(model==='remote')rig.rotation.z=-.13;
  if(type==='craft'){
    for(const key of Object.keys(offsets.craft)){
      const node=asset.getObjectByName(key);
      if(node)moves.push([node,node.position.clone(),new T.Vector3(...offsets.craft[key])]);
    }
  }
  rig.updateMatrixWorld(true);
  asset.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const group=finish(mesh,model),delta=offsets[type][group];
    if(delta){
      // Meshopt decodes positions through a quantized parent transform.
      const toLocal=new T.Matrix3().setFromMatrix4(mesh.parent.matrixWorld).invert()
        .multiply(new T.Matrix3().setFromMatrix4(asset.matrixWorld));
      moves.push([mesh,mesh.position.clone(),new T.Vector3(...delta).applyMatrix3(toLocal)]);
    }
    const pos=mesh.geometry.attributes.position;
    if(model==='remote' && mesh.material.name.startsWith('remote_480')){
      const uv=new Float32Array(pos.count*2);
      mesh.geometry.computeBoundingBox();
      const b=mesh.geometry.boundingBox,span=b.getSize(new T.Vector3());
      for(let i=0;i<pos.count;i++){
        uv[2*i]=(pos.getX(i)-b.min.x)/span.x;uv[2*i+1]=1-(pos.getZ(i)-b.min.z)/span.z;
      }
      mesh.geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
      const map=new T.TextureLoader().load(files+'display.png',()=>{if(!signal.aborted)invalidate()});
      map.colorSpace=T.SRGBColorSpace;
      mesh.material.dispose();mesh.material=new T.MeshBasicMaterial({map,side:T.DoubleSide});
    }
    const points=[];
    for(let i=0;i<pos.count;i+=Math.max(1,Math.floor(pos.count/1400)))points.push(new T.Vector3().fromBufferAttribute(pos,i));
    samples.push([mesh,points]);
  });
  const orbit=new OrbitControls(camera,canvas);
  orbit.enablePan=false;orbit.enableZoom=false;orbit.enableDamping=!matchMedia("(prefers-reduced-motion: reduce)").matches;orbit.dampingFactor=.28;
  orbit.rotateSpeed=.8;orbit.mouseButtons.RIGHT=T.MOUSE.ROTATE;
  orbit.minDistance=1.5;orbit.maxDistance=24;
  const view=new T.Vector3(...(is75?[0,0,1]:isMotor?[.52,.25,-1]:type==='craft'?[1,.35,.73]:model==='remote'?[-1,1,.52]:[1,.54,-.74])).normalize();
  let last=0,raf=0,amount=0,target=0,zoom=1,baseDistance=5;
  const noMotion=matchMedia('(prefers-reduced-motion:reduce)').matches;
  function fit(){
    camera.position.copy(view).multiplyScalar(7);camera.lookAt(0,0,0);
    camera.updateMatrixWorld();rig.updateMatrixWorld(true);
    const local=new T.Vector3(),m=new T.Matrix4(),tan=Math.tan(T.MathUtils.degToRad(camera.fov/2));
    baseDistance=0;
    for(const [mesh,points] of samples) {
      m.multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld);
      for(const p of points){
        local.copy(p).applyMatrix4(m);
        baseDistance=Math.max(baseDistance,local.z+7+Math.max(Math.abs(local.x)/camera.aspect,Math.abs(local.y))/(tan*.91));
      }
    }
    camera.position.copy(view).multiplyScalar(baseDistance*zoom);orbit.update();
  }
  function tick(){
    raf=0;
    if(signal.aborted)return;
    if(amount!==target){
      const now=performance.now();
      amount=noMotion?target:T.MathUtils.damp(amount,target,8,Math.max(.01,(now-last)/1000));
      last=now;
      if(Math.abs(target-amount)<.004)amount=target;
      for(const [mesh,start,delta] of moves)mesh.position.copy(start).addScaledVector(delta,amount);
      camera.position.setLength(baseDistance*zoom*(1+.34*amount));
      invalidate();
    }
    if(orbit.update())invalidate();
    renderer.render(scene,camera);
  }
  function invalidate(){if(!raf&&!signal.aborted)raf=requestAnimationFrame(tick)}
  function resize(){
    const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2,Math.sqrt(2350000/(w*h))));
    renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
    const old=camera.position.clone();fit();
    if(old.length()>1)camera.position.copy(old.normalize()).multiplyScalar(baseDistance*zoom*(1+.34*amount));
    invalidate();
  }
  const observer=new ResizeObserver(resize);observer.observe(host);resize();
  orbit.addEventListener('change',invalidate);
  canvas.addEventListener('webglcontextlost',onError,{signal});
  canvas.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();
    const s=new T.Spherical().setFromVector3(camera.position);
    s.theta+=e.key==='ArrowLeft'?-.16:e.key==='ArrowRight'?.16:0;
    s.phi+=e.key==='ArrowUp'?-.16:e.key==='ArrowDown'?.16:0;
    camera.position.setFromSpherical(s.makeSafe());invalidate();
  },{signal});
  signal.addEventListener('abort',()=>{
    observer.disconnect();cancelAnimationFrame(raf);orbit.dispose();release();
    environment.dispose();renderer.dispose();canvas.remove();
  },{once:true});
  cancelAnimationFrame(raf);tick();
  return {
    separate(on){last=performance.now();target=on?1:0;invalidate()},
    zoom(f){zoom=T.MathUtils.clamp(zoom*f,.4,1.6);camera.position.setLength(baseDistance*zoom*(1+.34*amount));invalidate()},
    reset(){last=performance.now();target=0;zoom=1;camera.position.copy(view).multiplyScalar(baseDistance);orbit.update();invalidate()},
  };
}
