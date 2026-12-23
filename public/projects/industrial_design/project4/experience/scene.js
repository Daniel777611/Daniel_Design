import { GLTFLoader } from '/projects/ux_design/xplow/demo/fieldwork/vendor/three/GLTFLoader.js';
import { MeshoptDecoder } from './vendor/meshopt_decoder.js';
import * as T from 'three';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const material = (color, roughness = 0.4, metalness = 0, extra = {}) =>
  new T.MeshStandardMaterial({ color, roughness, metalness, ...extra });

const group = (parent, name, x = 0, y = 0, z = 0) => {
  const g = new T.Group();
  g.name = name;
  g.position.set(x, y, z);
  parent.add(g);
  return g;
};
const mesh = (parent, geo, mat, pos = [0, 0, 0]) => {
  const m = new T.Mesh(geo, mat);
  m.position.set(...pos);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
};
const box = (p, m, w, h, d, x = 0, y = 0, z = 0, r = 0.009) =>
  mesh(
    p,
    r ? new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 3, h / 3, d / 3)) : new T.BoxGeometry(w, h, d),
    m,
    [x, y, z],
  );
const ball = (p, m, x, y, z, sx, sy = sx, sz = sx) => {
  const o = mesh(p, new T.SphereGeometry(1, 18, 12), m, [x, y, z]);
  o.scale.set(sx, sy, sz);
  return o;
};
const rod = (p, m, a, b, r = 0.008) => {
  const delta = V(...b).sub(V(...a));
  const o = mesh(p, new T.CylinderGeometry(r, r, delta.length(), 12), m);
  o.position.copy(V(...a).lerp(V(...b), 0.5));
  o.quaternion.setFromUnitVectors(V(0, 1, 0), delta.normalize());
  return o;
};
// Web-size maps from the original KeyShot package. Normal XY detail and
// reflectance have been converted to tangent normals and surface roughness.
const textureLoader = new T.TextureLoader();
async function surfaces(name) {
  const [map, normalMap, roughnessMap] = await Promise.all(
    ['', '-n', '-r'].map((s) => textureLoader.loadAsync('./' + name + s + '.webp')),
  );
  for (const t of [map, normalMap, roughnessMap]) {
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = t === map ? 8 : 4;
  }
  map.colorSpace = T.SRGBColorSpace;
  return { map, normalMap, roughnessMap };
}
// Small contact patches stay attached to the food as the trays slide.
function fruitShadow() {
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const ctx = c.getContext('2d'),
    shade = ctx.createRadialGradient(48, 48, 2, 48, 48, 48);
  shade.addColorStop(0, 'rgba(30,12,4,.87)');
  shade.addColorStop(0.57, 'rgba(46,21,5,.35)');
  shade.addColorStop(1, 'rgba(46,21,5,0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 96, 96);
  return new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false });
}
const touch = fruitShadow(),
  footprint = new T.PlaneGeometry(0.135, 0.125);
const tomato = material(0xb02514, 0.26),
  lemon = material(0xf8bc26, 0.41),
  leaf = material(0x526235, 0.8);
