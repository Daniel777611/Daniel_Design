import * as T from 'three';
import { rearFoil } from './rearFoil';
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
  // Metres in the source assembly. The sealed drive moves as one unit.
  board:{body:[0,.11,0],battery:[0,.44,0],mast:[0,0,0],drive:[0,-.064,0],wing:[0,-.128,0]},
  remote:{cover:[0,.052,0],screen:[0,.025,0],body:[0,-.012,0],trigger:[0,-.033,-.028]},
  motor:{grip:[.11,.08,0],clamp:[.21,0,0],drive:[0,-.16,0]},
};

// Use the original orthographic graphics as texture coordinates on the
// actual nameplate. The plate shares its transform with the body when raised.
const deckPrints = {
  master: {part:10, source:'master-deck', bounds:[1532,324,1644,490]},
  coral:  {part:10, source:'coral-deck',  bounds:[1613,340,1730,516]},
  pro:    {part:19, source:'pro-plan',    bounds:[1080,228,1156,345]},
  max:    {part:1743,source:'max-deck',   bounds:[1602,334,1691,468]},
};
function fitDeckPrint(mesh, texture, bounds) {
  const [x0,y0,x1,y1]=bounds;
  const {width,height}=texture.image;
  const geometry=mesh.geometry, pos=geometry.attributes.position;
  geometry.computeBoundingBox();
  const {min,max}=geometry.boundingBox;
  const uv=new Float32Array(pos.count*2);
  for(let i=0;i<pos.count;i++){
    const u=(max.z-pos.getZ(i))/(max.z-min.z);
    const v=(pos.getX(i)-min.x)/(max.x-min.x);
    uv[i*2]=(x0+u*(x1-x0))/width;
    uv[i*2+1]=1-(y0+v*(y1-y0))/height;
  }
  geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
  const mat=mesh.material;
  mat.map=texture;mat.color.setScalar(1);mat.metalness=.06;mat.roughness=.56;
  mat.polygonOffset=true;mat.polygonOffsetFactor=-.5;mat.polygonOffsetUnits=-1;
}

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
      mat.color.set(0x700b04);mat.emissive.set(0xff1906);
    } else if(id===469 || id===476){
      mat.color.set(0x93a2b3);mat.emissive.set(0xc0e5ff);
    } else {
      mat.color.set([267,274].includes(id)?0x292929:0x181a1d);
      mat.roughness=id===124?.8:([267,274].includes(id)?.57:.4);
      mat.metalness=.12;
    }
  }
  if(mat.transparent){mat.depthWrite=false;mesh.renderOrder=id===891?2:1}
  const carbonBoard=model==='master'||model==='coral';
  const graphic=carbonBoard && group==='body' && [11,13,14,15,16,17,18,88,89,90,91].includes(id);
  const tread=group?.endsWith('Tread');
  const eva=carbonBoard?[2,3].includes(id):model==='max'?[1585,1603].includes(id):model==='pro'&&[25,26].includes(id);
  if(eva||tread){
    // The pad and its raised cells have separate geometry but identical source
    // colors. Recesses receive less diffuse light than the tops of the cells.
    mat.color.multiplyScalar(tread ? .83 : .48);
    mat.roughness=tread ? .76 : .88;mat.metalness=0;
  }
  if(group==='wing'){mat.roughness=.37;mat.color.multiplyScalar(1.26)}
  if(graphic) {
    mat.polygonOffset=true;mat.polygonOffsetFactor=-1;mat.polygonOffsetUnits=-4;
  }
  // Fine grain stays attached to the actual surface during orbit. Fade it below pixel size.
  if(!mat.transparent && !graphic && id!==480) {
    const density=model==='remote'?1200:eva?460:620;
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
      if(tread) shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
         // The edge of a 1 mm tread is smaller than a pixel at product scale.
         // Integrate it into the deck normal until the user moves in close.
         vec3 deckNormal=normalize(mat3(viewMatrix)*vec3(0.,1.,0.));
         float pixelSize=length(fwidth(vFinish));
         float top=clamp(dot(normal,deckNormal),0.,1.);
         float blend=.23+.55*smoothstep(.0008,.004,pixelSize);
         diffuseColor.rgb*=mix(.57,1.,smoothstep(.02,.94,top));
         normal=normalize(mix(normal,deckNormal,blend));`);
      const edge = group==='wing' || group==='mast' || model==='open' || model==='closed';
      if(edge) shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
        'float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.); outgoingLight+=vec3(.095,.121,.16)*rim;\n#include <opaque_fragment>');
    };
    mat.customProgramCacheKey=()=>model+'-grain-'+group+'-'+density;
  }
  return group;
}

// Keep the backlight local to the display. A soft falloff on the actual
// lens and button surround follows the screen instead of tinting the whole grip.
function illuminateLens(mesh,asset,contact){
  const mat=mesh.material;
  const lens=mat.transparent;
  const lid=mat.name.startsWith('remote_891_');
  const toBody=asset.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
  mat.onBeforeCompile=shader=>{
    shader.uniforms.toBody={value:toBody};
    shader.uniforms.contact=contact;
    shader.vertexShader='uniform mat4 toBody; varying vec3 vPanel;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvPanel=(toBody*vec4(position,1.)).xyz;');
    shader.fragmentShader='varying vec3 vPanel; uniform float contact;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',
      `vec2 delta=abs(vPanel.xz-vec2(0.,-.03573))-vec2(.01241,.0153);
       float edgeDistance=length(max(delta,0.))+min(max(delta.x,delta.y),0.);
       float proximity=smoothstep(.107,.117,vPanel.y)*${lid?'contact':'1.'};
       float spill=exp(-abs(edgeDistance)*300.)*proximity;
       ${lens?'diffuseColor.a*=mix(1.,.035,proximity*(1.-smoothstep(-.0002,.001,edgeDistance)));':''}
       outgoingLight+=vec3(.78,.9,1.)*spill*${lens?'1.5':'.74'};
       #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey=()=>mat.name+'-lcd';
}

