import * as THREE from 'three';
import {loadBoard, createSurfer, boardPeakThrust, boardSpeedLimit} from './board.js?v=stance4';
import { GLTFLoader } from '/projects/ux_design/xplow/demo/fieldwork/vendor/three/GLTFLoader.js';
import { OrbitControls } from '/projects/ux_design/xplow/demo/fieldwork/vendor/three/OrbitControls.js';
import { createOcean, sampleOcean } from './ocean.js?v=wake-plume';
import { createWaydooStudio } from './waydoo-studio.js?v=ue-dusk-waydoo';
import { applyWaydooMaterials, loadWaydooLook } from './waydoo-materials.js?v=ue-dusk-waydoo';
import { createWaydooLampGlare, createWaydooLights } from './waydoo-lights.js?v=waydoo-console';
import { createWaydooRiderMotion } from './waydoo-rider-motion.js?v=seated-rise';
import { createWaydooDisplay } from './waydoo-display.js?v=ride-height';
import { createWakeSpray } from './wake-spray.js?v=wake-plume';
import { createWakeMist } from './wake-mist.js?v=wake-plume';
import { createWakeSheets } from './wake-sheet.js?v=wake-plume';
import { createWaydooTraffic } from './waydoo-ride-traffic.js';
import { loadRideShore } from './waydoo-ride-shore.js?v=coastal-daylight';
import { createShoreRecovery, hullContactPoints } from './waydoo-grounding.js?v=surf1';

const $ = id => document.getElementById(id);
const viewport = $('viewport');
const status = $('loading');
const productButton = $('product-mode');
const rideButton = $('ride-mode');
const waterButton = $('water-toggle');
const perspectiveControls = $('ride-perspective');
const chaseButton = $('ride-chase');
const helmButton = $('ride-helm');
const foilButton = $('foil-toggle');
const speedOutput = $('speed');
const rideNotice = $('ride-notice');
const foilState = $('foil-state');
const foilTravel = $('foil-travel');
const modelUrl = new URL('../assets/waydoo/waydoo.glb', import.meta.url);
const originalRiderUrl = new URL('../assets/waydoo/waydoo-rider.glb', import.meta.url);
const authoredWaterline = .167052;
const rideLaunch = {x: 24, z: 15, heading: -.75};
const riderLayer = 1;
const rideDaylight = {
  sunDirection: [-.73, .56, .39], sunColorLinear: [1, .91, .76], intensityLux: 23500,
  skyLightIntensity: 1.28, radiance: 1120,
  zenithColorLinear: [.041, .26, .6], horizonColorLinear: [.24, .5, .85],
  twilightColorLinear: [.82, .96, 1.1], cloudColorLinear: [1.25, 1.39, 1.53],
};
const rideWater = {
  albedo: [.02, .202, .228], extinctionPerCm: [.00525, .00106, .00055],
  seabedDepthMetres: 42, ior: 1.333, roughness: .135, motion: 1.12,
};

const keysByCode = new Map([
  ['KeyW', 'throttle'], ['ArrowUp', 'throttle'], ['KeyS', 'brake'], ['ArrowDown', 'brake'],
  ['KeyA', 'left'], ['ArrowLeft', 'left'], ['KeyD', 'right'], ['ArrowRight', 'right'], ['Space', 'brake'],
]);
const studioColor = new THREE.Color(0x182132);
const { clamp, damp, smoothstep } = THREE.MathUtils;
const viewOptions = new URLSearchParams(location.search);

const boardKey=viewOptions.get('board');
const surfing=['master','coral','pro','max'].includes(boardKey);
const embedded=viewOptions.get('embed')==='1';
if (embedded || surfing) {
  document.querySelector('.view-controls').hidden=true;
  document.querySelector('.project-switcher').hidden=embedded;
  document.body.dataset.session='ride';
}
if (surfing) {
  document.body.dataset.board=boardKey;
  const path={master:'master-plus',coral:'master-plus-sunset',max:'max-plus',pro:'pro-plus-lite'};
  document.querySelector('.project-switcher a').href='/industrial_design/projects/waydoo/'+path[boardKey];
  document.title='Waydoo · Flyer EVO';
  speedOutput.setAttribute('aria-live','off');
  speedOutput.setAttribute('aria-label','Speed in km/h');
}