function food(p, x, y, z, kind = 'tomato') {
  const shade = new T.Mesh(footprint, touch);
  shade.rotation.x = -Math.PI * 0.5;
  shade.position.set(x, y + 0.0025, z);
  p.add(shade);
  const yellow = kind === 'lemon';
  const fruit = ball(
    p,
    yellow ? lemon : tomato,
    x,
    y + 0.041,
    z,
    yellow ? 0.049 : 0.045,
    0.04,
    yellow ? 0.035 : 0.045,
  );
  fruit.rotation.y = Math.sin(x * 23 + z * 49) * 0.58;
  fruit.scale.x *= 1 + Math.sin(x * 157) * 0.075;
  fruit.scale.z *= 0.97 + Math.cos(z * 341) * 0.07;
  const peel = fruit.geometry.attributes.position;
  for (let i = 0; i < peel.count; i++) {
    const h = peel.getY(i),
      a = Math.atan2(peel.getZ(i), peel.getX(i));
    if (!yellow) {
      const lobe = 1 + 0.025 * Math.cos(a * 7) * Math.abs(h);
      peel.setXYZ(i, peel.getX(i) * lobe, h - 0.088 * Math.pow(Math.max(0, h), 13), peel.getZ(i) * lobe);
    } else peel.setX(i, peel.getX(i) * (1 + 0.139 * Math.pow(peel.getX(i), 12)));
  }
  fruit.geometry.computeVertexNormals();
  if (!yellow) {
    for (let j = 0; j < 5; j++) {
      const a = (2 * Math.PI * j) / 5;
      const floret = ball(
        p,
        leaf,
        x + 0.012 * Math.sin(a),
        y + 0.077,
        z + 0.012 * Math.cos(a),
        0.004,
        0.0018,
        0.014,
      );
      floret.rotation.set(0.22, a, 0, 'YXZ');
    }
    const stem = ball(p, leaf, x, y + 0.081, z, 0.009, 0.003, 0.008);
    stem.rotation.z = 0.12;
    rod(p, leaf, [x, y + 0.081, z], [x + 0.005, y + 0.095, z + 0.004], 0.0024);
  }
}
// The meshes are the exterior and moving parts of the original 2020 Rhino scene.
// Axes are Y up, in metres. F faces the cook, B faces the grocery side.
function stoneUV(m) {
  const p = m.geometry.attributes.position,
    uv = new Float32Array(p.count * 2),
    v = V();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
    uv[i * 2] = (v.x + 2.08) * 0.38 + v.z * 0.08;
    uv[i * 2 + 1] = v.z * 0.38 + v.y * 0.38;
  }
  m.geometry.setAttribute('uv', new T.BufferAttribute(uv, 2));
}
export async function buildKitchen() {
  const targets = [],
    actuators = [],
    volumes = [];
  function target(node, id, label, benefit, operate, state = () => false) {
    const hit = { node, id, label, benefit, operate, state };
    targets.push(hit);
    node.traverse((o) => {
      if (o.isMesh) o.userData.hit = hit;
    });
    return hit;
  }
  const world = new T.Group(),
    island = group(world, 'FridgeIsland'),
    room = group(world, 'Kitchen interior');
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const [{ scene: cad }, stone, timber] = await Promise.all([
    loader.loadAsync('./island.glb'),
    surfaces('calacatta'),
    surfaces('timber'),
  ]);
  const marble = material(0xfffcf6, 0.29, 0.02, { ...stone, normalScale: new T.Vector2(0.12, 0.12) });
  const front = material(0x656974, 0.235, 0.51),
    trim = material(0xc7cdd5, 0.22, 0.91),
    dark = material(0x181e24, 0.39, 0.43);
  const cream = material(0xe8e1d5, 0.84),
    ceiling = material(0xf7f3e9, 0.92);
  const palette = {
    marble,
    metal: front,
    trim,
    dark,
    graphite: material(0x41444a, 0.196, 0.51),
    steel: material(0xa4acb7, 0.205, 0.84),
    porcelain: material(0xf7f7f5, 0.18, 0.04),
    glass: material(0x14212a, 0.083, 0.05, {
      transparent: true,
      opacity: 0.76,
      envMapIntensity: 1.6,
      depthWrite: false,
    }),
    lining: material(0xeae7df, 0.34, 0.13),
  };
  const parts = {};
  cad.updateMatrixWorld(true);
  for (const part of [...cad.children]) {
    const [section, finish] = part.name.split('_');
    const slot = (parts[section] ??= group(island, section));
    part.traverse((m) => {
      if (!m.isMesh) return;
      m.material = palette[finish];
      m.castShadow = finish !== 'glass';
      m.receiveShadow = true;
      if (finish === 'marble') stoneUV(m);
    });
    slot.add(part);
  }
  function pivot(part, x, y, z) {
    const hinge = group(island, part + ' hinge', x, y, z);
    hinge.add(parts[part]);
    parts[part].position.set(-x, -y, -z);
    return hinge;
  }
  const actions = [];
  function drive(node, axis, value, rate = 5) {
    const [property, component] = axis.split('.'),
      start = node[property][component];
    const action = { value: 0, goal: 0 };
    actions.push((dt) => {
      action.value = T.MathUtils.damp(action.value, action.goal, rate, dt);
      if (Math.abs(action.goal - action.value) < 0.0005) action.value = action.goal;
      const v = action.value;
      node[property][component] = start + value * v * Math.abs(v) * (3 - 2 * Math.abs(v));
    });
    actuators.push(action);
    return action;
  }
  function toggle(node, id, label, benefit, axis, amount) {
    const a = drive(node, axis, amount);
    return target(
      node,
      id,
      label,
      benefit,
      () => (a.goal = 1 - a.goal),
      () => a.goal === 1,
    );
  }
  // A two-sided drawer has one shared carriage. Close before changing sides.
  const produce = [];
  let stocked = false,
    prepared = false;
  for (let i = 0; i < 3; i++) {
    const carriage = parts['Shelf' + i];
    const shelf = drive(carriage, 'position.z', 0.655, 4.5);
    const x = [0.597, 1.042, 1.56][i],
      deckX = [0.66, 1.17, 1.684][i];
    const rack = parts['Tray' + i],
      tray = drive(rack, 'position.z', 0.208);
    const light = new T.PointLight(0xfff6de, 0, 0.77, 2);
    light.position.set(x, 0.81, 0);
    island.add(light);
    const doors = [],
      lids = [];
    for (const sign of [1, -1]) {
      const face = (sign === 1 ? 'F' : 'B') + i;
      const door = parts['Lower' + face],
        lift = pivot('Mini' + face, deckX, 1.371, sign === 1 ? -0.212 : -0.495);
      const b = drive(lift, 'rotation.x', -sign * 2.1, 4.6);
      doors.push({ door, sign });
      lids.push({ b, sign });
      target(
        door,
        'drawer-' + face,
        sign === 1 ? 'Prep-side drawer' : 'Grocery drawer',
        sign === 1
          ? 'Pull out a drawer to reach food from the cooking side.'
          : 'Load the fridge here. The same drawer opens on the prep side.',
        () => (shelf.goal = shelf.goal === sign ? 0 : sign),
        () => shelf.goal === sign,
      );

      target(
        lift,
        'mini-' + face,
        'Lift-up fridge',
        'The small tray slides out as the door lifts. Reach it from either side.',
        () => (tray.goal = tray.goal === sign ? 0 : sign),
        () => tray.goal === sign,
      );
    }
    // A tray only begins to slide once the lift door clears its leading edge.
    actions.push(() => {
      // Each front stays attached to its own end of the carriage.
      doors.forEach(({ door, sign }) => (door.position.z = sign * Math.max(0, sign * carriage.position.z)));
      lids.forEach(({ b, sign }) => (b.goal = tray.goal === sign || tray.value * sign > 0.08 ? 1 : 0));
      rack.position.z *= Math.min(1, Math.max(0, (Math.max(...lids.map(({ b }) => b.value)) - 0.28) * 1.6));
      light.intensity = 0.14 * Math.abs(shelf.value);
      light.position.z = shelf.value * 0.45;
    });

    const items = [['lemon', 'lemon'], ['tomato', 'tomato', 'tomato'], ['lemon']];
    items[i].forEach((kind, n) =>
      food(
        rack,
        deckX + (n - (items[i].length - 1) / 2) * 0.095,
        1.201,
        -0.37 + Math.sin(n * 2.73 + i) * 0.04,
        kind,
      ),
    );
    const base = [0.704, 0.721, 0.637][i];
    if (i === 2) box(carriage, palette.lining, 0.36, 0.016, 0.72, x, base - 0.009, 0);
    const goods = group(carriage, 'Groceries', x, base, 0);
    if (i === 1) {
      // A shallow removable tray keeps the contents visible over both drawer fronts.
      box(goods, palette.lining, 0.405, 0.097, 0.35, 0, -0.048, 0, 0.015);
      for (const sign of [-1, 1])
        box(goods, palette.lining, 0.012, 0.042, 0.348, sign * 0.198, 0.012, 0, 0.005);
      food(goods, -0.105, 0, -0.032);
      food(goods, 0.01, 0, 0.026, 'lemon');
      food(goods, 0.118, 0, -0.042);
    } else {
      for (let n = 0; n < 5; n++)
        food(goods, (n % 2 ? 1 : -1) * 0.047, 0, (n - 2) * 0.115, n % 3 ? 'lemon' : 'tomato');
    }
    produce.push(goods);
    carriage.traverse((m) => {
      if (m.isMesh) m.userData.bay = i;
    });
  }
  // Keep the jet anchored at the CAD spout and taper it as it accelerates.
  const water = material(0xb8d5dd, 0.062, 0.28, { transparent: true, opacity: 0.52, depthWrite: false });
  const jet = new T.CylinderGeometry(0.0082, 0.0051, 0.512, 16, 40, 1, true);
  const stream = mesh(island, jet, water, [-0.457, 0.963, -0.008]);
  stream.castShadow = false;
  stream.visible = false;
  const rest = jet.attributes.position.clone();
  const spray = group(island, 'Splash', -0.457, 0.713, -0.008);
  for (let i = 0; i < 28; i++) ball(spray, water, 0, 0, 0, 0.0017 + (i % 3) * 0.0007);
  const pool = ball(spray, water, 0, 0, 0, 0.069, 0.003, 0.061);
  const ripples = [0, 1, 2].map(() => {
    const ripple = mesh(spray, new T.TorusGeometry(0.036, 0.0012, 5, 32), water);
    ripple.rotation.x = -Math.PI / 2;
    return ripple;
  });
  function runTap(time) {
    spray.visible = stream.visible;
    if (!spray.visible) return;
    const pos = jet.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const q = (0.256 - rest.getY(i)) / 0.512;
      const phase = 93 * q - 32 * time;
      const scale = 1 + 0.063 * Math.sin(phase) + 0.094 * q * Math.cos(phase * 2.53);
      pos.setX(i, rest.getX(i) * scale + 0.00072 * q * Math.sin(phase * 0.64));
      pos.setZ(i, rest.getZ(i) * scale + 0.00079 * q * Math.cos(phase * 0.66));
    }
    pos.needsUpdate = true;
    jet.computeVertexNormals();
    for (let i = 0; i < 28; i++) {
      const a = (time * (3.5 + (i % 3)) + i * 0.237) % 1,
        range = 0.042 + 0.006 * (i % 6);
      spray.children[i].position.set(
        Math.cos(i * 2.4) * a * range,
        Math.sin(a * Math.PI) * (0.017 + 0.006 * (i % 4)),
        Math.sin(i * 2.4) * a * range,
      );
    }
    pool.scale.y = 0.003 + 0.001 * Math.sin(time * 37);
    ripples.forEach((r, i) => {
      const t = (time * 1.35 + i / 3) % 1;
      r.scale.set(2 * t + 0.2, 1.74 * t + 0.2, 1 - t);
      r.position.y = 0.001 + (1 - t) * 0.003;
    });
  }
  target(
    parts.Tap,
    'tap',
    'Faucet',
    'Rinse ingredients over the recessed sink.',
    () => (stream.visible = !stream.visible),
    () => stream.visible,
  );
  toggle(
    pivot('Washer', 0.165, 0.915, -0.034),
    'washer',
    'Produce washer',
    'Lift the glass cover to reach the washing basket beside the sink.',
    'rotation.x',
    -1.83,
  );
  toggle(
    pivot('CabL', -0.833, 0.064, 0.352),
    'cabinet-left',
    'Under-sink cabinet',
    'Keep cleaning supplies close to the sink.',
    'rotation.y',
    -1.52,
  );
  toggle(
    pivot('CabR', -0.078, 0.064, 0.352),
    'cabinet-right',
    'Under-sink cabinet',
    'Keep cleaning supplies close to the sink.',
    'rotation.y',
    1.52,
  );
  toggle(
    parts.Bin,
    'bin',
    'Waste bin',
    'Pull out the bin directly below the washing area.',
    'position.z',
    0.235,
  );
  const dish = group(island, 'Sliding dishwasher');
  dish.add(parts.Dish);
  box(dish, palette.steel, 0.6, 0.025, 0.52, -1.194, 0.254, 0.09);
  for (let i = 0; i < 7; i++) {
    const plate = mesh(dish, new T.CylinderGeometry(0.102, 0.078, 0.017, 32), palette.porcelain, [
      -1.194 + (i - 3) * 0.076,
      0.39,
      0.12,
    ]);
    plate.rotation.z = 1.36;
  }
  toggle(
    dish,
    'dishwasher',
    'Dishwasher',
    'Slide out the rack to load dishes beside the dining counter.',
    'position.z',
    0.51,
  );
  const wood = timber.map.clone();
  wood.repeat.set(0.031, 0.13);
  wood.offset.set(0.238, 0.28);
  const oak = material(0xffe7cd, 0.42, 0, { map: wood }),
    chairMetal = material(0x33332f, 0.38, 0.65);
  const prep = group(island, 'Chopping board', 0.861, 0.918, 0.095);
  box(prep, oak, 0.47, 0.023, 0.285, 0, 0.009, 0, 0.014);
  const portion = group(prep, 'Ingredients', 0, 0.022, 0);
  food(portion, -0.112, 0, -0.03);
  food(portion, -0.03, 0, 0.053, 'lemon');
  food(portion, 0.097, 0, -0.018);
  target(
    prep,
    'prep',
    'Prep surface',
    'Bring ingredients here from the grocery drawer.',
    () => {
      prepared = !prepared;
      stocked = false;
    },
    () => prepared,
  );
  // Ingredients remain on the same shelf when the visitor walks around.
  function transfer() {
    if (stocked) {
      prepared = true;
      stocked = false;
    } else {
      prepared = false;
      stocked = true;
    }
  }
  for (const x of [-1.6, -0.996]) {
    const chair = group(room, 'Dining stool', x, 0, -1.065);
    mesh(chair, new T.CylinderGeometry(0.176, 0.13, 0.049, 40), oak, [0, 0.64, 0]);
    for (const s of [-1, 1])
      for (const t of [-1, 1])
        rod(chair, chairMetal, [s * 0.088, 0.63, t * 0.088], [s * 0.15, 0.02, t * 0.15], 0.013);
    for (const s of [-1, 1])
      rod(chair, chairMetal, [s * 0.13, 0.222, -0.13], [s * 0.13, 0.222, 0.13], 0.008);
    rod(chair, chairMetal, [-0.13, 0.222, -0.13], [0.13, 0.222, -0.13], 0.008);
    volumes.push({ minX: x - 0.2, maxX: x + 0.2, minZ: -1.28, maxZ: -0.85 });
  }
  // Window light, soft contact shadows and a quiet, warm interior.
  // Keep the physical scale of the timber grain on all sides of the room.
  const floorMaterial = material(0xbeaca2, 0.49, 0, { ...timber, normalScale: new T.Vector2(0.32, 0.32) });
  const floor = mesh(room, new T.PlaneGeometry(15.6, 11.6), floorMaterial, [-2.05, -0.002, 0]);
  floor.rotation.x = -Math.PI / 2;
  floor.castShadow = false;
  const floorUV = floor.geometry.attributes.uv;
  for (let i = 0; i < floorUV.count; i++)
    floorUV.setXY(i, (floorUV.getX(i) * 15.6) / 3.45, (floorUV.getY(i) * 11.6) / 3.45);
  const shadows = group(room, 'Occlusion');
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctxShadow = c.getContext('2d');
  ctxShadow.filter = 'blur(20px)';
  ctxShadow.fillRect(42, 42, 172, 172);
  const occlusion = new T.CanvasTexture(c);
  function contact(x, y, z, w, d, opacity) {
    const o = new T.Mesh(
      new T.PlaneGeometry(w, d),
      new T.MeshBasicMaterial({
        map: occlusion,
        color: 0x140c04,
        opacity,
        transparent: true,
        depthWrite: false,
      }),
    );
    o.position.set(x, y, z);
    o.rotation.x = -Math.PI / 2;
    shadows.add(o);
  }
  contact(0.14, 0.0001, 0, 5.45, 2.67, 0.42);
  contact(0.14, 0.001, 0, 5.18, 1.55, 0.69);
  contact(0.14, 0.002, 0, 4.9, 1.27, 0.83);
  for (const x of [-1.6, -0.996]) {
    contact(x, 0.001, -1.065, 0.88, 0.86, 0.3);
    for (const s of [-1, 1])
      for (const t of [-1, 1]) contact(x + s * 0.15, 0.002, -1.065 + t * 0.15, 0.117, 0.117, 0.63);
  }
  contact(0.86, 0.916, 0.095, 0.69, 0.46, 0.31);
  contact(-0.458, 0.916, -0.24, 0.23, 0.23, 0.28);
  for (const x of [-9.66, 5.46]) {
    box(room, cream, 0.12, 3.42, 11.5, x, 1.71, 0, 0).castShadow = false;
    box(room, cream, 0.046, 0.135, 11.5, x - Math.sign(x) * 0.076, 0.0675, 0);
    contact(x - Math.sign(x) * 0.1, 0.001, 0, 0.89, 16, 0.24);
  }
  box(room, ceiling, 15.45, 0.1, 11.6, -2.1, 3.47, 0, 0).castShadow = false;
  // Recess each pane behind a pale reveal. HDR daylight is also sampled
  // by the room probe so it can travel across the brushed metal and glass.
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 2048;
  skyCanvas.height = 512;
  const ctx = skyCanvas.getContext('2d'),
    skyColor = ctx.createLinearGradient(0, 0, 0, 512);
  skyColor.addColorStop(0, '#bbe0f8');
  skyColor.addColorStop(0.64, '#fff7da');
  skyColor.addColorStop(1, '#c7d1a7');
  ctx.fillStyle = skyColor;
  ctx.fillRect(0, 0, 2048, 512);
  let seed = 27;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  ctx.filter = 'blur(9px)';
  for (let i = 0; i < 75; i++) {
    const x = rand() * 2048,
      y = 358 + 84 * Math.cos(i * 1.25) + 48 * Math.cos(x * 0.019),
      radius = 36 + rand() * 76;
    ctx.fillStyle = ['#919772ad', '#c7ce9e84', '#7883678a', '#f8f5d877'][i % 4];
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.filter = 'blur(4px)';
  for (let i = 0; i < 360; i++) {
    const x = rand() * 2048,
      y = 334 + 98 * rand() + 68 * Math.cos(x * 0.021);
    ctx.fillStyle = ['#fffffa80', '#686e561c', '#fdffea51'][i % 3];
    ctx.beginPath();
    ctx.arc(x, y, 3 + rand() * 14, 0, Math.PI * 2);
    ctx.fill();
  }
  const daylight = new T.CanvasTexture(skyCanvas);
  daylight.colorSpace = T.SRGBColorSpace;
  const frame = material(0xe6e0d6, 0.41, 0.15),
    oakWall = material(0xb8a596, 0.5, 0, { map: timber.map });
  const backsplash = material(0xe2ddd3, 0.65);
  box(room, backsplash, 0.028, 1.02, 6.21, 5.36, 1.374, 0);
  contact(4.955, 0.003, 0, 1.46, 9.2, 0.66);
  for (const z of [-5.595, 5.595]) {
    const s = -Math.sign(z);
    box(room, cream, 15.25, 0.59, 0.21, -2.1, 0.295, z, 0);
    box(room, cream, 15.25, 0.41, 0.21, -2.1, 3.215, z, 0);
    box(room, cream, 2.01, 2.45, 0.21, -8.695, 1.8, z, 0);
    box(room, cream, 1.01, 2.45, 0.21, 4.995, 1.8, z, 0);
    for (const x of [-4.8, -1.6, 1.6]) box(room, cream, 0.62, 2.45, 0.21, x, 1.8, z, 0);
    for (const x of [-6.4, -3.2, 0, 3.2]) {
      const pane = daylight.clone();
      pane.offset.x = (x + 7.7) / 13;
      pane.repeat.x = 0.2;
      const sky = new T.MeshBasicMaterial({ map: pane, color: new T.Color(3.6, 3.6, 3.6) });
      box(room, sky, 2.74, 2.54, 0.012, x, 1.8, z - 0.124 * s, 0).castShadow = false;
      box(room, frame, 2.75, 0.055, 0.345, x, 0.61, z + s * 0.067, 0.006);
      for (const xx of [-1.27, -0.427, 0.427, 1.27]) box(room, frame, 0.041, 2.44, 0.09, x + xx, 1.8, z, 0);
      for (const y of [0.647, 1.36, 2.17, 2.98]) box(room, frame, 2.59, 0.038, 0.085, x, y, z, 0);
    }
    box(room, frame, 15.05, 0.129, 0.042, -2.1, 0.065, z + s * 0.12, 0);
    contact(-2.1, 0.001, z + s * 0.12, 21, 0.85, 0.36);
  }
  // Wall storage, open oak shelves and stoneware.
  for (let i = 0; i < 9; i++) {
    const z = -2.76 + i * 0.69;
    box(room, oakWall, 0.66, 0.855, 0.684, 5.03, 0.44, z, 0.006);
    box(room, trim, 0.03, 0.013, 0.414, 4.68, 0.75, z);
    box(room, cream, 0.43, 0.71, 0.684, 5.17, 2.255, z, 0.006);
  }
  box(room, marble, 0.72, 0.028, 6.24, 5.04, 0.882, 0);
  box(
    room,
    material(0xffedc4, 0.36, 0, { emissive: 0xffdfb3, emissiveIntensity: 2 }),
    0.013,
    0.012,
    6.1,
    5.035,
    1.507,
    0,
  );
  box(room, oakWall, 0.35, 0.042, 6.2, 5.16, 1.53, 0);
  for (const z of [-2.2, -1.55, 1, 1.4, 1.78]) {
    const h = 0.24 + Math.cos(z * 6) * 0.06;
    mesh(room, new T.CylinderGeometry(0.074, 0.085, h, 36), cream, [5.1, 1.55 + h / 2, z]);
    mesh(room, new T.CylinderGeometry(0.077, 0.077, 0.027, 36), oak, [5.1, 1.568 + h, z]);
  }
  // An indoor tree catches daylight beside each window. Leaves share two
  // materials and curved blade geometry to avoid a draw call per leaf.
  const foliage = material(0x687843, 0.58, 0, { side: T.DoubleSide });
  const blade = new T.PlaneGeometry(1, 1, 5, 9);
  const verts = blade.attributes.position;
  for (let i = 0; i < verts.count; i++) {
    const u = verts.getX(i) * 2,
      v = verts.getY(i) + 0.5;
    verts.setXYZ(
      i,
      u * 0.057 * Math.pow(Math.sin(v * Math.PI), 0.72),
      v * 0.225,
      0.043 * Math.sin(v * Math.PI) - 0.045 * v * v + 0.023 * Math.abs(u),
    );
  }
  blade.computeVertexNormals();
  const bark = material(0x59422a, 0.84);
  const porcelain = material(0xd3c8b6, 0.62);
  const soil = material(0x33241e, 0.99);
  for (const x of [-4.68, 3.85]) {
    const z = x < 0 ? -4.99 : 4.99;
    volumes.push({ minX: x - 0.27, maxX: x + 0.27, minZ: z - 0.27, maxZ: z + 0.27 });
    mesh(room, new T.CylinderGeometry(0.257, 0.185, 0.46, 56), porcelain, [x, 0.23, z]);
    mesh(room, new T.CylinderGeometry(0.245, 0.245, 0.014, 56), soil, [x, 0.458, z]);
    contact(x, 0.001, z, 0.93, 0.93, 0.54);
    const leaves = new T.InstancedMesh(blade, foliage, 384);
    const dummy = new T.Object3D();
    leaves.castShadow = leaves.receiveShadow = true;
    room.add(leaves);
    for (let i = 0; i < 16; i++) {
      const a = i * 2.399,
        h = 1.2 + rand() * 0.93,
        r = 0.13 + rand() * 0.23;
      const origin = [x + 0.04 * Math.cos(a), 0.455, z + 0.04 * Math.sin(a)];
      const mid = [x + r * Math.cos(a) * 0.53, h * 0.61, z + r * Math.sin(a) * 0.53];
      const tip = [x + r * Math.cos(a), h, z + r * Math.sin(a)];
      rod(room, bark, origin, mid, 0.009);
      rod(room, bark, mid, tip, 0.004);
      for (let j = 0; j < 24; j++) {
        const k = i * 24 + j;
        dummy.position.lerpVectors(V(...mid), V(...tip), j / 23);
        dummy.rotation.set(0.5 + rand() * 1.65, a + j * 2.39, (rand() - 0.5) * 1.3, 'YXZ');
        dummy.scale.setScalar(0.42 + rand() * 0.52);
        dummy.updateMatrix();
        leaves.setMatrixAt(k, dummy.matrix);
        leaves.setColorAt(k, new T.Color().setScalar(0.3 + rand() * 0.92));
      }
    }
  }
  const ambient = new T.HemisphereLight(0xf1f6ff, 0xb6b7c4, 0.63);
  world.add(ambient);
  const sun = new T.DirectionalLight(0xfff1de, 4.25);
  sun.position.set(-4.53, 3.78, -10.6);
  sun.target.position.set(0.55, 0, 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -7.5, right: 7.5, top: 5, bottom: -5, near: 0.5, far: 23 });
  sun.shadow.bias = -0.00009;
  sun.shadow.normalBias = 0.0045;
  sun.shadow.radius = 2.2;
  world.add(sun, sun.target);
  const fill = new T.DirectionalLight(0xe9f3ff, 0.71);
  fill.position.set(0.7, 3.2, 4);
  world.add(fill);
  volumes.push(
    { minX: -1.99, maxX: 1.99, minZ: -0.54, maxZ: 0.469 },
    { minX: -1.99, maxX: 0.405, minZ: -0.75, maxZ: -0.48 },
  );
  return {
    world,
    volumes,
    targets,
    island,
    shadows,
    floor,
    update(dt, time) {
      for (const update of actions) update(dt);
      portion.visible = prepared;
      produce[1].visible = stocked && !prepared;
      runTap(time);
    },
    get movingParts() {
      return actuators.some((a) => a.goal !== a.value);
    },
    get animating() {
      return stream.visible || this.movingParts;
    },
    get stocked() {
      return stocked;
    },
    get prepared() {
      return prepared;
    },
    transfer,
    reset() {
      actuators.forEach((a) => (a.goal = 0));
      stream.visible = false;
      prepared = false;
      stocked = false;
    },
  };
}
