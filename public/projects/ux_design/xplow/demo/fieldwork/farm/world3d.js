import * as THREE from 'three';
import {parcelLayout} from '../../parcel-layout.mjs';
import {createValleyLandscape} from './valley-landscape.js';
import {addFarmBuildings} from './farm-buildings.js';

const operationalStages = {A01:'needsCare', A02:'ready', B01:'empty', B02:'growing'};
const plots = parcelLayout.map(plot => ({...plot, stage:operationalStages[plot.id]}));
const mix = THREE.MathUtils.lerp;
const mixPoint = (a,b,t) => ({x:mix(a.x,b.x,t),z:mix(a.z,b.z,t)});
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);

function laneEnds(plot, fraction) {
  const [farLeft,farRight,nearRight,nearLeft] = plot.polygon;
  const reverseRows = Math.abs(nearRight.x) < Math.abs(nearLeft.x);
  const width = Math.min(distance(nearLeft,nearRight),distance(farLeft,farRight));
  const margin = Math.min(.27,3.2/width);
  const t = mix(margin,1-margin,reverseRows?1-fraction:fraction);
  const near = mixPoint(nearLeft,nearRight,t);
  const far = mixPoint(farLeft,farRight,t);
  const length = distance(near,far);
  return {near:mixPoint(near,far,Math.min(.22,3.5/length)),far:mixPoint(far,near,Math.min(.22,4.2/length))};
}

export const farmFields = Object.fromEntries(plots.map(plot => [plot.id, {
  id:plot.id, zone:plot.zone, polygon:plot.polygon,
  center:plot.polygon.reduce((sum,point)=>({x:sum.x+point.x/4,z:sum.z+point.z/4}),{x:0,z:0}),
  entry:laneEnds(plot,0).near,
}]));

const mapCorners = plots.flatMap(plot=>plot.polygon);
const bounds = {
  minX:Math.min(-113,...mapCorners.map(point=>point.x))-14,
  maxX:Math.max(113,...mapCorners.map(point=>point.x))+14,
  minZ:Math.min(-159,...mapCorners.map(point=>point.z))-18,
  maxZ:Math.max(35,...mapCorners.map(point=>point.z))+10,
};
const overviewCenter = {
  x:(Math.min(...mapCorners.map(point=>point.x))+Math.max(...mapCorners.map(point=>point.x)))/2,
  z:(Math.min(...mapCorners.map(point=>point.z))+Math.max(...mapCorners.map(point=>point.z)))/2,
};
const horizonColor = new THREE.Color(0x9eabb1);
const skyColor = new THREE.Color(0x477eac);
const keyDirection = new THREE.Vector3(-.58, .67, .46).normalize();

export function groundHeight() {
  return 0;
}

