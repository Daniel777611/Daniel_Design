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
function texture(kind) {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const x = c.getContext('2d');
  let seed = 8437;
  const rand = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  if (kind === 'wood') {
    x.fillStyle = '#8f7051';
    x.fillRect(0, 0, 1024, 1024);
    for (let row = 0; row < 8; row++) {
      const yy = row * 128;
      const off = (row % 3) * 211;
      x.fillStyle = ['#987957', '#917251', '#a1805f', '#8b7053'][row % 4];
      x.fillRect(0, yy, 1024, 126);
      for (let i = 0; i < 420; i++) {
        const y = yy + rand() * 126;
        x.strokeStyle = 'rgba(' + (rand() > 0.5 ? '43,26,12,' : '224,193,144,') + rand() * 0.14 + ')';
        x.lineWidth = 0.2 + rand() * 1.2;
        x.beginPath();
        x.moveTo(0, y);
        for (let k = 1; k <= 18; k++) x.lineTo(k * 60, y + Math.sin(k * 0.55 + row * 4 + i) * 2.5 + rand());
        x.stroke();
      }
      x.fillStyle = '#30271c55';
      x.fillRect(off, yy, 1, 128);
      x.fillRect(0, yy, 1024, 1);
    }
  } else {
    const pixels = x.createImageData(1024, 1024);
    const field = Float32Array.from({ length: 256 * 256 }, () => rand() - 0.5);
    const ease = (a) => a * a * (3 - 2 * a);
    function noise(u, v, f) {
      const p = u * f,
        q = v * f,
        i = Math.floor(p),
        j = Math.floor(q),
        a = ease(p - i),
        b = ease(q - j);
      const left = i & (f - 1),
        right = (i + 1) & (f - 1),
        top = (j & (f - 1)) * 256,
        bot = ((j + 1) & (f - 1)) * 256;
      return (
        (1 - b) * ((1 - a) * field[top + left] + a * field[top + right]) +
        b * ((1 - a) * field[bot + left] + a * field[bot + right])
      );
    }
    for (let y = 0; y < 1024; y++)
      for (let i = 0; i < 1024; i++) {
        const u = i / 1024,
          v = y / 1024;
        const grain =
          noise(u, v, 16) * 0.35 +
          noise(u, v, 32) * 0.21 +
          noise(u, v, 64) * 0.09 +
          noise(u, v, 128) * 0.055 +
          noise(u, v, 256) * 0.026;
        const fieldValue = noise(u, v, 4) + 0.46 * noise(u, v, 8) + grain;
        const line = Math.abs(fieldValue - 0.11);
        const d =
          232 +
          12 * fieldValue +
          6 * grain -
          58 * Math.exp(-line * 78) -
          23 * Math.exp(-line * 11) -
          6 * rand();
        const k = (y * 1024 + i) * 4;
        pixels.data[k] = d;
        pixels.data[k + 1] = d;
        pixels.data[k + 2] = d - 1;
        pixels.data[k + 3] = 255;
      }
    x.putImageData(pixels, 0, 0);
  }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

const tomato = material(0xb13820, 0.32),
  lemon = material(0xe9ae28, 0.56),
  leaf = material(0x526235, 0.8);
function food(p, x, y, z, kind = 'tomato') {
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
  if (!yellow) {
    const stem = ball(p, leaf, x, y + 0.081, z, 0.016, 0.004, 0.012);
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
    uv[i * 2] = (v.x + 2) * 0.49 + v.z * 0.13;
    uv[i * 2 + 1] = v.z * 0.61 + v.y * 0.56;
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
  const marbleMap = texture('marble'),
    woodMap = texture('wood');
  woodMap.repeat.set(5, 5);
  const marble = material(0xf5f3ee, 0.32, 0.01, { map: marbleMap, bumpMap: marbleMap, bumpScale: 0.0006 });
  const front = material(0x626260, 0.29, 0.55),
    trim = material(0xaaa9a7, 0.22, 0.85),
    dark = material(0x1e2224, 0.42, 0.32);
  const cream = material(0xeee9e1, 0.92),
    ceiling = material(0xf1eee7, 0.95);
  const palette = {
    marble,
    metal: front,
    trim,
    dark,
    graphite: material(0x353437, 0.38, 0.34),
    steel: material(0x878887, 0.27, 0.76),
    porcelain: material(0xf4f4f1, 0.21, 0.09),
    glass: material(0x1e2525, 0.14, 0.27, { transparent: true, opacity: 0.84, depthWrite: false }),
    lining: material(0xdad8cf, 0.33, 0.15),
  };
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const cad = (await loader.loadAsync('./island.glb')).scene;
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

    for (let n = 0; n < 3; n++)
      food(
        rack,
        deckX + (n - 1) * 0.102,
        1.199,
        -0.355 + (n % 2) * 0.045,
        (i + n) % 2 ? 'tomato' : 'lemon',
      );
    const base = [0.704, 0.626, 0.637][i];
    if (i === 2) box(carriage, palette.lining, 0.36, 0.016, 0.72, x, base - 0.009, 0);
    const goods = group(carriage, 'Groceries', x, base, 0);
    if (i === 1) {
      food(goods, -0.101, 0, -0.045);
      food(goods, 0, 0, 0.02, 'lemon');
      food(goods, 0.115, 0, -0.06);
    } else {
      for (let n = 0; n < 5; n++)
        food(goods, (n % 2 ? 1 : -1) * 0.047, 0, (n - 2) * 0.115, n % 3 ? 'lemon' : 'tomato');
    }
    produce.push(goods);
    carriage.traverse((m) => {
      if (m.isMesh) m.userData.bay = i;
    });
  }
  const stream = mesh(
    island,
    new T.CylinderGeometry(0.007, 0.011, 0.513, 12),
    material(0x8fc4d3, 0.09, 0.05, { transparent: true, opacity: 0.72 }),
    [-0.457, 0.962, -0.008],
  );
  stream.castShadow = false;
  stream.visible = false;
  const spray = group(island, 'Splash', -0.457, 0.713, -0.008);
  for (let i = 0; i < 16; i++) ball(spray, stream.material, 0, 0, 0, 0.0027);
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
  const oak = material(0x946d45, 0.58),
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
  const floor = material(0x907e71, 0.44, 0.02, { map: woodMap, bumpMap: woodMap, bumpScale: 0.0016 });
  box(room, floor, 11, 0.04, 9, 0, -0.022, 0, 0);
  function contact(x, y, z, w, d, opacity) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const ctx = c.getContext('2d');
    ctx.filter = 'blur(21px)';
    ctx.fillRect(40, 40, 176, 176);
    const o = new T.Mesh(
      new T.PlaneGeometry(w, d),
      new T.MeshBasicMaterial({
        map: new T.CanvasTexture(c),
        opacity,
        transparent: true,
        depthWrite: false,
      }),
    );
    o.position.set(x, y, z);
    o.rotation.x = -Math.PI / 2;
    room.add(o);
  }
  contact(0.14, 0.001, 0, 4.98, 1.88, 0.58);
  contact(0.14, 0.002, 0, 4.83, 1.12, 0.69);
  for (const x of [-1.6, -0.996]) contact(x, 0.001, -1.065, 0.66, 0.64, 0.25);
  contact(0.86, 0.916, 0.095, 0.69, 0.46, 0.31);
  contact(-0.458, 0.916, -0.24, 0.23, 0.23, 0.28);
  for (const x of [-5.46, 5.46]) box(room, cream, 0.12, 3.3, 9, x, 1.65, 0, 0).castShadow = false;
  box(room, ceiling, 11, 0.1, 9, 0, 3.35, 0, 0).castShadow = false;
  // The sun shines through actual openings in the rear wall.
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 768;
  skyCanvas.height = 512;
  const ctx = skyCanvas.getContext('2d'),
    skyColor = ctx.createLinearGradient(0, 0, 0, 512);
  skyColor.addColorStop(0, '#e7f0f5');
  skyColor.addColorStop(0.58, '#fffdf5');
  skyColor.addColorStop(1, '#eae7cd');
  ctx.fillStyle = skyColor;
  ctx.fillRect(0, 0, 768, 512);
  ctx.filter = 'blur(13px)';
  for (let j = 0; j < 125; j++) {
    const x = ((j * 167) % 810) - 20,
      y = 384 + 76 * Math.sin(x / 134) + 62 * Math.cos(j * 2.3);
    ctx.fillStyle = ['#bec0a430', '#fbfde934', '#8a986a1c', '#fffffa44'][j % 4];
    ctx.beginPath();
    ctx.arc(x, y, 26 + ((j * 13) % 62), 0, Math.PI * 2);
    ctx.fill();
  }
  const daylight = new T.CanvasTexture(skyCanvas);
  daylight.colorSpace = T.SRGBColorSpace;
  const sky = new T.MeshBasicMaterial({ map: daylight, toneMapped: false });
  const frame = material(0xc8bfb1, 0.46, 0.17),
    oakWall = material(0x82776c, 0.6, 0, { map: woodMap });
  const backsplash = material(0xbfb4a2, 0.7);
  box(room, backsplash, 0.028, 1.02, 6.21, 5.36, 1.374, 0);
  contact(4.955, 0.003, 0, 0.97, 8.425, 0.45);
  for (const z of [-4.445, 4.445]) {
    const s = -Math.sign(z);
    box(room, cream, 11, 0.61, 0.15, 0, 0.305, z, 0);
    box(room, cream, 11, 0.41, 0.15, 0, 3.095, z, 0);
    for (let i = 0; i < 4; i++)
      box(room, cream, i === 0 || i === 3 ? 1.4 : 0.73, 2.29, 0.15, (i - 1.5) * 3.2, 1.75, z, 0);
    for (const x of [-3.2, 0, 3.2]) {
      box(room, sky, 2.53, 2.33, 0.012, x, 1.75, z - 0.09 * s, 0).castShadow = false;
      box(room, frame, 2.58, 0.055, 0.26, x, 0.612, z + s * 0.065, 0.006);
      for (const xx of [-1.21, -0.412, 0.412, 1.21])
        box(room, frame, 0.043, 2.28, 0.065, x + xx, 1.75, z, 0);
      for (const y of [1.36, 2.12, 2.885]) box(room, frame, 2.47, 0.036, 0.065, x, y, z, 0);
    }
    box(room, frame, 10.85, 0.1, 0.035, 0, 0.055, z + s * 0.082, 0);
  }
  // Wall storage, open oak shelves and stoneware.
  for (let i = 0; i < 9; i++) {
    const z = -2.76 + i * 0.69;
    box(room, oakWall, 0.66, 0.855, 0.684, 5.03, 0.44, z, 0.006);
    box(room, trim, 0.03, 0.013, 0.414, 4.68, 0.75, z);
    box(room, cream, 0.43, 0.71, 0.684, 5.17, 2.255, z, 0.006);
  }
  box(room, trim, 0.72, 0.025, 6.24, 5.04, 0.882, 0);
  box(room, oakWall, 0.35, 0.042, 6.2, 5.16, 1.53, 0);
  for (const z of [-2.2, -1.55, 1, 1.4, 1.78]) {
    const h = 0.24 + Math.cos(z * 6) * 0.06;
    mesh(room, new T.CylinderGeometry(0.074, 0.085, h, 36), cream, [5.1, 1.55 + h / 2, z]);
    mesh(room, new T.CylinderGeometry(0.077, 0.077, 0.027, 36), oak, [5.1, 1.568 + h, z]);
  }
  for (const x of [-4.45, 3.93]) {
    const z = x < 0 ? -3.67 : 3.71;
    mesh(room, new T.CylinderGeometry(0.27, 0.19, 0.46, 32), material(0xa39785, 0.86), [x, 0.23, z]);
    contact(x, 0.001, z, 0.93, 0.93, 0.44);
    for (let i = 0; i < 31; i++) {
      const a = i * 2.399,
        h = 0.72 + i * 0.034;
      const xx = x + Math.cos(a) * 0.32,
        zz = z + Math.sin(a) * 0.32;
      const tone = material(i % 2 ? 0x636944 : 0x454d32, 0.83);
      rod(room, tone, [x, 0.42, z], [xx, h, zz], 0.004);
      const leaf = ball(room, tone, xx, h, zz, 0.099, 0.24, 0.017);
      leaf.rotation.set(0.72, a, 0.54);
    }
  }
  const ambient = new T.HemisphereLight(0xfffbf4, 0x887767, 1.02);
  world.add(ambient);
  const sun = new T.DirectionalLight(0xffead0, 5.7);
  sun.position.set(-3.95, 3.35, -8.5);
  sun.target.position.set(0.4, 0, 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 4.8, bottom: -4.8, near: 0.5, far: 19 });
  sun.shadow.bias = -0.00017;
  sun.shadow.normalBias = 0.007;
  world.add(sun, sun.target);
  const fill = new T.DirectionalLight(0xfff7ee, 0.8);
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
    update(dt, time) {
      for (const update of actions) update(dt);
      portion.visible = prepared;
      produce[1].visible = stocked && !prepared;
      stream.scale.x = stream.scale.z = 1 + 0.08 * Math.sin(time * 19);
      spray.visible = stream.visible;
      if (spray.visible)
        spray.children.forEach((drop, i) => {
          const a = (time * 3.5 + i * 0.237) % 1;
          drop.position.set(
            Math.cos(i * 2.4) * a * 0.043,
            Math.sin(a * Math.PI) * 0.029,
            Math.sin(i * 2.4) * a * 0.043,
          );
        });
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
