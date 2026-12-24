import { immersiveKitchen } from './vr.js?v=5';
import * as T from 'three';
import { loadProbe, studio } from './studio.js?v=7';
import { buildKitchen } from './scene.js?v=8';

const $ = (id) => document.getElementById(id);
const canvas = $('room'),
  notice = $('notice'),
  prompt = $('interact'),
  promptLabel = prompt.querySelector('span');
const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setClearColor(0xe5e3dc);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.91;
// No point light in this room casts a shadow. Keep a single bounded light
// loop rather than expanding the whole PBR shader once per lamp. A lamp
// outside its attenuation radius contributes exactly zero.
const lights = T.ShaderChunk.lights_fragment_begin;
const pointLoop = lights.slice(lights.indexOf('#pragma unroll_loop_start'), lights.indexOf('#pragma unroll_loop_end') + '#pragma unroll_loop_end'.length);
if (pointLoop.includes('getPointLightInfo')) {
  T.ShaderChunk.lights_fragment_begin = lights.replace(pointLoop, pointLoop
    .replace(/#pragma unroll_loop_(start|end)/g, '')
    .replaceAll('UNROLLED_LOOP_INDEX', '0')
    .replace('getPointLightInfo( pointLight, geometryPosition, directLight );', `
      vec3 lineToLamp = pointLight.position - geometryPosition;
      if (all(equal(pointLight.color, vec3(0.)))) continue;
      if (pointLight.distance > 0. && dot(lineToLamp, lineToLamp) > pointLight.distance * pointLight.distance) continue;
      getPointLightInfo( pointLight, geometryPosition, directLight );`)
    .replace('RE_Direct( directLight', 'if (directLight.visible) RE_Direct( directLight'));
}
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(40, 1, 0.025, 32);
camera.rotation.order = 'YXZ';
camera.filmGauge = 36;
const [kitchen, probe] = await Promise.all([buildKitchen(), loadProbe(renderer)]);
scene.add(kitchen.world);
const view = studio(renderer, scene, camera, kitchen, probe);
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z),
  eye = 1.67;
const keys = new Set(),
  ray = new T.Raycaster(),
  pointer = new T.Vector2();
const cursor = $('cursor'),
  joystick = $('joystick'),
  thumb = $('thumb');
const features = Object.fromEntries(kitchen.targets.map((f) => [f.id, f]));
const stations = {
  work: {
    position: V(1.04, eye, 3.11),
    look: V(1.04, 0.975, 0.258),
    name: 'Prep side',
    drawer: 'drawer-F1',
    title: 'Prep side',
    description: 'Pull the same drawer out beneath the cutting board to reach your ingredients.',
  },
  storage: {
    position: V(1.04, eye, -3.65),
    look: V(1.04, 0.943, -0.36),
    name: 'Grocery side',
    drawer: 'drawer-B1',
    title: 'Two-sided fridge',
    description: 'Load groceries from the entrance side, then push the drawer through to Prep.',
  },
  wash: {
    position: V(), look: V(), name: 'Cleaning area', feature: features.tap,
    title: 'Low-front sink',
    description: 'The low front edge makes it easier to reach into the sink. The sloped base guides water to the drain.',
  },
  dishes: {
    position: V(), look: V(), name: 'Dishwasher', feature: features.washer,
    title: 'Dishwasher for one',
    description: 'Wash up after a solo meal. Lift the lid and load one or two bowls on the draining rack.',
  },
  dining: {
    position: V(-4.12, eye, -3.2), look: V(-1.05, 0.73, -0.32), name: 'Dining counter',
    title: 'Shared counter',
    description: 'The extended countertop seats two across from the cook, leaving the prep side clear.',
  },
};
const note = $('station-note'), copy = $('station-copy'), toggleNote = $('toggle-note');
const noteKey = 'fridgeisland.hideDescriptions';
let notesHidden = false;
try { notesHidden = localStorage.getItem(noteKey) === '1'; } catch { /* Private browsing. */ }
function syncNote() {
  copy.hidden = notesHidden;
  toggleNote.setAttribute('aria-expanded', String(!notesHidden));
  toggleNote.setAttribute('aria-label', notesHidden ? 'Show description' : 'Hide description');
}
toggleNote.onclick = () => {
  notesHidden = !notesHidden;
  syncNote();
  try { localStorage.setItem(noteKey, notesHidden ? '1' : '0'); } catch { /* Keep this visit's choice. */ }
};
syncNote();
let vr,
  yaw,
  pitch,
  focus,
  drag,
  last,
  t = 0,
  noticeTimer,
  helpTimer,
  station,
  action;