function randomSequence(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function getRoutePoints(fieldId, rows = [1,4,7,10,13,16,20]) {
  const plot = plots.find(item => item.id === fieldId);
  if (!plot) return [];
  const maximum = rows.some(row=>row>20)?40:20;
  const points = [{...farmFields[fieldId].entry}];
  for (const [lane,row] of rows.entries()) {
    const ends = laneEnds(plot,(row-1)/(maximum-1));
    if (lane % 2) points.push({...ends.far,row},{...ends.near,row});
    else points.push({...ends.near,row},{...ends.far,row});
  }
  return points;
}

export function fieldAt(x,z) {
  return plots.find(({polygon})=>polygon.every((point,index)=>{
    const next = polygon[(index+1)%polygon.length];
    return (next.x-point.x)*(z-point.z) >= (next.z-point.z)*(x-point.x);
  }))?.id;
}

function surface(color, roughness = .88) {
  return new THREE.MeshStandardMaterial({color, roughness, metalness: 0});
}

function instanced(geometry, material, items, shadows = true) {
  const batch = new THREE.InstancedMesh(geometry, material, items.length);
  const object = new THREE.Object3D();
  for (let index = 0; index < items.length; index++) {
    const item = items[index];
    object.position.set(item.x, item.y ?? 0, item.z);
    object.rotation.set(item.pitch ?? 0, item.angle ?? 0, item.roll ?? 0);
    object.scale.set(item.sx ?? item.scale ?? 1, item.sy ?? item.scale ?? 1, item.sz ?? item.scale ?? 1);
    object.updateMatrix();
    batch.setMatrixAt(index, object.matrix);
    if (item.color) batch.setColorAt(index, item.color);
  }
  batch.castShadow = shadows;
  batch.receiveShadow = shadows;
  batch.computeBoundingSphere();
  return batch;
}

function horizonMaterial(probe = false) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: probe,
    uniforms: {
      probe: {value: probe ? 1 : 0},
      horizonColor: {value: horizonColor},
      skyColor: {value: skyColor},
      sunDirection: {value:keyDirection},
    },
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        vec4 point = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        gl_Position = point.xyww;
      }
    `,
    fragmentShader: `
      varying vec3 ray;
      uniform float probe;
      uniform vec3 horizonColor;
      uniform vec3 skyColor;
      uniform vec3 sunDirection;

      float hash(vec2 p) {
        p = fract(p * vec2(.1031,.11369));
        p += dot(p, p.yx + 33.33);
        return fract((p.x + p.y) * p.x);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f*f*(3.0-2.0*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),
          mix(hash(i+vec2(0,1)),hash(i+1.0),u.x),u.y);
      }
      float clouds(vec2 p) {
        return noise(p)*.55 + noise(p*2.07+9.0)*.26 + noise(p*4.28-14.0)*.13 + noise(p*8.33+23.0)*.06;
      }
      void main() {
        vec3 direction = normalize(ray);
        float height = smoothstep(-0.015, 0.56, direction.y);
        float sunward = max(dot(direction, sunDirection), 0.0);
        vec3 color = mix(horizonColor, skyColor, height);
        color += vec3(.16,.1,.055)*pow(sunward,9.0)*smoothstep(0.0,.45,direction.y);
        if (probe > 0.5) {
          color = mix(vec3(.096,.083,.052),color*1.5,smoothstep(-.29,.27,direction.y));
        } else {
          vec2 cloudPlane = direction.xz * vec2(2.0,3.8) / max(.095,direction.y) + vec2(3.0,-1.6);
          float density = clouds(cloudPlane);
          float cloud = smoothstep(.43,.68,density)*smoothstep(.018,.16,direction.y);
          vec3 litCloud = mix(vec3(.54,.61,.67), vec3(.90,.87,.80), smoothstep(.42,.74,density)+.07*sunward);
          color = mix(color,litCloud,cloud*.69);
          color += vec3(.9,.65,.36) * pow(sunward,4200.0);
        }
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

function addLighting(scene) {
  scene.background = horizonColor;
  scene.fog = new THREE.Fog(horizonColor, 160, 780);
  const hemisphere = new THREE.HemisphereLight(0xd6e6f4, 0x887353, 1.18);
  const sun = new THREE.DirectionalLight(0xffe9ce, 2.35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const half = 23;
  Object.assign(sun.shadow.camera, {left: -half, right: half, top: half, bottom: -half, near: 1, far: 130});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = .006;
  sun.shadow.bias = -.00008;
  sun.shadow.radius = 3;
  sun.shadow.intensity = .73;
  const fill = new THREE.DirectionalLight(0xd1e2ed, .28);
  fill.position.set(25, 17, -20);
  scene.add(hemisphere, sun, sun.target, fill);

  const skyGeometry = new THREE.SphereGeometry(1, 24, 12);
  const sky = new THREE.Mesh(skyGeometry, horizonMaterial());
  sky.name = 'Valley sky and scattered clouds';
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sky);

  const reflectionScene = new THREE.Scene();
  const reflectionSky = new THREE.Mesh(skyGeometry, horizonMaterial(true));
  reflectionSky.frustumCulled = false;
  reflectionScene.add(reflectionSky);
  for (const [position, width, height, color] of [
    [[-3.4, 3.4, 2.3], 2.5, 2.8, [2.4, 2.15, 1.8]],
    [[3.4, 2.1, 2.0], 2.4, 3.8, [.58, .78, .91]],
  ]) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({
      color: new THREE.Color().setRGB(...color), side: THREE.DoubleSide, toneMapped: false,
    }));
    panel.position.set(...position);
    panel.lookAt(0, 0, 0);
    reflectionScene.add(panel);
  }

  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), keyDirection).normalize();
  const up = new THREE.Vector3().crossVectors(keyDirection, right).normalize();
  const overheadCenter = new THREE.Vector3(overviewCenter.x,0,overviewCenter.z);
  const extent = new THREE.Vector3();
  const overheadHalf = Math.ceil((Math.max(...mapCorners.map(({x,z})=>{
    extent.set(x,0,z).sub(overheadCenter);
    return Math.max(Math.abs(extent.dot(right)),Math.abs(extent.dot(up)));
  })) + 12) / 8) * 8;
  let mainCamera;
  let wideShadow = false;
  let lastShadowFrame = -1;
  let lastX = Infinity;
  let lastY = Infinity;
  function updateLightFocus(position) {
    mainCamera ??= scene.children.find(object=>object.isCamera);
    const wide = Boolean(mainCamera && mainCamera.position.distanceToSquared(position) > (wideShadow ? 84 : 105) ** 2);
    const extent = wide ? overheadHalf : half;
    const lightDistance = wide ? overheadHalf * 1.65 : 66;
    const texel = extent * 16 / sun.shadow.mapSize.x;
    const focus = wide ? overheadCenter : position;
    const x = Math.round(focus.dot(right)/texel)*texel;
    const y = Math.round(focus.dot(up)/texel)*texel;
    // Full-farm shadows are small on screen. Refresh that replay-wide map at
    // roughly six times a second and keep the original local update cadence.
    const shadowFrame = wide ? Math.floor(performance.now()/168) : -1;
    if (x === lastX && y === lastY && wide === wideShadow && shadowFrame === lastShadowFrame) return false;
    if (wide !== wideShadow) {
      Object.assign(sun.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent,far:wide?lightDistance*2.1:130});
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.autoUpdate = !wide;
      sun.shadow.normalBias = wide ? .045 : .006;
      // Preserve parcel contrast and give the farther ridges aerial perspective.
      scene.fog.near = wide ? 260 : 160;
      scene.fog.far = wide ? 920 : 780;
      wideShadow = wide;
    }
    lastShadowFrame = shadowFrame;
    lastX = x;
    lastY = y;
    sun.target.position.copy(right).multiplyScalar(x).addScaledVector(up, y);
    sun.position.copy(sun.target.position).addScaledVector(keyDirection,lightDistance);
    sun.shadow.needsUpdate = true;
    return true;
  }
  updateLightFocus(new THREE.Vector3(0, 1, 4));
  return {reflectionScene, updateLightFocus};
}

