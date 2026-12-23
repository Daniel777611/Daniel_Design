import * as THREE from 'three';

const relief = {
  ShelterBeach: .30, WestCay: .33, EastHeadland: .30, OuterRidge: .24,
};
const outcrops = [
  {x: 50.9, z: 30.7, width: 4.1, depth: 1.65, rise: 1.19, skew: .19},
  {x: 54.8, z: 32.6, width: 4.8, depth: 1.7, rise: 1.34, skew: .31},
  {x: 57.5, z: 35.1, width: 3.7, depth: 2.1, rise: 1.18, skew: .41},
  {x: 66.9, z: 29.8, width: 6.9, depth: 1.9, rise: 1.12, skew: .34},
  {x: 71.8, z: 31.7, width: 5.1, depth: 2.5, rise: 1.46, skew: .52},
  {x: 76.6, z: 35.1, width: 3.4, depth: 2.0, rise: .93, skew: .41},
  {x: 60.5, z: 33.7, width: 3.6, depth: 1.25, rise: .48, skew: -.26},
  {x: 63.4, z: 26.5, width: 3.3, depth: 1.0, rise: .46, skew: .30},
];
const westCayRidges = [
  {x: -78.1, z: 145.5, span: 10.9, depth: 12.1, rise: 4.1, slant: -.54},
  {x: -67.6, z: 136.6, span: 8.7, depth: 13.4, rise: 6.8, slant: .43},
  {x: -54.7, z: 139.0, span: 7.9, depth: 12.9, rise: 8.5, slant: -.36},
  {x: -44.3, z: 144.5, span: 8.2, depth: 8.1, rise: 6.3, slant: .48},
  {x: -37.7, z: 152.0, span: 10.4, depth: 15.1, rise: 3.9, slant: -.19},
];

function gridElevation(grid, x, z) {
  const { originX, originZ, stepX, stepZ, columns, rows, heights } = grid;
  const column = (x - originX) / stepX;
  const row = (z - originZ) / stepZ;
  if (!Number.isFinite(column) || !Number.isFinite(row) || column < 0 || row < 0 || column > columns - 1 || row > rows - 1) return null;
  const ix = Math.min(columns - 2, Math.floor(column));
  const iz = Math.min(rows - 2, Math.floor(row));
  const u = column - ix;
  const v = row - iz;
  const offset = iz * columns + ix;
  const a = heights[offset];
  const b = heights[offset + 1];
  const c = heights[offset + columns];
  const d = heights[offset + columns + 1];
  return u + v <= 1 ? a + u * (b - a) + v * (c - a) : d + (1 - u) * (c - d) + (1 - v) * (b - d);
}

// The rendered shoreline and the grounding probe use the same triangles.
export function createShoreHeight(data) {
  if (data.version !== 1 || !Number.isFinite(data.waterlineMetres) || !Array.isArray(data.islands)) {
    throw new Error('The Unreal shoreline heightfield is invalid.');
  }
  const islands = data.islands.map(grid => {
    const { originX, originZ, stepX, stepZ, columns, rows, heights } = grid;
    if (![originX, originZ, stepX, stepZ].every(Number.isFinite) || stepX <= 0 || stepZ <= 0 ||
        !Number.isInteger(columns) || !Number.isInteger(rows) || columns < 2 || rows < 2 ||
        !Array.isArray(heights) || heights.length !== columns * rows || !heights.every(Number.isFinite)) {
      throw new Error(`The Unreal shoreline grid does not match ${grid.name}.`);
    }
    return grid;
  });

  // The browser uses a zero-height sea plane and offsets all exported land.
  return (x, z) => {
    let highest = null;
    for (const grid of islands) {
      const elevation = gridElevation(grid, x, z);
      if (elevation === null) continue;
      const relative = elevation - data.waterlineMetres;
      highest = highest === null ? relative : Math.max(highest, relative);
    }
    return highest;
  };
}