export async function mount(host,files,model,bytes,signal,onError) {
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const {scene:asset}=await loader.parseAsync(bytes,files);
  const release=()=>asset.traverse(m=>{if(m.isMesh){m.geometry.dispose();m.material.map?.dispose();m.material.dispose()}});
  if(signal.aborted){release();return}
  // The LCD must already be lit on the very first interactive frame.
  let lcd, ink;
  const layout=deckPrints[model];
  if(layout){
    try{
      ink=await new T.TextureLoader().loadAsync(files+layout.source+'.webp');
      ink.colorSpace=T.SRGBColorSpace;
    }catch(error){release();throw error}
  }
  if(model==='remote'){
    try{lcd=await new T.TextureLoader().loadAsync(files+'display.png')}
    catch(error){release();throw error}
  }
  if(signal.aborted){ink?.dispose();lcd?.dispose();release();return}
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'});
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1;
  const canvas=renderer.domElement;
  host.append(canvas);canvas.tabIndex=0;canvas.setAttribute('aria-label','3D model. Drag or use arrow keys to rotate. Scroll here to zoom.');
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(14.5,1,.5,72);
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
    const bounce=new T.DirectionalLight(0xf0f6ff,1.65);
    bounce.position.set(3,-3,-4);scene.add(bounce);
    const edge=new T.DirectionalLight(0xc4d9ff,1.05);
    edge.position.set(-4,2,3);scene.add(edge);

  }
  const type=isMotor?'motor':model==='craft'||model==='remote'?model:'board';
  if(type==='board')renderer.toneMappingExposure=.87;
  if(ink)ink.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  const moves=[],meshes=[],contact={value:1};
  // The original assembly stays upright. Change elevation with the camera,
  // never by rolling the product away from its physical vertical axis.
  rig.updateMatrixWorld(true);
  asset.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const group=finish(mesh,model),delta=offsets[type]?.[group?.replace(/Tread$/, '')];
    if(ink && mesh.material.name===model+'_'+layout.part+'_body')fitDeckPrint(mesh,ink,layout.bounds);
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
      lcd.colorSpace=T.SRGBColorSpace;
      lcd.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
      mesh.material.dispose();
      mesh.material=new T.MeshBasicMaterial({map:lcd,side:T.DoubleSide,toneMapped:false});
      mesh.material.color.setScalar(1.22);
    }else if(model==='remote' && /^remote_(21|891|284)_/.test(mesh.material.name)){
      illuminateLens(mesh,asset,contact);
    }
    meshes.push(mesh);
  });
  const foil=type==='craft'?rearFoil(asset,scale):null;
  const orbit=new OrbitControls(camera,canvas);
  orbit.enablePan=false;orbit.enableZoom=false;orbit.enableDamping=!matchMedia("(prefers-reduced-motion: reduce)").matches;orbit.dampingFactor=.28;
  orbit.rotateSpeed=.51;orbit.mouseButtons.RIGHT=T.MOUSE.ROTATE;
  orbit.minDistance=1.5;orbit.maxDistance=Infinity;
  const view=new T.Vector3(...(isMotor?[.52,.25,-1]:type==='craft'?[1,.39,-.56]:model==='remote'?[-1,1,.52]:[-1,.59,-.69])).normalize();
  camera.position.copy(view).multiplyScalar(8);
  const noMotion=matchMedia('(prefers-reduced-motion:reduce)').matches;
  let last=0,raf=0,amount=0,target=0,zoom=1,zoomTarget=1,zoomTime=0,baseDistance=8,spreadDistance=8;
  let liftCamera=false,initialPhi=0;
  orbit.addEventListener('start',()=>{liftCamera=false});
  const pose=t=>{
    contact.value=Math.exp(-8*t);
    for(const [mesh,start,delta] of moves)mesh.position.copy(start).addScaledVector(delta,t);
    if(type==='board')rig.position.y=-.15*t*scale;
  };
  const radiusAt=t=>{
    pose(t);
    rig.updateMatrixWorld(true);
    let radius=0;
    const local=new T.Vector3();
    for(const mesh of meshes){
      const points=mesh.geometry.attributes.position;
      for(let i=0;i<points.count;i++){
        local.fromBufferAttribute(points,i).applyMatrix4(mesh.matrixWorld);
        radius=Math.max(radius,local.lengthSq());
      }
    }
    return Math.sqrt(radius);
  };
  // A fixed sphere for each configuration keeps the distance constant through
  // a full turn. Never recompute the zoom from the silhouette during a drag.
  let radius=radiusAt(0);
  if(foil){
    // Frame both ends of the lift with one camera distance, even mid-orbit.
    foil.pose(1);
    radius=Math.max(radius,radiusAt(0));
    foil.pose(0);
  }
  const spreadRadius=moves.length?radiusAt(1):radius;
  meshes.length=0;
  function tilt(t) {
    if(liftCamera){
      const s=new T.Spherical().setFromVector3(camera.position);
      s.phi=T.MathUtils.lerp(initialPhi,1.23,t);
      camera.position.setFromSpherical(s);
    }
  }
  pose(0);
  const distance=()=>T.MathUtils.lerp(baseDistance,spreadDistance,amount)*zoom;
  // Keep the original high-density stills, but avoid supersampling the entire
  // canvas during orbit, zoom, assembly and lift animations.
  let width=0,height=0,fullRatio=1,motionRatio=1,settle=0;
  function setResolution(ratio){
    if(renderer.getPixelRatio()!==ratio)
      renderer.setDrawingBufferSize(width,height,ratio);
  }
  function tick(){
    raf=0;
    if(signal.aborted)return;
    if(zoom!==zoomTarget){
      const now=performance.now();
      zoom=noMotion?zoomTarget:T.MathUtils.damp(zoom,zoomTarget,20,Math.max(.006,(now-zoomTime)/1000));
      zoomTime=now;
      if(Math.abs(zoom-zoomTarget)<.0005)zoom=zoomTarget;
      camera.position.setLength(distance());
      invalidate();
    }
    if(amount!==target){
      const now=performance.now();
      amount=noMotion?target:T.MathUtils.damp(amount,target,8,Math.max(.01,(now-last)/1000));
      last=now;
      if(Math.abs(target-amount)<.004)amount=target;
      pose(amount);tilt(amount);
      camera.position.setLength(distance());
      invalidate();
    }
    if(foil?.advance(noMotion))invalidate();
    if(orbit.update())invalidate();
    if(raf && motionRatio<fullRatio){
      setResolution(motionRatio);
      clearTimeout(settle);
      settle=setTimeout(()=>{
        if(signal.aborted || raf)return;
        setResolution(fullRatio);
        renderer.render(scene,camera);
      },110);
    }
    renderer.render(scene,camera);
  }
  function invalidate(){if(!raf&&!signal.aborted)raf=requestAnimationFrame(tick)}
  function resize(){
    const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;
    width=w;height=h;
    fullRatio=Math.min(Math.max(window.devicePixelRatio||1,1.65),2,Math.sqrt(2850000/(w*h)));
    motionRatio=Math.min(fullRatio,window.devicePixelRatio||1,Math.sqrt(1100000/(w*h)));
    renderer.setDrawingBufferSize(w,h,fullRatio);camera.aspect=w/h;
    const halfFov=Math.atan(Math.tan(T.MathUtils.degToRad(camera.fov/2))*Math.min(1,camera.aspect));
    // The straight-line interpolation of every vertex lies inside the
    // interpolated sphere. Keep 3.5% on each side even at the widest angle.
    const framing=1/Math.sin(Math.atan(.93*Math.tan(halfFov)));
    baseDistance=radius*framing;
    spreadDistance=spreadRadius*framing;
    // Preserve depth precision across portrait full view and the manual zoom range.
    camera.near=.12*Math.min(baseDistance,spreadDistance);
    camera.far=2*Math.max(baseDistance,spreadDistance);
    camera.updateProjectionMatrix();
    camera.position.setLength(distance());
    invalidate();
  }
  const observer=new ResizeObserver(resize);observer.observe(host);resize();
  orbit.addEventListener('change',invalidate);
  function magnify(factor){
    if(zoom===zoomTarget)zoomTime=performance.now();
    zoomTarget=T.MathUtils.clamp(zoomTarget*factor,.4,1.6);
    invalidate();
  }
  canvas.addEventListener('wheel',e=>{
    if(e.ctrlKey||e.metaKey||!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
    e.preventDefault();
    const unit=e.deltaMode===1?16:e.deltaMode===2?host.clientHeight:1;
    magnify(Math.exp(T.MathUtils.clamp(e.deltaY*unit,-150,150)*.00155));
  },{passive:false,signal});
  canvas.addEventListener('webglcontextlost',onError,{signal});
  canvas.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();liftCamera=false;
    const s=new T.Spherical().setFromVector3(camera.position);
    s.theta+=e.key==='ArrowLeft'?-.16:e.key==='ArrowRight'?.16:0;
    s.phi+=e.key==='ArrowUp'?-.16:e.key==='ArrowDown'?.16:0;
    camera.position.setFromSpherical(s.makeSafe());invalidate();
  },{signal});
  signal.addEventListener('abort',()=>{
    observer.disconnect();clearTimeout(settle);cancelAnimationFrame(raf);orbit.dispose();foil?.dispose();release();
    environment.dispose();renderer.dispose();canvas.remove();
  },{once:true});
  cancelAnimationFrame(raf);tick();
  return {
    separate(on){
      if(!moves.length)return;
      if(on){
        zoom=zoomTarget=1;
        const s=new T.Spherical().setFromVector3(camera.position);
        liftCamera=type==='board' && amount===0 && (s.phi>1.45 || s.phi<.62);
        initialPhi=s.phi;
      }else liftCamera=false;
      last=performance.now();target=on?1:0;invalidate();
    },
    moveFoil(raise,complete){foil?.move(raise,complete);invalidate()},
    zoom:magnify,
    reset(){foil?.reset();liftCamera=false;last=performance.now();target=0;zoom=zoomTarget=1;camera.position.copy(view).multiplyScalar(distance());orbit.update();invalidate()},
  };
}
