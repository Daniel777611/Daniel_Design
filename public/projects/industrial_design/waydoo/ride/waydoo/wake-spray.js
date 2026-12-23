import * as THREE from 'three';

const gravity = 9.81;
const sphereDrag = .000432; // 3 * air density * Cd / (4 * water density), metres.
const clamp = THREE.MathUtils.clamp;
const mix = THREE.MathUtils.lerp;

const vertexShader = `
  uniform vec2 viewport;
  attribute vec3 travelVelocity;
  attribute vec3 dropStyle;
  varying vec2 direction;
  varying float stretch;
  varying float opacity;
  varying float mist;
  varying vec3 toEye;
  varying float eyeDistance;

  void main() {
    vec4 viewPoint = modelViewMatrix * vec4(position, 1.0);
    vec4 clip = projectionMatrix * viewPoint;
    vec4 change = projectionMatrix * vec4(mat3(viewMatrix) * travelVelocity, 0.0);
    vec2 projected = (change.xy * clip.w - clip.xy * change.w) * viewport;
    float axisLength = length(projected);
    direction = axisLength > .0001 ? projected / axisLength : vec2(0.0, 1.0);
    mist = dropStyle.z;
    stretch = mix(1.55, 1.85, mist) + min(length(travelVelocity) * .088, .88);
    eyeDistance = max(.03, -viewPoint.z);
    toEye = cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz;
    float projectedSize = dropStyle.x * stretch * projectionMatrix[1][1]
      * viewport.y * .5 / eyeDistance;
    // A subpixel drop loses coverage instead of turning into a constant white dot.
    opacity = dropStyle.y * smoothstep(.58, 1.9, projectedSize);
    gl_PointSize = clamp(projectedSize, 1.0, 17.0);
    gl_Position = clip;
  }
`;