let moveX = 0,
  moveY = 0,
  route = [],
  dirty = true,
  shadowDirty = true,
  manual = false;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
function say(message) {
  notice.textContent = message;
  notice.classList.add('show');
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => notice.classList.remove('show'), 2400);
}
function help(visible) {
  clearTimeout(helpTimer);
  $('instructions').hidden = !visible;
  $('help').setAttribute('aria-expanded', String(visible));
}
const inspect = $('inspect');
let closeUp = false;
function frameSink() {
  // Keep a 50 mm lens. Step closer to the bowl and lean the gaze down.
  const wide = T.MathUtils.clamp(camera.aspect - 1.8, 0, 0.95);
  const portrait = T.MathUtils.clamp((1 - camera.aspect) * 1.8, 0, 1);
  const landscape = innerHeight <= 490 && camera.aspect > 1.42 ? 1 : 0;
  if (closeUp) {
    stations.wash.position.set(-0.729 + portrait * 0.157, eye, 0.869 + 0.31 * wide - 0.085 * portrait);
    stations.wash.look.set(-0.456, 0.804 + 0.028 * portrait, 0.122);
  } else {
    stations.wash.position.set(
      0.324 - 0.56 * portrait,
      eye,
      2.06 + 1.02 * wide + 0.8 * portrait + 0.1 * landscape,
    );
    stations.wash.look.set(-0.422 - 0.034 * portrait, 0.975 + 0.17 * portrait + 0.01 * landscape, 0.075);
  }
  const label = closeUp ? 'Full sink' : 'Sink detail';
  inspect.querySelector('span').textContent = label;
  inspect.setAttribute('aria-label', label);
  inspect.setAttribute('aria-pressed', String(closeUp));
}
function frameDishwasher() {
  // Follow the opening lid from a standing view into a closer look at the rack.
  // The lens and rendering resolution remain fixed throughout the movement.
  const portrait = T.MathUtils.clamp((1 - camera.aspect) / 0.54, 0, 1);
  const wide = Math.max(0, camera.aspect - 1.65);
  const t = reduced ? Number(kitchen.lidLift > 0.8) : T.MathUtils.smoothstep(kitchen.lidLift, 0.32, 1);
  const mix = (a, b) => T.MathUtils.lerp(a, b, t);
  stations.dishes.position.set(
    mix(-0.23 + portrait * 0.28, -0.02 + 0.155 * portrait),
    eye,
    mix(1.81 - portrait * 0.22 + wide * 1.13, 0.718 + portrait * 0.18 + wide * 0.22),
  );
  stations.dishes.look.set(0.16, mix(1.033 + portrait * 0.104, 0.855 + portrait * 0.019), 0.15);
}
inspect.onclick = () => {
  if (station !== stations.wash || route.length) return;
  closeUp = !closeUp;
  frameSink();
  route = [station.position];
  dirty = true;
};
function clearRoute() {
  inspect.hidden = true;
  note.hidden = true;
  closeUp = false;
  route = [];
  station = null;
  manual = true;
  help(false);
  document.querySelectorAll('[data-station]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
  dirty = true;
}
function entrance() {
  clearRoute();
  manual = false;
  keys.clear();
  moveX = moveY = 0;
  kitchen.reset();
  frameEntry();
}
function frameEntry() {
  const portrait = T.MathUtils.clamp((1 - camera.aspect) / 0.54, 0, 1);
  const wide = T.MathUtils.clamp((camera.aspect - 1.8) / 0.44, 0, 1);
  camera.position.set(-6.76 - portrait * 1.66 - wide * 2.17, eye, -4.95 + portrait * 2.55 - wide * 0.14);
  const aim = V(-0.148 - portrait * 0.431, 0.872 - portrait * 0.106, -0.085).sub(camera.position);
  yaw = -Math.atan2(aim.x, -aim.z);
  pitch = Math.atan2(aim.y, Math.hypot(aim.x, aim.z));
  shadowDirty = true;
}
$('fullscreen').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    say('The kitchen already fills the available screen.');
  }
};
$('help').onclick = () => help($('instructions').hidden);
$('reset').onclick = () => {
  entrance();
  say('Back at the entrance.');
};
function inside(x, z) {
  const foyer = x > 0.355 && x < 1.69 && z >= -7.64;
  if (x < -9.2 || x > 4.95 || (z < -5.12 && !foyer) || z > 3.21) return true;
  return kitchen.volumes.some(
    (b) => x > b.minX - 0.22 && x < b.maxX + 0.22 && z > b.minZ - 0.22 && z < b.maxZ + 0.22,
  );
}
function move(dx, dz) {
  if (!inside(camera.position.x + dx, camera.position.z)) camera.position.x += dx;
  if (!inside(camera.position.x, camera.position.z + dz)) camera.position.z += dz;
}
// Route through visible corners so the guided walk also works from a free-walk position.
function pathTo(goal) {
  const nodes = [camera.position.clone(), goal];
  for (const b of kitchen.volumes) {
    for (const x of [b.minX - 0.25, b.maxX + 0.25])
      for (const z of [b.minZ - 0.25, b.maxZ + 0.25]) {
        if (!inside(x, z)) nodes.push(V(x, eye, z));
      }
  }
  if (camera.position.z < -5.1) nodes.push(V(1.04, eye, -4.79));
  const cost = nodes.map(() => Infinity),
    prev = [],
    seen = new Set();
  cost[0] = 0;
  while (seen.size < nodes.length) {
    let i = -1;
    for (let k = 0; k < nodes.length; k++) if (!seen.has(k) && (i < 0 || cost[k] < cost[i])) i = k;
    if (i === 1 || !Number.isFinite(cost[i])) break;
    seen.add(i);
    for (let j = 0; j < nodes.length; j++) {
      const a = nodes[i],
        b = nodes[j],
        length = a.distanceTo(b);
      if (seen.has(j) || cost[j] <= cost[i] + length) continue;
      const steps = Math.ceil(length / 0.015);
      let free = true;
      for (let k = 1; k < steps; k++) {
        if (inside(a.x + ((b.x - a.x) * k) / steps, a.z + ((b.z - a.z) * k) / steps)) {
          free = false;
          break;
        }
      }
      if (free) {
        cost[j] = cost[i] + length;
        prev[j] = i;
      }
    }
  }
  const path = [];
  for (let i = 1; i > 0; i = prev[i]) path.unshift(nodes[i]);
  return path;
}
function lookAtStation(factor) {
  const look = station.look.clone().sub(camera.position);
  const dest = -Math.atan2(look.x, -look.z);
  yaw += Math.atan2(Math.sin(dest - yaw), Math.cos(dest - yaw)) * factor;
  pitch += (Math.atan2(look.y, Math.hypot(look.x, look.z)) - pitch) * factor;
}
function go(key) {
  clearRoute();
  notice.classList.remove('show');
  keys.clear();
  moveX = moveY = 0;
  station = stations[key];
  if (station === stations.wash) frameSink();
  if (station === stations.dishes) frameDishwasher();
  copy.querySelector('strong').textContent = station.title;
  copy.querySelector('p').textContent = station.description;
  if (station !== stations.dishes && features.washer.state()) features.washer.operate();
  if (features.pantry.state()) features.pantry.operate();
  // Stow the shared drawer before walking around the same island.
  for (const f of kitchen.targets)
    if (f.id.startsWith('drawer') && f.state() && !(f.id === station.drawer && kitchen.stocked))
      f.operate();
  if (vr?.active) {
    vr.visit(key);
    if (station.drawer && !features[station.drawer].state()) features[station.drawer].operate();
  } else route = reduced ? [station.position] : pathTo(station.position);
  document.querySelector('[data-station="' + key + '"]').setAttribute('aria-pressed', 'true');
}
document.querySelectorAll('[data-station]').forEach((b) => (b.onclick = () => go(b.dataset.station)));
function atPointer(x = innerWidth / 2, y = innerHeight / 2) {
  pointer.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2);
  ray.setFromCamera(pointer, camera);
  ray.far = 9.8;
  return hitFeature(ray, camera.position.z);
}
function hitFeature(ray, sideZ) {
  const first = ray.intersectObjects(kitchen.pickables, true).find(({ object }) => {
    for (let node = object; node; node = node.parent) if (!node.visible) return false;
    return !object.material?.transparent || object.userData.hit;
  });
  const data = first?.object.userData;
  if (!data) return;
  // Reach the near face even when the far end is visible through an open drawer.
  if (data.smallBay != null) return features['mini-' + (sideZ > -0.353 ? 'F' : 'B') + data.smallBay];
  const bay = data.bay ?? (data.hit?.id.startsWith('drawer-') ? data.hit.id.slice(-1) : null);
  if (bay != null) return features['drawer-' + (sideZ > 0 ? 'F' : 'B') + bay];
  return data.hit;
}
function interact(feature) {
  if (!feature) {
    say('Move closer, then select a handle or the faucet.');
    return;
  }
  feature.operate();
  dirty = true;
  shadowDirty = true;
  if (feature.state() && feature !== focus) say(feature.benefit);
  else notice.classList.remove('show');
}
function present(title, copy, button, fn) {
  action = fn;
  if (promptLabel.textContent === button && prompt.dataset.focus === title) return;
  prompt.hidden = !fn;
  prompt.disabled = !fn;
  promptLabel.textContent = button;
  prompt.dataset.focus = title;
  prompt.setAttribute('aria-description', copy);
}
function sendToPrep() {
  features['drawer-F1'].operate();
  dirty = shadowDirty = true;
  say('The same drawer slides through to the prep side.');
}
let focusAt = -Infinity;
function showFocus(sample = true) {
  const hideNote = !station || !!route.length || !!vr?.active;
  if (note.hidden !== hideNote) note.hidden = hideNote;
  const hideDetails = station !== stations.wash || !!route.length || !!vr?.active;
  if (inspect.hidden !== hideDetails) inspect.hidden = hideDetails;
  if (!manual || route.length || vr?.active) focus = undefined;
  else if (sample) focus = atPointer();
  updateRack();
  if (cursor.dataset.active !== String(!!focus)) cursor.dataset.active = String(!!focus);
  if (route.length)
    return present('Walking to the ' + station.name.toLowerCase(), 'Drag the view to stop here.', '');
  const drawer = station?.drawer
    ? features[station.drawer]
    : focus?.id.startsWith('drawer-') && focus.id.endsWith('1')
      ? focus
      : null;
  if (
    kitchen.stocked &&
    features['drawer-F1'].state() &&
    (station === stations.storage || (vr?.active ? vr.z : camera.position.z) < 0)
  ) {
    return present('Ready at Prep', 'Collect the ingredients from the other side.', 'Go to prep', () =>
      go('work'),
    );
  }
  if (drawer?.state()) {
    if (drawer.id === 'drawer-B1') {
      if (!kitchen.stocked)
        return present(
          'Stock the fridge',
          'Add fresh produce to the middle drawer.',
          'Load produce',
          () => {
            kitchen.transfer();
            dirty = true;
            shadowDirty = true;
          },
        );
      return present(
        'Groceries stored',
        'Move the loaded tray to the opposite side.',
        'Push through',
        sendToPrep,
      );
    }
    if (kitchen.prepared)
      return present('Ready to prepare', 'Your ingredients are on the cutting board.', 'Go to sink', () =>
        go('wash'),
      );
    if (kitchen.stocked)
      return present(
        'One drawer, two sides',
        'Move the produce you just stored onto the cutting board.',
        'Take produce',
        () => {
          kitchen.transfer();
          interact(drawer);
          if (station) lookAtStation(1);
        },
      );
    return present(
      'Open from either side',
      'Stock this drawer from the other side of the island.',
      'Go to stock',
      () => go('storage'),
    );
  }
  if (station === stations.work && kitchen.prepared)
    return present('Ready to prepare', 'Your ingredients are on the cutting board.', 'Go to sink', () =>
      go('wash'),
    );
  if (station?.feature) focus = station.feature;
  if (focus) {
    const open = focus.state();
    let button = open ? 'Close' : 'Open';
    if (focus.id === 'burner') button = open ? 'Turn off burner' : 'Light burner';
    if (focus.id === 'tap') button = open ? 'Stop water' : 'Run water';
    if (focus.id === 'washer') button = open ? 'Close lid' : 'Open lid';
    if (focus.id === 'prep') button = open ? 'Clear board' : 'Place produce';
    return present(focus.label, focus.benefit, button, () => interact(focus));
  }
  if (station === stations.dining)
    return present(
      'Dining counter',
      'Sit across from the cook at the extended marble counter.',
      'Go to prep',
      () => go('work'),
    );
  present(
    manual ? 'Explore the island' : 'Try the two-sided fridge',
    manual
      ? 'Select a drawer, lift a glass door or turn on the tap.'
      : 'Start on the grocery side, then collect your ingredients on the prep side.',
    'Go to stock',
    () => go('storage'),
  );
}
prompt.onclick = () => action?.();
const rackUI = $('rack'), rackCount = rackUI.querySelector('output');
function rackVisible() {
  return features.washer.state() && !route.length &&
    (station === stations.dishes || focus === features.washer || vr?.active);
}
function changeLoad(delta) {
  if (!rackVisible() || !kitchen.rackReady) return;
  kitchen.rack.change(delta);
  dirty = shadowDirty = true;
}
$('remove-bowl').onclick = () => changeLoad(-1);
$('add-bowl').onclick = () => changeLoad(1);
function updateRack() {
  const hide = vr?.active || !rackVisible();
  if (rackUI.hidden !== hide) rackUI.hidden = hide;
  if (hide) return;
  const count = kitchen.rack.count;
  const label = count + ' / 2 bowls';
  if (rackCount.textContent !== label) rackCount.textContent = label;
  const canLoad = kitchen.rackReady;
  const remove = $('remove-bowl'), add = $('add-bowl');
  if (remove.disabled !== (!canLoad || count === 0)) remove.disabled = !canLoad || count === 0;
  if (add.disabled !== (!canLoad || count === 2)) add.disabled = !canLoad || count === 2;
}
const codes = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'KeyE') {
    e.preventDefault();
    if (!e.repeat) action?.();
    return;
  }
  if (codes.has(e.code)) {
    e.preventDefault();
    if (!keys.has(e.code)) clearRoute();
    keys.add(e.code);
  }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => {
  keys.clear();
  moveX = moveY = 0;
  drag = null;
  thumb.style.transform = 'translate(0,0)';
});
canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  canvas.setPointerCapture(e.pointerId);
  drag = { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, id: e.pointerId };
  canvas.classList.add('dragging');
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) >= 7) {
    clearRoute();
    drag.moved = true;
  }
  dirty = true;
  yaw -= ((e.clientX - drag.x) * 1.34) / Math.max(innerWidth, innerHeight);
  pitch -= ((e.clientY - drag.y) * 1.34) / Math.max(innerWidth, innerHeight);
  pitch = T.MathUtils.clamp(pitch, -1.1, 0.65);
  drag.x = e.clientX;
  drag.y = e.clientY;
});
canvas.addEventListener('pointerup', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 7) {
    const feature = atPointer(e.clientX, e.clientY);
    if (route.length) clearRoute();
    else {
      if (
        feature &&
        (!manual || (station && !route.length)) &&
        station?.feature !== feature
      )
        clearRoute();
      help(false);
      interact(feature);
    }
  }
  drag = null;
  canvas.classList.remove('dragging');
});
canvas.addEventListener('pointercancel', () => {
  drag = null;
  canvas.classList.remove('dragging');
});
joystick.onpointerdown = (e) => {
  joystick.setPointerCapture(e.pointerId);
  controlStick(e);
  clearRoute();
};
joystick.onpointermove = (e) => {
  if (joystick.hasPointerCapture(e.pointerId)) controlStick(e);
};
function controlStick(e) {
  const b = joystick.getBoundingClientRect();
  let x = e.clientX - b.x - b.width / 2,
    y = e.clientY - b.y - b.height / 2;
  const d = Math.hypot(x, y),
    limit = b.width * 0.32;
  if (d > limit) {
    x *= limit / d;
    y *= limit / d;
  }
  moveX = x / limit;
  moveY = -y / limit;
  thumb.style.transform = 'translate(' + x + 'px,' + y + 'px)';
  dirty = true;
}
const release = () => {
  moveX = moveY = 0;
  thumb.style.transform = 'translate(0,0)';
};
joystick.onpointerup = release;
joystick.onpointercancel = release;
joystick.onlostpointercapture = release;
function fit() {
  if (renderer.xr.isPresenting) return;
  const w = innerWidth,
    h = innerHeight;
  const dpr = Math.min(devicePixelRatio, Math.sqrt(2100000 / (w * h)), 1.6);
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, false);
  // 50 mm on a 36 mm film gate, including portrait and full-screen changes.
  camera.aspect = w / h;
  camera.setFocalLength(50);
  view.resize();
  frameDishwasher();
  if (!manual) frameEntry();
  else if (station === stations.wash || station === stations.dishes) {
    if (station === stations.wash) frameSink();
    if (!route.length) {
      camera.position.copy(station.position);
      lookAtStation(1);
    }
  }
  dirty = true;
}
addEventListener('resize', fit);
fit();
entrance();
document.addEventListener('visibilitychange', () => {
  dirty = true;
  last = undefined;
  keys.clear();
  release();
});
function render(now, frame) {
  if (document.hidden && !vr.active) return;
  const dt = Math.min(0.14, last === undefined ? 1 / 60 : (now - last) / 1000);
  last = now;
  t += dt;
  if (vr.active && frame) {
    renderer.shadowMap.needsUpdate = shadowDirty || kitchen.movingParts;
    shadowDirty = false;
    kitchen.update(dt, t);
    kitchen.world.updateMatrixWorld();
    showFocus();
    vr.draw(frame);
    return;
  }
  const moving = keys.size || moveX || moveY || route.length;
  if (!moving && !dirty && !kitchen.animating) return;
  const reflectionChanged = dirty || moving || kitchen.movingParts || features.burner.state();
  const refreshFocus = (dirty && !drag) || now - focusAt >= 70 || (!moving && !drag);
  dirty = false;
  if (route.length) {
    const goal = route[0],
      delta = goal.clone().sub(camera.position);
    const travel = 1.84 * dt;
    if (reduced || delta.length() <= travel) {
      camera.position.copy(route.shift());
      if (!route.length) {
        if (station.drawer && !features[station.drawer].state()) features[station.drawer].operate();
        dirty = true;
      }
    } else camera.position.addScaledVector(delta.normalize(), travel);
    lookAtStation(route.length ? 1 - Math.exp(-6 * dt) : 1);
  } else if (moving) {
    let f =
      Number(keys.has('KeyW') || keys.has('ArrowUp')) -
      Number(keys.has('KeyS') || keys.has('ArrowDown')) +
      moveY;
    let side =
      Number(keys.has('KeyD') || keys.has('ArrowRight')) -
      Number(keys.has('KeyA') || keys.has('ArrowLeft')) +
      moveX;
    const len = Math.max(1, Math.hypot(f, side));
    f /= len;
    side /= len;
    move(
      (-Math.sin(yaw) * f + Math.cos(yaw) * side) * 1.3 * dt,
      (-Math.cos(yaw) * f - Math.sin(yaw) * side) * 1.3 * dt,
    );
  }
  renderer.shadowMap.needsUpdate = shadowDirty || kitchen.movingParts;
  shadowDirty = false;
  kitchen.update(dt, t);
  if (!route.length && station === stations.dishes) {
    frameDishwasher();
    camera.position.copy(station.position);
    lookAtStation(1);
  }
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
  camera.updateMatrixWorld();
  kitchen.world.updateMatrixWorld();
  if (refreshFocus) focusAt = now;
  showFocus(refreshFocus);
  view.render(reflectionChanged);
}
vr = immersiveKitchen({
  renderer,
  scene,
  kitchen,
  button: $('vr'),
  say,
  stations,
  go,
  getDescription: () => station && (notesHidden ? '' : station.description),
  toggleDescription: () => toggleNote.click(),
  rackVisible,
  changeLoad,
  activate: () => action?.(),
  getAction: () => (prompt.hidden ? '' : promptLabel.textContent),
  restore: () => {
    clearRoute();
    keys.clear();
    release();
    manual = false;
    fit();
    dirty = shadowDirty = true;
  },
  inside,
  hitFeature,
  interact,
  clearRoute,
});
await view.prepare?.();
render(performance.now());
renderer.setAnimationLoop(render);
canvas.dataset.ready = 'true';
$('loading').hidden = true;
document.addEventListener('pointerdown', (e) => {
  if (!$('instructions').hidden && !e.target.closest('#instructions,#help')) help(false);
});
for (const lens of document.querySelectorAll('button.glass,nav'))
  lens.onpointermove = (e) => {
    const rect = lens.getBoundingClientRect();
    lens.style.setProperty('--shine', (100 * (e.clientX - rect.left)) / rect.width + '%');
  };
