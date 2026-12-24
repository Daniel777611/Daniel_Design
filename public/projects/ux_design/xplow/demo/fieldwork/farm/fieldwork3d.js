import * as THREE from 'three';
import * as game from './engine.js';
import { createFarmWorld } from './world3d.js';
import { dusk } from './sunset-rig.js';
import { fleetDistance } from './fleet-distance.js';
import { loadVehicleFactory } from './machine3d.js';
import { createDeviceScreen } from './figma-screens3d.js';
import { createPortfolioTablet } from './portfolio-tablet.js';
import { parcelLayout, parcelLabels, zoneIds } from '../../parcel-layout.mjs';
import { cabOperationalReadouts } from './hmi-paint.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { MeshoptDecoder } from '/projects/industrial_design/project4/experience/vendor/meshopt_decoder.js';
import { GLTFLoader } from '../vendor/three/GLTFLoader.js';
import { setupFarmXR } from './xr3d.js';
import { buildAfsRoute, continueFleetPreview, createFleetPreview, distanceForWork, sampleAfsRoute,
  sampleTurnaround, turnaroundLength } from './fleet-preview.js';
import { cabSettings, newCabDraft, applySettingPage, changeSetting, topSpeed, setSpeed, setRange,
  powerForTask, implementRate, defaultRows, hmiZones, toggleTurnSignal, turnSignalPhase,
  advanceCabImplement, trackTurnSignal } from './hmi-controls.js';

const $ = id => document.getElementById(id);
const viewport = $('viewport');
const cashText = value => '$' + value.toLocaleString('en-US');
const round = game.round;
const clamp = game.clamp;
const walkingEye = 1.65;
const driveEye = new THREE.Vector3();
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(64, 1, .035, 1050);
const freeEye = new THREE.Vector3(2.2, walkingEye, 7.25);
let state = createFleetPreview();
state.speed = 1;
const operationalFields = new Set(state.fields.map(field => field.id));
for (const {id} of parcelLayout) {
  if (!operationalFields.has(id)) {
    state.fields.push({id, name:parcelLabels[id], crop:null, stage:'unregistered', mapOnly:true});
  }
}
let fieldId = state.focus;
let vehicleId = state.cab;
let cropId = state.fields.find(f=>f.id===fieldId).crop;
let tabletView = 'fields';
let selectedReport=null;
let reportMetric='work';
let selectedEmployee;
let statsMetric='temperature';
let portfolioSettings={units:'metric'};
let hmiView = 'home';
let hmiReturn = 'home';
let hmiEditReturn = 'home';
let hmiAccessoryReturn = 'home';
const editableHmiPages = ['speed','lifter','pto','hydraulic'];
let draft = null;
let selectedRows = [];
let rowPage = 0;
let startMode = 'now';
let mounted = null;
let tabletOpen = false;
let hmiFocus = false;
let message = '';
let toastTimer = 0;
let yaw = Math.atan2(freeEye.x, freeEye.z - 4);
let pitch = -.075;
let headYaw = 0;
let headPitch = -.14;
let movementPhase = 0;
let input = null;
let saveIn = 0;
let drawIn = 0;
let renderer;
let orbit;
let xr;
let xrCabYaw=0;
let xrMountedId=null;
let xrCabEyeHeight=walkingEye;
const xrDrive={forward:0,turn:0};
let viewMode='product';
let followingVehicle=false;
let atRiver=false;
let frameForTablet=false;
const followDelta=new THREE.Vector3();
let nativeProduct;
const routeVisuals=new Map();
const pressed = new Set();
const rigs = new Map();
const ray = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const farmPlane = new THREE.Plane(new THREE.Vector3(0,1,0),0);
const farmPoint = new THREE.Vector3();
const displayPlane = new THREE.Plane();
const displayPoint = new THREE.Vector3();
const euler = new THREE.Euler(0,0,0,'YXZ');
const normal = new THREE.Vector3();
const screenPosition = new THREE.Vector3();
const desiredPosition = new THREE.Vector3();
const desiredOrientation = new THREE.Quaternion();
const eyeGuide = new THREE.Object3D();
const originalZones = {...hmiZones,...zoneIds};
const tabletViews = ['fields','fleet','people','records','statistics','settings'];
const reportMetrics = ['work','speed','energy','pto','time'];
const statisticsMetrics = ['temperature','precipitation'];
const unitSystems = ['metric','imperial'];

function save() {
  state.focus = fieldId;
  state.cab = vehicleId;
}
function report(text) {
  message = text;
  $('toast3d').textContent = text;
  $('toast3d').classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    $('toast3d').classList.remove('visible');
    message = '';
  }, 3700);
  refreshScreens();
}

let world;
let tablet;
let hmi;
let glass;
let tabletBody;
let contactShadow;
let cabFeed;
let cabCamera;
let cabTarget;
let cabPixels;
let cabImage;
let cabFeedVersion=0;
const startPositions = [
  {x:0,z:4,yaw:0},
  {x:-5.8,z:7,yaw:.16},
  {x:-8.5,z:12.3,yaw:.16}
];

function makeSensingField() {
  const group=new THREE.Group();
  group.position.set(0,.032,-1.6);
  for(let i=0;i<3;i++) {
    const band=new THREE.Mesh(new THREE.RingGeometry(i*2.2,(i+1)*2.2,48,1,Math.PI/2-.48,.96),
      new THREE.MeshBasicMaterial({color:0x26b989,transparent:true,opacity:.11-i*.025,side:THREE.DoubleSide,depthWrite:false}));
    band.rotation.x=-Math.PI/2;
    group.add(band);
  }
  return group;
}
function placeRig(id, chassis, position) {
  const existing = rigs.get(id);
  if (existing) scene.remove(existing.root);
  const {root, screen, seat} = chassis;
  root.position.set(position.x,world.groundHeight(position.x,position.z),position.z);
  root.rotation.y = position.yaw;
  const sensing=makeSensingField();
  root.add(sensing);
  const fixtures={
    front:[[-.137,1.05,-1.7],[.128,1.05,-1.7]].map(origin=>[origin,[origin[0],0,-4.1]]),
    rear:[[[0,.8,1.45],[0,0,9]]],left:[[[-.58,.9,0],[-7,0,0]]],right:[[[.58,.9,0],[7,0,0]]],
  };
  const lights=Object.fromEntries(Object.entries(fixtures).map(([direction,positions])=>[
    direction,positions.map(([origin,aim])=>{
      const isFront=direction==='front';
      const light=new THREE.SpotLight(isFront?0xf7faff:0xfff2ca,31/positions.length,24,.55,.65,1.6);
      light.position.fromArray(origin);
      light.target.position.fromArray(aim);
      light.visible=false;
      root.add(light,light.target);
      return light;
    }),
  ]));
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.55,3.7),contactShadow);
  shadow.rotation.x=-Math.PI/2;
  shadow.position.set(0,.074,.08);
  root.add(shadow);
  const rig = {...chassis,root,screen,seat,lights,shadow,sensing,velocity:0,approach:null,arrived:false};
  scene.add(root);
  rigs.set(id,rig);
  return rig;
}
function tabletMesh() {
  const shape = new THREE.Shape();
  shape.moveTo(-.48,-.308);
  shape.lineTo(.48,-.308);
  shape.quadraticCurveTo(.509,-.308,.509,-.28);
  shape.lineTo(.509,.28);
  shape.quadraticCurveTo(.509,.308,.48,.308);
  shape.lineTo(-.48,.308);
  shape.quadraticCurveTo(-.509,.308,-.509,.28);
  shape.lineTo(-.509,-.28);
  shape.quadraticCurveTo(-.509,-.308,-.48,-.308);
  const unit = new THREE.Group();
  const shell = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape,{depth:.013,bevelEnabled:true,bevelThickness:.005,bevelSize:.006,bevelSegments:2,steps:1}),
    new THREE.MeshStandardMaterial({color:0x222924,roughness:.58,metalness:.32})
  );
  unit.add(shell);
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(.96,.576),new THREE.MeshBasicMaterial({map:tablet.texture,toneMapped:false}));
  surface.position.z = .02;
  unit.add(surface);
  const sensor = new THREE.Mesh(new THREE.CircleGeometry(.0035,12),new THREE.MeshBasicMaterial({color:0x596758}));
  sensor.position.set(0,.298,.02);
  unit.add(sensor);
  unit.visible = false;
  camera.add(unit);
  return {unit,surface};
}

