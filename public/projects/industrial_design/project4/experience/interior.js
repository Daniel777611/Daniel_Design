import * as T from 'three';
import { mergeGeometries } from '/projects/ux_design/xplow/demo/fieldwork/vendor/three/BufferGeometryUtils.js';

// Static joinery is batched by finish. The Rhino assembly, doors and shelves
// are never batched so their individual hit areas and pivots stay intact.
function batch(parent) {
  const batches = new Map();
  parent.updateMatrixWorld(true);
  parent.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.material.transparent) return;
    const key = o.material.uuid + o.castShadow + o.receiveShadow;
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push(o);
  });
  for (const objects of batches.values()) {
    if (objects.length < 3) continue;
    const geos = objects.map((o) => {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      return g.applyMatrix4(o.matrixWorld);
    });
    const first = objects[0],
      combined = new T.Mesh(mergeGeometries(geos), first.material);
    combined.castShadow = first.castShadow;
    combined.receiveShadow = first.receiveShadow;
    parent.add(combined);
    objects.forEach((o) => o.removeFromParent());
    geos.forEach((g) => g.dispose());
  }
}

// 900 mm porcelain slabs. The bevel and grout maps share a texel grid.
export function porcelainMaps() {
  const make = () => {
    const c = document.createElement('canvas');
    c.width = c.height = 1024;
    return c.getContext('2d');
  };
  const color = make(),
    height = make();
  color.fillStyle = '#f5f4f1';
  color.fillRect(0, 0, 1024, 1024);
  height.fillStyle = '#eeeeee';
  height.fillRect(0, 0, 1024, 1024);
  // A restrained tooth to the glaze, independent of the grout relief.
  const glaze = color.getImageData(0, 0, 1024, 1024),
    relief = height.getImageData(0, 0, 1024, 1024);
  let seed = 902;
  for (let i = 0; i < glaze.data.length; i += 4) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const grit = (seed >>> 24) / 255 - 0.5;
    for (let channel = 0; channel < 3; channel++) glaze.data[i + channel] += grit * 6;
    relief.data[i] += grit * 14;
  }
  color.putImageData(glaze, 0, 0);
  height.putImageData(relief, 0, 0);
  for (const [c, col] of [
    [color, '#bdb9b1'],
    [height, '#484848'],
  ]) {
    c.lineWidth = 4;
    c.strokeStyle = col;
    c.strokeRect(0, 0, 1024, 1024);
    c.lineWidth = 1;
    c.strokeStyle = '#fafafa';
    c.strokeRect(3, 3, 1018, 1018);
  }
  const map = new T.CanvasTexture(color.canvas),
    bumpMap = new T.CanvasTexture(height.canvas);
  map.colorSpace = T.SRGBColorSpace;
  for (const t of [map, bumpMap]) {
    t.wrapT = t.wrapS = T.RepeatWrapping;
    t.anisotropy = 8;
  }
  return { map, bumpMap, bumpScale: 0.0012 };
}

