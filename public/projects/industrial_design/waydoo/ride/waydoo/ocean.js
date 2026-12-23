import * as THREE from 'three';

const seaLevel = 0;
const wakeSamples = 22;
const studioWaveScale = .18;
const duskDefaults = {
  zenithColorLinear: [.063, .039, .158],
  horizonColorLinear: [.125, .131, .260],
  twilightColorLinear: [.46, .245, .307],
  cloudColorLinear: [.080, .066, .154],
};
const duskFixtures = {
  product: {sunDirection: [.591, .191, .784], intensityLux: 6900, temperatureK: 4900, radiance: 290},
  ride: {sunDirection: [.558, .375, .740], intensityLux: 12400, temperatureK: 4700, radiance: 810},
};
export const oceanSun = new THREE.Vector3().fromArray(duskFixtures.ride.sunDirection).normalize();
const waves = [
  [1, .25, .115, 16], [.85, .62, .077, 8.6], [-.25, 1, .071, 11.2],
  [.55, -.82, .036, 4.1], [-.92, .38, .026, 2.7], [1, -.32, .019, 1.9],
  [.26, -.96, .013, 1.28], [-.67, -.74, .008, .91],
].map(([x, z, amplitude, wavelength]) => {
  const k = 2 * Math.PI / wavelength;
  const length = Math.hypot(x, z);
  return { x: x / length, z: z / length, amplitude: amplitude * .55, k, frequency: Math.sqrt(9.81 * k) };
});

export function sampleOcean(x, z, seconds, result, scale = 1) {
  result.height = seaLevel;
  result.slopeX = 0;
  result.slopeZ = 0;
  for (const wave of waves) {
    const phase = wave.k * (wave.x * x + wave.z * z) - wave.frequency * seconds;
    result.height += scale * wave.amplitude * Math.sin(phase);
    const slope = scale * wave.amplitude * wave.k * Math.cos(phase);
    result.slopeX += wave.x * slope;
    result.slopeZ += wave.z * slope;
  }
  return result;
}

const heightField = `
  uniform float time;
  uniform float waveScale;
  uniform vec4 waves[${waves.length}];
  vec3 waveState(vec2 p) {
    vec3 state = vec3(0.0);
    for (int i = 0; i < ${waves.length}; ++i) {
      vec4 wave = waves[i];
      float phase = dot(wave.xy, p) * wave.w - sqrt(9.81 * wave.w) * time;
      state.x += wave.z * sin(phase);
      state.yz += wave.xy * (wave.z * wave.w * cos(phase));
    }
    return state * waveScale;
  }
`;

const wakeField = `
  uniform vec2 craft, wakeHeading;
  uniform float wakeSpeed, hullContact;
  uniform vec4 trail[${wakeSamples}];
  uniform float trailContact[${wakeSamples}];
  uniform int trailCount;

  // Height and slope of a crest with displaced water on either side.
  vec2 pressureProfile(float q) {
    float g = exp(-q * q);
    return vec2((1.0 - 2.0 * q * q) * g, q * (4.0 * q * q - 6.0) * g);
  }

  vec3 displacedWater(vec2 p) {
    vec2 offset = p - craft;
    if (dot(offset, offset) > 6400.0) return vec3(0.0);
    vec3 adjustment = vec3(0.0);
    if (wakeSpeed > .65 && dot(offset, offset) < 16.0) {
      vec2 across = vec2(wakeHeading.y, -wakeHeading.x);
      float side = dot(offset, across);
      float along = dot(offset, wakeHeading);
      float wing = exp(-side * side * 1.65);
      float point = mix(1.09, .98, hullContact) - abs(side) * .62;
      vec2 bow = pressureProfile((along - point) / .52);
      float force = (.052 + .145 * hullContact) * smoothstep(.65, 5.4, wakeSpeed);
      adjustment.x = force * wing * bow.x;
      adjustment.yz = force * wing * (bow.y / .52 * (wakeHeading + sign(side) * .62 * across)
        - 3.3 * side * bow.x * across);
    }
    float closest = 1e8;
    vec2 error = vec2(0.0);
    float age = 0.0;
    float speed = 0.0;
    float contact = 0.0;
    float alongEdge = 0.0;
    vec2 ageSlope = vec2(0.0);
    vec2 contactSlope = vec2(0.0);
    for (int i = 1; i < ${wakeSamples}; ++i) {
      if (i >= trailCount) break;
      vec4 a = trail[i - 1], b = trail[i];
      vec2 segment = b.xy - a.xy;
      float length2 = dot(segment, segment);
      if (length2 < .002) continue;
      float t = dot(p - a.xy, segment) / length2;
      float progress = clamp(t, 0.0, 1.0);
      vec2 away = p - (a.xy + progress * segment);
      float distance2 = dot(away, away);
      if (distance2 >= closest) continue;
      float edge = length(segment) * abs(t - progress);
      closest = distance2;
      error = away;
      age = time - mix(a.z, b.z, progress);
      speed = mix(a.w, b.w, progress);
      contact = mix(trailContact[i - 1], trailContact[i], progress);
      alongEdge = edge;
      vec2 pathSlope = (t > 0.0 && t < 1.0) ? segment / length2 : vec2(0.0);
      ageSlope = (a.z - b.z) * pathSlope;
      contactSlope = (trailContact[i] - trailContact[i - 1]) * pathSlope;
    }
    if (age > 0.0 && age < 4.5 && closest < 145.0) {
      float distanceToTrack = sqrt(closest);
      float spreadSpeed = mix(1.22, 1.85, contact);
      float spread = .43 + age * spreadSpeed;
      float width = .44 + .095 * age;
      float primary = (distanceToTrack - spread) / width;
      float secondary = (distanceToTrack - spread * .58) / (width * .84);
      vec2 crest = pressureProfile(primary);
      vec2 following = pressureProfile(secondary);
      float taper = (1.0 - smoothstep(2.1, 4.5, age)) * exp(-alongEdge * alongEdge * .52);
      if (trailCount == ${wakeSamples}) {
        taper *= 1.0 - smoothstep(.70, 1.0, age / max(.35, time - trail[trailCount - 1].z));
      }
      float force = (.091 + .156 * contact) * smoothstep(.6, 5.0, speed) * exp(-age * .44) * taper;
      vec2 radial = error / max(.014, distanceToTrack);
      vec2 spreadSlope = spreadSpeed * ageSlope + age * .63 * contactSlope;
      vec2 widthSlope = .095 * ageSlope;
      adjustment.x += force * (crest.x + .44 * following.x);
      adjustment.yz += force / width * (crest.y * (radial - spreadSlope - primary * widthSlope)
        + .44 / .84 * following.y * (radial - .58 * spreadSlope - secondary * .84 * widthSlope));
    }
    return adjustment;
  }
`;