function shelfElevation(x, z, seabed) {
  // A slanted sand shelf at the exposed edge of Shelter Beach, grading back
  // into the existing offshore bed. Smaller channels interrupt its outline.
  const shoreward = z - 30;
  const across = x - 65 - .42 * shoreward;
  const shoreBend = .10 * Math.sin(across * .27 + shoreward * .17)
    + .048 * Math.sin(shoreward * .63 - across * .21);
  const acrossBend = .086 * Math.sin(shoreward * .34 + across * .09);
  const distance = Math.hypot(across / 23.8 + acrossBend, shoreward / 11.4 + shoreBend);
  const smooth = THREE.MathUtils.smoothstep;
  const sand = -.25 - 1.43 * smooth(distance, .28, .78) - 3.13 * smooth(distance, .70, 1.11)
    - 7.18 * smooth(distance, .98, 1.44) - 18.6 * smooth(distance, 1.28, 1.92)
    + .19 * Math.sin(across * .71 + shoreward * .51) * (1 - smooth(distance, .78, 1.37));
  let height = Math.max(seabed, sand);
  let rock = 0;
  for (const {x: centerX, z: centerZ, width, depth, rise, skew} of outcrops) {
    const dx = x - centerX;
    const dz = z - centerZ;
    const edge = Math.hypot((dx + .32 * dz) / width, (dz - dx * skew) / depth)
      + .15 * Math.sin(dx * 1.91 + dz * 2.67) + .075 * Math.sin(dx * 4.14 - dz * 3.25);
    const crest = -.64 + rise * (1 - smooth(edge, .13, 1.17))
      + .12 * Math.sin(dz * 5.6 + dx * 1.3) * (1 - smooth(edge, .35, .97));
    if (edge >= 1.17) continue;
    const shelfRim = 1 - smooth(edge, .95, 1.17);
    rock = Math.max(rock, shelfRim * (1 - smooth(edge, .64, 1.1)));
    height = Math.max(height, THREE.MathUtils.lerp(height, crest, shelfRim));
  }
  return {height, rock};
}

function westCayRelief(x, z, sourceHeight) {
  let ridge = 0;
  for (const {x: centerX, z: centerZ, span, depth, rise, slant} of westCayRidges) {
    const dx = x - centerX;
    const dz = z - centerZ;
    // Different bedding angles and asymmetric rocky shoulders give each
    // exposed spur its own profile along the otherwise intact shoreline.
    const across = Math.abs((dx + slant * dz) / span);
    const along = Math.abs((dz - .18 * dx) / depth);
    const outline = Math.max(across, along) * .72 + Math.hypot(across, along) * .28
      + .045 * Math.sin(dx * .76 + dz * .56);
    ridge = Math.max(ridge, rise * Math.pow(Math.max(0, 1.0 - outline), .76));
  }
  return ridge * THREE.MathUtils.smoothstep(sourceHeight, .4, 5.8);
}

function shapeShore(data) {
  return {...data, islands: data.islands.map(source => {
    const close = source.name === 'ShelterBeach';
    const subdivision = close ? 2 : 1;
    const columns = (source.columns - 1) * subdivision + 1;
    const rows = (source.rows - 1) * subdivision + 1;
    const stepX = source.stepX / subdivision;
    const stepZ = source.stepZ / subdivision;
    const heights = [];
    const rocks = [];
    for (let iz = 0; iz < rows; iz++) {
      for (let ix = 0; ix < columns; ix++) {
        const x = source.originX + ix * stepX;
        const z = source.originZ + iz * stepZ;
        // Roundoff at the exact grid edge must not turn the sample into null.
        const sampleX = Math.min(x, source.originX + source.stepX * (source.columns - 1) - 1e-9);
        const sampleZ = Math.min(z, source.originZ + source.stepZ * (source.rows - 1) - 1e-9);
        const sourceHeight = gridElevation(source, sampleX, sampleZ) - data.waterlineMetres;
        const raised = Math.max(0, sourceHeight - .56);
        const stratification = Math.sin(x * .19 + z * .24) * .43
          + Math.sin(x * .11 - z * .43) * .31 + Math.sin(x * .44 + z * .49) * .18;
        const ridges = source.name === 'WestCay' ? westCayRelief(x, z, sourceHeight) : 0;
        const coast = sourceHeight - raised * (1 - (relief[source.name] ?? 1)) + ridges
          + stratification * THREE.MathUtils.smoothstep(raised, .12, 3.5);
        const sample = close ? shelfElevation(x, z, coast) : {height: coast, rock: Math.min(1, ridges * .29)};
        // Match the Float32 positions sent to the actual renderer.
        heights.push(Math.fround(sample.height + data.waterlineMetres));
        rocks.push(sample.rock);
      }
    }
    return {...source, stepX, stepZ, columns, rows, heights, rocks};
  })};
}

