import * as THREE from 'three';

export const WAYDOO_TRAFFIC_ROUTES = Object.freeze([
  {kind: 'boat', lateral: -28, ahead: 63, bearing: 1.42, speed: 5.8, curve: .24},
  {kind: 'ski', lateral: 23, ahead: 39, bearing: -.9, speed: 8.7, curve: -.36},
  {kind: 'ski', lateral: 45, ahead: 97, bearing: 2.48, speed: 9.3, curve: .27},
  {kind: 'foil', lateral: -57, ahead: 93, bearing: 2.82, speed: 7.2, curve: -.3},
]);

const visibleRange = 155;
const routeHorizon = 24;
const waves = {height: 0, slopeX: 0, slopeZ: 0};
const wakeWave = {height: 0, slopeX: 0, slopeZ: 0};
const swimAxis = new THREE.Vector3(0, 1, 0);
const visitorIds = new Set([
  8893, 8949, 8951, 9004, 9065, 9077, 9101, 9112, 9119, 9126,
  9133, 9150, 9167, 9180, 9537, 9747, 9759, 9776,
]);

function standard(color, roughness = .63, metalness = 0) {
  return new THREE.MeshStandardMaterial({color, roughness, metalness});
}

function hullGeometry(stations) {
  const vertices = [];
  const indices = [];
  const sections = 12;
  const stride = sections + 1;
  // Round the chines across each station. The two outer edge vertices
  // become gunwales, and the curved lower middle becomes the keel.
  for (const [z, beam, gunwale, keel] of stations) {
    for (let cross = 0; cross <= sections; cross += 1) {
      const angle = cross * Math.PI / sections;
      vertices.push(-Math.cos(angle) * beam, gunwale - Math.sin(angle) * (gunwale - keel), z);
    }
  }
  for (let row = 0; row < stations.length - 1; row += 1) {
    const start = row * stride;
    for (let cross = 0; cross < sections; cross += 1) {
      const a = start + cross;
      const b = a + stride;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
    indices.push(start, start + stride, start + sections,
      start + sections, start + stride, start + stride + sections);
  }
  const bow = (stations.length - 1) * stride;
  for (let cross = 1; cross < sections; cross += 1) {
    indices.push(0, cross + 1, cross, bow, bow + cross, bow + cross + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function mesh(parent, geometry, material, position, scale = [1, 1, 1]) {
  const object = new THREE.Mesh(geometry, material);
  object.position.fromArray(position);
  object.scale.fromArray(scale);
  parent.add(object);
  return object;
}

function limb(parent, geometry, material, start, end, radius) {
  const point = new THREE.Vector3().fromArray(start);
  const target = new THREE.Vector3().fromArray(end);
  const direction = target.clone().sub(point);
  const object = mesh(parent, geometry, material, point.lerp(target, .5).toArray(),
    [radius, Math.max(radius, direction.length() * .5 + radius * .35), radius]);
  object.quaternion.setFromUnitVectors(swimAxis, direction.normalize());
}

function driver(parent, assets, {seated, vest, hip, grips, floor}) {
  const {ball, jacket, clothing, helmet, visor, skin} = assets;
  const [x, y, z] = hip;
  const body = [x, y + .29, z + (seated ? .07 : .02)];
  const shoulders = [x, y + .47, z + (seated ? .11 : .03)];
  const neck = [x, y + .54, shoulders[2] + .01];
  const chest = mesh(parent, ball, vest, body, [.20, .29, .132]);
  chest.rotation.x = seated ? .22 : .06;
  mesh(parent, ball, clothing, hip, [.169, .126, .123]);
  mesh(parent, ball, jacket, neck, [.076, .083, .074]);
  const head = [x, neck[1] + .13, neck[2] + .014];
  mesh(parent, ball, seated ? helmet : skin, head, [.103, .133, .108]);
  mesh(parent, ball, visor, [head[0], head[1] + .018, head[2] + .084], [.093, .05, .037]);

  for (const [index, side] of [-1, 1].entries()) {
    const shoulder = [x + .168 * side, shoulders[1], shoulders[2]];
    const grip = grips[index];
    const elbow = [x + .239 * side, shoulder[1] - .18, (shoulder[2] + grip[2]) * .5 - .055];
    limb(parent, ball, jacket, shoulder, elbow, .061);
    limb(parent, ball, jacket, elbow, grip, .048);
    mesh(parent, ball, seated ? clothing : skin, grip, [.047, .041, .056]);

    const thigh = [x + .113 * side, y - .035, z];
    const knee = [x + .23 * side, y - (seated ? .11 : .38), z + (seated ? .28 : .065)];
    const ankle = [x + .24 * side, floor + .072, z + (seated ? .39 : .095)];
    limb(parent, ball, clothing, thigh, knee, .083);
    limb(parent, ball, clothing, knee, ankle, .057);
    mesh(parent, ball, helmet, [ankle[0], ankle[1] - .025, ankle[2] + .058], [.062, .048, .116]);
  }
}

function batchRepeats(root) {
  const byGeometry = new Map();
  for (const part of root.children) {
    if (!part.isMesh || Array.isArray(part.material)) continue;
    if (!byGeometry.has(part.geometry)) byGeometry.set(part.geometry, new Map());
    const byMaterial = byGeometry.get(part.geometry);
    if (!byMaterial.has(part.material)) byMaterial.set(part.material, []);
    byMaterial.get(part.material).push(part);
  }
  for (const [geometry, byMaterial] of byGeometry) {
    for (const [material, pieces] of byMaterial) {
      if (pieces.length === 1) continue;
      const batch = new THREE.InstancedMesh(geometry, material, pieces.length);
      for (const [index, piece] of pieces.entries()) {
        piece.updateMatrix();
        batch.setMatrixAt(index, piece.matrix);
      }
      root.remove(...pieces);
      root.add(batch);
    }
  }
}

function createBoats() {
  const boatHull = hullGeometry([
    [-2.74, .77, .48, -.22], [-2.20, 1.02, .48, -.34], [-.65, 1.11, .52, -.37],
    [.85, 1.06, .55, -.32], [1.93, .73, .69, -.14], [2.57, .34, .82, .04],
    [2.94, .018, .88, .33],
  ]);
  const skiHull = hullGeometry([
    [-1.58, .39, .22, -.10], [-1.19, .46, .27, -.20], [-.48, .52, .29, -.24],
    [.42, .47, .35, -.22], [1.00, .34, .44, -.11], [1.36, .18, .49, .02], [1.55, .015, .51, .19],
  ]);
  const ball = new THREE.SphereGeometry(1, 10, 7);
  const block = new THREE.BoxGeometry();
  const deck = standard(0x2e3a40);
  const offWhite = standard(0xcbd5d8, .32);
  const stainless = standard(0x9ea9ad, .29, .62);
  const glass = standard(0x263745, .19, .15);
  const neutral = standard(0x283438, .56);
  const driverAssets = {
    ball, jacket: neutral, clothing: standard(0x23303a), helmet: standard(0x222a32, .42),
    visor: standard(0x343d49, .25, .24), skin: standard(0x9f7c67, .66),
  };
  const jetColor = [standard(0x35646a, .32, .12), standard(0xd08f59, .32, .12)];
  const highVisibility = [standard(0xc8773c), standard(0x337279), standard(0x586f43)];

  return function createBoat(kind, model, index) {
    const root = new THREE.Group();
    root.name = `Waydoo passing ${kind}`;
    if (kind === 'boat') {
      mesh(root, boatHull, offWhite, [0, 0, 0]);
      mesh(root, ball, deck, [0, .49, -.36], [1.02, .055, 1.72]);
      mesh(root, block, offWhite, [0, .79, .08], [.65, .54, .55]);
      const windscreen = mesh(root, block, glass, [0, 1.19, .21], [.63, .32, .038]);
      windscreen.rotation.x = -.18;
      mesh(root, ball, neutral, [0, 1.02, -.24], [.16, .16, .035]);
      mesh(root, ball, neutral, [0, .19, -2.75], [.32, .49, .38]);
      for (const side of [-1, 1]) {
        limb(root, ball, stainless, [side * .79, .61, 1.22], [side * .37, .96, 2.56], .023);
        limb(root, ball, stainless, [side * .79, .61, 1.22], [side * .79, .49, 1.22], .024);
        limb(root, ball, stainless, [side * .37, .96, 2.56], [side * .37, .75, 2.56], .024);
      }
      driver(root, driverAssets, {
        seated: false, vest: highVisibility[0], hip: [0, 1.30, -.78], floor: .50,
        grips: [[-.12, 1.16, -.25], [.12, 1.16, -.25]],
      });
      return {root, draft: 0, length: 5.65};
    }

    let authored = false;
    if (kind === 'foil' && model) {
      const meshes = [];
      model.traverse(part => {
        if (part.isMesh && visitorIds.has(part.userData.sourceGeometryId)) meshes.push(part);
      });
      authored = meshes.length === visitorIds.size;
      for (const part of authored ? meshes : []) root.add(new THREE.Mesh(part.geometry, part.material));
    }
    if (!authored) {
      const paint = jetColor[index % jetColor.length];
      mesh(root, skiHull, paint, [0, 0, 0]);
      mesh(root, ball, deck, [0, .29, -.43], [.45, .042, .88]);
      mesh(root, ball, paint, [0, .48, .32], [.35, .25, .82]);
      mesh(root, ball, deck, [0, .54, -.53], [.213, .13, .66]);
      mesh(root, ball, glass, [0, .71, .55], [.23, .063, .18]);
      limb(root, ball, stainless, [-.28, .71, .40], [.28, .71, .40], .023);
      for (const side of [-1, 1]) {
        limb(root, ball, neutral, [.17 * side, .71, .40], [.31 * side, .71, .40], .036);
      }
    }
    driver(root, driverAssets, {
      seated: true, vest: highVisibility[index % highVisibility.length],
      hip: authored ? [0, .72, -.37] : [0, .71, -.47],
      floor: authored ? .27159 : .30,
      grips: authored ? [[-.2969, .87, .2927], [.2862, .87, .2927]] : [[-.235, .734, .40], [.235, .734, .40]],
    });
    return {root, draft: authored ? .167052 : 0, length: authored ? 2.44 : 3.1};
  };
}

function wakeMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {time: {value: 0}},
    vertexShader: `
      varying vec2 breakupUV;
      void main() {
        breakupUV = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float time;
      varying vec2 breakupUV;
      void main() {
        float edge = max(0.0, 1.0 - abs(breakupUV.x * 2.0 - 1.0));
        float distance = breakupUV.y;
        float fade = smoothstep(0.0, 0.07, distance) * (1.0 - distance);
        float streak = 0.62 + 0.38 * sin(83.0 * distance - time * 5.2 + breakupUV.x * 1.7);
        gl_FragColor = vec4(0.67, 0.82, 0.87, edge * edge * fade * streak * 0.48);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

const wakeSegments = 8;

function wakeGeometry(material) {
  const vertices = new Float32Array(2 * (wakeSegments + 1) * 2 * 3);
  const uv = [];
  const indices = [];
  for (const lane of [0, 1]) {
    for (let row = 0; row <= wakeSegments; row += 1) {
      uv.push(0, row / wakeSegments, 1, row / wakeSegments);
      if (row === wakeSegments) continue;
      const start = 2 * ((wakeSegments + 1) * lane + row);
      indices.push(start, start + 1, start + 2, start + 1, start + 3, start + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  const result = new THREE.Mesh(geometry, material);
  result.frustumCulled = false;
  return result;
}

function updateWake(wake, vessel, x, z, heading, time, waveSample) {
  const position = wake.geometry.getAttribute('position');
  const cx = Math.cos(heading);
  const sz = Math.sin(heading);
  const length = vessel.length * 2.0 + 4.1;
  let vertex = 0;
  for (const side of [-1, 1]) {
    for (let row = 0; row <= wakeSegments; row += 1) {
      const distance = length * row / wakeSegments;
      const aft = -.48 * vessel.length - distance;
      const width = .13 + .044 * distance;
      const separation = (.12 + .16 * distance) * side;
      for (const offset of [-width, width]) {
        const lateral = separation + offset;
        const wx = x + cx * lateral + sz * aft;
        const wz = z - sz * lateral + cx * aft;
        waveSample(wx, wz, time, wakeWave);
        position.setXYZ(vertex, wx, wakeWave.height + .024, wz);
        vertex += 1;
      }
    }
  }
  position.needsUpdate = true;
}

function routePoint(out, path, time) {
  const drift = path.curve * Math.sin(time * .15) * time;
  return out.set(
    path.x + path.dx * time + path.dz * drift / path.speed,
    0,
    path.z + path.dz * time - path.dx * drift / path.speed,
  );
}

function rng(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

export function createWaydooTraffic({
  model, sampleWater, isNavigable = () => true, routes = WAYDOO_TRAFFIC_ROUTES, seed = 8701,
} = {}) {
  if (typeof sampleWater !== 'function') throw new TypeError('Waydoo traffic requires the water sampler.');

  const group = new THREE.Group();
  const wakes = new THREE.Group();
  group.name = 'Passing boats and watercraft';
  wakes.name = 'Passing watercraft wakes';
  group.visible = wakes.visible = false;
  const foam = wakeMaterial();
  const createBoat = createBoats();
  const vessels = routes.map((route, index) => {
    const vessel = {...createBoat(route.kind, model, index), wake: wakeGeometry(foam), route, path: null, retryAt: 0};
    batchRepeats(vessel.root);
    group.add(vessel.root);
    wakes.add(vessel.wake);
    return vessel;
  });
  const pathSample = new THREE.Vector3();
  const point = new THREE.Vector3();
  const next = new THREE.Vector3();
  let random = rng(seed);

  function choosePath(route, position, heading, time) {
    const side = Math.sign(route.lateral) || 1;
    for (let attempt = 0; attempt < 16; attempt += 1) {
      const angle = heading + route.bearing + (attempt ? (random() - .5) * 1.8 : 0);
      const lateral = route.lateral + side * attempt * 5.5;
      const ahead = route.ahead + (attempt ? (random() - .5) * 32 : 0);
      const path = {
        x: position.x + Math.cos(heading) * lateral + Math.sin(heading) * ahead,
        z: position.z - Math.sin(heading) * lateral + Math.cos(heading) * ahead,
        dx: Math.sin(angle) * route.speed,
        dz: Math.cos(angle) * route.speed,
        speed: route.speed,
        curve: route.curve,
        time,
      };
      const safe = [0, 2.8, 5.6, 8.4, 11.2, 14].every(seconds => {
        routePoint(pathSample, path, seconds);
        return Math.hypot(pathSample.x - position.x, pathSample.z - position.z) > 17
          && isNavigable(pathSample.x, pathSample.z);
      });
      if (safe) return path;
    }
    return null;
  }

  function reset() {
    random = rng(seed);
    for (const vessel of vessels) {
      vessel.path = null;
      vessel.retryAt = 0;
      vessel.root.visible = vessel.wake.visible = false;
    }
  }

  return {
    group,
    wakes,
    reset,
    update({enabled, time, position, heading}) {
      group.visible = wakes.visible = Boolean(enabled);
      if (!enabled) return;
      foam.uniforms.time.value = time;
      for (const vessel of vessels) {
        const {root, wake, route} = vessel;
        if (!vessel.path && time >= vessel.retryAt) {
          vessel.path = choosePath(route, position, heading, time);
          vessel.retryAt = time + 1.5;
        }
        const path = vessel.path;
        if (!path) {
          root.visible = wake.visible = false;
          continue;
        }
        const age = Math.max(0, time - path.time);
        routePoint(point, path, age);
        const distance = Math.hypot(point.x - position.x, point.z - position.z);
        const navigable = isNavigable(point.x, point.z);
        if (!navigable || age > routeHorizon && distance > visibleRange) vessel.path = null;

        root.visible = navigable && distance > 7.5 && distance < visibleRange;
        wake.visible = root.visible && distance < 107;
        if (!root.visible) continue;
        routePoint(next, path, age + .08);
        const bearing = Math.atan2(next.x - point.x, next.z - point.z);
        sampleWater(point.x, point.z, time, waves);
        const forwardWave = waves.slopeX * Math.sin(bearing) + waves.slopeZ * Math.cos(bearing);
        const lateralWave = waves.slopeX * Math.cos(bearing) - waves.slopeZ * Math.sin(bearing);
        root.position.set(point.x, waves.height - vessel.draft, point.z);
        root.rotation.set(-forwardWave * .49, bearing, lateralWave * .34, 'YXZ');
        if (wake.visible) updateWake(wake, vessel, point.x, point.z, bearing, time, sampleWater);
      }
    },
  };
}