const smooth = THREE.MathUtils.smoothstep;
const lerp = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;

function pressureHeight(q) {
  return (1 - 2 * q * q) * Math.exp(-q * q);
}

// The particle and hull probes use the same moving surface as the vertices.
function wakeHeight(x, z, seconds, craft, heading, wakeSpeed, hullContact, trail, contacts, count) {
  const dx = x - craft.x, dz = z - craft.y;
  const offset2 = dx * dx + dz * dz;
  if (offset2 > 6400) return 0;
  let height = 0;
  if (wakeSpeed > .65 && offset2 < 16) {
    const side = dx * heading.y - dz * heading.x;
    const along = dx * heading.x + dz * heading.y;
    const point = lerp(1.09, .98, hullContact) - Math.abs(side) * .62;
    height = (.052 + .145 * hullContact) * smooth(wakeSpeed, .65, 5.4) *
      Math.exp(-side * side * 1.65) * pressureHeight((along - point) / .52);
  }
  let closest = 145;
  let age = 0, speed = 0, contact = 0, alongEdge = 0;
  for (let i = 1; i < count; i++) {
    const a = trail[i - 1], b = trail[i];
    const sx = b.x - a.x, sz = b.y - a.y;
    const length2 = sx * sx + sz * sz;
    if (length2 < .002) continue;
    const t = ((x - a.x) * sx + (z - a.y) * sz) / length2;
    const progress = clamp(t, 0, 1);
    const ex = x - a.x - progress * sx, ez = z - a.y - progress * sz;
    const distance2 = ex * ex + ez * ez;
    if (distance2 >= closest) continue;
    closest = distance2;
    age = seconds - lerp(a.z, b.z, progress);
    speed = lerp(a.w, b.w, progress);
    contact = lerp(contacts[i - 1], contacts[i], progress);
    alongEdge = Math.sqrt(length2) * Math.abs(t - progress);
  }
  if (age <= 0 || age >= 4.5) return height;
  const distance = Math.sqrt(closest);
  const spread = .43 + age * lerp(1.22, 1.85, contact);
  const width = .44 + .095 * age;
  let taper = (1 - smooth(age, 2.1, 4.5)) * Math.exp(-alongEdge * alongEdge * .52);
  if (count === wakeSamples) {
    taper *= 1 - smooth(age / Math.max(.35, seconds - trail[count - 1].z), .70, 1);
  }
  const force = (.091 + .156 * contact) * smooth(speed, .6, 5.0) * Math.exp(-age * .44) * taper;
  return height + force * (pressureHeight((distance - spread) / width) +
    .44 * pressureHeight((distance - spread * .58) / (width * .84)));
}

const skyLighting = `
  uniform bool offshoreDay;
  uniform vec3 duskSun;
  uniform vec3 duskSunColor;
  uniform float duskSunStrength;
  uniform vec3 duskZenith;
  uniform vec3 duskHorizon;
  uniform vec3 duskTwilight;
  uniform vec3 duskCloud;
  uniform float duskRadiance;
  uniform vec3 moonDirection, moonColor;
  uniform float moonPower;
`;

const waterNoise = `
  float hashCell(vec2 cell) {
    vec3 key = fract(cell.xyx * vec3(.1031, .1030, .0973));
    key += dot(key, key.yzx + 33.33);
    return fract((key.x + key.y) * key.z);
  }

  float noise2(vec2 p) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    float south = mix(hashCell(cell), hashCell(cell + vec2(1.0, 0.0)), f.x);
    float north = mix(hashCell(cell + vec2(0.0, 1.0)), hashCell(cell + vec2(1.0)), f.x);
    return mix(south, north, f.y);
  }
`;