function fadeTexture(shadow = false) {
  const size = shadow ? 64 : 128;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x + .5) / size;
    const v = (y + .5) / size;
    const radius = Math.hypot((u - .5) * 2, (v - .5) * 2);
    const alpha = shadow ? Math.max(0, Math.exp(-radius * radius * 4) - .018) * .14 :
      Math.min(1, v * 7, (1 - v) * 7) * .62;
    const offset = (y * size + x) * 4;
    pixels.set(shadow ? [53, 70, 58, Math.round(alpha * 255)] : [255, 255, 255, Math.round(alpha * 255)], offset);
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const surfaceLoader = new THREE.TextureLoader();
const textureRoot = new URL('../assets/farm/',import.meta.url);
const parcelColors = [0xb5a48c,0x9a9278,0xc0ad92,0xa59071,0xaa9a81,0xb7a689];

function loadFieldTextures(name) {
  const map = surfaceLoader.load(new URL(name+'-color.webp',textureRoot).href);
  const bumpMap = surfaceLoader.load(new URL(name+'-bump.webp',textureRoot).href);
  map.colorSpace = THREE.SRGBColorSpace;
  for (const texture of [map,bumpMap]) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
  }
  return {map,bumpMap};
}

function makeFieldSurface(plot, landTexture, index) {
  const [farLeft,farRight,nearRight,nearLeft] = plot.polygon;
  const farmSoil = plot.stage === 'empty';
  const geometry = new THREE.PlaneGeometry(1,1,36,14).rotateX(-Math.PI/2);
  const {position,uv} = geometry.attributes;
  const colors = new THREE.Float32BufferAttribute(position.count*3,3);
  const width = (distance(farLeft,farRight)+distance(nearLeft,nearRight))/2;
  const length = (distance(farLeft,nearLeft)+distance(farRight,nearRight))/2;
  const drySoil = new THREE.Color(parcelColors[index%parcelColors.length]);
  const rowTint = new THREE.Color(farmSoil ? 0xd6b998 : 0x969679);
  const tint = new THREE.Color();
  const sample = farmSoil ? 11 : 3.1;
  for (let i=0; i<position.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    const edgeA = mixPoint(nearLeft,farLeft,v);
    const edgeB = mixPoint(nearRight,farRight,v);
    const {x,z} = mixPoint(edgeA,edgeB,u);
    const margin = THREE.MathUtils.smoothstep(Math.min(u,1-u,v,1-v),0,.11);
    const furrow = Math.sin(u*(farmSoil ? 11.0 : 6.0)*Math.PI*2+.36*Math.sin(v*9))*margin;
    const textureVariation = Math.sin(x*.73+z*.67)*Math.cos(z*.57-x*.65);
    tint.copy(drySoil).lerp(rowTint,(.42+furrow*.24)*margin).multiplyScalar(.91+.085*textureVariation+.065*margin);
    colors.setXYZ(i,tint.r,tint.g,tint.b);
    position.setXYZ(i,x,.015+margin*.032+furrow*.014,z);
    uv.setXY(i,u*width/sample+index*.291,v*length/sample);
  }
  geometry.setAttribute('color',colors);
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({
    ...landTexture, vertexColors:true, roughness:.95, bumpScale:farmSoil ? .15 : .11,
  });
  return new THREE.Mesh(geometry,material);
}