async function start() {
  const renderer = new THREE.WebGLRenderer({antialias: true, powerPreference: 'high-performance'});
  renderer.toneMapping = THREE.ReinhardToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.transmissionResolutionScale = .7;
  renderer.domElement.setAttribute('aria-label', 'Interactive Waydoo hydrofoil model');
  const scene = new THREE.Scene();
  const orbitCamera = new THREE.PerspectiveCamera(39, 1, .065, 3800);
  const helmCamera = new THREE.PerspectiveCamera(70, 1, .045, 3800);
  orbitCamera.layers.enable(riderLayer);
  let camera = orbitCamera;
  const loader = new GLTFLoader();
  const [product, renderPackage] = await Promise.all([
    surfing ? loadBoard(loader,boardKey,$('ride-instrument')) : loader.loadAsync(modelUrl.href),
    loadWaydooLook(renderer),
  ]);
  const {scene:model}=product;
  const geometry = surfing ? product.geometry : applyWaydooMaterials(model, renderPackage);
  const lamps = surfing ? null : createWaydooLights(model);
  const rearFoil = model.getObjectByName('RearFoil');
  const travel = rearFoil?.userData.retractTravelMeters;
  if (!surfing && (!rearFoil || !Number.isFinite(travel) || travel <= 0)) throw new Error('The authored rear hydrofoil assembly is missing.');

  const craft = new THREE.Group();
  craft.add(model);
  craft.rotation.order = 'YXZ';
  scene.add(craft);
  const bounds = new THREE.Box3().setFromObject(model);
  const waterline = model.userData.waterlineY ?? authoredWaterline;
  const foilRestY = rearFoil?.position.y;
  const productDusk = renderPackage.studio.dusk;
  const baseURL = renderPackage.studio.baseURL;
  const ocean = createOcean(renderer, {water: renderPackage.water, rideWater, dusk: productDusk, rideDusk: rideDaylight});
  const studio = createWaydooStudio(renderer, bounds, renderPackage.studio);
  const dryHeight = -bounds.min.y + .015;
  const requestedView = viewOptions.get('view');
  const viewName = requestedView === 'seat' || requestedView === 'water' ? requestedView : 'hero';
  const view = studio.cameras[viewName];
  const productPosition = new THREE.Vector3().fromArray(view.position);
  const productFocus = new THREE.Vector3().fromArray(view.direction)
    .multiplyScalar(view.focusDistanceMetres).add(productPosition);
  const studioFov = THREE.MathUtils.radToDeg(2 * Math.atan(view.filmbackHeightMm / (2 * view.focalLengthMm)));
  scene.add(ocean.sky, studio.floor, studio.lights);
  const sun = new THREE.DirectionalLight();
  const coastHaze = new THREE.FogExp2(0xa9c8dc, .00335);
  scene.add(sun);
  const sprayProbe = {height: 0, slopeX: 0, slopeZ: 0};
  const heightAt = (x, z) => ocean.surfaceHeight(x, z, time, sprayProbe);
  const spray = createWakeSpray({sunDirection: rideDaylight.sunDirection, sunColor: rideDaylight.sunColorLinear, heightAt});
  const mist = createWakeMist({heightAt});
  const sheets = createWakeSheets({heightAt});
  const glare = createWaydooLampGlare();
  const transients = new THREE.Scene();
  transients.add(sheets.mesh, spray.mesh, mist.mesh, glare.mesh);
  let terrain;
  let terrainLoading;
  const bottom = surfing ? [[-.2,-.11,0],[.2,-.11,0],[0,-.115,-.56],[0,-.115,.55]] : hullContactPoints;
  const keel = boardKey==='max'?-.5:-.42;
  const grounding = createShoreRecovery(surfing ? {hull:bottom, struts:[
    [0,-.97,keel],[-.39,-.97,keel+.17],[.39,-.97,keel+.17],[0,-1.03,keel-.38]
  ]} : undefined);
  const shoreHeight = (x, z) => terrain?.shoreHeight(x, z) ?? null;
  const display = surfing ? null : createWaydooDisplay({host: $('ride-instrument'), onFoil: toggleFoil, shoreHeight});
  if(display) model.add(display.mesh);
  const traffic = createWaydooTraffic({
    model: surfing ? null : model,
    sampleWater: (x, z, seconds, result) => sampleOcean(x, z, seconds, result, ocean.waveScale),
    isNavigable: (x, z) => (shoreHeight(x, z) ?? -10) < -.6,
  });
  scene.add(traffic.group);
  transients.add(traffic.wakes);

  const orbit = new OrbitControls(orbitCamera, renderer.domElement);
  orbit.enablePan = false;
  orbit.enableZoom = !embedded;
  orbit.enableDamping = true;
  orbit.dampingFactor = .15;
  orbit.rotateSpeed = .65;
  orbit.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
  orbit.minDistance = 1.8;
  orbit.maxDistance = 11.5;
  const directions = new Set();
  const pointers = new Map();
  const wave = {height: 0, slopeX: 0, slopeZ: 0};
  const hullWave = {height: 0, slopeX: 0, slopeZ: 0};
  const hullPoint = new THREE.Vector3();
  const forward = new THREE.Vector3(0, 0, 1);
  const followShift = new THREE.Vector3();
  const helmTarget = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  let ride = false;
  let water = true;
  let foil = 0;
  let foilTarget = 0;
  let speed = 0;
  let heading = 0;
  let bank = 0;
  let turnRate = 0;
  let groundedSeconds = 0;
  let battery = 100;
  let time = 0;
  let previewTimeLeft = viewOptions.get('mode') === 'ride' && viewOptions.get('demo') === 'wake' ? 6 : 0;
  let frame = 0;
  let paused=false;
  let previousFrame;
  let rider;
  let riderMotion;
  let acceleration=0;
  let drive=0;
  let steerInput=0;
  let lastRise=0;
  if(surfing){
    riderMotion=createSurfer(product.remote,boardKey);
    rider=riderMotion.rider;
    craft.add(rider);
    viewport.dataset.rider='surfer';
  }
  let riderLoading;
  let reflectionDirty = true;
  let reflectionTime = -Infinity;

  function size() {
    const {clientWidth: width, clientHeight: height} = viewport;
    if (!width || !height) return;
    const pixelBudget = ride ? 1_300_000 : 2_450_000;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(pixelBudget / (width * height))));
    renderer.setSize(width, height, false);
    ocean.resize();
    studio.resize(width, height, ride);
    reflectionDirty = true;
    camera.aspect = width / height;
    const fov = camera === helmCamera ? 70 : ride ? 53 : studioFov;
    const portraitFit = ride ? 1.12 : 1.24;
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(
      Math.tan(THREE.MathUtils.degToRad(fov / 2)) * Math.max(1, portraitFit / camera.aspect),
    ));
    camera.updateProjectionMatrix();
    const focalPixels = renderer.domElement.height * .5 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    mist.resize(focalPixels);
    glare.resize(focalPixels);
    invalidate();
  }

  function invalidate() {
    if (!paused && !frame && !document.hidden) frame = requestAnimationFrame(draw);
  }

  function setWater(enabled) {
    water = enabled;
    document.body.dataset.water = water ? 'on' : 'off';
    waterButton.setAttribute('aria-pressed', String(water));
    ocean.setProductLighting(!ride);
    ocean.sky.visible = true;
    ocean.surface.visible = water;
    studio.floor.visible = !water;
    scene.background = studioColor;
    const light = ride ? rideDaylight : productDusk;
    scene.environment = ride ? ocean.environment.texture : ocean.productEnvironment.texture;
    renderer.toneMappingExposure=ride?1.22:1.06;
    scene.environmentIntensity = light.skyLightIntensity;
    scene.fog = ride ? coastHaze : null;
    studio.lights.visible = !ride;
    sun.position.fromArray(light.sunDirection).multiplyScalar(20);
    sun.color.setRGB(...light.sunColorLinear);
    sun.intensity = light.intensityLux / 5400;
    orbit.maxPolarAngle = Math.PI * .486;
    const height = ride || water ? -waterline : dryHeight;
    if (!ride) {
      const shift = height - craft.position.y;
      orbitCamera.position.y += shift;
      orbit.target.y += shift;
    }
    craft.position.y = height;
    studio.setHeight(height);
    reflectionDirty = true;
    orbit.update();
    invalidate();
  }

  const pressed = action => directions.has(action) || [...pointers.values()].includes(action);

  function clearDrive() {
    directions.clear();
    pointers.clear();
    for (const button of document.querySelectorAll('[data-drive]')) button.classList.remove('active');
  }

  function setPerspective(useHelm) {
    const firstPerson = ride && useHelm;
    camera = firstPerson ? helmCamera : orbitCamera;
    orbit.enabled = !firstPerson;
    perspectiveControls.hidden = !ride;
    document.body.dataset.rideCamera = firstPerson ? 'helm' : 'chase';
    chaseButton.setAttribute('aria-pressed', String(!firstPerson));
    helmButton.setAttribute('aria-pressed', String(firstPerson));
    reflectionTime = -Infinity;
  }

  function updateHelmCamera() {
    if(surfing){
      helmCamera.position.copy(riderMotion.eye).applyQuaternion(craft.quaternion).add(craft.position);
      helmTarget.copy(forward).applyAxisAngle(up,.23*turnRate+.09).multiplyScalar(5).add(helmCamera.position);
      helmTarget.y-=.54+1.61*riderMotion.rise;
      helmCamera.lookAt(helmTarget);
      return;
    }
    const rise = smoothstep(speed, 1, 10.7);
    helmCamera.position.set(0, 1.44 + .15 * rise, -.31 + .105 * rise)
      .applyQuaternion(craft.quaternion).add(craft.position);
    helmTarget.copy(helmCamera.position).addScaledVector(forward, 5);
    // Follow the bow with a level horizon and keep the handlebar display in view.
    helmTarget.y -= 5 * Math.tan(.33 + craft.rotation.x * .22);
    helmCamera.lookAt(helmTarget);
  }

  async function attachRider(url, original = false) {
    const {scene: asset} = await loader.loadAsync(url.href);
    // The original pose reference was authored as glass. Use an opaque suit if it is needed in Ride.
    const suit = original ? new THREE.MeshStandardMaterial({color: 0x42494f, roughness: .72}) : null;
    asset.traverse(node => {
      if (!node.isMesh) return;
      node.layers.set(riderLayer);
      if (node.isSkinnedMesh) node.frustumCulled = false;
      if (suit) node.material = suit;
    });
    craft.add(asset);
    try {
      riderMotion = createWaydooRiderMotion(asset, craft);
    } catch (error) {
      craft.remove(asset);
      suit?.dispose();
      throw error;
    }
    rider = asset;
    rider.visible = ride;
    viewport.dataset.unrealDriver = original ? 'original' : 'seated';
    status.hidden = true;
    invalidate();
  }

  function prepareRider() {
    if (rider || riderLoading) return;
    const driver = renderPackage.driver;
    const load = driver
      ? attachRider(new URL(driver.file, baseURL)).catch(error => {
        console.warn('Waydoo seated rider unavailable. Loading the original rider.', error);
        return attachRider(originalRiderUrl, true);
      })
      : attachRider(originalRiderUrl, true);
    riderLoading = load.catch(error => {
      riderLoading = undefined;
      console.warn('Waydoo rider unavailable.', error);
      if (ride) status.textContent = 'Rider unavailable. Re-enter Ride to retry.';
    });
  }

  function resetRide() {
    clearDrive();
    grounding.reset();
    groundedSeconds = 0;
    rideNotice.textContent = '';
    speed = bank = turnRate = 0;
    heading = rideLaunch.heading;
    speedOutput.value = '0';
    craft.position.set(rideLaunch.x, -waterline, rideLaunch.z);
    craft.rotation.set(0, heading, 0, 'YXZ');
    lastRise=acceleration=drive=steerInput=0;
    riderMotion?.update();
    ocean.resetWake();
    spray.reset();
    mist.reset();
    sheets.reset();
    traffic.reset();
    traffic.update({enabled: true, time, position: craft.position, heading});
    forward.set(Math.sin(heading), 0, Math.cos(heading));
    orbitCamera.position.copy(forward).applyAxisAngle(up, surfing ? -.94 : .22).multiplyScalar(surfing ? -2.8 : -6.05).add(craft.position);
    orbitCamera.position.y = surfing ? 1.08 : 2.72;
    if (requestedView === 'helm') {
      orbitCamera.position.set(.94, 1.68, -.56).applyAxisAngle(up, heading).add(craft.position);
    }
    orbit.target.copy(craft.position);
    orbit.target.y += surfing ? .19 : .73;
    orbit.update();
    reflectionDirty = true;
    reflectionTime = -Infinity;
  }

  function setMode(driving) {
    ride = driving;
    if (!ride) previewTimeLeft = 0;
    setPerspective(false);
    document.body.dataset.mode = ride ? 'ride' : 'product';
    productButton.setAttribute('aria-pressed', String(!ride));
    rideButton.setAttribute('aria-pressed', String(ride));
    $('ride-panel').hidden = !ride;
    $('foil-panel').hidden = ride;
    if(display) display.mesh.visible = ride;
    orbit.minDistance = ride ? .88 : 1.8;
    clearDrive();
    speed = bank = turnRate = 0;
    heading = 0;
    speedOutput.value = '0';
    craft.position.set(0, ride ? -waterline : studio.height, 0);
    craft.rotation.set(0, heading, 0, 'YXZ');
    ocean.resetWake();
    spray.reset();
    mist.reset();
    sheets.reset();
    if (terrain) terrain.scene.visible = ride;
    if (!ride) traffic.update({enabled: false, time, position: craft.position, heading});
    if (rider) rider.visible = ride;
    status.hidden = !ride || Boolean(rider);
    if (ride) {
      if (!rider) status.textContent = 'Loading rider…';
      prepareRider();
      if (renderPackage.shore && !terrainLoading) {
        terrainLoading = loadRideShore(loader, baseURL, renderPackage.shore).then(result => {
          terrain = result;
          terrain.scene.visible = ride;
          scene.add(terrain.scene);
          ocean.setShore(terrain);
          display?.terrainChanged();
          viewport.dataset.shoreReady = 'true';
          invalidate();
        }).catch(error => {
          terrainLoading = undefined;
          console.warn('Waydoo shoreline unavailable.', error);
        });
      }
      setWater(true);
      resetRide();
    } else {
      setWater(water);
      orbitCamera.position.copy(productPosition);
      orbitCamera.position.y += studio.height;
      orbit.target.copy(productFocus);
      orbit.target.y += studio.height;
      orbit.update();
    }
    size();
    invalidate();
  }

  function updateRide(dt) {
    const previewing = previewTimeLeft > 0 && rider && (!renderPackage.shore || terrain);
    if (previewing) previewTimeLeft -= dt;
    const accelerating = previewing || pressed('throttle');
    const braking = pressed('brake');
    const steer = Number(pressed('left')) - Number(pressed('right'));
    steerInput=steer;
    const maxSpeed = surfing ? boardSpeedLimit : 16.5 - 8 * foil;
    const previousSpeed=speed;
    // Give the rider time to plant both feet before the foil starts to lift.
    const power=surfing ? THREE.MathUtils.lerp(1.95,boardPeakThrust,smoothstep(speed,3.75,6.3)) : 4.9;
    const thrust = braking ? (surfing ? -5 : -8.5) : accelerating ? power : 0;
    speed = clamp(speed + (thrust - speed * (accelerating ? .25 : .33)) * dt, 0, maxSpeed);
    battery = Math.max(0, battery - dt * (.008 + .094 * (speed / 16.5) ** 1.5));
    acceleration=(speed-previousSpeed)/Math.max(dt,.001);
    // At the speed cap, the motor only needs to counter drag.
    drive=thrust>0 ? clamp(acceleration+.25*previousSpeed,0,thrust) : 0;
    turnRate = surfing
      ? damp(turnRate,steer*smoothstep(speed,.2,5.6)*(.78-.021*speed),5.2,dt)
      : steer * smoothstep(speed, 0, 10) * (.48 + .28 * foil);
    heading += turnRate * dt;
    forward.set(Math.sin(heading), 0, Math.cos(heading));
    craft.position.addScaledVector(forward, speed * dt);
    bank = surfing ? damp(bank,-.62*Math.atan2(speed*turnRate,9.81),7,dt)
      : damp(bank, -steer * .21 * smoothstep(speed, 0, 10), 5, dt);
    const output = String(Math.round(speed * 3.6));
    if (speedOutput.value !== output) speedOutput.value = output;
  }

  function updateFoil(dt) {
    if (surfing || foil === foilTarget) return;
    foil = foilTarget === 1 ? Math.min(1, foil + dt / 1.85) : Math.max(0, foil - dt / 1.85);
    const eased = foil * foil * (3 - 2 * foil);
    rearFoil.position.y = foilRestY + travel * eased;
    lamps.update(eased);
    reflectionDirty = true;
    foilTravel.value = eased;
    const label = foil === 1 ? 'Raised' : foil === 0 ? 'Lowered' : `${Math.round(eased * 100)}%`;
    if (foilState.value !== label) foilState.value = label;
  }

  function measureRideHeight() {
    let clearance = Infinity;
    for (const point of bottom) {
      hullPoint.fromArray(point).applyQuaternion(craft.quaternion).add(craft.position);
      const surfaceY = ocean.surfaceHeight(hullPoint.x, hullPoint.z, time, hullWave);
      clearance = Math.min(clearance, hullPoint.y - surfaceY);
      if (clearance <= 0) return 0;
    }
    return clearance;
  }

  function draw(now) {
    frame = 0;
    const dt = Math.min(.12, previousFrame === undefined ? 1 / 60 : (now - previousFrame) / 1000);
    previousFrame = now;
    time += dt;
    if (ride) {
      if (grounding.state.phase === 'water') {
        updateRide(dt);
        grounding.contact({position: craft.position, heading, speed, foil: foil * foil * (3 - 2 * foil),
          pitch: craft.rotation.x, roll: craft.rotation.z, shoreHeight});
      }
    }
    updateFoil(dt);
    if (ride) {
      sampleOcean(craft.position.x, craft.position.z, time, wave, ocean.waveScale);
      if(surfing)riderMotion.update({speed,dt,turnRate,roll:craft.rotation.z,
        accel:acceleration,time,pitch:craft.rotation.x,steer:steerInput});
      const lift = surfing ? .46*riderMotion.ready*smoothstep(speed,4.65,8.3) : .61 * smoothstep(speed, 4.4, 11.3) * (1 - foil);
      craft.position.y = damp(craft.position.y, wave.height - waterline + lift, 7, dt);
      const lateralSlope = wave.slopeX * Math.cos(heading) - wave.slopeZ * Math.sin(heading);
      const longSlope = wave.slopeX * Math.sin(heading) + wave.slopeZ * Math.cos(heading);
      craft.rotation.y = heading;
      craft.rotation.x = damp(craft.rotation.x, -longSlope * (.39 - lift * .32), 4.4, dt);
      craft.rotation.z = damp(craft.rotation.z, bank + lateralSlope * (.35 - lift * .30), 4.4, dt);
      const recovery = grounding.update(dt);
      if (recovery.phase !== 'water') {
        const notice = recovery.phase === 'grounded' ? 'Grounded · Returning to launch' : 'Capsized · Returning to launch';
        if (rideNotice.textContent !== notice) rideNotice.textContent = notice;
        speed = recovery.speed;
        speedOutput.value = String(Math.round(speed * 3.6));
        craft.position.y = wave.height - waterline + lift + recovery.yOffset;
        craft.rotation.x = recovery.pitch;
        craft.rotation.z = recovery.roll;
        turnRate = 0;
        if (recovery.phase === 'grounded') groundedSeconds += dt;
        if (recovery.resetRequested || groundedSeconds > 2.1) resetRide();
      }
      if(!surfing)riderMotion?.update({lean:bank*.35,speed});
      if(surfing) product.telemetry(speed,craft.rotation.z,battery,recovery.phase==='water'?drive:0);
      const wakeMovement = recovery.phase === 'water' || recovery.phase === 'capsizing';
      const hullContact = surfing ? .55*(1-smoothstep(lift,.02,.34)) : 1-smoothstep(lift,.06,.43);
      ocean.setWake(time, craft.position, wakeMovement ? speed : 0, heading, hullContact);
      const rideHeight = grounding.state.phase === 'water' ? measureRideHeight() : 0;
      display?.update(time, {position: craft.position, speed, heading, battery, rideHeight,
        foilProgress: foilTravel.value, foilRaised: foilTarget === 1});
      traffic.update({enabled: true, time, position: craft.position, heading});
      const waterContact = {position: craft.position, speed, heading, turnRate, waterY: wave.height,
        hullContact, moving: wakeMovement};
      spray.update(dt, waterContact);
      mist.update(dt, waterContact);
      sheets.update(time, waterContact);
      // Translate the orbit with the craft and preserve the viewer's chosen angle.
      followShift.copy(craft.position).sub(orbit.target);
      const rise=surfing?riderMotion.rise:1;
      followShift.y += .19+.54*rise;
      orbitCamera.position.add(followShift);
      orbit.target.add(followShift);
      if(surfing){
        // Ease the chase framing up with the rider, preserving manual orbit.
        orbitCamera.position.sub(orbit.target)
          .multiplyScalar((2.8+1.1*rise)/(2.8+1.1*lastRise))
          .applyAxisAngle(up,turnRate*dt+.33*(rise-lastRise))
          .add(orbit.target);
        lastRise=rise;
      }
      if (camera === helmCamera) updateHelmCamera();
    }
    orbit.update();
    ocean.update(time, camera, craft.position);
    scene.updateMatrixWorld();
    if(lamps){
      const lightSources = lamps.getWaterSources();
      ocean.setLampSources(lightSources);
      glare.update(lightSources);
    }
    if (water && (ride ? time - reflectionTime > .070 : reflectionDirty)) {
      studio.reflect(scene, camera, ocean);
      reflectionDirty = false;
      reflectionTime = time;
    }
    ocean.render(scene, camera, transients);
    if (water || foil !== foilTarget) invalidate();
  }

  window.addEventListener('keydown', event => {
    const direction = keysByCode.get(event.code);
    if (!ride || !direction || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    previewTimeLeft = 0;
    directions.add(direction);
  });
  window.addEventListener('keyup', event => directions.delete(keysByCode.get(event.code)));
  window.addEventListener('blur', clearDrive);
  if(embedded) window.addEventListener('message',e=>{
    if(e.origin!==location.origin||e.source!==parent||e.data?.type!=='waydoo-visibility')return;
    paused=!e.data.visible;
    if(paused){clearDrive();cancelAnimationFrame(frame);frame=0;previousFrame=undefined}
    else invalidate();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearDrive();
      cancelAnimationFrame(frame);
      frame = 0;
      previousFrame = undefined;
    } else invalidate();
  });
  for (const button of document.querySelectorAll('[data-drive]')) {
    button.addEventListener('pointerdown', event => {
      previewTimeLeft = 0;
      button.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, button.dataset.drive);
      button.classList.add('active');
    });
    const release = event => {
      pointers.delete(event.pointerId);
      button.classList.toggle('active', [...pointers.values()].includes(button.dataset.drive));
    };
    button.addEventListener('pointerup', release);
    button.addEventListener('lostpointercapture', release);
  }
  [productButton, rideButton, waterButton].forEach(button => { button.disabled = false; });
  productButton.addEventListener('click', () => { if (ride) setMode(false); });
  rideButton.addEventListener('click', () => { if (!ride) setMode(true); });
  chaseButton.addEventListener('click', () => { setPerspective(false); size(); });
  helmButton.addEventListener('click', () => { setPerspective(true); size(); });
  waterButton.addEventListener('click', () => {
    if (ride && water) setMode(false);
    setWater(!water);
  });
  function toggleFoil() {
    foilTarget = 1 - foilTarget;
    foilButton.textContent = foilTarget ? 'Lower' : 'Raise';
    foilButton.setAttribute('aria-pressed', String(foilTarget === 1));
    invalidate();
  }
  foilButton.addEventListener('click', toggleFoil);
  const pointerDown = new THREE.Vector2();
  const tapPoint = new THREE.Vector2();
  const displayRay = new THREE.Raycaster();
  renderer.domElement.addEventListener('pointerdown', event => {
    if (event.button === 0) pointerDown.set(event.clientX, event.clientY);
  });
  renderer.domElement.addEventListener('pointerup', event => {
    if (!display || !ride || event.button !== 0 || pointerDown.distanceTo(tapPoint.set(event.clientX, event.clientY)) > 6) return;
    const rect = renderer.domElement.getBoundingClientRect();
    tapPoint.set((event.clientX - rect.left) * 2 / rect.width - 1, 1 - (event.clientY - rect.top) * 2 / rect.height);
    displayRay.layers.mask = camera.layers.mask;
    displayRay.setFromCamera(tapPoint, camera);
    const hit = displayRay.intersectObject(display.mesh, false)[0];
    if (!hit?.uv) return;
    const obstruction = displayRay.intersectObject(craft, true)[0];
    if (obstruction?.distance < hit.distance - .002) return;
    display.tapUV(hit.uv);
  });
  orbit.addEventListener('change', () => {
    reflectionDirty = true;
    invalidate();
  });
  viewport.append(renderer.domElement);
  viewport.dataset.unrealLook = renderPackage.engine.split('-')[0];
  viewport.dataset.surfaceAssignments = String(geometry.surfaceAssignmentCount);
  viewport.dataset.sourceTriangles = String(geometry.triangleCount);
  new ResizeObserver(size).observe(viewport);
  setMode(surfing || embedded || viewOptions.get('mode') === 'ride');
  prepareRider();
}

start().catch(error => {
  console.error(error);
  status.textContent = 'Waydoo could not load. Refresh the page to retry.';
});
