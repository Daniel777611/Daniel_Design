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
  const indicatorLenses = new Set();
  asset.traverse(part => {
    if (!part.isMesh) return;
    const mat = part.material;
    if (/^KS_(423|430) /.test(mat.name)) mat.emissiveIntensity = 6;
    if (/^KS_(469|476) /.test(mat.name)) indicatorLenses.add(mat);
  });

  const map = glowMap();
  const halos = [];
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
    halos.push(halo);
    return level => {
      light.intensity = power * scale * scale * level;
      halo.material.opacity = level * .64;
      halo.visible = level > 0;
    };
  }
  // The running light belongs to the hull. Only the white indicator on
  // the control box follows the lift cycle, including when it is reset.
  for (const x of [-.071, 0, .071]) {
    const tailLight = lamp(asset, [x, .604, -.962], 0xff210c, .125, .35);
    tailLight(1);
  }
  const indicator = lamp(mast, [0, .254, -1.125], 0xc0e5ff, .19, .31);
  function illuminate(level) {
    for (const mat of indicatorLenses) mat.emissiveIntensity = level * 9;
    indicator(level);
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
      const end = reduced ? 350 : 1900;
      const position = reduced ? Number(elapsed >= 175) : T.MathUtils.smoothstep(elapsed, 50, end);
      pose(raise ? position : 1 - position);
      const lit = 1 - T.MathUtils.smoothstep(elapsed, end, end + 55);
      illuminate(lit);
      if (elapsed < end + 55) return true;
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
      for (const halo of halos) halo.material.dispose();
    }
  };
}