async function loadPackagedValley() {
  try {
    const asset = new URL('../assets/farm/xplow-unreal-valley-packed1.glb',import.meta.url);
    const house = new URL('../assets/farm/dusk/riverhouse-ue.glb',import.meta.url);
    const [{scene:packed},lodge] = await Promise.all([
      new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(asset.href),
      new GLTFLoader().loadAsync(house.href).catch(()=>null),
    ]);
    packed.updateMatrixWorld(true);
    const roles = {Riverhouse:lodge?.scene.getObjectByName('XPLOW_Riverhouse')};
    for (const role of ['Terrain','River','Road','Buildings']) {
      const node = packed.getObjectByName('XPLOW_'+role);
      if (!node) throw new Error(`The Unreal farm package is missing ${role}.`);
      const mesh = node.clone(true);
      node.matrixWorld.decompose(mesh.position,mesh.quaternion,mesh.scale);
      roles[role] = mesh;
    }
    viewport.dataset.sceneSource='unreal-export';
    return roles;
  } catch (error) {
    console.warn('Unreal farm assets could not be loaded. Loading the equivalent local environment.',error);
    viewport.dataset.sceneSource='local-geometry';
    return undefined;
  }
}

export async function init(productStream, {initialView='product'} = {}) {
  nativeProduct = productStream;
  renderer = new THREE.WebGLRenderer({antialias:false, powerPreference:'high-performance'});
  const selectFleetDetail=fleetDistance(renderer);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.domElement.tabIndex = 0;
  const embedded = window.parent !== window;
  renderer.domElement.setAttribute('aria-label',embedded ? 'EELITE farm. Drag to rotate and use the zoom buttons.' : 'EELITE 3D experience. Drag to rotate and scroll to zoom.');
  viewport.append(renderer.domElement);
  orbit=new OrbitControls(camera,renderer.domElement);
  orbit.enableDamping=true;
  orbit.enableZoom=!embedded;
  if (embedded) orbit.mouseButtons.MIDDLE=null;
  orbit.dampingFactor=.075;
  orbit.maxPolarAngle=Math.PI*.498;
  orbit.minDistance=3.8;
  orbit.maxDistance=28;
  orbit.enablePan=true;
  scene.add(camera);
  world = createFarmWorld(scene, await loadPackagedValley());
  const shadowCanvas=document.createElement('canvas');
  shadowCanvas.width=shadowCanvas.height=64;
  const shadowCtx=shadowCanvas.getContext('2d');
  const falloff=shadowCtx.createRadialGradient(32,32,9,32,32,32);
  falloff.addColorStop(0,'#37463f66');
  falloff.addColorStop(.6,'#37463f28');
  falloff.addColorStop(1,'#37463f00');
  shadowCtx.fillStyle=falloff;
  shadowCtx.fillRect(0,0,64,64);
  contactShadow=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false});
  freeEye.y = world.groundHeight(freeEye.x,freeEye.z)+walkingEye;
  camera.position.copy(freeEye);
  camera.rotation.set(pitch,yaw,0,'YXZ');
  tablet = createPortfolioTablet();
  hmi = createDeviceScreen('hmi');
  ({unit:tabletBody,surface:glass}=tabletMesh());
  world.updateFields?.(state.fields);
  let contextLost=false;
  let pixelBudget=1900000;
  renderer.domElement.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    contextLost=true;
    $('loading').hidden=false;
    $('loading').querySelector('span').textContent='Restoring the farm view…';
  });
  renderer.domElement.addEventListener('webglcontextrestored',()=>{
    contextLost=false;
    $('loading').hidden=rigs.size>0;
    renderer.shadowMap.needsUpdate=true;
    // Reset the cached directional shadow even if the camera has not moved.
    scene.traverse(node=>{if(node.isDirectionalLight&&node.castShadow)node.shadow.needsUpdate=true;});
    resize();
  });
  const resize = () => {
    const {clientWidth:w,clientHeight:h}=viewport;
    if(!w||!h) return;
    // setSize clears the WebGL back buffer, even when dimensions are unchanged.
    const ratio=Math.min(devicePixelRatio*1.18,2,Math.sqrt(pixelBudget/(w*h)));
    if(renderer.domElement.width!==Math.floor(w*ratio) || renderer.domElement.height!==Math.floor(h*ratio)){
      renderer.setDrawingBufferSize(w,h,ratio);
    }
    camera.aspect = w/h;
    updateCameraFraming();
    camera.updateProjectionMatrix();
    if(rigs.size && viewMode==='farm' && !tabletOpen && !followingVehicle) {
      if(atRiver) adjustRiverLens();
      else fitFarmOverview();
    }

  };
  resize();
  new ResizeObserver(resize).observe(viewport);
  let viewportVisible=true;
  new IntersectionObserver(([entry])=>{viewportVisible=entry.isIntersecting;}).observe(viewport);
  $('loading').querySelector('span').textContent = 'Loading the EELITE 3D model…';
  let last = performance.now();
  let lastShadow = 0;
  let slow=0,fast=0;
  renderer.setAnimationLoop(now=>{
    const elapsed=now-last;
    const dt = Math.min(.1, elapsed/1000);
    last = now;
    if(contextLost || !rigs.size || ((!viewportVisible || document.hidden) && !renderer.xr.isPresenting)) return;
    const moved=animate(dt);
    if(viewMode!=='product') {
      xr?.update(dt);
      if (!renderer.xr.isPresenting) {
        slow=elapsed>53 ? slow+1 : 0;
        fast=elapsed<24 ? fast+1 : 0;
        if((slow>=12 && pixelBudget>735000)||(fast>=110 && pixelBudget<1900000)){
          pixelBudget=slow ? Math.max(735000,pixelBudget*.65) : Math.min(1900000,pixelBudget*1.15);
          slow=fast=0;
          const {clientWidth:w,clientHeight:h}=viewport;
          if(w&&h) renderer.setDrawingBufferSize(w,h,Math.min(devicePixelRatio*1.18,2,Math.sqrt(pixelBudget/(w*h))));
        }
        updateCameraFraming();
        updateCameraNearPlane();
      }
      camera.getWorldPosition(desiredPosition);
      const lightingMoved=world.updateLightFocus(!mounted&&viewMode!=='walk'?orbit.target:desiredPosition);
      if((lightingMoved || (moved && (!atRiver || orbit.target.x>-130))) && now-lastShadow>60) {
        lastShadow=now;
        renderer.shadowMap.needsUpdate=true;
      }
      selectFleetDetail(rigs,camera);
      world.orchard.focusOrchard(camera.position,atRiver&&orbit.target.x<-136);
      world.updateWeather(renderer,camera,now);
      renderer.render(scene,camera);
    }
  });
  const vehicleFactory = loadVehicleFactory(renderer,world,{studioEnvironment:Boolean($('product-studio'))});
  camera.fov=55;
  fitFarmOverview();
  camera.updateProjectionMatrix();
  orbit.update();
  world.updateLightFocus(orbit.target);
  renderer.render(scene,camera);
  return vehicleFactory.then(createVehicle=>{
    state.fleet.forEach((v,i)=>placeRig(v.id,createVehicle(),startPositions[i]));
    positionPreviewFleet();
    renderer.shadowMap.needsUpdate=true;
    connectInput();
    xr=setupFarmXR({renderer,scene,camera,button:$('enter-vr'),
      getTargets:()=>[
        ...(tabletOpen?[{mesh:glass,hit:uv=>tablet.hit(uv)}]:[]),
        ...(mounted?[{mesh:rigs.get(mounted).screen,hit:uv=>hmi.hit(uv)}]:[])
      ],
      onAction:(action,value)=>{
        if(action==='mount') mount();
        else if(action==='tablet') showTablet(!tabletOpen);
        else if(action==='close-device') closeDevice();
        else if(action==='focus') {if(mounted) showTablet(false);else mount();}
        else if(action==='outside-start') startOutsideAfs();
        else handleScreen({action,value});
      },
      onEnter:({rig:stage})=>{
        nativeProduct.setActive(false);
        pressed.clear();viewMode='walk';orbit.enabled=false;document.body.classList.add('immersive');
        xrCabYaw=0;xrMountedId=null;
        hmiFocus=false;tabletOpen=false;setDeviceHints();
        const car=rigs.get(vehicleId).root;
        stage.position.set(car.position.x+2.1,world.groundHeight(car.position.x+2.1,car.position.z+2.8),car.position.z+2.8);
        stage.rotation.y=Math.atan2(2.1,2.8);
      },
      onMove:({forward,strafe,delta,rig:stage})=>{
        xrDrive.forward=forward;xrDrive.turn=strafe;
        if(!mounted) {
          const x=clamp(stage.position.x+delta.x,world.bounds.minX,world.bounds.maxX);
          const z=clamp(stage.position.z+delta.z,world.bounds.minZ,world.bounds.maxZ);
          stage.position.set(x,world.groundHeight(x,z),z);
          camera.getWorldPosition(freeEye);
        } else xrCabYaw=Math.atan2(Math.sin(stage.rotation.y-rigs.get(mounted).root.rotation.y),Math.cos(stage.rotation.y-rigs.get(mounted).root.rotation.y));
      },
      onExit:()=>{document.body.classList.remove('immersive');setView('farm');},
      floorHeight:(x,z)=>world.groundHeight(x,z),
      allowSnapTurn:()=>!mounted,
      canMove:(x,z)=>x>world.bounds.minX&&x<world.bounds.maxX&&z>world.bounds.minZ&&z<world.bounds.maxZ&&world.canAccess(x,z,.33),
      onStatus:(text,{state})=>{
        $('enter-vr').hidden=!['ready','presenting'].includes(state);
        if(state==='error') report(/[\p{Script=Han}]/u.test(text) ? 'Unable to open the VR session. Check headset and browser permissions.' : text);
      }
    });
    setView(initialView);
    refreshScreens();
    $('loading').hidden=true;
    window.fieldworkPortfolio={
      snapshot: screenInfo,
      control(action,value) {
        if (!validPortfolioControl(action,value)) return null;
        if (action==='select-vehicle') {
          vehicleId=value;
          save();
          refreshScreens();
          return screenInfo();
        }
        handleScreen({action,value});
        return screenInfo();
      },
      start() {
        startOutsideAfs();
        return screenInfo();
      },
      view(mode) {
        if(mode==='tablet'||mode==='xplow') showTablet(true);
        else if(mode==='cab') $('view-cab').click();
        else if(mode==='tractouch') $('focus-button').click();
        else if(mode==='close') closeDevice();
        else if(mode==='follow') followSelectedVehicle();
        else if(mode==='river') visitRiver();
        else if(['product','farm','walk'].includes(mode)) setView(mode);
        return screenInfo();
      },
      zoom(direction) {
        if (direction!==1 && direction!==-1) return;
        if (mounted || viewMode!=='farm') setView('farm');
        if (!orbit.enabled || renderer.xr.isPresenting) return;
        followDelta.subVectors(camera.position,orbit.target);
        const distance=followDelta.length();
        const next=clamp(distance*(direction===1 ? .79 : 1/.79),orbit.minDistance,orbit.maxDistance);
        camera.position.copy(orbit.target).addScaledVector(followDelta,next/Math.max(.001,distance));
        orbit.update();
        updateCameraNearPlane();
      },
      frameTablet(open) {
        frameForTablet=Boolean(open);
        updateCameraFraming();
      },
    };
    window.dispatchEvent(new Event('fieldwork-ready'));
  }).catch(error=>{
    console.error(error);
    $('loading').querySelector('span').textContent='Unable to load the EELITE 3D model. Reload to try again.';
    throw error;
  });
}