function shoreGeometry(grid) {
  const {originX, originZ, stepX, stepZ, columns, rows, heights, rocks} = grid;
  const positions = new Float32Array(heights.length * 3);
  const indices = new Uint32Array((columns - 1) * (rows - 1) * 6);
  let cursor = 0;
  for (let iz = 0; iz < rows; iz++) {
    for (let ix = 0; ix < columns; ix++) {
      const vertex = iz * columns + ix;
      positions.set([originX + ix * stepX, heights[vertex], originZ + iz * stepZ], vertex * 3);
      if (ix + 1 === columns || iz + 1 === rows) continue;
      indices.set([vertex, vertex + columns, vertex + 1,
        vertex + 1, vertex + columns, vertex + columns + 1], cursor);
      cursor += 6;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('coastRock', new THREE.Float32BufferAttribute(rocks, 1));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

async function loadGroundLayers(baseURL, layers) {
  const loader = new THREE.TextureLoader();
  return Promise.all(['sand', 'rock', 'grass'].map(async name => {
    const definition = layers[name];
    if (!definition || definition.tileMetres <= 0) throw new Error('Missing Waydoo shoreline texture ' + name);
    const maps = await Promise.all(['diffuse', 'normal', 'roughness'].map(async kind => {
      const map = await loader.loadAsync(new URL(definition[kind], baseURL).href);
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.colorSpace = kind === 'diffuse' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      map.flipY = false;
      map.anisotropy = 4;
      map.needsUpdate = true;
      return map;
    }));
    return {maps, repeat: 1 / definition.tileMetres};
  }));
}

function coastMaterial(layers) {
  const material = new THREE.MeshStandardMaterial({roughness: 1, metalness: 0});
  material.name = 'Waydoo weathered coastal rock and sand';
  material.customProgramCacheKey = () => 'waydoo-shore-photo-layers-v2';
  material.onBeforeCompile = shader => {
    const names = ['Sand', 'Rock', 'Grass'];
    names.forEach((name, index) => {
      const {maps, repeat} = layers[index];
      ['Color', 'Normal', 'Roughness'].forEach((kind, slot) => {
        shader.uniforms[`waydoo${name}${kind}`] = {value: maps[slot]};
      });
      shader.uniforms[`waydoo${name}Repeat`] = {value: repeat};
    });
    shader.vertexShader = `
      attribute float coastRock;
      varying vec3 waydooCoastPosition;
      varying vec3 waydooCoastNormal;
      varying float waydooCoastRock;
    ` + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      waydooCoastPosition = (modelMatrix * vec4(position, 1.0)).xyz;
      waydooCoastNormal = mat3(modelMatrix) * normal;
      waydooCoastRock = coastRock;
    `);
    shader.fragmentShader = `
      varying vec3 waydooCoastPosition;
      varying vec3 waydooCoastNormal;
      varying float waydooCoastRock;
      ${names.map(name => `
        uniform sampler2D waydoo${name}Color;
        uniform sampler2D waydoo${name}Normal;
        uniform sampler2D waydoo${name}Roughness;
        uniform float waydoo${name}Repeat;
      `).join('')}
      float coastHash(vec2 uv) {
        vec3 p = fract(vec3(uv.xyx) * .1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }
      float coastNoise(vec2 uv) {
        vec2 i = floor(uv);
        vec2 f = fract(uv);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(coastHash(i), coastHash(i + vec2(1, 0)), f.x),
          mix(coastHash(i + vec2(0, 1)), coastHash(i + 1.0), f.x), f.y);
      }
    ` + shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec2 coast = waydooCoastPosition.xz;
        float elevation = waydooCoastPosition.y;
        vec3 surfaceNormal = normalize(waydooCoastNormal);
        float slope = 1.0 - max(0.0, surfaceNormal.y);
        float patches = .66 * coastNoise(coast * .26) + .25 * coastNoise(coast * .65 + 1.7)
          + .09 * coastNoise(coast * 1.52 - 3.2);
        vec2 reefPosition = (coast - vec2(67.0, 31.0)) / vec2(19.0, 12.0);
        float localReef = 1.0 - smoothstep(.47, 1.05, length(reefPosition));
        float shallows = smoothstep(-4.3, -.7, elevation) * (1.0 - smoothstep(.24, 1.35, elevation));
        float brokenRock = smoothstep(.49, .68, patches + localReef * .14);
        float outcrop = smoothstep(.19, .76, waydooCoastRock + .22 * (patches - .5));
        float rockWeight = max(outcrop, max(smoothstep(.10, .50, slope),
          brokenRock * shallows * mix(.70, 1.0, localReef)));
        float headland = smoothstep(1.45, 3.8, elevation);
        float scrub = headland * (1.0 - smoothstep(.09, .37, slope))
          * smoothstep(.28, .62, coastNoise(coast * .12 + vec2(11.2, 2.8)));
        vec2 waydooSandUV = coast * waydooSandRepeat;
        vec2 waydooRockUV = coast * waydooRockRepeat;
        vec2 waydooGrassUV = coast * waydooGrassRepeat;
        vec3 sand = texture2D(waydooSandColor, waydooSandUV).rgb;
        vec3 rockAxes = pow(abs(surfaceNormal), vec3(4.0));
        rockAxes /= dot(rockAxes, vec3(1.0));
        vec3 rock = texture2D(waydooRockColor, waydooRockUV).rgb * rockAxes.y
          + texture2D(waydooRockColor, waydooCoastPosition.zy * waydooRockRepeat).rgb * rockAxes.x
          + texture2D(waydooRockColor, waydooCoastPosition.xy * waydooRockRepeat).rgb * rockAxes.z;
        vec3 grass = texture2D(waydooGrassColor, waydooGrassUV).rgb;
        vec3 luma = vec3(.2126, .7152, .0722);
        sand = mix(sand, vec3(dot(sand, luma)), .38) * vec3(1.68, 1.56, 1.40);
        sand *= mix(.74, 1.05, patches);
        rock = mix(rock, vec3(dot(rock, luma)) * vec3(.87, 1.0, 1.03), .72);
        rock *= mix(.61, 1.06, coastNoise(coast * .19 + 6.3));
        grass = mix(grass * vec3(.53, .66, .52), vec3(dot(grass, luma)) * vec3(.48, .58, .43), .62);
        float wetSand = smoothstep(-.15, .42, elevation);
        sand *= mix(.77, 1.0, wetSand);
        vec3 land = mix(mix(sand, rock, rockWeight), grass, scrub);
        float deep = 1.0 - smoothstep(-22.0, -3.0, elevation);
        diffuseColor.rgb *= mix(land, vec3(.022, .029, .033), deep);
      `)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        float sandRoughness = texture2D(waydooSandRoughness, waydooSandUV).r;
        float rockRoughness = texture2D(waydooRockRoughness, waydooRockUV).r;
        float grassRoughness = texture2D(waydooGrassRoughness, waydooGrassUV).r;
        roughnessFactor = max(.59, mix(mix(sandRoughness, rockRoughness, rockWeight), grassRoughness, scrub));
      `)
      .replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        vec3 sandNormal = texture2D(waydooSandNormal, waydooSandUV).xyz;
        vec3 rockNormal = texture2D(waydooRockNormal, waydooRockUV).xyz;
        vec3 grassNormal = texture2D(waydooGrassNormal, waydooGrassUV).xyz;
        vec3 surface = mix(mix(sandNormal, rockNormal, rockWeight), grassNormal, scrub) * 2.0 - 1.0;
        surface.xy *= mix(.40, .72, rockWeight);
        vec3 dp1 = dFdx(-vViewPosition);
        vec3 dp2 = dFdy(-vViewPosition);
        vec2 duv1 = dFdx(coast);
        vec2 duv2 = dFdy(coast);
        vec3 p2 = cross(dp2, normal);
        vec3 p1 = cross(normal, dp1);
        vec3 tangent = p2 * duv1.x + p1 * duv2.x;
        vec3 bitangent = p2 * duv1.y + p1 * duv2.y;
        float inverseLength = inversesqrt(max(1e-15, max(dot(tangent, tangent), dot(bitangent, bitangent))));
        normal = normalize(mat3(tangent * inverseLength, bitangent * inverseLength, normal) * surface);
      `);
  };
  return material;
}

async function addScenery(loader, root, baseURL, scenery, originalHeight, shapedHeight) {
  if (scenery.version !== 1 || !Array.isArray(scenery.instances)) {
    throw new Error('Invalid Waydoo photo scenery manifest.');
  }
  const [layers, ...models] = await Promise.all([
    loadGroundLayers(baseURL, scenery.terrainLayers),
    ...Object.values(scenery.models).map(file => loader.loadAsync(new URL(file, baseURL).href)),
  ]);
  const material = coastMaterial(layers);
  root.traverse(node => {
    if (node.isMesh && node.name.endsWith('_Terrain')) node.material = material;
  });

  const parts = new Map();
  for (const {scene} of models) {
    scene.updateMatrixWorld(true);
    scene.traverse(node => {
      if (node.isMesh) parts.set(node.name, node);
    });
  }
  const groups = new Map();
  for (const [index, instance] of scenery.instances.entries()) {
    const [x, y, z] = instance.position;
    const ground = shapedHeight(x, z);
    const cliff = instance.variant === 'Waydoo_CoastalCliff';
    if (ground === null || ground < (cliff ? 2.1 : .85)) continue;
    // Expose real stones on the inland slopes and leave the shelf to the
    // collision heightfield. Thin the fully exposed skyline plantings.
    if ((cliff && index % 2 !== 0) || (!cliff && index % 3 === 1)) continue;
    const key = instance.island + '/' + instance.variant;
    if (!groups.has(key)) groups.set(key, []);
    const oldGround = originalHeight(x, z) ?? ground;
    const offset = y - oldGround + ground;
    const [sx, sy, sz] = instance.scale;
    const scale = cliff ? [sx * .93, sy * .66, sz * .75] : [sx * .77, sy * .59, sz * .77];
    groups.get(key).push({...instance, position: [x, offset, z], scale});
  }
  const pose = new THREE.Object3D();
  const matrix = new THREE.Matrix4();
  for (const [name, instances] of groups) {
    const part = parts.get(instances[0].variant);
    if (!part) throw new Error('Missing Waydoo photo asset ' + instances[0].variant);
    const batch = new THREE.InstancedMesh(part.geometry, part.material, instances.length);
    batch.name = name;
    for (const [index, instance] of instances.entries()) {
      pose.position.fromArray(instance.position);
      pose.rotation.y = instance.yaw;
      pose.scale.fromArray(instance.scale);
      pose.updateMatrix();
      batch.setMatrixAt(index, matrix.multiplyMatrices(pose.matrix, part.matrixWorld));
    }
    batch.computeBoundingSphere();
    root.add(batch);
  }
}

export async function loadRideShore(loader, baseURL, { meshFile, heightfieldFile }) {
  const [gltf, data] = await Promise.all([
    loader.loadAsync(new URL(meshFile, baseURL).href),
    fetch(new URL(heightfieldFile, baseURL)).then(response => {
      if (!response.ok) throw new Error('The Unreal shoreline heightfield could not be loaded.');
      return response.json();
    }),
  ]);
  const originalHeight = createShoreHeight(data);
  if (!data.scenery) {
    gltf.scene.position.y -= data.waterlineMetres;
    return {scene: gltf.scene, shoreHeight: originalHeight, data};
  }
  const shaped = shapeShore(data);
  const grids = new Map(shaped.islands.map(grid => [grid.name + '_Terrain', grid]));
  gltf.scene.traverse(node => {
    const grid = grids.get(node.name);
    if (!node.isMesh || !grid) return;
    const original = node.geometry;
    node.geometry = shoreGeometry(grid);
    original.dispose();
  });
  const shoreHeight = createShoreHeight(shaped);
  gltf.scene.position.y -= data.waterlineMetres;
  gltf.scene.name = 'Waydoo ride shoreline';
  await addScenery(loader, gltf.scene, baseURL, data.scenery, originalHeight, shoreHeight);
  return {scene: gltf.scene, shoreHeight, data: shaped};
}