const fragmentShader = `
  uniform vec2 viewport;
  uniform sampler2D sceneDepth;
  uniform bool hasSceneDepth;
  uniform vec2 clipRange;
  uniform vec3 sunDirection;
  uniform vec3 sunColor;
  varying vec2 direction;
  varying float stretch;
  varying float opacity;
  varying float mist;
  varying vec3 toEye;
  varying float eyeDistance;

  void main() {
    vec2 pixel = vec2(gl_PointCoord.x - .5, .5 - gl_PointCoord.y);
    vec2 drop = vec2(dot(pixel, vec2(-direction.y, direction.x)) * stretch, dot(pixel, direction));
    float radius = length(drop) * 2.0;
    if (radius >= 1.0) discard;
    float depthFade = 1.0;
    if (hasSceneDepth) {
      float depth = texture2D(sceneDepth, gl_FragCoord.xy / viewport).r;
      float linearDepth = clipRange.x * clipRange.y /
        max(.00001, clipRange.y - depth * (clipRange.y - clipRange.x));
      if (linearDepth < eyeDistance - .025) discard;
      depthFade = smoothstep(-.025, .035, linearDepth - eyeDistance);
    }
    vec3 view = normalize(toEye);
    float backlight = max(0.0, dot(-view, sunDirection));
    float viewSun = max(0.0, dot(view, sunDirection));
    float core = 1.0 - smoothstep(.18, 1.0, radius);
    float falloff = exp(-radius * radius * 4.8) * (1.0 - smoothstep(.65, 1.0, radius));
    float rim = (1.0 - smoothstep(.055, .23, abs(radius - .51))) * (1.0 - mist) * backlight;
    vec3 skyScatter = vec3(.60, .74, .84) * (.42 + .36 * core);
    float silver = .27 * core + .20 * rim + pow(backlight, 3.0) * .49 + pow(viewSun, 5.0) * .14;
    vec3 color = skyScatter + sunColor * silver;
    float distanceFade = 1.0 - smoothstep(24.0, 72.0, eyeDistance);
    float alpha = opacity * depthFade * distanceFade * mix(core, falloff, mist);
    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function axis(value, fallback) {
  return new THREE.Vector3().fromArray(Array.isArray(value) ? value : value?.toArray?.() ?? fallback);
}

export function createWakeSpray({maxParticles = 1180, sunDirection, sunColor, heightAt} = {}) {
  const capacity = clamp(Math.floor(maxParticles), 128, 1600);
  const positions = new Float32Array(capacity * 3);
  const velocities = new Float32Array(capacity * 3);
  const styles = new Float32Array(capacity * 3);
  const ageAndLife = new Float32Array(capacity * 2);
  const drag = new Float32Array(capacity);
  const geometry = new THREE.BufferGeometry();
  for (const [name, values] of [['position', positions], ['travelVelocity', velocities], ['dropStyle', styles]]) {
    geometry.setAttribute(name, new THREE.BufferAttribute(values, 3).setUsage(THREE.DynamicDrawUsage));
  }
  geometry.setDrawRange(0, 0);
  const uniforms = {
    viewport: {value: new THREE.Vector2(1, 1)},
    sceneDepth: {value: null},
    hasSceneDepth: {value: false},
    clipRange: {value: new THREE.Vector2(.1, 3500)},
    sunDirection: {value: axis(sunDirection, [.558, .375, .740]).normalize()},
    sunColor: {value: axis(sunColor, [1, .81, .67])},
  };
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, transparent: true, depthTest: true, depthWrite: false,
  });
  const mesh = new THREE.Points(geometry, material);
  mesh.name = 'Waydoo raised water spray';
  mesh.renderOrder = 20;
  mesh.frustumCulled = false;
  mesh.visible = false;
  const viewport = new THREE.Vector4();
  mesh.onBeforeRender = (renderer, _scene, camera) => {
    renderer.getCurrentViewport(viewport);
    uniforms.viewport.value.set(viewport.z, viewport.w);
    uniforms.clipRange.value.set(camera.near, camera.far);
  };

  const previousPosition = new THREE.Vector3();
  let initialized = false;
  let alive = 0;
  let remainder = 0;
  let randomState = 81394;

  function random() {
    randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
    return randomState / 4294967296;
  }

  function emit(position, speed, heading, turn, hullContact, ramp) {
    if (alive === capacity) return;
    const index = alive++;
    const k = index * 3;
    const side = random() > .50 + turn * .20 ? 1 : -1;
    const bow = random() < .44 * hullContact;
    const c = Math.cos(heading), s = Math.sin(heading);
    const sideOffset = side * (bow ? mix(.18, .36, random()) : mix(.018, .14, random()));
    const alongOffset = bow ? mix(.69, 1.08, random()) : mix(-1.18, -.87, random());
    const profile = random();
    const foamMist = profile < (bow ? .29 : .53) ? mix(.59, 1, random()) : 0;
    const launchSide = side * (.29 + speed * (bow ? .32 : .14)) * mix(.37, 1.44, random()) * (1 - side * turn * .30);
    const launchAlong = speed * (bow ? .32 : .17) + mix(-.62, .28, random());
    const launchUp = (.69 + (bow ? .32 : .36) * Math.min(speed, 15)) * mix(.42, 1.26, random()) * (1 - side * turn * .19);
    const physicsDiameter = mix(.0025, .011, random() ** 2.0);
    positions[k] = mix(previousPosition.x, position.x, ramp) + sideOffset * c + alongOffset * s;
    positions[k + 2] = mix(previousPosition.z, position.z, ramp) + alongOffset * c - sideOffset * s;
    positions[k + 1] = heightAt(positions[k], positions[k + 2]) + mix(.021, .067, random());
    velocities[k] = launchSide * c + launchAlong * s;
    velocities[k + 1] = launchUp;
    velocities[k + 2] = launchAlong * c - launchSide * s;
    styles[k] = foamMist ? mix(.044, .106, random()) : mix(.012, .041, random() ** 2.1);
    styles[k + 1] = 0;
    styles[k + 2] = foamMist;
    drag[index] = sphereDrag / physicsDiameter;
    ageAndLife[index * 2] = 0;
    ageAndLife[index * 2 + 1] = mix(.57, 1.26, random());
  }

  function remove(index) {
    const last = --alive;
    if (index === last) return;
    for (const array of [positions, velocities, styles]) array.copyWithin(index * 3, last * 3, last * 3 + 3);
    ageAndLife.copyWithin(index * 2, last * 2, last * 2 + 2);
    drag[index] = drag[last];
  }

  function simulate(dt) {
    const steps = Math.ceil(dt * 100);
    const step = dt / steps;
    for (let index = alive - 1; index >= 0; index--) {
      const k = index * 3;
      const age = ageAndLife[index * 2] += dt;
      const life = ageAndLife[index * 2 + 1];
      if (age >= life) {
        remove(index);
        continue;
      }
      for (let substep = 0; substep < steps; substep++) {
        const magnitude = Math.hypot(velocities[k], velocities[k + 1], velocities[k + 2]);
        const damping = 1 / (1 + drag[index] * magnitude * step);
        velocities[k] *= damping;
        velocities[k + 1] = velocities[k + 1] * damping - gravity * step;
        velocities[k + 2] *= damping;
        positions[k] += velocities[k] * step;
        positions[k + 1] += velocities[k + 1] * step;
        positions[k + 2] += velocities[k + 2] * step;
      }
      const clearance = positions[k + 1] - heightAt(positions[k], positions[k + 2]);
      if (clearance <= 0) {
        remove(index);
        continue;
      }
      const mist = styles[k + 2];
      const onset = .34 + .66 * Math.min(1, age / .048);
      const breakup = 1 - clamp((age / life - .53) / .47, 0, 1);
      const air = THREE.MathUtils.smoothstep(clearance, 0, .025 + styles[k] * .55);
      styles[k + 1] = mix(.58, .38, mist) * onset * breakup * air;
    }
  }

  return {
    mesh,
    update(dt, {position, speed = 0, heading = 0, turnRate = 0, hullContact = 1, moving = true}) {
      dt = clamp(dt, 0, .12);
      if (!initialized || previousPosition.distanceToSquared(position) > 36) {
        previousPosition.copy(position);
        initialized = true;
      }
      if (dt > 0) simulate(dt);
      const turn = clamp(turnRate, -1, 1);
      const energy = Math.max(0, speed - .75);
      const rate = 38 * energy + 9.2 * energy * energy * (1 + .42 * Math.abs(turn));
      if (moving && energy > 0) {
        const demand = remainder + dt * Math.min(1540, rate);
        const count = Math.floor(demand);
        remainder = demand - count;
        for (let i = 0; i < count; i++) emit(position, speed, heading, turn, hullContact, (i + .5) / count);
      } else {
        remainder = 0;
      }
      previousPosition.copy(position);
      mesh.visible = alive > 0;
      geometry.setDrawRange(0, alive);
      if (alive > 0) {
        for (const attribute of Object.values(geometry.attributes)) {
          attribute.clearUpdateRanges();
          attribute.addUpdateRange(0, alive * 3);
          attribute.needsUpdate = true;
        }
      }
    },
    setSceneDepth(texture) {
      uniforms.sceneDepth.value = texture;
      uniforms.hasSceneDepth.value = Boolean(texture);
    },
    reset() {
      alive = 0;
      remainder = 0;
      initialized = false;
      randomState = 81394;
      mesh.visible = false;
      geometry.setDrawRange(0, 0);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