function vehicleRecord(id) { return state.fleet.find(v=>v.id===id); }
function taskFor(id) { return game.vehicleTask(state,id); }
function validPortfolioControl(action,value) {
  switch(action) {
    case 'tablet-view': return tabletViews.includes(value);
    case 'field': return state.fields.some(field=>field.id===value);
    case 'vehicle':
    case 'select-vehicle':
    case 'employee': return Boolean(vehicleRecord(value));
    case 'stats-metric': return statisticsMetrics.includes(value);
    case 'metric-units': return unitSystems.includes(value);
    case 'tablet-report': return Number.isSafeInteger(value) &&
      (state.history.some(item=>item.id===value)||state.tasks.some(item=>item.id===value));
    case 'report-metric': return reportMetrics.includes(value);
    case 'dispatch':
    case 'close-tablet': return value==null;
    default: return false;
  }
}

function fitFarmOverview() {
  const points=parcelLayout.flatMap(parcel=>parcel.polygon);
  const center=world.overviewCenter;
  const yard=world.serviceYard;
  points.push({x:yard.x+yard.width/2,z:yard.z+yard.depth/2});
  if (camera.aspect>1.15) points.push({x:world.bounds.minX-67,z:center.z-12});
  const target=orbit.target.set(center.x-(camera.aspect>1.15?23:0),9,center.z+13);
  const direction=new THREE.Vector3(.65,.42,.63).normalize();
  camera.position.copy(target).add(direction);
  camera.lookAt(target);
  const inverse=camera.quaternion.clone().invert();
  const local=new THREE.Vector3();
  const tangent=Math.tan(THREE.MathUtils.degToRad(camera.fov*.5))*.86;
  let distance=0;
  for(const {x,z} of points) {
    local.set(x,0,z).sub(target).applyQuaternion(inverse);
    distance=Math.max(distance,local.z+Math.abs(local.x)/(tangent*camera.aspect),local.z+Math.abs(local.y)/tangent);
  }
  orbit.maxDistance=Math.max(220,distance*1.35);
  camera.position.copy(target).addScaledVector(direction,distance);
  updateCameraNearPlane(true);
}

function updateCameraNearPlane(overview = viewMode==='farm' && !mounted) {
  // Use the available depth precision for the much larger overview distances.
  // The asphalt, lane paint and furrows can all stay at physical ground level.
  const near = overview ? Math.max(.035,camera.position.distanceTo(orbit.target)*.008) : .035;
  if (Math.abs(near-camera.near)<.025) return;
  camera.near=near;
  camera.updateProjectionMatrix();
}

function updateCameraFraming() {
  const viewWidth = camera.getFilmWidth()*Math.tan(THREE.MathUtils.degToRad(camera.fov*.5))*camera.aspect;
  const tabletShare = THREE.MathUtils.smoothstep(camera.aspect,1.15,2.05)*.58;
  const shift = frameForTablet && viewMode==='farm' && viewport.clientWidth>720 ? viewWidth*tabletShare : 0;
  if (camera.filmOffset === shift) return;
  camera.filmOffset=shift;
  camera.updateProjectionMatrix();
}

function setView(requested) {
  if(!rigs.size||renderer.xr.isPresenting) return;
  const mode=requested==='product'&&!$('product-studio') ? 'farm' : requested;
  followingVehicle=false;
  atRiver=false;
  tabletOpen=false;hmiFocus=false;mounted=null;draft=null;
  pressed.clear();viewMode=mode;
  nativeProduct.setActive(mode==='product');
  const rig=rigs.get(vehicleId);
  const p=rig.root.position;
  orbit.enabled=mode==='farm';
  orbit.minDistance=7;
  orbit.maxDistance=220;
  orbit.enablePan=true;
  camera.fov=55;
  if(mode==='farm') {
    fitFarmOverview();
  } else if(mode==='walk') {
    freeEye.set(p.x+2.3,world.groundHeight(p.x+2.3,p.z+3.4)+walkingEye,p.z+3.4);
    yaw=Math.atan2(freeEye.x-p.x,freeEye.z-p.z);
    pitch=-.13;
    camera.position.copy(freeEye);
    camera.rotation.set(pitch,yaw,0,'YXZ');
  }
  camera.updateProjectionMatrix();
  orbit.update();
  renderer.shadowMap.needsUpdate=true;
  document.body.dataset.view=mode;
  setDeviceHints();
}
function adjustRiverLens() {
  const fov=THREE.MathUtils.radToDeg(2*Math.atan(.863/camera.aspect));
  camera.fov=clamp(fov,47,78);
  camera.updateProjectionMatrix();
}