function addLandscape(scene, nativeObjects) {
  const soil = loadFieldTextures('soil');
  const meadow = loadFieldTextures('meadow');
  const nearParcels = Math.max(...mapCorners.map(point=>point.z));
  const valley = createValleyLandscape(scene,{bounds,overviewCenter,nearParcels,nativeObjects});
  const buildings = addFarmBuildings(scene,valley.serviceYard,valley.roadZ,soil,nativeObjects?.Buildings);

  const cue = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 25), new THREE.MeshBasicMaterial({
    color: 0x78bc90, map: fadeTexture(), transparent: true, depthWrite: false,
  }));
  cue.rotation.x = -Math.PI / 2;
  cue.position.set(0, .014, -8.5);
  cue.name = 'Mint approach guidance';
  scene.add(cue);

  const beds = new Map();
  const selectionInk = new THREE.MeshBasicMaterial({color:0x5f9c78,side:THREE.DoubleSide});
  for (const [index,plot] of plots.entries()) {
    const outline = plot.polygon.map(({x,z})=>new THREE.Vector2(x,-z));
    const bed = makeFieldSurface(plot,plot.stage === 'empty' ? soil : meadow,index);
    bed.receiveShadow = true;
    bed.name = plot.id + ' orchard bed';
    scene.add(bed);

    const {center} = farmFields[plot.id];
    const inside = plot.polygon.map(point => {
      const fraction = Math.min(.17, .55 / distance(point,center));
      const shifted = mixPoint(point,center,fraction);
      return new THREE.Vector2(shifted.x,-shifted.z);
    });
    const edge = new THREE.Shape(outline);
    edge.holes.push(new THREE.Path(inside));
    const selection = new THREE.Mesh(new THREE.ShapeGeometry(edge).rotateX(-Math.PI/2),selectionInk);
    selection.position.y = .071;
    selection.visible = false;
    scene.add(selection);
    beds.set(plot.id,{bed,selection});
  }
  return {...valley,beds,buildings};
}