// Keep the pot, grate controls and burners in a separate group for picking.
function hob(room, material, mesh, box, trim, target) {
  const hob = new T.Group();
  hob.name = 'Cooktop';
  room.add(hob);
  const grate = material(0x282625, 0.34, 0.5),
    iron = material(0x171717, 0.48, 0.25);
  box(hob, grate, 1.125, 0.028, 0.57, -0.44, 0.952, 3.863, 0.015);
  box(hob, material(0x111112, 0.12, 0.35), 1.1, 0.013, 0.554, -0.44, 0.973, 3.863, 0.004);
  const cyl = (m, x, y, z, r, h, b = r) => mesh(hob, new T.CylinderGeometry(r, b, h, 40), m, [x, y, z]);
  for (const x of [-0.753, -0.148])
    for (const z of [3.755, 4.006]) {
      const radius = z < 3.8 ? 0.104 : 0.086;
      cyl(iron, x, 0.989, z, radius, 0.022);
      cyl(trim, x, 1.003, z, 0.062, 0.015);
      cyl(iron, x, 1.016, z, 0.066, 0.014);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        box(
          hob,
          grate,
          0.014,
          0.035,
          0.063,
          x + radius * Math.sin(a),
          1.025,
          z + radius * Math.cos(a),
          0.003,
        ).rotation.y = a;
      }
    }
  const trimDial = new T.Group();
  hob.add(trimDial);
  for (let i = 0; i < 4; i++) {
    const x = -0.585 + i * 0.1;
    cyl(trim, x, 0.994, 3.633, 0.031, 0.025);
    cyl(grate, x, 1.012, 3.633, 0.028, 0.028);
    const line = box(hob, trim, 0.004, 0.002, 0.018, x, 1.026, 3.65, 0.001);
    if (i === 0) {
      trimDial.position.set(x, 1.026, 3.633);
      trimDial.attach(line);
    }
  }
  const x = -0.753,
    z = 3.755;
  const shape = [
    [0, 0],
    [0.103, 0],
    [0.135, 0.016],
    [0.141, 0.148],
    [0.137, 0.156],
    [0.128, 0.147],
    [0.127, 0.005],
    [0, 0.004],
  ];
  mesh(
    hob,
    new T.LatheGeometry(
      shape.map(([r, y]) => new T.Vector2(r, y)),
      64,
    ),
    material(0x343336, 0.26, 0.44),
    [x, 1.043, z],
  );
  cyl(trim, x, 1.202, z, 0.138, 0.01, 0.142);
  cyl(iron, x, 1.224, z, 0.022, 0.024, 0.028);
  for (const dx of [-1, 1]) box(hob, iron, 0.064, 0.018, 0.048, x + dx * 0.159, 1.164, z, 0.007);
  const ring = new T.Group();
  hob.add(ring);
  const flameMat = new T.MeshBasicMaterial({
    color: new T.Color(0.12, 1.7, 6),
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const flames = new T.InstancedMesh(new T.ConeGeometry(0.009, 0.049, 6), flameMat, 44);
  const flame = new T.Object3D();
  ring.add(flames);
  const pool = new T.PointLight(0x548bff, 0.12, 0.43, 2);
  pool.position.set(x, 1.04, z - 0.158);
  // Keep light count constant so toggling the burner never recompiles the kitchen.
  pool.intensity = 0;
  hob.add(pool);
  const steam = new T.Group();
  ring.add(steam);
  const mist = document.createElement('canvas');
  mist.width = mist.height = 64;
  const c = mist.getContext('2d'),
    g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, '#fffc');
  g.addColorStop(1, '#fff0');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  const tex = new T.CanvasTexture(mist);
  for (let i = 0; i < 14; i++) {
    const puff = new T.Sprite(
      new T.SpriteMaterial({ map: tex, depthWrite: false, transparent: true, opacity: 0 }),
    );
    puff.raycast = () => {};
    steam.add(puff);
  }
  ring.visible = false;
  target(
    hob,
    'burner',
    'Cooktop',
    'The cooking surface faces the island across the working aisle.',
    () => {
      ring.visible = !ring.visible;
      trimDial.rotation.y = ring.visible ? -1.65 : 0;
    },
    () => ring.visible,
  );
  return {
    get lit() {
      return ring.visible;
    },
    reset() {
      ring.visible = false;
      trimDial.rotation.y = 0;
    },
    tick(t) {
      if (!ring.visible) { pool.intensity = 0; return; }
      pool.intensity = 0.203 + 0.013 * Math.sin(t * 19);
      for (let i = 0; i < flames.count; i++) {
        const a = (i * Math.PI * 2) / flames.count;
        flame.position.set(x + 0.112 * Math.sin(a), 1.023, z + 0.112 * Math.cos(a));
        flame.rotation.set(0.945, a, 0, 'YXZ');
        flame.scale.y = 0.89 + Math.sin(a * 17 + t * 15) * 0.105;
        flame.updateMatrix();
        flames.setMatrixAt(i, flame.matrix);
      }
      flames.instanceMatrix.needsUpdate = true;
      steam.children.forEach((puff, i) => {
        const u = (t * 0.52 + i * 0.317) % 1;
        puff.position.set(
          x + 0.082 + 0.045 * Math.sin(8 * u + t) * u,
          1.201 + 0.378 * u,
          z - 0.109 + 0.018 * Math.sin(t + i),
        );
        puff.scale.set(0.047 + u * 0.16, 0.048 + u * 0.21, 1);
        puff.material.opacity = 0.201 * Math.sin(u * Math.PI);
      });
    },
  };
}
export function furnish({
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
}) {
  const shell = group(room, 'Architecture');
  const wall = (m, w, h, d, x, y, z, r = 0) => box(shell, m, w, h, d, x, y, z, r);
  const metal = material(0x252322, 0.34, 0.66),
    rubber = material(0x242222, 0.5),
    brass = material(0xb89970, 0.28, 0.78);
  const ceramic = material(0xe8d9be, 0.35),
    smoke = material(0x242122, 0.14, 0.37),
    linen = material(0xe6ded1, 0.89);
  const soft = material(0xcbb397, 0.81);
  const glow = new T.MeshBasicMaterial({ color: new T.Color(6, 3.75, 1.8) });
  const backdrop = material(0xe8dfd2, 0.66);
  const textured = (scaleX, scaleY, x, y) => {
    const t = walnut.clone();
    t.repeat.set(scaleX, scaleY);
    t.offset.set(x, y);
    return material(0xddcbb8, 0.46, 0.02, { map: t });
  };
  const boards = Array.from({ length: 6 }, (_, i) => textured(0.315, 0.98, i * 0.143, 0.01));
  const veneer = boards[3];
  const slab = material(0xeee1ce, 0.47, 0.01, { map: stone.map });
  const cyl = (mat, x, y, z, r, h, b = r) =>
    mesh(shell, new T.CylinderGeometry(r, b, h, 36), mat, [x, y, z]);
  function lathe(m, x, y, z, points) {
    return mesh(
      shell,
      new T.LatheGeometry(
        points.map(([r, h]) => new T.Vector2(r, h)),
        48,
      ),
      m,
      [x, y, z],
    );
  }
  function dish(x, y, z, r, m) {
    lathe(m, x, y, z, [
      [0, 0],
      [r * 0.47, 0],
      [r * 0.78, r * 0.13],
      [r, r * 0.45],
      [r * 0.94, r * 0.46],
      [r * 0.72, r * 0.21],
      [0, r * 0.11],
    ]);
  }
  // CC0 · https://polyhaven.com/a/studio_garden · https://polyhaven.com/a/walnut_veneer
  const dome = mesh(
    shell,
    new T.SphereGeometry(15, 64, 36),
    new T.MeshBasicMaterial({
      map: garden,
      side: T.BackSide,
      color: new T.Color(1.65, 1.61, 1.5),
    }),
    [0, 1.5, 0],
  );
  dome.rotation.y = 1.03;
  dome.castShadow = dome.receiveShadow = false;
  wall(ceiling, 15.15, 0.11, 11.35, -2.1, 3.475, 0).castShadow = false;
  wall(cream, 0.16, 3.45, 11.3, -9.65, 1.7, 0).castShadow = false;
  wall(cream, 15.15, 3.45, 0.16, -2.1, 1.7, 4.38);
  // Floor-to-ceiling corner windows with a recessed track and blackened metal frames.
  const glass = new T.MeshPhysicalMaterial({
    transparent: true,
    opacity: 0.055,
    color: 0xb9c4c3,
    depthWrite: false,
    roughness: 0.06,
    metalness: 0.6,
  });
  wall(cream, 0.16, 3.45, 1.68, 5.38, 1.7, 3.54);
  wall(cream, 0.16, 3.45, 1.18, 5.38, 1.7, -5.02);
  wall(cream, 0.16, 0.23, 7.22, 5.38, 3.315, -0.86);
  wall(glass, 0.01, 3.2, 7.19, 5.37, 1.61, -0.86).castShadow = false;
  for (let i = 0; i < 6; i++)
    wall(metal, 0.1, 3.22, i === 0 || i === 5 ? 0.089 : 0.044, 5.34, 1.61, -4.45 + 1.43 * i, 0.005);
  for (const y of [0.024, 3.177]) wall(metal, 0.14, 0.056, 7.24, 5.33, y, -0.86);
  wall(cream, 9.8, 3.42, 0.15, -4.81, 1.71, -5.58);
  wall(cream, 1.52, 3.42, 0.15, 4.6, 1.71, -5.58);
  wall(cream, 1.88, 0.74, 0.16, 1.01, 3.05, -5.58);
  wall(cream, 1.92, 3.42, 0.16, 2.91, 1.71, -5.58);
  // A real opening faces the grocery drawer. Recessed foyer beyond the opening.
  for (const x of [0.095, 1.946]) {
    wall(veneer, 0.09, 2.71, 0.36, x, 1.35, -5.6);
    wall(cream, 0.12, 3.42, 2.84, x, 1.71, -7.1);
  }
  wall(veneer, 1.92, 0.078, 0.37, 1.01, 2.67, -5.6);
  wall(cream, 1.88, 3.43, 0.14, 1.02, 1.71, -8.49);
  wall(ceiling, 1.9, 0.1, 2.96, 1.01, 3.05, -7.02);
  wall(veneer, 1.81, 0.08, 0.43, 1.03, 0.87, -8.2, 0.009);
  wall(metal, 0.81, 1.12, 0.03, 1.03, 1.74, -8.39);
  wall(soft, 0.78, 1.09, 0.032, 1.03, 1.74, -8.38);
  wall(cream, 0.62, 0.94, 0.034, 1.03, 1.74, -8.37);
  dish(1.43, 0.91, -8.17, 0.15, ceramic);
  for (let i = 0; i < 40; i++)
    wall(boards[i % 6], 0.044, 3.41, 0.062, 1.99 + i * 0.047, 1.705, -5.48, 0.003);
  wall(veneer, 1.75, 0.2, 0.41, 2.92, 0.89, -5.29, 0.013);
  dish(2.45, 0.99, -5.25, 0.21, smoke);
  volumes.push({ minX: 1.94, maxX: 3.92, minZ: -5.54, maxZ: -5.04 });
  // Soft light over a strip, retained as surface illumination even in VR.
  function washPanel(panel, top = true) {
    panel.material = panel.material.clone();
    panel.material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      float falloff=exp(-4.0*(${top ? '1.0 - vMapUv.y' : 'vMapUv.y'}));
      outgoingLight+=vec3(1.68,.95,.41)*falloff*diffuseColor.rgb;
      #include <opaque_fragment>`,
      );
    };
    panel.material.customProgramCacheKey = () => (top ? 'cove' : 'low');
  }
  // Full run perpendicular to the work aisle. The sink and cooktop face each other.
  wall(rubber, 8.25, 3.33, 0.072, -0.1, 1.68, 4.25);
  const pantry = (x, w, index) => {
    const board = boards[index % 6];
    wall(board, w - 0.005, 2.46, 0.67, x, 1.31, 3.955, 0.005);
    wall(board, w - 0.005, 0.818, 0.665, x, 2.955, 3.955, 0.005);
    if (index % 2) wall(metal, 0.016, 0.72, 0.024, x - w * 0.43, 1.25, 3.608, 0.005);
  };
  for (let i = 0; i < 3; i++) pantry(-3.864 + i * 0.71, 0.71, i);
  for (let i = 0; i < 3; i++) pantry(2.286 + i * 0.7, 0.7, i + 3);
  const ovenX = 2.285;
  for (const cy of [1.035, 1.68]) {
    wall(smoke, 0.682, 0.63, 0.035, ovenX, cy, 3.59, 0.012);
    wall(metal, 0.675, 0.12, 0.047, ovenX, cy + 0.25, 3.58, 0.008);
    wall(trim, 0.545, 0.024, 0.065, ovenX, cy + 0.146, 3.539, 0.009);
    wall(rubber, 0.575, 0.343, 0.005, ovenX, cy - 0.071, 3.568, 0.012);
    for (const dx of [-0.215, 0.215]) {
      cyl(trim, ovenX + dx, cy + 0.254, 3.546, 0.032, 0.039).rotation.x = Math.PI / 2;
    }
    wall(glow, 0.05, 0.007, 0.01, ovenX, cy + 0.254, 3.548);
    for (let j = 0; j < 4; j++) wall(metal, 0.58, 0.007, 0.01, ovenX, cy - 0.2 + j * 0.012, 3.563);
  }
  const runX = -0.077;
  wall(rubber, 4.05, 0.125, 0.58, runX, 0.062, 3.98);
  for (let i = 0; i < 6; i++) {
    const x = -1.76 + i * 0.672;
    const m = boards[i];
    for (let j = 0; j < 3; j++) {
      wall(m, 0.667, 0.255, 0.64, x, 0.247 + j * 0.261, 3.958, 0.004);
      wall(metal, 0.644, 0.013, 0.028, x, 0.37 + j * 0.261, 3.638, 0.002);
    }
    wall(linen, 0.668, 1.61, 0.47, x, 2.535, 4.025, 0.006);
  }
  wall(slab, 4.06, 0.044, 0.748, runX, 0.921, 3.915, 0.006);
  const stoneBack = wall(slab, 4.055, 0.808, 0.04, runX, 1.338, 4.19);
  washPanel(stoneBack);
  wall(glow, 4.04, 0.014, 0.055, runX, 1.724, 3.825);
  wall(brass, 4.04, 0.013, 0.018, runX, 1.727, 3.758);
  contact(runX, 0.003, 3.78, 6, 0.98, 0.48);
  // Glass cooktop, iron burner rings, knobs and an integrated extractor.
  wall(metal, 1.222, 0.068, 0.683, -0.44, 1.742, 3.92, 0.006);
  wall(trim, 1.23, 0.018, 0.69, -0.44, 1.732, 3.916, 0.004);
  for (let i = 0; i < 2; i++) {
    const x = -1.78 + 0.202 * i;
    wall(
      boards[2],
      0.268,
      0.314 + i * 0.056,
      0.029,
      x,
      1.102 + i * 0.028,
      3.848 - i * 0.047,
      0.013,
    ).rotation.x = 0.13;
    wall(boards[2], 0.076, 0.11, 0.026, x, 1.272 + i * 0.058, 3.866 - i * 0.047, 0.01).rotation.x = 0.13;
  }
  dish(-1.52, 0.943, 3.756, 0.155, ceramic);
  for (let i = 0; i < 3; i++) {
    const h = [0.214, 0.18, 0.143][i];
    cyl(ceramic, 0.94 + i * 0.182, 0.943 + h / 2, 3.843, 0.073, h);
    cyl(oak, 0.94 + i * 0.182, 0.955 + h, 3.843, 0.075, 0.024);
  }

  // Pendants use a turned bronze housing above an opal diffuser, with a fine brass edge.
  for (const x of [-1.265, 0, 1.265]) {
    const y = 2.055;
    cyl(metal, x, 3.401, 0, 0.067, 0.041);
    cyl(metal, x, 2.716, 0, 0.0044, 1.373);
    cyl(brass, x, y + 0.104, 0, 0.033, 0.191);
    cyl(metal, x, y + 0.16, 0, 0.036, 0.099);
    lathe(metal, x, y, 0, [
      [0.002, 0.121],
      [0.046, 0.104],
      [0.084, 0.062],
      [0.213, 0.038],
      [0.289, 0.017],
      [0.299, 0.01],
      [0.297, 0],
      [0.274, 0.01],
      [0.02, 0.079],
    ]);
    cyl(brass, x, y + 0.001, 0, 0.297, 0.008);
    cyl(glow, x, y - 0.004, 0, 0.281, 0.007);
    ball(shell, glow, x, y - 0.005, 0, 0.068, 0.039, 0.068);
  }
  for (const x of [-6.3, -3.5, -1, 1.5, 4])
    for (const z of [-3.5, 2.57]) {
      cyl(metal, x, 3.409, z, 0.059, 0.017);
      cyl(glow, x, 3.399, z, 0.048, 0.002);
    }
  // A few hand-thrown pieces and a sprig break up the long worktop.
  function branch(x, y, z, h) {
    const clay = material(0x725442, 0.81);
    lathe(clay, x, y, z, [
      [0, 0],
      [0.066, 0],
      [0.1, 0.019],
      [0.111, 0.084],
      [0.097, 0.142],
      [0.052, 0.178],
      [0.049, 0.211],
      [0.039, 0.21],
      [0.037, 0.175],
    ]);
    const olive = material(0x444a26, 0.82);
    for (let i = 0; i < 8; i++) {
      const a = i * 2.398;
      const tip = V(
        x + Math.cos(a) * (0.07 + i * 0.019),
        y + h * (0.72 + 0.29 * Math.cos(a * 2)),
        z + Math.sin(a) * 0.14,
      );
      const start = V(x, y + 0.182, z);
      rod(shell, olive, start.toArray(), tip.toArray(), 0.0025);
      for (let j = 0; j < 11; j++) {
        const v = start.clone().lerp(tip, 0.33 + 0.067 * j),
          t = j * 2.4;
        const leaf = ball(
          shell,
          olive,
          v.x + 0.019 * Math.cos(t),
          v.y + 0.014,
          v.z + 0.019 * Math.sin(t),
          0.014,
          0.041,
          0.004,
        );
        leaf.rotation.set(0.88, t + Math.PI * 0.5, 0.12, 'YXZ');
      }
    }
  }
  branch(1.602, 0.943, 3.89, 0.609);
  branch(-1.777, 0.916, 0.195, 0.465);
  contact(-1.777, 0.918, 0.195, 0.36, 0.36, 0.47);
  // Quiet return wall, flush storage and a bench at the end of the dining area.
  wall(veneer, 3.24, 0.102, 0.47, -5.73, 0.445, 4.01, 0.018);
  wall(soft, 3.157, 0.102, 0.46, -5.73, 0.534, 4.0, 0.043);
  wall(veneer, 3.15, 0.431, 0.35, -5.73, 0.214, 4.075);
  for (let i = 0; i < 3; i++) {
    wall(boards[i], 0.658, 2.92, 0.403, -9.356, 1.46, -1.43 + 0.675 * i, 0.004).rotation.y = Math.PI / 2;
  }
  wall(veneer, 3.24, 0.035, 0.36, -5.73, 1.68, 4.117);
  wall(glow, 3.18, 0.008, 0.028, -5.73, 1.662, 4.07);
  for (let i = 0; i < 3; i++) dish(-6.83 + i * 0.34, 1.698, 4.049, 0.16 - 0.016 * i, ceramic);
  branch(-4.745, 1.698, 4.08, 0.59);
  // Grocery drop-off, dry goods and setting the table are on the entry side.
  const cupboardX = -1.37;
  volumes.push({ minX: -2.615, maxX: -0.13, minZ: -5.5, maxZ: -4.38 });
  wall(metal, 2.4, 0.13, 0.48, cupboardX, 0.065, -5.236);
  wall(veneer, 2.46, 0.816, 0.06, cupboardX, 0.515, -5.458, 0.01);
  wall(veneer, 2.46, 0.021, 0.54, cupboardX, 0.13, -5.21);
  wall(slab, 2.489, 0.047, 0.67, cupboardX, 0.942, -5.175, 0.006);
  const backsplash = wall(slab, 2.46, 0.524, 0.025, cupboardX, 1.227, -5.465);
  washPanel(backsplash);
  for (let i = 0; i < 4; i++) {
    const x = -2.294 + i * 0.616;
    wall(boards[i], 0.611, 0.44, 0.036, x, 0.354, -4.91, 0.004);
    if (i !== 2) {
      wall(boards[i], 0.611, 0.303, 0.032, x, 0.734, -4.91, 0.006);
      wall(metal, 0.508, 0.017, 0.039, x, 0.853, -4.886, 0.006);
    }
    wall(veneer, 0.019, 0.785, 0.497, x - 0.306, 0.525, -5.177);
    wall(veneer, 0.609, 0.013, 0.49, x, 0.577, -5.175);
    wall(linen, 0.611, 1.057, 0.414, x, 2.866, -5.273, 0.004);
  }
  for (const x of [-2.59, -0.15]) {
    wall(veneer, 0.033, 1.388, 0.41, x, 1.652, -5.275);
  }
  wall(veneer, 2.418, 0.79, 0.024, cupboardX, 1.923, -5.451);
  for (const y of [1.494, 1.908, 2.32]) {
    wall(veneer, 2.46, 0.033, 0.451, cupboardX, y, -5.274, 0.005);
    wall(glow, 2.36, 0.005, 0.015, cupboardX, y - 0.017, -5.102);
  }
  wall(veneer, 0.021, 0.785, 0.5, -0.144, 0.525, -5.177);
  const sage = material(0x94a69b, 0.35),
    flour = material(0xefe5cf, 0.77),
    rye = material(0x986439, 0.72),
    coffee = material(0x533725, 0.84);
  function canister(x, y, z, h, m) {
    const r = 0.076;
    cyl(m, x, y + h * 0.5, z, r, h);
    cyl(oak, x, y + h + 0.012, z, r + 0.004, 0.024);
    cyl(metal, x, y + h - 0.002, z, r + 0.001, 0.004);
    wall(linen, 0.057, 0.033, 0.003, x, y + h * 0.54, z + r, 0.003);
    for (const d of [-0.005, 0.004])
      wall(coffee, d < 0 ? 0.031 : 0.041, 0.002, 0.002, x, y + h * 0.54 + d, z + r + 0.002);
  }
  for (let i = 0; i < 5; i++)
    canister(
      -2.41 + i * 0.205,
      1.511,
      -5.249,
      [0.28, 0.246, 0.197, 0.214, 0.187][i],
      [flour, ceramic, sage, coffee, rye][i],
    );
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3 + i; j++)
      dish(-1.19 + i * 0.366, 1.511 + j * 0.033, -5.25, 0.147 - i * 0.014, i === 1 ? sage : flour);
  for (let i = 0; i < 2; i++) {
    const x = -2.212 + i * 0.68;
    wall(rye, 0.59, 0.249, 0.357, x, 2.05, -5.244, 0.021);
    for (let row = 0; row < 14; row++) wall(oak, 0.586, 0.012, 0.008, x, 1.94 + row * 0.017, -5.066, 0.003);
    for (let j = 0; j < 16; j++) wall(rye, 0.006, 0.227, 0.007, x - 0.265 + j * 0.035, 2.05, -5.062);
    wall(coffee, 0.11, 0.031, 0.014, x, 2.095, -5.061, 0.009);
  }
  for (let i = 0; i < 2; i++) {
    const x = -0.963 + i * 0.36;
    lathe(i ? sage : ceramic, x, 1.925, -5.255, [
      [0, 0],
      [0.085, 0],
      [0.131, 0.035],
      [0.138, 0.14],
      [0.067, 0.244],
      [0.055, 0.28],
      [0.052, 0.31],
      [0.043, 0.31],
      [0.042, 0.252],
    ]).scale.y = 1 - i * 0.27;
  }
  // Espresso machine with a projecting portafilter, cup and catch tray.
  wall(smoke, 0.38, 0.39, 0.218, -2.169, 1.16, -5.287, 0.024);
  wall(metal, 0.382, 0.128, 0.38, -2.169, 1.315, -5.2, 0.014);
  wall(trim, 0.364, 0.036, 0.371, -2.169, 0.991, -5.19, 0.008);
  cyl(trim, -2.169, 1.221, -5.092, 0.059, 0.083);
  rod(shell, metal, [-2.17, 1.209, -5.067], [-2.32, 1.209, -4.953], 0.016);
  for (let i = 0; i < 3; i++)
    cyl(i === 2 ? glow : trim, -2.245 + i * 0.075, 1.315, -5.005, 0.013, 0.015).rotation.x = Math.PI / 2;
  function cup(x, y, z, m) {
    lathe(m, x, y, z, [
      [0, 0],
      [0.031, 0],
      [0.043, 0.02],
      [0.049, 0.087],
      [0.044, 0.087],
      [0.039, 0.02],
      [0, 0.009],
    ]);
    mesh(shell, new T.TorusGeometry(0.024, 0.005, 8, 24), m, [x + 0.048, y + 0.047, z]);
  }
  cup(-2.17, 1.009, -5.1, ceramic);
  cup(-2.238, 1.379, -5.191, flour);
  cup(-2.063, 1.379, -5.191, flour);
  dish(-1.387, 0.966, -5.127, 0.216, oak);
  for (let i = 0; i < 7; i++) {
    const a = i * 1.047;
    ball(
      shell,
      i % 2 ? rye : soft,
      -1.387 + (i === 6 ? 0 : Math.cos(a) * 0.11),
      i === 6 ? 1.092 : 1.04,
      -5.127 + (i === 6 ? 0 : Math.sin(a) * 0.11),
      0.049,
      0.052,
      0.049,
    );
  }
  branch(-0.493, 0.966, -5.259, 0.474);
  for (const [x, w] of [
    [-2.169, 0.53],
    [-1.387, 0.42],
    [-0.493, 0.32],
  ])
    contact(x, 0.967, -5.163, w, 0.59, 0.38);
  for (let i = 0; i < 3; i++) contact(-1.19 + i * 0.366, 1.513, -5.25, 0.32, 0.34, 0.43);
  for (let i = 0; i < 5; i++) contact(-2.41 + i * 0.205, 1.513, -5.249, 0.22, 0.24, 0.4);
  contact(cupboardX, 0.004, -4.95, 3.47, 0.71, 0.51);
  // A pull-out in the lower run holds folded tea towels and crockery.
  const drawer = group(room, 'Pantry pull-out', -1.062, 0, 0);
  box(drawer, boards[2], 0.61, 0.303, 0.032, 0, 0.734, -4.91, 0.006);
  box(drawer, metal, 0.508, 0.017, 0.039, 0, 0.853, -4.886, 0.006);
  box(drawer, oak, 0.569, 0.024, 0.455, 0, 0.616, -5.151);
  for (const sign of [-1, 1]) box(drawer, oak, 0.018, 0.17, 0.451, sign * 0.278, 0.713, -5.151);
  for (let i = 0; i < 4; i++) {
    box(drawer, i % 2 ? sage : linen, 0.187, 0.04, 0.337, -0.147, 0.648 + i * 0.041, -5.147, 0.015);
    mesh(drawer, new T.CylinderGeometry(0.112, 0.098, 0.027, 36), ceramic, [
      0.119,
      0.648 + i * 0.031,
      -5.143,
    ]);
  }
  toggle(
    drawer,
    'pantry',
    'Pantry drawer',
    'Plates and table linens are stored on the dining side.',
    'position.z',
    0.449,
  );
  // Additional objects stay on the dry end of the worktop, away from the two-way fridge.
  contact(-1.381, 0.916, -0.448, 0.5, 0.41, 0.28);
  for (let j = 0; j < 2; j++) dish(-1.381, 0.916 + j * 0.022, -0.448, 0.151, ceramic);
  cup(-1.156, 0.916, -0.342, sage);
  contact(-1.156, 0.916, -0.342, 0.156, 0.156, 0.36);
  // A small ledge and fluted panels wrap the dining end of the room.
  for (let j = 0; j < 29; j++)
    wall(boards[j % 6], 0.024, 3.34, 0.065, -9.55, 1.67, 1.03 + j * 0.099, 0.004);
  wall(veneer, 0.39, 0.074, 2.77, -9.36, 1.047, 2.394, 0.008);
  for (let i = 0; i < 3; i++) dish(-9.3, 1.084, 1.636 + 0.233 * i, 0.113, ceramic);
  branch(-9.35, 1.084, 3.133, 0.872);
  volumes.push({ minX: -9.7, maxX: -9.023, minZ: -1.86, maxZ: 3.95 });

  // Fine mullions, terrace steps and landscaping give depth to the view outside.
  wall(backdrop, 3.2, 0.09, 7.34, 6.97, -0.083, -0.83).castShadow = false;
  for (let i = 0; i < 9; i++)
    wall(soft, 2.98, 0.006, 0.008, 6.87, -0.037, -4.28 + i * 0.844).castShadow = false;
  for (let i = 0; i < 7; i++)
    wall(boards[i % 6], 0.06, 3.19, 0.069, 5.63, 1.587, 2.58 - 0.11 * i).castShadow = false;
  wall(cream, 14.97, 0.095, 0.035, -2.1, 0.047, -5.49);
  contact(5.292, 0.003, -0.87, 0.45, 10, 0.29);
  contact(-2, 0.003, -5.48, 20, 0.71, 0.2);
  contact(-0.01, 0.003, 3.64, 12, 0.706, 0.52);
  batch(shell);
  return hob(room, material, mesh, box, trim, target);
}