function visitRiver() {
  if(!rigs.size||renderer.xr.isPresenting)return;
  setView('farm');
  atRiver=true;
  frameForTablet=false;
  orbit.minDistance=8;
  orbit.maxDistance=165;
  orbit.target.fromArray(dusk.target);
  camera.position.fromArray(dusk.eye);
  camera.position.z+=3.7;
  orbit.target.x+=.8;
  orbit.target.y+=.75;
  adjustRiverLens();
  updateCameraFraming();
  updateCameraNearPlane();
  orbit.update();
  renderer.shadowMap.needsUpdate=true;
}

function followSelectedVehicle() {
  setView('farm');
  const rig=rigs.get(vehicleId);
  if(!rig || renderer.xr.isPresenting) return;
  orbit.target.copy(rig.root.position);
  orbit.target.y+=.8;
  camera.position.copy(orbit.target).add(new THREE.Vector3(6.5,3.55,8.8));
  orbit.update();
  followingVehicle=true;
}

function updateRouteVisuals() {
  for(const [id,visual] of routeVisuals) if(!state.tasks.some(t=>t.id===id&&t.status!=='done')) {
    scene.remove(visual);visual.geometry.dispose();visual.material.dispose();routeVisuals.delete(id);
  }
  for(const task of state.tasks.filter(t=>t.status!=='done')) {
    const signature=(task.rows??defaultRows).join(',');
    if(routeVisuals.has(task.id)&&routeVisuals.get(task.id).userData.signature!==signature) {
      const old=routeVisuals.get(task.id);scene.remove(old);old.geometry.dispose();old.material.dispose();routeVisuals.delete(task.id);
    }
    if(routeVisuals.has(task.id)) continue;
    const route=farmRoute(task);
    const positions=[];
    for(const {start:a,end:b,distance:length} of route.segments) {
      const x=(b.z-a.z)/length*.105,z=-(b.x-a.x)/length*.105,y=.077;
      positions.push(a.x+x,y,a.z+z,a.x-x,y,a.z-z,b.x+x,y,b.z+z,b.x+x,y,b.z+z,a.x-x,y,a.z-z,b.x-x,y,b.z-z);
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    const visual=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color:0x1aa775,transparent:true,opacity:.38,side:THREE.DoubleSide,depthWrite:false}));
    visual.userData.signature=signature;
    scene.add(visual);routeVisuals.set(task.id,visual);
  }
}
function nearestRig() {
  let best = null;
  let distance = 4.15;
  for(const [id,rig] of rigs) {
    if (Math.abs(rig.velocity) > .6) continue;
    const gap = Math.hypot(rig.root.position.x-freeEye.x,rig.root.position.z-freeEye.z);
    if (gap<distance) {distance=gap;best=id;}
  }
  return best;
}
function mount(selectedId) {
  if (tabletOpen) showTablet(false);
  if (mounted) {
    const rig=rigs.get(mounted);
    if (Math.abs(rig.velocity) > .9) {report('Stop the vehicle before getting out.');return;}
    const step=rig.root.localToWorld(new THREE.Vector3(-1.45,0,.36));
    freeEye.set(step.x,world.groundHeight(step.x,step.z)+walkingEye,step.z);
    if(renderer.xr.isPresenting) xr.rig.position.set(step.x,world.groundHeight(step.x,step.z),step.z);
    yaw=rig.root.rotation.y-Math.PI/2;
    pitch=-.1;
    mounted=null;
    hmiView='home';
    draft=null;
    setFocus(false);
  } else {
    const id=selectedId??(viewMode!=='walk'?vehicleId:nearestRig());
    if (!id) {report('Approach a parked EELITE to enter the cab.');return;}
    mounted=id;
    nativeProduct.setActive(false);
    viewMode='walk';orbit.enabled=false;document.body.dataset.view='walk';
    vehicleId=id;
    hmiView='home';
    draft=null;
    headYaw=0;
    headPitch=-.14;
    pressed.clear();
  }
  refreshScreens();
  setDeviceHints();
}

function drivingView(task) {
  return task?.status==='running'||task?.status==='paused'?'work':'home';
}

function cabBack(task) {
  if(hmiView==='outside'&&mounted) vehicleRecord(mounted).hmiArmed=false;
  if(hmiView==='stop') hmiView='work';
  else if(hmiView==='routeMap'||hmiView==='mode') hmiView='route';
  else if(hmiView==='start'||hmiView==='outside') hmiView='mode';
  else if(hmiView==='alerts') hmiView=hmiReturn;
  else if(editableHmiPages.includes(hmiView)) hmiView=hmiEditReturn;
  else if(['lights','camera','reverse'].includes(hmiView)) hmiView=hmiAccessoryReturn;
  else hmiView=drivingView(task);
  if(!editableHmiPages.includes(hmiView)) draft=null;
}

function beginAfs(v,task) {
  if(!task) {report('Assign a task to this vehicle in XPLOW first.');return false;}
  if(powerForTask(cabSettings(v),task)<=0) {report('Set an operating speed above zero before starting.');return false;}
  task.afs=true;
  if(!game.toggleWork(state,task)) {report('The battery is too low. Charge the vehicle before starting.');return false;}
  v.hmiArmed=false;
  hmiView='work';
  report('AFS started. The vehicle is heading to the work area.');
  return true;
}

function startOutsideAfs() {
  const id=nearestRig();
  if(!mounted&&id&&vehicleRecord(id).hmiArmed&&beginAfs(vehicleRecord(id),taskFor(id))) save();
}