const atmosphere = `
  ${skyLighting}
  uniform sampler2D moonMap;
  uniform float moonRadius;
  float cloudHash(vec2 cell) {
    return fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
  }

  float cloudNoise(vec2 point) {
    vec2 cell = floor(point), f = fract(point);
    vec2 w = f * f * (3.0 - 2.0 * f);
    return mix(mix(cloudHash(cell), cloudHash(cell + vec2(1.0, 0.0)), w.x),
               mix(cloudHash(cell + vec2(0.0, 1.0)), cloudHash(cell + vec2(1.0)), w.x), w.y);
  }

  vec3 offshoreSky(vec3 ray) {
    float h = max(0.0, ray.y);
    float towardSun = max(0.0, dot(ray, duskSun));
    vec3 sky = mix(duskHorizon, duskZenith, smoothstep(.032, .76, h));
    float horizonHaze = exp(-h * 19.0) * (.46 + .18 * towardSun);
    sky = mix(sky, duskTwilight, horizonHaze);
    vec2 lowPoint = ray.xz * vec2(4.1, 6.35) / (.26 + h) + vec2(9.15, -12.1);
    float shear = cloudNoise(lowPoint * .42 + vec2(7.82, 3.17)) - .5;
    lowPoint += vec2(.77, .46) * shear;
    float bank = .57 * cloudNoise(lowPoint) + .30 * cloudNoise(lowPoint * 2.08 + 10.3)
      + .13 * cloudNoise(lowPoint * 4.6 - 6.4);
    float deck = smoothstep(.018, .10, h) * (1.0 - smoothstep(.36, .93, h));
    float cloudCover = smoothstep(.38, .71, bank) * deck;
    float crown = smoothstep(.48, .77, bank + .071 * towardSun);
    vec3 cloud = mix(duskCloud * vec3(.57, .65, .74), duskCloud, crown);
    sky = mix(sky, cloud, .78 * cloudCover);
    sky += duskSunColor * duskSunStrength * (.104 * pow(towardSun, 11.0) + .43 * pow(towardSun, 190.0));
    vec3 below = duskHorizon * mix(.29, .88, exp(min(ray.y, .0) * 21.0));
    return mix(below, sky, smoothstep(-.004, .002, ray.y)) * duskRadiance;
  }

  // Ported from the Unreal dusk material, with Y as up on the web.
  vec3 duskSky(vec3 ray) {
    float h = max(0.0, ray.y);
    vec3 color = mix(duskHorizon, duskZenith, smoothstep(0.0, .63, h));
    vec2 azimuth = ray.xz + .0001;
    vec2 sunAzimuth = duskSun.xz;
    float sunFacing = clamp(dot(azimuth, sunAzimuth) /
      max(.000001, length(azimuth) * length(sunAzimuth)) * .5 + .5, 0.0, 1.0);
    float glow = exp(-h * 14.0) * (.23 + .65 * pow(sunFacing, 3.0));
    color = mix(color, duskTwilight, glow);
    float cloudAmount = 0.0;
    if (h > .014) {
      vec2 p = ray.xz * vec2(3.2, 6.1) / (.19 + h) + vec2(11.0, 2.7);
      float veil = .62 * cloudNoise(p) + .25 * cloudNoise(p * 2.1 + 31.0)
        + .13 * cloudNoise(p * 4.5 - 17.0);
      cloudAmount = smoothstep(.44, .73, veil) * smoothstep(.014, .09, h) * exp(-h * 2.4);
      color = mix(color, duskCloud, cloudAmount * .68);
    }
    if (moonPower > 0.0 && dot(ray, moonDirection) > .98) {
      vec3 side = normalize(cross(moonDirection, vec3(0.0, 1.0, 0.0)));
      vec3 up = cross(side, moonDirection);
      vec2 disk = vec2(dot(ray, side), dot(ray, up)) / moonRadius;
      float r2 = dot(disk, disk);
      color += moonColor * moonPower * .018 * exp(-r2 * .13);
      if (r2 < 1.02) {
        float front = sqrt(max(0.0, 1.0 - r2));
        vec2 uv = vec2(.5 + atan(disk.x, max(.00001, front)) / 6.283185,
          .5 + asin(clamp(disk.y, -1.0, 1.0)) / 3.141593);
        vec3 albedo = texture2D(moonMap, uv).rgb;
        float phase = clamp(dot(vec3(disk, front), vec3(-.23, .16, .96)) + .28, 0.0, 1.0);
        color += moonColor * albedo * phase * moonPower * (1.0 - smoothstep(.96, 1.01, r2)) * (1.0 - .55 * cloudAmount);
      }
    }
    vec3 below = mix(vec3(.018, .028, .068), duskHorizon * .70, exp(min(.002, ray.y) * 32.0));
    return mix(below, color, smoothstep(-.003, .002, ray.y)) * duskRadiance;
  }
`;

