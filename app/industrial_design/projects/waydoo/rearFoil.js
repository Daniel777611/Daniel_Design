import * as T from 'three';

// Same local Y axis and travel as the Ride model. The optimized GLB retains
// the assembly hierarchy, but its custom export metadata is stripped.
const travel = .6436087413363987;

function glowMap() {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const x = (i % size + .5) / size - .5;
    const y = (Math.floor(i / size) + .5) / size - .5;
    const r = Math.hypot(x, y) * 2;
    data.set([255, 255, 255, 255 * Math.max(0, 1 - r) ** 3], i * 4);
  }
  const map = new T.DataTexture(data, size, size);
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function rearFoil(asset, scale) {
  const mast = asset.getObjectByName('RearFoil');
  const rest = mast.position.y;
  const lenses = new Map();
  asset.traverse(part => {
    if (part.isMesh && /^KS_(423|430|469|476) /.test(part.material.name)) {
      lenses.set(part.material, /^KS_(469|476) /.test(part.material.name) ? 9 : 6);
    }
  });

  const map = glowMap();
  const lamps = [];
  function lamp(parent, position, color, power, diameter) {
    // Point lights cast real spill on the saddle, mast and deck. Keep their
    // count fixed to avoid recompiling shaders on the first button press.
    const light = new T.PointLight(color, 0, scale * .92, 2);
    light.position.set(...position);
    parent.add(light);
    const halo = new T.Sprite(new T.SpriteMaterial({
      color, map, blending: T.AdditiveBlending, transparent: true,
      depthWrite: false, toneMapped: false
    }));
    halo.position.copy(light.position);
    halo.scale.setScalar(diameter);
    parent.add(halo);
    lamps.push({ light, halo, intensity: power * scale * scale });
  }
  for (const x of [-.071, 0, .071]) {
    lamp(asset, [x, .604, -.962], 0xff210c, .125, .35);
  }
  lamp(mast, [0, .254, -1.125], 0xc0e5ff, .145, .285);

  function illuminate(level) {
    for (const [mat, power] of lenses) mat.emissiveIntensity = level * power;
    for (const {light, halo, intensity} of lamps) {
      light.intensity = intensity * level;
      halo.material.opacity = level * .64;
      halo.visible = level > 0;
    }
  }
  const pose = fraction => { mast.position.y = rest + fraction * travel };
  let cycle;
  illuminate(0);

  return {
    pose,
    move(raise, complete) {
      if (!cycle) cycle = { raise, complete, start: performance.now() };
    },
    advance(reduced) {
      if (!cycle) return false;
      const {start, raise, complete} = cycle;
      const elapsed = performance.now() - start;
      const duration = reduced ? 0 : 1850;
      const end = 360 + duration + 260;
      const position = reduced ? Number(elapsed >= 360) : T.MathUtils.smoothstep(elapsed, 360, 360 + duration);
      pose(raise ? position : 1 - position);
      const lit = T.MathUtils.smoothstep(elapsed, 0, 105) * (1 - T.MathUtils.smoothstep(elapsed, end, end + 160));
      illuminate(lit);
      if (elapsed < end + 160) return true;
      cycle = null;
      complete();
      return false;
    },
    reset() {
      cycle = null;
      pose(0);
      illuminate(0);
    },
    dispose() {
      map.dispose();
      for (const {halo} of lamps) halo.material.dispose();
    }
  };
}