function handleCab(action,value,v,task) {
  const settings=cabSettings(v);
  switch(action) {
    case 'cab-open': {
      if(value===hmiView) break;
      if(value==='afs') {
        if(task?.status==='running'||task?.status==='paused') {hmiView='work';break;}
        if(!task) {report('Create a task for this vehicle in XPLOW before starting AFS.');break;}
        selectedRows=[...(task.rows??[])];
        rowPage=0;
        startMode='now';
        hmiView='route';
        break;
      }
      if(value==='record') {
        const last=state.history.find(item=>item.vehicle===v.id);
        if(v.interrupted&&(!last||v.interrupted.id>last.id)) hmiView='interrupted';
        else if(last) hmiView='complete';
        else report('This vehicle has no completed or interrupted work records.');
        break;
      }
      if(value==='alerts') hmiReturn=hmiView;
      if(editableHmiPages.includes(value)) {
        if(!editableHmiPages.includes(hmiView)) hmiEditReturn=hmiView;
        draft=newCabDraft(v);
      }
      if(['lights','camera','reverse'].includes(value)&&!['lights','camera','reverse'].includes(hmiView)) {
        hmiAccessoryReturn=editableHmiPages.includes(hmiView)?hmiEditReturn:hmiView;
        draft=null;
      }
      hmiView=value;
      break;
    }
    case 'cab-back': cabBack(task);break;
    case 'cab-apply':
      if(draft) applySettingPage(v,draft,hmiView);
      cabBack(task);
      break;
    case 'cab-value':
    case 'cab-step':
      if(!draft) break;
      if(value.field==='speed') {
        setSpeed(draft,action==='cab-step'?topSpeed(draft)+value.by:value.amount);
      } else if(!value.field.startsWith('hydraulic.')||draft.hydraulic[value.field.split('.')[1]].mode!=='lock') {
        changeSetting(draft,value.field,action==='cab-step'?value.by:value.amount,action==='cab-step'?'step':'set');
      }
      break;
    case 'cab-range': if(draft) setRange(draft,value);break;
    case 'cab-hydraulic-lock':
      if(draft) draft.hydraulic[value].mode=draft.hydraulic[value].mode==='lock'?'extend':'lock';
      break;
    case 'cab-lift-mode':
      settings.lifter.mode=settings.lifter.mode===value?'position':value;
      break;
    case 'cab-light':
      if(value==='all') {
        const enabled=!Object.values(settings.lights).some(Boolean);
        for(const light of Object.keys(settings.lights)) settings.lights[light]=enabled;
      } else settings.lights[value]=!settings.lights[value];
      break;
    case 'cab-signal':
      toggleTurnSignal(settings,value);
      rigs.get(v.id).turnTracking=null;
      break;
    case 'cab-charge':
      if(Math.abs(rigs.get(v.id).velocity)>.4) {report('Stop the vehicle before charging.');break;}
      if(game.charge(state,v.id)) report(`${v.id} is fully charged.`);
      else report(v.battery>=99.5?'The battery is already full.':'Pause the task and check the available balance.');
      break;
    case 'cab-help': report('Select AFS to see your task. Drag to look around the cab and select controls on the display.');break;
    case 'cab-row':
      selectedRows=selectedRows.includes(value)?selectedRows.filter(row=>row!==value):[...selectedRows,value].sort((a,b)=>a-b);
      break;
    case 'cab-row-page': rowPage=value;break;
    case 'cab-row-group': {
      const rows=Array.from({length:20},(_,i)=>rowPage*20+i+1).filter(row=>value==='all'||row%2===1);
      const next=selectedRows.filter(row=>!rows.includes(row));
      selectedRows=(rows.every(row=>selectedRows.includes(row))?next:[...next,...rows]).sort((a,b)=>a-b);
      break;
    }
    case 'cab-next':
      if(hmiView==='route') {
        if(!selectedRows.length) {report('Select the working rows before confirming.');break;}
        if(!task) break;
        task.rows=[...selectedRows];
        hmiView='mode';
      } else if(hmiView==='mode') {
        hmiView=startMode==='outside'?'outside':'start';
        if(startMode==='outside') {v.hmiArmed=true;report('Close the display and exit the vehicle before starting AFS from outside.');}
      }
      break;
    case 'cab-start-mode': startMode=value;break;
    case 'cab-start': beginAfs(v,task);break;
    case 'cab-pause':
      if(task&&game.toggleWork(state,task)) hmiView='work';
      else report('The battery is too low to continue.');
      break;
    case 'cab-stop': {
      const result=game.stopWork(state,task);
      if(result) {v.interrupted=result;hmiView='interrupted';}
      else hmiView='home';
      break;
    }
  }
}
function setFocus(open) {
  if (open&&!mounted) return;
  hmiFocus=open;
  if (open) {
    tabletOpen=false;
    pressed.clear();
  }
  setDeviceHints();
  refreshScreens();
}
function showTablet(open) {
  if(open&&viewMode==='product') setView('farm');
  tabletOpen=open;
  if (open) {
    hmiFocus=false;
    pressed.clear();
  }
  orbit.enabled=!open&&!mounted&&viewMode!=='walk'&&!renderer.xr.isPresenting;
  setDeviceHints();
  refreshScreens();
}
function setDeviceHints() {
  document.body.classList.toggle('device-open',tabletOpen||hmiFocus);
  document.body.classList.toggle('hmi-focus',hmiFocus);
  tabletBody.visible=tabletOpen;
  $('device-hints').hidden=!(tabletOpen||hmiFocus);
  $('device-name').textContent=tabletOpen?'XPLOW':'TracTouch';
  $('tablet-button').setAttribute('aria-pressed',String(tabletOpen));
  $('focus-button').setAttribute('aria-pressed',String(hmiFocus));
  $('view-product').setAttribute('aria-pressed',String(viewMode==='product'));
  $('view-farm').setAttribute('aria-pressed',String(viewMode==='farm'&&!tabletOpen));
  $('view-cab').setAttribute('aria-pressed',String(Boolean(mounted&&!tabletOpen&&!hmiFocus)));
}

function screenInfo() {
  const field=state.fields.find(candidate=>candidate.id===fieldId);
  const canDispatch=Boolean(field&&!field.mapOnly&&game.availableJob(field)&&
    !game.fieldTask(state,fieldId)&&!taskFor(vehicleId));
  return {
    state, selectedField:fieldId, selectedVehicle:vehicleId, selectedCrop:cropId,
    tabletView, selectedReport, reportMetric, selectedEmployee, statsMetric, settings:portfolioSettings, canDispatch,
    hmiView, draft, selectedRows, rowPage, startMode, message, focus:hmiFocus,
    fleetTelemetry:Object.fromEntries([...rigs].map(([id,rig])=>[id,{
      speed:round(Math.abs(rig.velocity)*3.6,1), field:taskFor(id)?.field,
      implement:cabOperationalReadouts(rig.implementTelemetry)
    }])),
    fleetSettings:Object.fromEntries(state.fleet.map(v=>[v.id,cabSettings(v)]))
  };
}

function refreshScreens() {
  if (!tablet||!hmi||viewMode==='product') return;
  world.selectField?.(fieldId);
  updateRouteVisuals();
  const info = screenInfo();
  if (tabletOpen) tablet.draw({...info,vehicle:vehicleRecord(vehicleId),task:taskFor(vehicleId),drivingSpeed:0});
  if (!mounted) return;
  const rig=rigs.get(mounted);
  const task=taskFor(mounted);
  const vehicle=vehicleRecord(mounted);
  const settings=cabSettings(vehicle);
  const speed=Math.abs(rig.velocity)*3.6;
  if (rig.screen.material.map!==hmi.texture) {
    rig.screen.material=rig.screen.material.clone();
    rig.screen.material.map=hmi.texture;
    rig.screen.material.color.set(0xffffff);
    rig.screen.material.needsUpdate=true;
  }
  hmi.draw({...info,vehicle,settings,task,selectedField:task?.field??fieldId,implementTelemetry:rig.implementTelemetry,
    signals:rig.signals??settings.signals,signalPhase:turnSignalPhase(),drivingSpeed:speed,gear:speed<.2?'N':rig.velocity<0?'R':'F',
    cameraFeed:cabFeed,cameraVersion:cabFeedVersion});
}