function foliageGeometry(seed, count, leafSize, edgeCount) {
  const random = randomSequence(seed);
  const positions = [];
  const normals = [];
  const colors = [];
  const matrix = new THREE.Matrix4();
  const rotation = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const origin = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const point = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const light = new THREE.Color(0x8b9d56);
  const sage = new THREE.Color(0x3c562b);
  const tint = new THREE.Color();
  // A rounded 20cm leaf with a folded midrib and a softly curled, asymmetric rim.
  // Share the rim normals so the curved surface stays soft under the studio key.
  const leaf = [0, .10, .020];
  const triangles = [];
  for (let edge = 0; edge < edgeCount; edge++) {
    const angle = edge / edgeCount * Math.PI * 2;
    const y = .10 * (1 - Math.cos(angle));
    leaf.push(.045 * Math.sin(angle) * (.92 + .08 * Math.cos(angle)), y,
      .014 * (y / .20) ** 2 + .004 * Math.sin(angle) * Math.sin(angle / 2));
    triangles.push(0, edge + 1, (edge + 1) % edgeCount + 1);
  }
  const template = new THREE.BufferGeometry();
  template.setAttribute('position', new THREE.Float32BufferAttribute(leaf, 3));
  template.setIndex(triangles);
  template.computeVertexNormals();
  const leafPositions = template.attributes.position;
  const leafNormals = template.attributes.normal;
  for (let index = 0; index < count; index++) {
    const bearing = random() * Math.PI * 2;
    const vertical = random() * 2 - 1;
    const reach = Math.cbrt(random());
    const radius = Math.sqrt(1 - vertical * vertical) * reach;
    const lobe = 1 + .12 * Math.sin(bearing * 5 + vertical * 3);
    origin.set(Math.cos(bearing) * radius * 1.27 * lobe,
      2.55 + vertical * reach * 1.14, Math.sin(bearing) * radius * 1.20 * lobe);
    euler.set((random() - .5) * Math.PI, bearing + random() * 2, (random() - .5) * Math.PI);
    rotation.setFromEuler(euler);
    scale.setScalar((.80 + random() * .30) * leafSize);
    matrix.compose(origin, rotation, scale);
    tint.copy(sage).lerp(light,.24+random()*.66).multiplyScalar(.90+random()*.12);
    for (const vertex of triangles) {
      point.fromBufferAttribute(leafPositions, vertex).applyMatrix4(matrix);
      normal.fromBufferAttribute(leafNormals, vertex).applyQuaternion(rotation);
      positions.push(point.x, point.y, point.z);
      normals.push(normal.x, normal.y, normal.z);
      const shading = vertex === 0 ? 1 : .98;
      colors.push(tint.r * shading, tint.g * shading, tint.b * shading);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  template.dispose();
  return geometry;
}

function addOrchard(scene) {
  const random = randomSequence(82277);
  const trees = [];
  const rows = [];
  const canopyTints = [0xd2d6be,0xf1ead6,0xd8d3aa,0xcbe0d3,0xe5d8bc,0xd5dfc1].map(hex=>new THREE.Color(hex));
  for (const [index,plot] of plots.entries()) {
    if (plot.stage === 'empty') continue;
    const passes = [1,4,7,10,13,16,20].map(row=>laneEnds(plot,(row-1)/19));
    for (let row = 0; row < passes.length - 1; row++) {
      const a = mixPoint(passes[row].near,passes[row+1].near,.5);
      const b = mixPoint(passes[row].far,passes[row+1].far,.5);
      const length = distance(a,b);
      const spacing = distance(passes[row].near,passes[row+1].near);
      const canopyScale = Math.min(1,spacing/2.5);
      const group = [];
      for (let offset = 2.5; offset < length - 2; offset += 5.3) {
        const point = mixPoint(a,b,offset/length);
        const tree = {x:point.x+(random()-.5)*.22,z:point.z+(random()-.5)*.30,
          scale:canopyScale*(.80+random()*.34),angle:random()*Math.PI*2,
          color:canopyTints[index%canopyTints.length].clone().multiplyScalar(.76+random()*.3)};
        trees.push(tree);
        group.push(tree);
      }
      rows.push(group);
    }
  }
  for (const side of [-1, 1]) {
    const group = [];
    for (let z = 13; z >= -13; z -= 5.2) {
      if (fieldAt(side*10.8,z)) continue;
      const tree = {x: side * 10.8, z, scale: .96 + random() * .08, angle: random() * 7};
      trees.push(tree);
      group.push(tree);
    }
    rows.push(group);
  }

  const leafMaterial = new THREE.MeshStandardMaterial({vertexColors: true, roughness: .96, side: THREE.DoubleSide});
  leafMaterial.shadowSide = THREE.FrontSide;
  const geometries = [
    foliageGeometry(711, 2000, 1, 10),
    foliageGeometry(711, 680, 1.45, 8),
    foliageGeometry(711, 220, 2, 6),
    foliageGeometry(711, 81, 2.7, 5),
    foliageGeometry(711, 35, 3.5, 4),
  ];
  const levels = [0,15,38,78,155];
  let batches = 0;
  for (const row of rows) for (let start = 0; start < row.length; start += 8) {
    const chunk = row.slice(start,start+8);
    const center = chunk.reduce((sum, tree) => sum + tree.z, 0) / chunk.length;
    const x = chunk[0].x;
    const lod = new THREE.LOD();
    lod.position.set(x, 0, center);
    const items = chunk.map(tree => ({...tree, x: tree.x - x, z: tree.z - center}));
    for (let level = 0; level < geometries.length; level++) {
      const leaves = instanced(geometries[level], leafMaterial, items, level < 2);
      leaves.name = 'Individual orchard leaves';
      lod.addLevel(leaves, levels[level], .16);
      batches++;
    }
    scene.add(lod);
  }

  const trunks = [];
  const limbs = [];
  const yAxis = new THREE.Vector3(0, 1, 0);
  const target = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const rotation = new THREE.Euler();
  for (const tree of trees) {
    trunks.push({...tree, y: .88 * tree.scale, sx: .115 * tree.scale, sy: 1.80 * tree.scale, sz: .115 * tree.scale});
    for (let branch = 0; branch < 5; branch++) {
      const angle = tree.angle + branch * 2.399;
      const baseHeight = 1.15 + branch * .13;
      target.set(Math.cos(angle) * (.57 + branch * .06), 2.15 + branch * .13, Math.sin(angle) * .68);
      direction.copy(target).sub(new THREE.Vector3(0, baseHeight, 0));
      const length = direction.length();
      quaternion.setFromUnitVectors(yAxis, direction.normalize());
      rotation.setFromQuaternion(quaternion);
      limbs.push({x: tree.x + target.x * tree.scale / 2, y: (baseHeight + target.y) * tree.scale / 2,
        z: tree.z + target.z * tree.scale / 2, sx: .047 * tree.scale, sy: length * tree.scale, sz: .047 * tree.scale,
        pitch: rotation.x, angle: rotation.y, roll: rotation.z});
    }
  }
  const branchGeometry = new THREE.CylinderGeometry(.62, 1, 1, 7, 1);
  const bark = surface(0x665944);
  scene.add(instanced(branchGeometry, bark, trunks));
  scene.add(instanced(branchGeometry, bark, limbs));
  const contacts = trees.map(tree => ({x: tree.x, z: tree.z, y: .017, sx: 3.5 * tree.scale, sy: 3.5 * tree.scale, angle: tree.angle}));
  const contactGeometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  // Plane geometry lies in XZ, so its scale uses the horizontal X/Z axes.
  for (const contact of contacts) {
    contact.sz = contact.sy;
    contact.sy = 1;
  }
  scene.add(instanced(contactGeometry, new THREE.MeshBasicMaterial({
    map: fadeTexture(true), transparent: true, depthWrite: false,
  }), contacts, false));
  // Preserve a readable 45° silhouette in the farm overview, where the finest
  // canopy LODs no longer cast individual leaf-map shadows.
  const distantShadows = trees.map(tree=>({x:tree.x+.92*tree.scale,z:tree.z-.67*tree.scale,y:.013,
    sx:4.7*tree.scale,sz:2.5*tree.scale,angle:.63}));
  scene.add(instanced(contactGeometry,new THREE.MeshBasicMaterial({
    map:fadeTexture(true),transparent:true,depthWrite:false,color:0x716648,
  }),distantShadows,false));
  return {treeCount: trees.length, canopyBatches: batches, canopyTrianglesPerTree: geometries.map(geometry => geometry.attributes.position.count / 3)};
}

function addFieldEntries(scene) {
  const disk = new THREE.CylinderGeometry(.21, .21, .028, 24);
  const post = new THREE.CylinderGeometry(.034, .043, .42, 10);
  const mint = surface(0x93c6ad);
  const marker = surface(0xc7d7c4);
  for (const id of Object.keys(operationalStages)) {
    const field = farmFields[id];
    const indicator = new THREE.Mesh(disk, mint);
    indicator.position.set(field.entry.x, .03, field.entry.z);
    indicator.name = field.id + ' entry';
    scene.add(indicator);
    for (const xOffset of [-.7,.7]) {
      const stem = new THREE.Mesh(post, marker);
      stem.position.set(field.entry.x + xOffset,.21,field.entry.z + .87);
      stem.castShadow = true;
      scene.add(stem);
    }
  }
}

export function createFarmWorld(scene, nativeObjects) {
  const lighting = addLighting(scene);
  const {beds,buildings,heightAt,...landscape} = addLandscape(scene,nativeObjects);
  const orchard = addOrchard(scene);
  addFieldEntries(scene);
  const empty = new THREE.Color(0xd3bb9e);
  const planted = new THREE.Color(0xfff9ef);
  const selected = new THREE.Color(0xe5fbd7);
  let fieldStates;
  let selectedField;
  function updateFields(records = fieldStates) {
    fieldStates = records;
    for (const plot of plots) {
      const record = records?.find(field => field.id === plot.id) ?? plot;
      const {bed,selection} = beds.get(plot.id);
      selection.visible = plot.id === selectedField;
      bed.material.color.copy(selection.visible ? selected : record.stage === 'empty' ? empty : planted);
    }
  }
  function selectField(id) {
    if (id === selectedField) return;
    selectedField = id;
    updateFields();
  }
  updateFields();
  scene.userData.orchard = orchard;
  return {
    ...lighting, ...landscape, fields:farmFields, getRoutePoints, updateFields, selectField, fieldAt,
    groundHeight:heightAt ?? groundHeight,
    canAccess(x,z,clearance = 0) {
      return !buildings.some(building=>
        Math.abs(x-building.x)<building.halfWidth+clearance &&
        Math.abs(z-building.z)<building.halfDepth+clearance);
    },
    bounds, overviewCenter,
    orchard,
  };
}