function createSky(lighting) {
  const material = new THREE.ShaderMaterial({
    uniforms: lighting,
    depthWrite: false,
    side: THREE.BackSide,
    vertexShader: `
      varying vec3 skyDirection;
      void main() {
        skyDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      ${atmosphere}
      varying vec3 skyDirection;
      void main() {
        vec3 ray = normalize(skyDirection);
        gl_FragColor = vec4(offshoreDay ? offshoreSky(ray) : duskSky(ray), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(3500, 36, 20), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

function colorVector(value, fallback) {
  return new THREE.Vector3().fromArray(value ?? fallback);
}

function duskProfile(dusk = {}, mode) {
  const fallback = duskFixtures[mode];
  const temperature = dusk.temperatureK ?? fallback.temperatureK;
  const warmth = THREE.MathUtils.clamp((6500 - temperature) / 4100, 0, 1);
  const lux = Math.max(0, dusk.intensityLux ?? fallback.intensityLux);
  return {
    offshoreDay: mode === 'ride',
    duskSun: colorVector(dusk.sunDirection, fallback.sunDirection).normalize(),
    duskSunColor: colorVector(dusk.sunColorLinear, [1, 1 - .45 * warmth, 1 - .76 * warmth]),
    duskSunStrength: Math.min(2, Math.sqrt(lux / fallback.intensityLux)),
    duskZenith: colorVector(dusk.zenithColorLinear, duskDefaults.zenithColorLinear),
    duskHorizon: colorVector(dusk.horizonColorLinear, duskDefaults.horizonColorLinear),
    duskTwilight: colorVector(dusk.twilightColorLinear, duskDefaults.twilightColorLinear),
    duskCloud: colorVector(dusk.cloudColorLinear, duskDefaults.cloudColorLinear),
    moonDirection: colorVector(dusk.moon?.direction, [0, 1, 0]),
    moonColor: colorVector(dusk.moon?.colorLinear, [1, 1, 1]),
    moonRadius: dusk.moon?.sinRadius ?? .02,
    moonPower: dusk.moon?.radiance ?? 0,
    // Browser exposure uses a different numerical scale than the Unreal camera.
    duskRadiance: (dusk.radiance ?? fallback.radiance) / fallback.radiance,
  };
}

function waterProfile(input) {
  return {
    albedo: new THREE.Vector3().fromArray(input.albedo),
    extinction: new THREE.Vector3().fromArray(input.extinctionPerCm).multiplyScalar(100),
    depth: input.seabedDepthMetres,
    ior: input.ior,
    roughness: input.roughness,
    motion: input.motion,
  };
}

function waterGeometry() {
  const geometry = new THREE.PlaneGeometry(2, 2, 200, 200);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.getAttribute('position');
  const distance = n => 19 * n + 25 * n ** 3 + Math.sign(n) * 2860 * Math.abs(n) ** 8;
  for (let i = 0; i < position.count; i++) position.setXYZ(i, distance(position.getX(i)), 0, distance(position.getZ(i)));
  return geometry;
}

export function createOcean(renderer, {water, rideWater, dusk, rideDusk, moonTexture}) {
  const productSky = duskProfile(dusk, 'product');
  const rideSky = duskProfile(rideDusk, 'ride');
  const productLighting = {value: false};
  const lighting = {
    productLighting,
    moonMap: {value: moonTexture},
    ...Object.fromEntries(Object.entries(rideSky).map(([name, value]) => [name, {value}])),
  };
  function useSky(profile) {
    for (const [name, value] of Object.entries(profile)) lighting[name].value = value;
  }
  const profiles = {
    product: waterProfile(water.product),
    ride: waterProfile({...water.ride, ...rideWater}),
  };
  const sky = createSky(lighting);
  const targetType = renderer.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const envScene = new THREE.Scene();
  const envSky = new THREE.Mesh(new THREE.SphereGeometry(6, 28, 16), sky.material);
  envScene.add(envSky);
  const pmrem = new THREE.PMREMGenerator(renderer);
  function captureSky(profile) {
    useSky(profile);
    const cube = new THREE.WebGLCubeRenderTarget(384, {type: targetType});
    new THREE.CubeCamera(.1, 12, cube).update(renderer, envScene);
    return cube;
  }
  const rideSkyCube = captureSky(rideSky);
  const productSkyCube = captureSky(productSky);
  const environment = pmrem.fromCubemap(rideSkyCube.texture);
  const productEnvironment = pmrem.fromCubemap(productSkyCube.texture);
  useSky(rideSky);
  envSky.geometry.dispose();
  pmrem.dispose();
  const skyMap = {value: rideSkyCube.texture};
  envSky.material.dispose();
  sky.material = new THREE.ShaderMaterial({
    uniforms: {...lighting, skyMap}, side: THREE.BackSide, depthWrite: false,
    vertexShader: `
      varying vec3 skyRay;
      void main() {
        skyRay = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      ${atmosphere}
      uniform samplerCube skyMap;
      varying vec3 skyRay;
      void main() {
        vec3 ray = normalize(skyRay);
        vec3 radiance = textureCube(skyMap, ray).rgb;
        if (moonPower > 0.0 && dot(ray, moonDirection) > .996) radiance = duskSky(ray);
        gl_FragColor = vec4(radiance, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const screenSize = new THREE.Vector2();
  const behindWater = new THREE.WebGLRenderTarget(1, 1, {
    type: targetType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType),
  });
  const copyMaterial = new THREE.ShaderMaterial({
    uniforms: {sceneColor: {value: behindWater.texture}, sceneDepth: {value: behindWater.depthTexture}},
    depthFunc: THREE.AlwaysDepth,
    vertexShader: `
      varying vec2 screenUv;
      void main() {
        screenUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D sceneColor, sceneDepth;
      varying vec2 screenUv;
      void main() {
        gl_FragDepth = texture2D(sceneDepth, screenUv).r;
        gl_FragColor = texture2D(sceneColor, screenUv);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const copyScene = new THREE.Scene();
  const copyQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copyMaterial);
  copyQuad.frustumCulled = false;
  copyScene.add(copyQuad);
  const screenCamera = new THREE.Camera();

  const trail = Array.from({length: wakeSamples}, () => new THREE.Vector4());
  const trailContact = new Float32Array(wakeSamples);
  const wakeHeading = new THREE.Vector2(0, 1);
  const lamps = {
    lampPositions: {value: [new THREE.Vector3(), new THREE.Vector3()]},
    lampDirections: {value: [new THREE.Vector3(), new THREE.Vector3()]},
    lampColors: {value: [new THREE.Color(), new THREE.Color()]},
    lampCandela: {value: new Float32Array(2)},
    lampConeCos: {value: new Float32Array(2)},
  };
  const uniforms = {
    ...lighting,
    ...lamps,
    skyMap,
    time: {value: 0},
    waveScale: {value: 1},
    waves: {value: waves.map(wave => new THREE.Vector4(wave.x, wave.z, wave.amplitude, wave.k))},
    craft: {value: new THREE.Vector2()},
    wakeHeading: {value: wakeHeading},
    wakeSpeed: {value: 0},
    hullContact: {value: 0},
    waterAlbedo: {value: profiles.ride.albedo},
    waterExtinction: {value: profiles.ride.extinction},
    waterIOR: {value: profiles.ride.ior},
    seaDepth: {value: profiles.ride.depth},
    waterRoughness: {value: profiles.ride.roughness},
    rippleScale: {value: profiles.ride.motion},
    sceneColor: {value: behindWater.texture},
    sceneDepth: {value: behindWater.depthTexture},
    screenSize: {value: screenSize},
    inverseProjection: {value: new THREE.Matrix4()},
    shoreElevation: {value: null},
    shoreBounds: {value: new THREE.Vector4()},
    hasShore: {value: false},
    trail: {value: trail},
    trailContact: {value: trailContact},
    trailCount: {value: 0},
    studioReflection: {value: null},
    studioReflectionMatrix: {value: new THREE.Matrix4()},
    studioReflectionTexel: {value: new THREE.Vector2()},
    hasStudioReflection: {value: false},
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      ${heightField}
      ${wakeField}
      uniform bool productLighting;
      varying vec3 waterPoint;
      varying vec3 wave;
      varying vec2 wakeSlope;
      void main() {
        vec3 world = (modelMatrix * vec4(position, 1.0)).xyz;
        vec3 swell = waveState(world.xz);
        vec3 disturbance = productLighting ? vec3(0.0) : displacedWater(world.xz);
        world.y = swell.x + disturbance.x;
        wave = vec3(world.y, swell.yz);
        wakeSlope = disturbance.yz;
        waterPoint = world;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }
    `,
    fragmentShader: `
      ${skyLighting}
      ${waterNoise}
      ${heightField}
      uniform bool productLighting;
      uniform vec2 craft, wakeHeading;
      uniform float wakeSpeed, hullContact;
      uniform samplerCube skyMap;
      uniform vec3 waterAlbedo;
      uniform vec3 waterExtinction;
      uniform float waterIOR;
      uniform float seaDepth;
      uniform float waterRoughness;
      uniform float rippleScale;
      uniform sampler2D sceneColor, sceneDepth;
      uniform vec2 screenSize;
      uniform mat4 inverseProjection;
      uniform sampler2D shoreElevation;
      uniform vec4 shoreBounds;
      uniform bool hasShore;
      uniform vec3 lampPositions[2], lampDirections[2], lampColors[2];
      uniform float lampCandela[2], lampConeCos[2];
      uniform vec4 trail[${wakeSamples}];
      uniform float trailContact[${wakeSamples}];
      uniform int trailCount;
      uniform sampler2D studioReflection;
      uniform mat4 studioReflectionMatrix;
      uniform vec2 studioReflectionTexel;
      uniform bool hasStudioReflection;
      varying vec3 waterPoint;
      varying vec3 wave;
      varying vec2 wakeSlope;

      vec2 rippleSlope(vec2 p, vec2 direction, float frequency, float phase, float strength) {
        float angle = dot(p, direction) * frequency + phase;
        float resolved = 1.0 - smoothstep(.38, 1.84, fwidth(angle));
        return direction * (strength * cos(angle) * resolved);
      }

      vec2 localRipples(vec2 p) {
        vec2 warp = vec2(sin(dot(p, vec2(.64, -.37)) - time * .31),
                        sin(dot(p, vec2(-.28, .93)) + time * .21));
        vec2 current = vec2(sin(dot(p, vec2(1.83, .56)) + warp.y * 1.1),
                           sin(dot(p, vec2(-.76, 1.54)) - warp.x * 1.4));
        p += warp * .084 + current * .082;
        if (offshoreDay) {
          vec2 eddy = vec2(noise2(p * .63 + vec2(time * .17, 8.4)),
                           noise2(p * .81 + vec2(-9.6, -time * .14)));
          p += (eddy - .5) * .71;
        }
        return rippleSlope(p, vec2(.943, .333), 10.8, -time * 2.86 + warp.x * .84, .007)
             + rippleSlope(p, vec2(-.377, .926), 18.7, -time * 3.92 + warp.y * 1.12, .009)
             + rippleSlope(p, vec2(.724, -.690), 32.6, -time * 5.45 + (warp.x + warp.y) * 1.02, .015)
             + rippleSlope(p, vec2(.204, .979), 59.3, -time * 7.28 + warp.x * 1.63, .011)
             + rippleSlope(p, vec2(-.847, .532), 96.1, -time * 9.31 + warp.y * 2.10, .007)
             + rippleSlope(p, vec2(-.985, -.174), 43.9, -time * 6.71 + current.y * 1.5, .010);
      }

      vec4 sampleStudioReflection(vec2 slope, float distanceToEye) {
        vec3 ripple = vec3(slope.x * .30, waterPoint.y * -.64, slope.y * .30);
        vec4 projected = studioReflectionMatrix * vec4(waterPoint + ripple, 1.0);
        if (projected.w <= 0.0) return vec4(0.0);
        vec2 screen = projected.xy / projected.w * .5 + .5;
        if (any(lessThan(screen, vec2(0.0))) || any(greaterThan(screen, vec2(1.0)))) {
          return vec4(0.0);
        }
        vec2 blur = studioReflectionTexel * (.8 + waterRoughness * 7.0
          + smoothstep(4.0, 16.0, distanceToEye) * 2.4);
        vec4 image = texture2D(studioReflection, screen) * .40;
        image += texture2D(studioReflection, screen + blur * vec2(-1.0, 1.0)) * .15;
        image += texture2D(studioReflection, screen + blur * vec2(1.0, 1.0)) * .15;
        image += texture2D(studioReflection, screen + blur * vec2(-1.0, -1.0)) * .15;
        image += texture2D(studioReflection, screen + blur * vec2(1.0, -1.0)) * .15;
        return image;
      }

      vec3 viewPosition(vec2 uv, float depth) {
        vec4 v = inverseProjection * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
        return v.xyz / v.w;
      }

      float interfaceReflectance(float incidence) {
        float transmitted = sqrt(1.0 - (1.0 - incidence * incidence) / (waterIOR * waterIOR));
        float s = (incidence - waterIOR * transmitted) / (incidence + waterIOR * transmitted);
        float p = (waterIOR * incidence - transmitted) / (waterIOR * incidence + transmitted);
        return 0.5 * (s * s + p * p);
      }

      vec3 waterVolume(vec2 uv, float opaqueDepth, vec3 view, vec3 normal) {
        vec3 refracted = refract(-view, normal, 1.0 / waterIOR);
        vec3 flatRay = refract(-view, vec3(0.0, 1.0, 0.0), 1.0 / waterIOR);
        float verticalCos = max(.25, -refracted.y);
        vec3 surfaceView = viewPosition(uv, gl_FragCoord.z);
        vec3 upInView = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
        vec2 offset = (viewMatrix * vec4(refracted - flatRay, 0.0)).xy * (offshoreDay ? .098 : .13);
        vec2 distorted = clamp(uv + offset, vec2(.001), vec2(.999));
        float distortedDepth = texture2D(sceneDepth, distorted).r;
        if (distortedDepth >= gl_FragCoord.z && distortedDepth < .999999) {
          // The displaced lookup is on a different ray. Its depth alone cannot
          // tell whether the sampled object is under the local water interface.
          vec3 path = surfaceView - viewPosition(distorted, distortedDepth);
          vec3 normalInView = (viewMatrix * vec4(normal, 0.0)).xyz;
          if (dot(path, upInView) > .012 && dot(path, normalInView) > .012) {
            uv = distorted;
            opaqueDepth = distortedDepth;
          }
        }
        vec3 daylight = mix(duskZenith, duskHorizon, .62) * duskRadiance;
        float depth = seaDepth;
        vec3 background = vec3(.04) * daylight * exp(-waterExtinction * seaDepth);
        if (opaqueDepth < .999999) {
          depth = max(0.0, dot(surfaceView - viewPosition(uv, opaqueDepth), upInView));
          background = texture2D(sceneColor, uv).rgb;
        }
        // Each RGB band loses light independently over the actual submerged path.
        vec3 transmittance = exp(-waterExtinction * (depth / verticalCos));
        vec3 scattering = waterAlbedo;
        if (offshoreDay) {
          float shelf = 1.0 - smoothstep(2.0, 19.0, depth);
          scattering = mix(waterAlbedo * vec3(1.10, .94, 1.16), waterAlbedo * vec3(.81, 1.74, 1.23), shelf);
          // Shore materials enter the opaque buffer dry-lit. Account for the
          // water column between the sky key and the submerged surface as well.
          if (opaqueDepth < .999999) {
            float sunPath = depth / max(.37, duskSun.y);
            background *= mix(vec3(1.0), exp(-waterExtinction * sunPath), .61);
          }
        }
        return background * transmittance + daylight * scattering * (1.0 - transmittance);
      }

      vec3 lampLightOnWater(vec3 normal, vec3 view) {
        vec3 result = vec3(0.0);
        for (int i = 0; i < 2; i++) {
          if (lampCandela[i] <= 0.0) continue;
          vec3 ray = lampPositions[i] - waterPoint;
          float distance2 = dot(ray, ray);
          if (distance2 > 15.0) continue;
          vec3 toLamp = ray * inversesqrt(max(distance2, .001));
          float cone = smoothstep(lampConeCos[i], .93, dot(-toLamp, lampDirections[i]));
          float lensScatter = .025 * (1.0 - abs(dot(-toLamp, lampDirections[i])));
          float energy = lampCandela[i] * (cone + lensScatter) / (distance2 + .06);
          if (toLamp.y > 0.0) {
            vec3 halfAngle = normalize(toLamp + view);
            float alignment = clamp(dot(normal, halfAngle), 0.0, 1.0);
            float reflectance = interfaceReflectance(clamp(dot(view, halfAngle), 0.0, 1.0));
            float spread = waterRoughness + .032;
            float glint = exp(-(1.0 - alignment) / (spread * spread));
            result += lampColors[i] * min(.75, energy * reflectance * glint * max(0.0, dot(normal, toLamp)));
          } else {
            vec3 losses = exp(-waterExtinction * sqrt(distance2));
            result += lampColors[i] * losses * min(.13, energy * .014) * max(0.0, dot(normal, -toLamp));
          }
        }
        return result;
      }

      float foamWake(vec2 p, float pixelSpan) {
        float froth = 0.0;
        vec2 flow = vec2(0.0, 1.0);
        float drift = 0.0;
        float washCore = 0.0;
        float trailAge = max(.35, time - trail[max(0, trailCount - 1)].z);
        vec4 stern = vec4(craft - wakeHeading * .92, time, wakeSpeed);
        for (int i = 0; i < ${wakeSamples}; ++i) {
          if (i >= trailCount) break;
          int previous = max(0, i - 1);
          vec4 a = i == 0 ? stern : trail[previous];
          vec4 b = trail[i];
          vec2 span = b.xy - a.xy;
          float len2 = dot(span, span);
          if (len2 < .001) continue;
          float t = clamp(dot(p - a.xy, span) / len2, 0.0, 1.0);
          vec4 stamp = mix(a, b, t);
          float age = max(0.0, time - stamp.z);
          if (age > 4.6) continue;
          float distance = length(p - stamp.xy);
          float contact = mix(i == 0 ? hullContact : trailContact[previous], trailContact[i], t);
          float speedFactor = smoothstep(1.8, 9.6, stamp.w);
          float washWidth = mix(.16, .43, contact) + age * mix(.34, .66, contact);
          washWidth *= mix(.71, 1.10, speedFactor);
          float coreDistance = distance / washWidth;
          float churn = exp(-coreDistance * coreDistance * 1.24);
          float fan = .27 + age * mix(.56, 1.10, contact);
          float edgeDistance = (distance - fan) / (.13 + .085 * age);
          float edge = exp(-edgeDistance * edgeDistance);
          float energy = smoothstep(.75, 4.75, stamp.w) * exp(-age * .31)
            * (1.0 - smoothstep(2.15, 4.55, age));
          if (trailCount == ${wakeSamples}) energy *= 1.0 - smoothstep(.62, 1.01, age / trailAge);
          float coreStrength = mix(.75, 1.24, contact) * mix(.68, 1.0, speedFactor);
          float contribution = energy * (coreStrength * churn + mix(.075, .23, contact) * edge);
          if (contribution > froth) {
            froth = contribution;
            flow = span * inversesqrt(len2);
            drift = age;
            washCore = churn;
          }
        }
        if (froth < .002) return 0.0;
        vec2 crossFlow = vec2(flow.y, -flow.x);
        vec2 net = vec2(dot(p, crossFlow), dot(p, flow));
        net += vec2(time * .041, time * -.16);
        net += (vec2(noise2(net * 3.8 + 4.0), noise2(net * 4.5 - 8.2)) - .5) * .30;
        float clumps = noise2(net * vec2(10.4, 4.8) - 5.7);
        float cells = noise2(net * vec2(22.1, 13.6) + 7.5);
        float grain = mix(noise2(net * 50.0), .5, smoothstep(.44, 1.18, pixelSpan * 50.0));
        float lace = smoothstep(.30, .73, clumps * .66 + cells * .34);
        float broken = lace * (.38 + .62 * smoothstep(.24, .78, cells * .7 + grain * .3));
        // Newly churned water is dense at the stern and breaks into patches as the trail ages.
        float fresh = (1.0 - smoothstep(.26, 1.52, drift)) * smoothstep(.12, .78, washCore);
        float dense = .44 + .38 * broken + .18 * smoothstep(.28, .72, cells * .62 + grain * .38);
        float coverage = mix(broken, dense, fresh);
        return clamp(froth * coverage, 0.0, .88);
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / screenSize;
        float opaqueDepth = texture2D(sceneDepth, uv).r;
        if (opaqueDepth < gl_FragCoord.z) discard;
        vec2 p = waterPoint.xz;
        float pixelSpan = length(fwidth(p));
        vec3 state = wave;
        vec3 eye = cameraPosition - waterPoint;
        float distanceToEye = length(eye);
        vec3 view = eye / max(.01, distanceToEye);

        if (offshoreDay && distanceToEye < 82.0) {
          // Evaluate specular normals between the vertices so the projected
          // grid does not show through the highlights at grazing angles.
          state.yz = mix(state.yz, waveState(p).yz, 1.0 - smoothstep(47.0, 82.0, distanceToEye));
        }
        vec2 fine = localRipples(p) * rippleScale * (offshoreDay ? 1.8 : 1.0);
        float resolvedSwell = 1.0 - smoothstep(25.0, 210.0, distanceToEye);
        vec2 swellSlope = state.yz * resolvedSwell + fine;
        vec2 slope = swellSlope + wakeSlope;
        vec2 opticsSlope = swellSlope + wakeSlope * .38;
        vec3 normal = normalize(vec3(-opticsSlope.x, 1.0, -opticsSlope.y));
        vec3 reflected = reflect(-view, normal);
        reflected.y = abs(reflected.y);
        float facing = clamp(dot(view, normal), 0.0, 1.0);
        float fresnel = interfaceReflectance(facing);
        float turbulence = smoothstep(.035, .25, length(wakeSlope));
        vec3 reflectedLight = textureCube(skyMap, reflected).rgb;
        if (hasStudioReflection) {
          vec4 image = sampleStudioReflection(opticsSlope * (offshoreDay ? 1.2 : 1.0), distanceToEye);
          if (offshoreDay) image *= .75 / (1.0 + 2.2 * dot(wakeSlope, wakeSlope));
          reflectedLight = image.rgb + reflectedLight * (1.0 - image.a);
        }
        // The aerated wake scatters bright reflections over a wider area.
        float reflectedFraction = fresnel * (1.0 - .68 * turbulence);
        vec3 color = mix(waterVolume(uv, opaqueDepth, view, normal), reflectedLight, reflectedFraction);
        if (length(p - craft) < 6.0) color += lampLightOnWater(normal, view);
        vec3 halfVector = normalize(duskSun + view);
        float glint = max(dot(normal, halfVector), 0.0);
        float power = mix(2.85 / max(.002, waterRoughness * waterRoughness), 91.0,
          smoothstep(8.0, 110.0, distanceToEye));
        // Agitated water broadens the sun reflection instead of tracing each wake slope as a bright line.
        float core = (offshoreDay ? 1.16 : .70) * pow(glint, offshoreDay ? power * 2.35 : power)
          * (1.0 - .85 * turbulence);
        float shoulders = (offshoreDay ? .024 : .069) * pow(glint, power * .22);
        color += duskSunColor * duskSunStrength * (core + shoulders) * clamp(dot(normal, duskSun), 0.0, 1.0);
        if (moonPower > 0.0) {
          float moonGlint = max(dot(normal, normalize(moonDirection + view)), 0.0);
          float moonBand = pow(moonGlint, power * .47);
          color += moonColor * moonPower * .091 * moonBand * fresnel;
        }

        if (!productLighting) {
          float craftDistance = length(p - craft);
          float turbulent = 0.0;
          if (trailCount > 0 && craftDistance < 140.0) turbulent = foamWake(p, pixelSpan);
          float breaker = 0.0;
          if (state.x > .13 && distanceToEye < 60.0) {
            float windFoam = noise2(p * .90 - time * .16);
            float breakingSlope = smoothstep(.059, .12, length(slope));
            breaker = smoothstep(.13, .20, state.x) * smoothstep(.67, .93, windFoam)
              * breakingSlope * .22;
          }
          float shoreFoam = 0.0;
          vec2 shoreUV = (p - shoreBounds.xy) * shoreBounds.zw;
          if (offshoreDay && hasShore && all(greaterThanEqual(shoreUV, vec2(0.0)))
              && all(lessThanEqual(shoreUV, vec2(1.0)))) {
            // Only ground can produce coastal foam; the hull and foil also appear in sceneDepth.
            float bottomDepth = waterPoint.y - (texture2D(shoreElevation, shoreUV).r * 1.5 - 1.0);
            float waveRunup = .18 + .17 * smoothstep(-.06, .08, state.x);
            float cells = noise2(p * 8.4 + slope * 8.0);
            shoreFoam = .42 * smoothstep(.25, .66, cells)
              * smoothstep(.012, .052, bottomDepth) * (1.0 - smoothstep(.08, waveRunup, bottomDepth));
          }
          vec3 foamLight = (offshoreDay ? vec3(.94, .97, .95) : vec3(.39, .43, .51))
            + duskSunColor * duskSunStrength * .055;
          color = mix(color, foamLight, max(shoreFoam, max(turbulent, breaker)));
        }
        float aerial = 1.0 - exp(-pow(distanceToEye / (offshoreDay ? 780.0 : 520.0), 1.20));
        vec3 horizon = aerial > .01 ? textureCube(skyMap, vec3(-view.x, .001, -view.z)).rgb : color;
        gl_FragColor = vec4(mix(color, horizon * .95, aerial), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const surface = new THREE.Mesh(waterGeometry(), material);
  surface.frustumCulled = false;
  const surfaceScene = new THREE.Scene();
  surfaceScene.add(surface);

  return {
    sky, surface, environment, productEnvironment, productSun: productSky.duskSun, rideSun: rideSky.duskSun,
    get waveScale() { return uniforms.waveScale.value; },
    setShore({data, shoreHeight}) {
      const {islands} = data;
      if (!islands.length) return;
      const minX = Math.min(...islands.map(grid => grid.originX));
      const minZ = Math.min(...islands.map(grid => grid.originZ));
      const spanX = Math.max(...islands.map(grid => grid.originX + grid.stepX * (grid.columns - 1))) - minX;
      const spanZ = Math.max(...islands.map(grid => grid.originZ + grid.stepZ * (grid.rows - 1))) - minZ;
      const size = 512;
      const elevations = new Uint8Array(size * size);
      for (let row = 0; row < size; row++) {
        const z = minZ + (row + .5) * spanZ / size;
        for (let column = 0; column < size; column++) {
          const x = minX + (column + .5) * spanX / size;
          const elevation = shoreHeight(x, z) ?? -1;
          elevations[row * size + column] = Math.round(255 * THREE.MathUtils.clamp((elevation + 1) / 1.5, 0, 1));
        }
      }
      const texture = new THREE.DataTexture(elevations, size, size, THREE.RedFormat);
      texture.minFilter = texture.magFilter = THREE.LinearFilter;
      texture.needsUpdate = true;
      uniforms.shoreElevation.value?.dispose();
      uniforms.shoreElevation.value = texture;
      uniforms.shoreBounds.value.set(minX, minZ, 1 / spanX, 1 / spanZ);
      uniforms.hasShore.value = true;
    },
    setProductLighting(enabled) {
      productLighting.value = enabled;
      useSky(enabled ? productSky : rideSky);
      skyMap.value = enabled ? productSkyCube.texture : rideSkyCube.texture;
      uniforms.waveScale.value = enabled ? studioWaveScale : 1;
      const profile = enabled ? profiles.product : profiles.ride;
      uniforms.waterAlbedo.value = profile.albedo;
      uniforms.waterExtinction.value = profile.extinction;
      uniforms.waterIOR.value = profile.ior;
      uniforms.seaDepth.value = profile.depth;
      uniforms.waterRoughness.value = profile.roughness;
      uniforms.rippleScale.value = profile.motion;
    },
    setProductReflection(texture, projectionMatrix, inverseTargetSize) {
      uniforms.hasStudioReflection.value = Boolean(texture);
      if (!texture) return;
      uniforms.studioReflection.value = texture;
      uniforms.studioReflectionMatrix.value = projectionMatrix;
      uniforms.studioReflectionTexel.value = inverseTargetSize;
    },
    setLampSources(sources) {
      for (let index = 0; index < sources.length; index++) {
        const source = sources[index];
        lamps.lampPositions.value[index].copy(source.position);
        lamps.lampDirections.value[index].copy(source.direction);
        lamps.lampColors.value[index].copy(source.color);
        lamps.lampCandela.value[index] = source.candela;
        lamps.lampConeCos.value[index] = source.coneCos;
      }
    },
    resize() {
      renderer.getDrawingBufferSize(screenSize);
      behindWater.setSize(screenSize.x, screenSize.y);
    },
    render(scene, camera, overlay) {
      if (!surface.visible) {
        renderer.render(scene, camera);
        if (overlay) {
          const autoClear = renderer.autoClear;
          renderer.autoClear = false;
          try { renderer.render(overlay, camera); } finally { renderer.autoClear = autoClear; }
        }
        return;
      }
      const target = renderer.getRenderTarget();
      const autoClear = renderer.autoClear;
      uniforms.inverseProjection.value.copy(camera.projectionMatrixInverse);
      try {
        renderer.setRenderTarget(behindWater);
        renderer.render(scene, camera);
        renderer.setRenderTarget(target);
        renderer.autoClear = false;
        renderer.clear();
        renderer.render(copyScene, screenCamera);
        renderer.render(surfaceScene, camera);
        if (overlay) renderer.render(overlay, camera);
      } finally {
        renderer.autoClear = autoClear;
        renderer.setRenderTarget(target);
      }
    },
    update(seconds, camera, craftPosition) {
      uniforms.time.value = seconds;
      uniforms.craft.value.set(craftPosition.x, craftPosition.z);
      sky.position.copy(camera.position);
      surface.position.set(craftPosition.x, seaLevel, craftPosition.z);
    },
    setWake(seconds, position, speed, heading, hullContact) {
      uniforms.craft.value.set(position.x, position.z);
      wakeHeading.set(Math.sin(heading), Math.cos(heading));
      uniforms.wakeSpeed.value = speed;
      uniforms.hullContact.value = hullContact;
      let count = uniforms.trailCount.value;
      while (count && seconds - trail[count - 1].z >= 4.6) count--;
      uniforms.trailCount.value = count;
      if (speed <= .55) return;
      const last = trail[0];
      const x = position.x - .92 * wakeHeading.x, z = position.z - .92 * wakeHeading.y;
      const distance = Math.hypot(last.x - x, last.y - z);
      if (count && (distance <= .32 || seconds - last.z <= .125)) return;
      for (let i = Math.min(wakeSamples - 1, count); i > 0; i--) {
        trail[i].copy(trail[i - 1]);
        trailContact[i] = trailContact[i - 1];
      }
      last.set(x, z, seconds, speed);
      trailContact[0] = hullContact;
      uniforms.trailCount.value = Math.min(wakeSamples, count + 1);
    },
    surfaceHeight(x, z, seconds, result) {
      const swell = sampleOcean(x, z, seconds, result, uniforms.waveScale.value);
      return swell.height + wakeHeight(x, z, seconds, uniforms.craft.value, wakeHeading,
        uniforms.wakeSpeed.value, uniforms.hullContact.value, trail, trailContact, uniforms.trailCount.value);
    },
    resetWake() {
      uniforms.trailCount.value = 0;
      uniforms.wakeSpeed.value = 0;
    },
  };
}