function updateCabFeed() {
  if (!mounted||tabletOpen||!['camera','reverse'].includes(hmiView)) return;
  if(!cabCamera) {
    const w=416,h=278;
    cabCamera=new THREE.PerspectiveCamera(66,w/h,.08,700);
    cabTarget=new THREE.WebGLRenderTarget(w,h);
    cabTarget.texture.colorSpace=THREE.SRGBColorSpace;
    cabPixels=new Uint8Array(w*h*4);
    cabImage=new ImageData(w,h);
    cabFeed=document.createElement('canvas');
    cabFeed.width=w;
    cabFeed.height=h;
  }
  const rig=rigs.get(mounted);
  const reverse=hmiView==='reverse';
  cabCamera.position.copy(rig.root.localToWorld(new THREE.Vector3(0,1.11,reverse?1.57:-1.76)));
  cabCamera.rotation.set(-.12,rig.root.rotation.y+(reverse?Math.PI:0),0,'YXZ');
  const previous=renderer.getRenderTarget();
  const shadowUpdate=renderer.shadowMap.autoUpdate;
  const xrEnabled=renderer.xr.enabled;
  renderer.shadowMap.autoUpdate=false;
  renderer.xr.enabled=false;
  try {
    renderer.setRenderTarget(cabTarget);
    renderer.render(scene,cabCamera);
    renderer.readRenderTargetPixels(cabTarget,0,0,cabTarget.width,cabTarget.height,cabPixels);
  } finally {
    renderer.setRenderTarget(previous);
    renderer.shadowMap.autoUpdate=shadowUpdate;
    renderer.xr.enabled=xrEnabled;
  }
  const stride=cabTarget.width*4;
  for(let y=0;y<cabTarget.height;y++) {
    const offset=(cabTarget.height-1-y)*stride;
    cabImage.data.set(cabPixels.subarray(offset,offset+stride),y*stride);
  }
  cabFeed.getContext('2d').putImageData(cabImage,0,0);
  cabFeedVersion++;
}
function handleScreen(hit) {
  if (!hit) return;
  const {action,value}=hit;
  const id=mounted??vehicleId;
  const v=vehicleRecord(id);
  const task=taskFor(id);
  const field=state.fields.find(f=>f.id===fieldId);
  if(action.startsWith('cab-')&&mounted) {
    handleCab(action,value,v,task);
    save();
    refreshScreens();
    return;
  }
  switch(action) {
    case 'tablet-view':
      if(tabletViews.includes(value)) tabletView=value;
      break;
    case 'field': {
      const selected=state.fields.find(candidate=>candidate.id===value);
      if(!selected) return;
      fieldId=selected.id; cropId=selected.crop ?? null;
      tabletView='field-detail';
      break;
    }
    case 'vehicle':
      if(!vehicleRecord(value)) return;
      vehicleId=value;
      if (tabletView==='fleet') tabletView='vehicle-detail';
      break;
    case 'employee':
      if(!vehicleRecord(value)) return;
      selectedEmployee=value; tabletView='employee-detail'; break;
    case 'stats-metric':
      if(statisticsMetrics.includes(value)) statsMetric=value;
      break;
    case 'metric-units':
      if(unitSystems.includes(value)) portfolioSettings={units:value};
      break;
    case 'tablet-report': {
      const record=state.history.find(item=>item.id===value)??state.tasks.find(item=>item.id===value);
      if(record) {
        selectedReport=record.id; fieldId=record.field; vehicleId=record.vehicle; tabletView='report';
        cropId=state.fields.find(candidate=>candidate.id===fieldId)?.crop ?? null;
      }
      break;
    }
    case 'report-metric':
      if(reportMetrics.includes(value)) reportMetric=value;
      break;
    case 'crop': cropId=value; break;
    case 'dispatch': {
      if(!field||field.mapOnly) {
        report('This mapped parcel has no operational setup.');
        return;
      }
      if(game.fieldTask(state,fieldId)) {
        report(`Zone ${originalZones[fieldId]} already has an active task.`);
        return;
      }
      if(taskFor(vehicleId)) {
        report(`EELITE ${vehicleId} is already assigned. Select an available tractor in Fleet.`);
        return;
      }
      const kind=game.availableJob(field);
      if(!kind) {
        report('No work is currently available on this parcel.');
        return;
      }
      const t=game.dispatch(state,fieldId,vehicleId,kind==='seed'?cropId:field.crop);
      if (!t) {report('Unable to dispatch. Check the tractor battery and available balance.');return;}
      report(`${t.vehicle} assigned to Zone ${originalZones[t.field] ?? t.field} for ${game.jobs[t.kind].name.toLowerCase()}.`);
      break;
    }
    case 'charge':
      if (!game.charge(state,value??vehicleId)) {report('Unable to charge. Stop the vehicle and check the available balance.');return;}
      report(`${value??vehicleId} is fully charged.`);
      break;
    case 'next-day':
      if (!game.nextDay(state)) {report('Complete or pause active tasks before continuing.');return;}
      world.updateFields?.(state.fields);
      report(`Day ${state.day} · Crops and market prices updated.`);
      break;
    case 'sell': {
      const amount=game.sell(state,Number(value));
      if (amount===false) return;
      report(`Sale completed · Revenue ${cashText(amount)}.`);
      break;
    }
    case 'close-tablet': showTablet(false); break;
    default: return;
  }
  save();
  refreshScreens();
}

