import { islandFinishes, roomFinishes } from './finishes.js?v=7';
import { furnish, porcelainMaps } from './interior.js?v=6';
import { GLTFLoader } from '/projects/ux_design/xplow/demo/fieldwork/vendor/three/GLTFLoader.js';
import { mergeGeometries } from '/projects/ux_design/xplow/demo/fieldwork/vendor/three/BufferGeometryUtils.js';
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
async function loadMap(path) {
  try {
    return await textureLoader.loadAsync(path);
  } catch {
    // A failed image preload can be reused for the rest of this navigation.
    // Give just that map one fresh request at its original resolution.
    await new Promise((resolve) => setTimeout(resolve, 350));
    return textureLoader.loadAsync(path + '?retry=1');
  }
}
async function surfaces(name) {
  const [map, normalMap, roughnessMap] = await Promise.all(
    ['', '-n', '-r'].map((s) => loadMap('./' + name + s + '.webp')),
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
// The low-front basin, sloped bed and both outlets are original CAD parts.
function faucetTrim(Tap, trim) {
  const chrome = material(0xdde6f0, 0.195, 0.76, { envMapIntensity: 1.55 });
  const rubber = material(0x1c1e22, 0.49, 0.12);
  const turn = (parent, finish, pos, profile) => {
    const points = profile.map(([r, y]) => new T.Vector2(0.001 * r, 0.001 * y));
    return mesh(parent, new T.LatheGeometry(points, 96), finish, pos);
  };
  const base = [-0.45722, 0.91438, -0.24526];
  turn(Tap, rubber, base, [
    [69.55, -1],
    [69.6, 0.88],
    [69.21, 1.41],
    [68.5, 1.49],
  ]);
  turn(Tap, trim, base, [
    [69.15, 1.32],
    [69.51, 1.72],
    [69.67, 2.16],
    [69.67, 3.72],
    [69.28, 4.27],
    [68.2, 4.32],
  ]);
  turn(Tap, chrome, base, [
    [46, 76.7],
    [46.3, 77.15],
    [46.3, 78.1],
    [45.72, 78.46],
    [45.5, 78.46],
  ]);
}
// Fine glints at the edges of the stream come from the room reflection
// and Fresnel response rather than an opaque blue cylinder.
function flowingWater(clock) {
  const water = material(0xe0f1f9, 0.068, 0.24, {
    transparent: true,
    opacity: 0.49,
    depthWrite: false,
    envMapIntensity: 2.3,
  });
  water.onBeforeCompile = (shader) => {
    // One instanced draw for the full spray plate. Follow the tilted bore
    // at the outlet and accelerate downwards, keeping each jet on its hole.
    shader.uniforms.jetClock = clock;
    shader.vertexShader =
      'uniform float jetClock;\n' +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>
       #ifdef USE_INSTANCING
         vec3 source=instanceMatrix[3].xyz;
         float seed=source.x*372.+source.z*937.;
         float u=.5-position.y;
         float vy=.39+.021*cos(seed);
         float vz=vy*.572;
         float terminal=sqrt(vy*vy+19.62*(source.y-.735));
         float flight=u*(terminal-vy)/9.81;
         float speed=vy+9.81*flight;
         float wave=(flight-jetClock)*85.+seed;
         float radius=.00054*(1.-.31*u+.06*sin(wave)+.08*sin(2.3*wave));
         objectNormal.y+=objectNormal.z*vz/speed;
       #endif`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
       #ifdef USE_INSTANCING
         transformed.xz=position.xz*radius+u*u*.00056*vec2(sin(wave),cos(wave*.71));
         transformed.y=-flight*(vy+4.905*flight);
         transformed.z+=vz*flight;
       #endif`,
        );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
     float f=1.-abs(dot(normalize(vViewPosition),normal));
     float glancing=pow(saturate(f),2.);
     vec3 ray=reflect(-normalize(vViewPosition),normal);
     float shine=pow(saturate(1.-abs(ray.x+.72)),13.)+pow(saturate(1.-abs(ray.x-.43)),22.);
     outgoingLight=outgoingLight*.41 + vec3(.84,.94,1.)*(.066+.47*glancing+.69*shine);
     diffuseColor.a=clamp(.31+glancing*.47+shine*.47,0.,.96);
     #include <opaque_fragment>
   `,
    );
  };
  water.customProgramCacheKey = () => 'water';
  return water;
}
// The glass lid covers a circular liner. Dimensions here are in metres,
// relative to the centre of the liner in the original island.
function compactRack(island, actuators, actions) {
  const basket = group(island, 'Single-place dishwasher', 0.165, 0.788, 0.1545);
  const wires = [], up = V(0, 1, 0);
  function wire(a, b, radius = 0.0011) {
    const delta = b.clone().sub(a);
    const tube = new T.CylinderGeometry(radius, radius, delta.length(), 9, 1, true);
    tube.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, delta.normalize()));
    const centre = a.lerp(b, 0.5);
    wires.push(tube.translate(centre.x, centre.y, centre.z));
  }
  function hoop(radius, y, thickness) {
    wires.push(new T.TorusGeometry(radius, thickness, 10, 80).rotateX(Math.PI / 2).translate(0, y, 0));
  }
  // A pitched wire grid, rounded retaining rim and a low central divider.
  const slope = 0.105;
  const grid = (x, z, lift = 0) => V(x, lift + slope * z, z);
  for (let i = -9; i <= 9; i++) {
    const d = i * 0.0135, end = Math.sqrt(0.13 ** 2 - d ** 2);
    wire(grid(d, -end), grid(d, end));
    wire(grid(-end, d, 0.002), grid(end, d, 0.002));
  }
  wires.push(new T.TorusGeometry(0.13, 0.002, 10, 80)
    .rotateX(Math.PI / 2 - Math.atan(slope)));
  hoop(0.135, 0.027, 0.00135);
  hoop(0.137, 0.059, 0.00215);
  for (let i = 0; i < 24; i++) {
    const a = Math.PI * i / 12, x = Math.cos(a), z = Math.sin(a);
    wire(grid(0.13 * x, 0.13 * z), V(0.137 * x, 0.059, 0.137 * z), 0.00125);
  }
  for (const z of [-0.08, 0.08]) wire(grid(0, z), grid(0, z, 0.028), 0.0016);
  wire(grid(0, -0.08, 0.028), grid(0, 0.08, 0.028), 0.0016);
  const steel = material(0xc2cbd1, 0.26, 0.82, { envMapIntensity: 1.3 });
  // All stationary metalwork is a single draw call.
  mesh(basket, mergeGeometries(wires), steel);
  for (const geometry of wires) geometry.dispose();

  // Glazed bowls with a rolled rim, a hollow centre and a raised foot.
  const profile = [
    [0, 3], [19, 3], [20, 2.5], [20.5, 0.6], [21, 0], [24, 0], [24.7, 0.8],
    [25, 4], [26, 5], [31, 7], [37, 11], [42, 16], [47, 23], [51, 31], [54, 40],
    [56, 50], [56.5, 54], [56, 55], [55, 55.5], [54, 55], [53.5, 54], [53, 50],
    [51, 40], [48, 32], [44, 24], [39, 18], [34, 13.5], [28, 10.5], [20, 8.5], [0, 8],
  ];
  const shape = new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r / 1000, y / 1000)), 64);
  const glaze = material(0xfaf6ef, 0.19, 0.02);
  const bowls = [-1, 1].map((side) => {
    const bowl = mesh(basket, shape, glaze);
    const motion = { value: 0, goal: 0 };
    actuators.push(motion);
    const place = () => {
      const u = T.MathUtils.smoothstep(motion.value, 0, 1);
      // Turn the bowl mouth down above the counter, then lower it vertically.
      const slide = T.MathUtils.smoothstep(u, 0.09, 0.74);
      bowl.position.set(
        T.MathUtils.lerp(0.337, 0.063 * side, slide),
        T.MathUtils.lerp(0.127, 0.0585, u) + 0.225 * Math.sin(Math.PI * u),
        T.MathUtils.lerp(-0.073 * side, 0, slide) - 0.0058 * u,
      );
      bowl.rotation.x = (Math.PI - Math.atan(slope)) * slide;
    };
    place();
    actions.push((dt) => {
      if (motion.value === motion.goal) return;
      motion.value = T.MathUtils.clamp(motion.value + Math.sign(motion.goal - motion.value) * dt / 0.75, 0, 1);
      place();
    });
    return motion;
  });
  return {
    get count() { return bowls[0].goal + bowls[1].goal; },
    get moving() { return bowls.some((b) => b.goal !== b.value); },
    change(delta) {
      const next = T.MathUtils.clamp(this.count + delta, 0, bowls.length);
      bowls.forEach((b, i) => { b.goal = Number(i < next); });
    },
  };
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
  const [{ scene: cad }, stone, walnut, garden] = await Promise.all([
    loader.loadAsync('./island.glb?v=6'),
    surfaces('calacatta'),
    loadMap('./walnut.webp'),
    loadMap('./garden.webp'),
  ]);
  walnut.colorSpace = garden.colorSpace = T.SRGBColorSpace;
  walnut.wrapS = walnut.wrapT = T.RepeatWrapping;
  walnut.anisotropy = 8;
  const marble = material(0xfffeff, 0.415, 0.02, { ...stone, normalScale: new T.Vector2(0.27, 0.27) });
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
    steel: material(0xc0c4c8, 0.315, 0.83),
    porcelain: material(0xfafaf9, 0.19, 0.09),
    glass: material(0x14212a, 0.083, 0.05, {
      transparent: true,
      opacity: 0.76,
      envMapIntensity: 1.6,
      depthWrite: false,
    }),
    lining: material(0xeae7df, 0.34, 0.13),
  };
  const parts = {},
    flowTime = { value: -1 },
    flowAmount = { value: 0 },
    finishMesh = islandFinishes(flowTime, flowAmount);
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
      finishMesh(m, section, finish, m.material);
    });
    slot.add(part);
  }
  faucetTrim(parts.Tap, trim);
  function pivot(part, x, y, z) {
    const hinge = group(island, part + ' hinge', x, y, z);
    hinge.add(parts[part]);
    parts[part].position.set(-x, -y, -z);
    return hinge;
  }
  const actions = [];
  function drive(node, axis, value, rate = 5, hold = null) {
    const [property, component] = axis.split('.'),
      start = node[property][component];
    const action = { value: 0, goal: 0 };
    actions.push((dt) => {
      if (hold?.()) return;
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
    // A tray or an item on it can also close the upper fridge.
    rack.traverse((m) => {
      if (m.isMesh) m.userData.smallBay = i;
    });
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
  // The original Rhino outlet is an 8 x 5 grid. Pitch is measured
  // along the sloping plate, so both height and depth vary by row.
  const water = flowingWater(flowTime);
  const stream = new T.InstancedMesh(new T.CylinderGeometry(1, 1, 1, 7, 40, 1, true), water, 40);
  const outlet = new T.Matrix4();
  for (let row = 0; row < 5; row++)
    for (let col = 0; col < 8; col++) {
      outlet.makeTranslation(
        -0.477939 + col * 0.005887,
        1.22441 + row * 0.002934,
        -0.01806 + row * 0.005132,
      );
      stream.setMatrixAt(row * 8 + col, outlet);
    }
  // The GPU bends each stream. Keep the undeformed template out of picking.
  stream.raycast = () => {};
  island.add(stream);
  stream.visible = false;
  const spray = group(island, 'Splash', -0.4573, 0.738, 0.055);
  for (let i = 0; i < 28; i++) ball(spray, water, 0, 0, 0, 0.00078 + (i % 4) * 0.00054);
  let openedAt = null,
    closedAt = null;
  function runTap(time) {
    if (stream.visible) {
      openedAt ??= time;
      closedAt = null;
      flowAmount.value = 1;
    } else if (openedAt !== null) {
      closedAt ??= time;
      flowAmount.value = 1 - T.MathUtils.smoothstep(time - closedAt, 0, 1.25);
      if (!flowAmount.value) openedAt = null;
    }
    flowTime.value = openedAt === null ? -1 : time - openedAt;
    spray.visible = stream.visible;
    if (!spray.visible) return;
    for (let i = 0; i < 28; i++) {
      const a = (time * (3.5 + (i % 3)) + i * 0.237) % 1,
        range = 0.037 + 0.009 * (i % 6);
      spray.children[i].position.set(
        Math.cos(i * 2.4) * a * range,
        4 * a * (1 - a) * (0.014 + 0.005 * (i % 4)),
        Math.sin(i * 2.4) * a * range,
      );
    }
  }
  target(
    parts.Tap,
    'tap',
    'Faucet',
    'Rinse ingredients over the recessed sink.',
    () => (stream.visible = !stream.visible),
    () => stream.visible,
  );
  const rack = compactRack(island, actuators, actions);
  const lid = pivot('Washer', 0.165, 0.915, -0.034);
  const hinge = drive(lid, 'rotation.x', -1.83, 5, () => rack.moving);
  target(
    lid,
    'washer',
    'Compact dishwasher',
    'Lift the glass lid beside the sink to load dishes for one.',
    () => (hinge.goal = 1 - hinge.goal),
    () => hinge.goal === 1,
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
  // Plumbing and storage remain behind the original pair of hinged sink doors.
  const supplies = group(island, 'Sink storage');
  const soap = material(0x987354, 0.36),
    cloth = material(0xbac4c2, 0.89);
  box(supplies, palette.lining, 0.695, 0.018, 0.505, -0.456, 0.107, 0.051);
  box(supplies, palette.lining, 0.672, 0.082, 0.012, -0.456, 0.154, 0.277);
  rod(supplies, trim, [-0.457, 0.625, 0.001], [-0.457, 0.428, 0.001], 0.031);
  rod(supplies, trim, [-0.457, 0.428, 0.001], [-0.457, 0.428, -0.204], 0.031);
  for (let j = 0; j < 3; j++) {
    const x = -0.721 + j * 0.126,
      h = [0.224, 0.17, 0.211][j];
    mesh(supplies, new T.CylinderGeometry(0.046, 0.049, h, 24), j ? soap : palette.porcelain, [
      x,
      0.118 + h * 0.5,
      0.169,
    ]);
    mesh(supplies, new T.CylinderGeometry(0.021, 0.046, 0.038, 24), j ? soap : palette.porcelain, [
      x,
      0.134 + h,
      0.169,
    ]);
    mesh(supplies, new T.CylinderGeometry(0.018, 0.018, 0.047, 24), dark, [x, 0.17 + h, 0.169]);
    box(supplies, dark, 0.055, 0.013, 0.016, x + 0.012, 0.193 + h, 0.17);
    box(supplies, palette.lining, 0.043, 0.057, 0.004, x, 0.13 + h * 0.52, 0.217);
  }
  for (let i = 0; i < 4; i++)
    box(
      supplies,
      i % 2 ? cloth : palette.lining,
      0.23,
      0.037,
      0.227,
      -0.266,
      0.135 + i * 0.037,
      0.136,
      0.012,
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
    for (const z of [0.035, 0.205]) {
      const x = -1.194 + (i - 3) * 0.076 - 0.024;
      rod(dish, palette.steel, [x, 0.269, z], [x - 0.025, 0.429, z], 0.004);
    }
  }
  for (const z of [0.035, 0.205]) rod(dish, trim, [-1.469, 0.323, z], [-0.919, 0.323, z], 0.004);
  toggle(
    dish,
    'dishwasher',
    'Dishwasher',
    'Slide out the rack to load dishes beside the dining counter.',
    'position.z',
    0.51,
  );
  const wood = walnut.clone();
  wood.repeat.set(0.37, 0.49);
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
    mesh(chair, new T.CylinderGeometry(0.192, 0.161, 0.052, 48), oak, [0, 0.64, 0]);
    box(chair, oak, 0.324, 0.094, 0.031, 0, 0.79, -0.156, 0.026).rotation.x = -0.085;
    for (const s of [-1, 1]) rod(chair, oak, [s * 0.127, 0.62, -0.127], [s * 0.127, 0.81, -0.152], 0.015);
    for (const s of [-1, 1])
      for (const t of [-1, 1])
        rod(chair, chairMetal, [s * 0.088, 0.63, t * 0.088], [s * 0.15, 0, t * 0.15], 0.016);
    for (const s of [-1, 1])
      rod(chair, chairMetal, [s * 0.13, 0.222, -0.13], [s * 0.13, 0.222, 0.13], 0.008);
    rod(chair, chairMetal, [-0.13, 0.222, -0.13], [0.13, 0.222, -0.13], 0.008);
    volumes.push({ minX: x - 0.2, maxX: x + 0.2, minZ: -1.28, maxZ: -0.85 });
  }

  const floorMaterial = material(0xeef6ff, 0.3, 0.015, porcelainMaps());
  const floor = mesh(room, new T.PlaneGeometry(15.6, 13.5), floorMaterial, [-2.05, -0.002, -1.85]);
  floor.rotation.x = -Math.PI / 2;
  floor.castShadow = false;
  const floorUV = floor.geometry.attributes.uv;
  for (let i = 0; i < floorUV.count; i++)
    floorUV.setXY(i, (floorUV.getX(i) * 15.6 - 0.48) / 0.9, floorUV.getY(i) * 15);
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

  const stove = furnish({
    target,
    room,
    toggle,
    box,
    material,
    mesh,
    rod,
    ball,
    group,
    V,
    contact,
    cream,
    ceiling,
    oak,
    trim,
    volumes,
    walnut,
    garden,
    stone,
  });
  let seed = 27;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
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
  for (const x of [-3.17, 4.795]) {
    const z = x < 0 ? -4.84 : 2.24;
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
  roomFinishes(world, walnut, stone);
  const ambient = new T.HemisphereLight(0xf8f8ff, 0xc9bfb6, 0.81);
  world.add(ambient);
  const sun = new T.DirectionalLight(0xfff4e5, 3.45);
  sun.position.set(11.5, 4.48, -4.88);
  sun.target.position.set(0.55, 0, 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -7.5, right: 7.5, top: 5, bottom: -5, near: 0.5, far: 23 });
  sun.shadow.bias = -0.00009;
  sun.shadow.normalBias = 0.0045;
  sun.shadow.radius = 2.2;
  world.add(sun, sun.target);
  const fill = new T.DirectionalLight(0xfff6ee, 0.39);
  fill.position.set(-4, 5.2, -2);
  for (const x of [-1.265, 0, 1.265]) {
    const down = new T.PointLight(0xffd8a1, 0.44, 2.58, 2);
    down.position.set(x, 1.95, 0);
    world.add(down);
  }
  const cookLight = new T.PointLight(0xffdbaf, 1.01, 3.0, 2);
  cookLight.position.set(-0.44, 1.64, 3.68);
  world.add(cookLight);
  world.add(fill);
  volumes.push(
    { minX: -1.99, maxX: 1.99, minZ: -0.54, maxZ: 0.469 },
    { minX: -1.99, maxX: 0.405, minZ: -0.75, maxZ: -0.48 },
  );
  return {
    world,
    rack,
    get lidLift() { return -lid.rotation.x / 1.83; },
    get rackReady() { return hinge.goal === 1 && hinge.value > 0.84 && !rack.moving; },
    volumes,
    targets,
    pickables: [
      island,
      ...targets.filter((t) => t.id === 'pantry' || t.id === 'burner').map((t) => t.node),
    ],
    island,
    shadows,
    floor,
    update(dt, time) {
      for (const update of actions) update(dt);
      portion.visible = prepared;
      produce[1].visible = stocked && !prepared;
      runTap(time);
      stove.tick(time);
    },
    get movingParts() {
      return actuators.some((a) => a.goal !== a.value);
    },
    get animating() {
      return stove.lit || stream.visible || flowAmount.value > 0 || this.movingParts;
    },
    get stocked() {
      return stocked;
    },
    get prepared() {
      return prepared;
    },
    transfer,
    reset() {
      stove.reset();
      actuators.forEach((a) => (a.goal = 0));
      stream.visible = false;
      openedAt = closedAt = null;
      flowAmount.value = 0;
      prepared = false;
      stocked = false;
    },
  };
}