function rayTarget(event,capturedField) {
  const target=tabletOpen?glass:mounted?rigs.get(mounted).screen:null;
  if (!target&&viewMode!=='farm') return null;
  const r=renderer.domElement.getBoundingClientRect();
  pointer.set((event.clientX-r.left)/r.width*2-1,-(event.clientY-r.top)/r.height*2+1);
  ray.setFromCamera(pointer,camera);
  if(!target) {
    const point=ray.ray.intersectPlane(farmPlane,farmPoint);
    const field=point&&world.fieldAt?.(point.x,point.z);
    return field ? {action:'field',value:field} : null;
  }
  if(capturedField&&!tabletOpen) {
    target.getWorldPosition(screenPosition);
    target.getWorldDirection(normal);
    displayPlane.setFromNormalAndCoplanarPoint(normal,screenPosition);
    if(!ray.ray.intersectPlane(displayPlane,displayPoint)) return null;
    target.worldToLocal(displayPoint);
    const {width,height}=target.geometry.parameters;
    pointer.set(.5+displayPoint.x/width,.5+displayPoint.y/height);
    return hmi.hit(pointer,capturedField);
  }
  const result=ray.intersectObject(target,false)[0];
  return result?.uv?(tabletOpen?tablet:hmi).hit(result.uv):null;
}
function closeDevice() {
  if (tabletOpen) showTablet(false);
  else if(hmiFocus&&hmiView==='routeMap') {cabBack(taskFor(mounted));refreshScreens();}
  else if (hmiFocus) setFocus(false);
}
function connectInput() {
  const canvas=renderer.domElement;
  const sameControl=(first,last)=>first&&last&&first.action===last.action&&
    JSON.stringify(first.value)===JSON.stringify(last.value);
  canvas.addEventListener('pointerdown',event=>{
    if (event.button!==0||!event.isPrimary) return;
    const hit=rayTarget(event);
    if(!hit&&!mounted&&viewMode!=='walk'&&!tabletOpen) return;
    input={id:event.pointerId,x:event.clientX,y:event.clientY,moved:0,hit,drag:hit?.continuous?hit.value.field:null};
    canvas.setPointerCapture(event.pointerId);
    if(input.drag) handleScreen(hit);
    else if(hit) canvas.classList.add('pressing');
  });
  canvas.addEventListener('pointermove',event=>{
    if (input?.id!==event.pointerId) {
      canvas.classList.toggle('pointing',Boolean(rayTarget(event)));
      return;
    }
    const dx=event.clientX-input.x;
    const dy=event.clientY-input.y;
    input.x=event.clientX;input.y=event.clientY;
    input.moved+=Math.hypot(dx,dy);
    if(input.drag) {
      const hit=rayTarget(event,input.drag);
      if(hit) {
        handleCab(hit.action,hit.value,vehicleRecord(mounted),taskFor(mounted));
        refreshScreens();
      }
      return;
    }
    if (input.hit||tabletOpen||hmiFocus) return;
    if(!mounted&&viewMode!=='walk') return;
    if (mounted) {
      headYaw=clamp(headYaw-dx*.0044,-1.6,1.6);
      headPitch=clamp(headPitch-dy*.0044,-1.18,.65);
    } else {
      yaw-=dx*.0044;
      pitch=clamp(pitch-dy*.0044,-1.23,1.17);
    }
  });
  canvas.addEventListener('pointerup',event=>{
    if(input?.id!==event.pointerId) return;
    const hit=rayTarget(event);
    if(!input.drag&&input.moved<8&&sameControl(input.hit,hit)) handleScreen(hit);
    input=null;
    canvas.classList.remove('pressing');
  });
  canvas.addEventListener('lostpointercapture',()=>{input=null;canvas.classList.remove('pressing');});
  canvas.addEventListener('pointerleave',()=>canvas.classList.remove('pointing'));
  $('tablet-button').onclick=()=>showTablet(!tabletOpen);
  $('view-cab').onclick=()=>{
    if(!mounted) mount(vehicleId);
    else if(tabletOpen) showTablet(false);
    else setFocus(false);
  };
  $('focus-button').onclick=()=>{
    if(!mounted) mount(vehicleId);
    setFocus(!hmiFocus);
  };
  $('close-device').onclick=closeDevice;
  $('view-product').onclick=()=>setView('product');
  $('view-farm').onclick=()=>setView('farm');
  const moveKeys=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight','ShiftLeft','ShiftRight'];
  window.addEventListener('keydown',event=>{
    if (event.altKey||event.ctrlKey||event.metaKey) return;
    if (moveKeys.includes(event.code)) {
      event.preventDefault();
      pressed.add(event.code);
    }
    if(event.repeat) return;
    if(event.code==='KeyO') setView('product');
    if(event.code==='KeyM') setView('farm');
    if(event.code==='KeyF') setView('walk');
    if (event.code==='KeyT'&&!$('tablet-button').hidden) showTablet(!tabletOpen);
    if (event.code==='KeyE'&&!tabletOpen&&!hmiFocus) mount();
    if (event.code==='KeyH'&&mounted&&!tabletOpen) setFocus(!hmiFocus);
    if (event.code==='KeyY'&&!tabletOpen&&!hmiFocus) startOutsideAfs();
    if (event.code==='Escape') closeDevice();
  });
  window.addEventListener('keyup',event=>pressed.delete(event.code));
  window.addEventListener('blur',()=>{pressed.clear();input=null;save();});
  window.addEventListener('pagehide',save);
}
function forwardInput() {return Number(pressed.has('KeyW')||pressed.has('ArrowUp'))-Number(pressed.has('KeyS')||pressed.has('ArrowDown'));}
function turnInput() {return Number(pressed.has('KeyD')||pressed.has('ArrowRight'))-Number(pressed.has('KeyA')||pressed.has('ArrowLeft'));}
function withinBounds(x,z) {
  return [clamp(x,world.bounds.minX+2,world.bounds.maxX-2),clamp(z,world.bounds.minZ+2,world.bounds.maxZ-2)];
}
function walk(dt) {
  if(mounted||tabletOpen||viewMode!=='walk'||renderer.xr.isPresenting) return;
  const forward=forwardInput(), sideways=turnInput();
  if(!forward&&!sideways) return;
  const stride=(pressed.has('ShiftLeft')||pressed.has('ShiftRight')?5.4:3.35)*dt/(forward&&sideways?Math.SQRT2:1);
  const [x,z]=withinBounds(
    freeEye.x+(Math.cos(yaw)*sideways-Math.sin(yaw)*forward)*stride,
    freeEye.z+(-Math.sin(yaw)*sideways-Math.cos(yaw)*forward)*stride
  );
  const vehicleBlocks = [...rigs.values()].some(({root})=>{
    const dx=x-root.position.x,dz=z-root.position.z;
    const c=Math.cos(root.rotation.y),s=Math.sin(root.rotation.y);
    return Math.abs(c*dx-s*dz)<.84&&Math.abs(s*dx+c*dz)<1.67;
  });
  if (vehicleBlocks || !world.canAccess(x,z,.35)) return;
  freeEye.set(x,world.groundHeight(x,z)+walkingEye,z);
  movementPhase+=dt*(stride/dt)*2.6;
}
function steerRig(rig, throttle, steer, dt, limit) {
  const maximum=Math.min(throttle<0?2.6:8,limit/3.6);
  rig.velocity=THREE.MathUtils.damp(rig.velocity,throttle*maximum,2.7,dt);
  if (Math.abs(rig.velocity)<.03) return;
  rig.root.rotation.y-=steer*rig.velocity*.3*dt;
  const heading=rig.root.rotation.y;
  const [x,z]=withinBounds(
    rig.root.position.x-Math.sin(heading)*rig.velocity*dt,
    rig.root.position.z-Math.cos(heading)*rig.velocity*dt
  );
  if (!world.canAccess(x,z,1.25)) {
    rig.velocity=0;
    return;
  }
  rig.root.position.set(x,world.groundHeight(x,z),z);
}
const routeCache=new Map();
function farmRoute(task) {
  const rows=task.rows?.length?task.rows:defaultRows;
  const key=task.field+':'+rows.join(',')+':'+Boolean(task.reverseRoute);
  if(!routeCache.has(key)) {
    const points=world.getRoutePoints(task.field,rows);
    routeCache.set(key,buildAfsRoute(task.reverseRoute?points.reverse():points));
  }
  return routeCache.get(key);
}
function headingToward(current,target,rate,dt) {
  const d=Math.atan2(Math.sin(target-current),Math.cos(target-current));
  return current+d*Math.min(1,dt*rate);
}
function afsControls(vehicle,task,speed,workMetresPerSecond,route) {
  const field=state.fields.find(f=>f.id===task.field);
  const base=5.7*(speed/game.jobs[task.kind].speed)*vehicle.rate*game.climate(state).factor/(.8+field.area*.075);
  return {speed,implement:base>0 ? 100*workMetresPerSecond/(base*route.work) : 0};
}
function positionPreviewFleet() {
  for(const task of state.tasks) {
    const rig=rigs.get(task.vehicle);
    const route=farmRoute(task);
    const firstRight=route.segments.find(segment=>segment.turn==='right');
    // Start the crop-care tractor just before its near-side headland turn.
    const distance=task.vehicle==='T006'&&firstRight ? firstRight.offset-3.6 : 0;
    const target=sampleAfsRoute(route,distance);
    const vehicle=vehicleRecord(task.vehicle);
    const settings=cabSettings(vehicle);
    const speed=powerForTask(settings,task);
    if(target.work>0) {
      const metresPerSecond=speed/3.6*implementRate(settings,task);
      game.advanceWork(state,target.work/metresPerSecond,t=>t===task,(v,t)=>afsControls(v,t,speed,metresPerSecond,route));
    }
    rig.root.position.set(target.x,world.groundHeight(target.x,target.z),target.z);
    rig.root.rotation.set(0,target.yaw,0);
    Object.assign(rig,{taskId:task.id,routePlan:route,routeDistance:distance,approach:null,turnaround:null,arrived:true,
      velocity:speed/3.6,autoSignal:null,implementActive:false,implementTelemetry:null});
  }
}
function prepareApproach(rig,task,route) {
  rig.routeDistance=task.progress>0?distanceForWork(route,task.progress/100*route.work):0;
  const target=sampleAfsRoute(route,rig.routeDistance);
  const p=rig.root.position;
  const lane=world.fields[task.field].entry.z;
  const gap=Math.hypot(p.x-target.x,p.z-target.z);
  rig.turnaround=null;
  if(task.preview&&gap<=.03&&Math.cos(target.yaw-rig.root.rotation.y)<-.95) {
    const {x,z}=p, yaw=rig.root.rotation.y;
    const inward=world.fields[task.field].center.x-x;
    rig.turnaround={x,z,yaw,distance:0,direction:-Math.cos(yaw)*inward>0?'left':'right'};
  }
  const points=[{x:p.x,z:p.z}];
  if(gap>12&&!withinField(task.field,p.x,p.z)) points.push({x:0,z:p.z},{x:0,z:lane});
  points.push(target);
  const distinct=points.filter((point,i)=>!i||Math.hypot(point.x-points[i-1].x,point.z-points[i-1].z)>.001);
  rig.approach=gap>.03?buildAfsRoute(distinct,false):null;
  rig.approachDistance=0;
  rig.taskId=task.id;
  rig.routePlan=route;
  rig.arrived=!rig.approach?.total&&!rig.turnaround;
}
function moveAutomatic(rig,task,dt,settings) {
  const speed=powerForTask(settings,task);
  if(speed<=0) {rig.velocity=0;return;}
  const route=farmRoute(task);
  if(rig.taskId!==task.id||rig.routePlan!==route) prepareApproach(rig,task,route);
  let target;
  if(rig.turnaround) {
    const turn=rig.turnaround;
    const metresPerSecond=Math.min(4.3,speed)/3.6;
    turn.distance=Math.min(turnaroundLength,turn.distance+metresPerSecond*dt);
    target=sampleTurnaround(turn,turn.distance);
    rig.velocity=metresPerSecond*(target.reverse?-1:1);
    target.signal=turn.direction;
    if(turn.distance>=turnaroundLength) {rig.turnaround=null;rig.arrived=true;}
  } else if(rig.arrived) {
    const before=sampleAfsRoute(route,rig.routeDistance);
    const speedFactor=before.active?1:.72;
    rig.velocity=speed/3.6*implementRate(settings,task)*speedFactor;
    rig.routeDistance=Math.min(route.total,rig.routeDistance+rig.velocity*dt);
    target=sampleAfsRoute(route,rig.routeDistance);
    rig.workDistance=target.work-before.work;
    rig.implementActive=target.active;
  } else {
    rig.velocity=Math.min(9.2,topSpeed(settings))/3.6;
    rig.approachDistance=Math.min(rig.approach.total,rig.approachDistance+rig.velocity*dt);
    target=sampleAfsRoute(rig.approach,rig.approachDistance);
    rig.arrived=rig.approachDistance>=rig.approach.total;
  }
  rig.autoSignal=target.signal;
  rig.root.rotation.y=headingToward(rig.root.rotation.y,target.yaw,8,dt);
  rig.root.position.set(target.x,world.groundHeight(target.x,target.z),target.z);
}
function withinField(field,x,z) {
  let inside=false;
  const p=world.fields[field]?.polygon;
  if(!p) return false;
  for(let i=0,j=p.length-1;i<p.length;j=i++) {
    const a=p[i],b=p[j];
    if((a.z>z)!==(b.z>z)&&x<(b.x-a.x)*(z-a.z)/(b.z-a.z)+a.x) inside=!inside;
  }
  return inside;
}
function vehicleMovement(dt,signalPhase) {
  let moved=false;
  for(const [id,rig] of rigs) {
    const task=taskFor(id);
    const settings=cabSettings(vehicleRecord(id));
    for(const [direction,lights] of Object.entries(rig.lights)) {
      for(const light of lights) light.visible=settings.lights[direction];
    }
    rig.sensing.visible=viewMode==='farm'&&id===vehicleId&&!tabletOpen;
    const x=rig.root.position.x,z=rig.root.position.z,heading=rig.root.rotation.y;
    rig.autoSignal=null;rig.implementActive=false;rig.workDistance=0;
    if(task?.status==='running'&&task.afs) {
      rig.turnTracking=null;
      moveAutomatic(rig,task,dt,settings);
    } else if (id===mounted&&!tabletOpen&&!hmiFocus) {
      const steer=renderer.xr.isPresenting?xrDrive.turn:turnInput();
      steerRig(rig,renderer.xr.isPresenting?xrDrive.forward:forwardInput(),steer,dt,topSpeed(settings));
      rig.turnTracking=trackTurnSignal(settings,rig.turnTracking,
        {yaw:-THREE.MathUtils.radToDeg(rig.root.rotation.y),speed:rig.velocity*3.6,steering:steer},performance.now());
      if(x!==rig.root.position.x||z!==rig.root.position.z) rig.taskId=null;
      rig.implementActive=task?.status==='running'&&!task.afs&&Math.abs(rig.velocity)>.6&&withinField(task.field,rig.root.position.x,rig.root.position.z);
      if(rig.implementActive) task.trim=steer;
    } else {
      rig.turnTracking=null;
      rig.velocity=THREE.MathUtils.damp(rig.velocity,0,7,dt);
    }
    const manualSignals=settings.signals;
    rig.signals=manualSignals.left||manualSignals.right||!rig.autoSignal ? manualSignals :
      {left:rig.autoSignal==='left',right:rig.autoSignal==='right'};
    rig.setVehicleLamps(settings.lights,rig.velocity*3.6<=-.2);
    rig.setTurnSignals(rig.signals,signalPhase);
    rig.implementTelemetry=advanceCabImplement(rig.implementTelemetry,settings,task,rig.implementActive,dt);
    const travel=Math.hypot(rig.root.position.x-x,rig.root.position.z-z)*Math.sign(rig.velocity);
    if(travel!==0) {
      if(rig.rollWheels) rig.rollWheels(travel);
      else for(const pivot of rig.wheels) pivot.rotateZ(-travel/.405);
    }
    moved ||= x!==rig.root.position.x||z!==rig.root.position.z||heading!==rig.root.rotation.y;
  }
  const finished=game.advanceWork(state,dt,t=>{
    const rig=rigs.get(t.vehicle);
    return t.afs ? rig.workDistance>0 : rig.implementActive;
  },(vehicle,task)=>{
    const settings=cabSettings(vehicle);
    const speed=powerForTask(settings,task);
    if(task.afs) return afsControls(vehicle,task,speed,rigs.get(vehicle.id).workDistance/dt,farmRoute(task));
    return {speed,implement:implementRate(settings,task)};
  });
  if (finished) {
    if (mounted&&!taskFor(mounted)&&hmiView==='work') hmiView='complete';
    const completed=state.history[0];
    if(completed) report(`${completed.vehicle} completed work in Zone ${originalZones[completed.field] ?? completed.field}.`);
    save();
  }
  const reassigned=continueFleetPreview(state,mounted);
  if(finished||reassigned) world.updateFields?.(state.fields);
  return moved||finished||reassigned;
}
function moveCamera(dt) {
  if(tabletOpen) {
    const tangent=Math.tan(THREE.MathUtils.degToRad(camera.fov*.5));
    const distance=renderer.xr.isPresenting?.75:Math.max(.308/(tangent*.80),.509/(tangent*camera.aspect*.86));
    const scale=renderer.xr.isPresenting?1:.48;
    tabletBody.scale.setScalar(scale);
    tabletBody.position.set(0,-.056*scale,-distance*scale);
    tabletBody.rotation.set(-.028,0,0);
  }
  if(renderer.xr.isPresenting) {
    if(mounted&&xr?.rig) {
      const rig=rigs.get(mounted);
      if(xrMountedId!==mounted) {
        xrMountedId=mounted;
        xrCabYaw=0;
        // Read this frame's pose because the regular camera updates later.
        const frame=renderer.xr.getFrame();
        const space=renderer.xr.getReferenceSpace();
        const pose=frame&&space?frame.getViewerPose(space):null;
        const height=pose?pose.transform.position.y:camera.position.y;
        xrCabEyeHeight=height>0?height:walkingEye;
      }
      rig.root.updateMatrixWorld(true);
      driveEye.copy(rig.seat);rig.root.localToWorld(driveEye);
      xr.rig.position.set(driveEye.x,driveEye.y-xrCabEyeHeight,driveEye.z);
      xr.rig.rotation.y=rig.root.rotation.y+xrCabYaw;
    }
    if(!mounted) xrMountedId=null;
    return;
  }
  if(!mounted&&viewMode!=='walk') {
    orbit.enabled=!tabletOpen;
    if(followingVehicle && !tabletOpen) {
      followDelta.copy(rigs.get(vehicleId).root.position);
      followDelta.y+=.8;
      followDelta.sub(orbit.target).multiplyScalar(1-Math.exp(-5*dt));
      orbit.target.add(followDelta);
      camera.position.add(followDelta);
    }
    orbit.update();
    return;
  }
  const fov=hmiFocus?36:64;
  if (mounted) {
    const rig=rigs.get(mounted);
    rig.root.updateMatrixWorld(true);
    driveEye.copy(rig.seat);
    rig.root.localToWorld(driveEye);
    if (hmiFocus) {
      rig.screen.getWorldPosition(screenPosition);
      rig.screen.getWorldDirection(normal);
      const geometry=rig.screen.geometry.parameters;
      const d=Math.max(geometry.height/.48,geometry.width/(camera.aspect*.52));
      desiredPosition.copy(screenPosition).addScaledVector(normal,d);
      eyeGuide.position.copy(desiredPosition);
      eyeGuide.lookAt(screenPosition);
      // Object3D looks down +Z, while a camera looks down -Z.
      eyeGuide.rotateY(Math.PI);
      desiredOrientation.copy(eyeGuide.quaternion);
    } else {
      desiredPosition.copy(driveEye);
      euler.set(headPitch,rig.root.rotation.y+headYaw,0,'YXZ');
      desiredOrientation.setFromEuler(euler);
    }
  } else {
    desiredPosition.copy(freeEye);
    if (forwardInput()||turnInput()) desiredPosition.y+=Math.sin(movementPhase)*.023;
    euler.set(pitch,yaw,0,'YXZ');
    desiredOrientation.setFromEuler(euler);
  }
  const followingDisplay=hmiFocus&&mounted&&taskFor(mounted)?.status==='running';
  const smooth=followingDisplay?1:1-Math.exp(-dt*(hmiFocus?12:16));
  camera.position.lerp(desiredPosition,smooth);
  camera.quaternion.slerp(desiredOrientation,smooth);
  if(Math.abs(camera.fov-fov)>.05) {
    camera.fov=THREE.MathUtils.damp(camera.fov,fov,11,dt);
    camera.updateProjectionMatrix();
  }
}
let lastCabSignalPhase;
function animate(dt) {
  if(dt<=0) return;
  walk(dt);
  const signalPhase=turnSignalPhase();
  const moved=vehicleMovement(dt,signalPhase);
  if(viewMode!=='product') {
    moveCamera(dt);
    drawIn-=dt;
    if(drawIn<=0) {drawIn=.18;updateCabFeed();refreshScreens();}
    else if(mounted&&signalPhase!==lastCabSignalPhase) {
      const signals=rigs.get(mounted).signals??cabSettings(vehicleRecord(mounted)).signals;
      if(signals.left||signals.right) refreshScreens();
    }
  }
  lastCabSignalPhase=signalPhase;
  saveIn+=dt;
  if(saveIn>=2) {saveIn=0;save();}
  return moved;
}
