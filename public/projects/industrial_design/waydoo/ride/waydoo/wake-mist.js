/* Adapted mist texture, shaders, and particle pool from Open Water
 * https://github.com/bob6664569/open-water/tree/285b6ce32057c70191a7fe16c31d979fa383ac64

MIT License

Copyright (c) 2026 bob6664569

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

*/

import * as THREE from 'three';

function makeMistTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const image = ctx.createImageData(128, 128);
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const nx = (x - 64) / 61, ny = (y - 64) / 43;
      const r = Math.hypot(nx, ny);
      const noise = 0.5 + 0.2 * Math.sin(x * 0.17 + y * 0.09)
                    + 0.15 * Math.sin(x * 0.07 - y * 0.19)
                    + 0.1 * Math.sin((x + y) * 0.31);
      const edge = Math.max(0, 1 - r + (noise - .5) * .20);
      const alpha = Math.max(0, Math.min(1, edge ** 1.65 * (.19 + noise * .48)));
      const i = (y * 128 + x) * 4;
      image.data[i] = 242; image.data[i + 1] = 250;
      image.data[i + 2] = 255; image.data[i + 3] = alpha * 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return new THREE.CanvasTexture(c);
}

const SPRAY_VERT = /* glsl */`
  uniform float uFocalPixels;
  attribute float aSize;
  attribute float aAlpha;
  attribute float aSeed;
  varying float vAlpha;
  varying float vSeed;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aSize * uFocalPixels / max(-mv.z, .30), 1.0, 132.0);
    vAlpha = aAlpha;
    vSeed = aSeed;
    gl_Position = projectionMatrix * mv;
  }
`;
const SPRAY_FRAG = /* glsl */`
  uniform sampler2D uTex;
  uniform float uTime;
  uniform float uRotation;
  varying float vAlpha;
  varying float vSeed;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float angle = (vSeed - 0.5) * 6.2831853
                + uTime * uRotation * (vSeed * 2.0 - 1.0);
    float ca = cos(angle), sa = sin(angle);
    uv = mat2(ca, -sa, sa, ca) * uv;
    if (max(abs(uv.x), abs(uv.y)) > 0.5) discard;
    vec4 t = texture2D(uTex, uv + 0.5);
    float a = t.a * vAlpha;
    if (a < 0.003) discard;
    gl_FragColor = vec4(t.rgb * vec3(0.84, 0.91, 0.94), a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

class ParticleSystem {
  constructor(scene, max, texture, {
    gravity = 9.81, drag = 0, turbulence = 0, rotation = 0, fadeIn = 0,
  } = {}) {
    this.max = max;
    this.gravity = gravity;
    this.drag = drag;
    this.turbulence = turbulence;
    this.fadeIn = fadeIn;
    this.time = 0;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.size0 = new Float32Array(max);
    this.alpha0 = new Float32Array(max);
    this.grow = new Float32Array(max);
    this.seed = new Float32Array(max);
    this.activeIndices = new Int32Array(max);
    this.activeSlot = new Int32Array(max);
    this.activeSlot.fill(-1);
    this.activeCount = 0;
    for (let i = 0; i < max; i++) this.pos[i * 3 + 1] = -60;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(this.seed, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTex: { value: texture }, uTime: { value: 0 }, uRotation: { value: rotation },
        uFocalPixels: {value: 440},
      },
      vertexShader: SPRAY_VERT,
      fragmentShader: SPRAY_FRAG,
      transparent: true,
      depthWrite: false,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
    this._dynamicDirty = false;
    this._seedDirty = false;
    this.points.onBeforeRender = () => this._flushGpuUpdates();
    scene.add(this.points);
    this.cursor = 0;
    this.activeLimit = max;
  }

  spawn(x, y, z, vx, vy, vz, life, size, alpha, grow = 0) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.activeLimit;
    if (this.activeSlot[i] < 0) {
      this.activeSlot[i] = this.activeCount;
      this.activeIndices[this.activeCount++] = i;
    }
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = life; this.maxLife[i] = life;
    this.size0[i] = size; this.alpha0[i] = alpha; this.grow[i] = grow;
    this.size[i] = size; this.alpha[i] = 0;
    this.seed[i] = Math.random();
    this._dynamicDirty = true;
    this._seedDirty = true;
  }

  _removeActiveAt(activeIndex) {
    const removed = this.activeIndices[activeIndex];
    const lastIndex = --this.activeCount;
    this.activeSlot[removed] = -1;
    if (activeIndex === lastIndex) return;
    const last = this.activeIndices[lastIndex];
    this.activeIndices[activeIndex] = last;
    this.activeSlot[last] = activeIndex;
  }

  clear() {
    this.life.fill(0);
    this.size.fill(0);
    this.activeSlot.fill(-1);
    this.activeCount = 0;
    for (let i = 0; i < this.max; i++) this.pos[i * 3 + 1] = -60;
    this._dynamicDirty = true;
  }

  _flushGpuUpdates() {
    const at = this.points.geometry.attributes;
    if (this._dynamicDirty) {
      at.position.needsUpdate = true;
      at.aSize.needsUpdate = true;
      at.aAlpha.needsUpdate = true;
      this._dynamicDirty = false;
    }
    if (this._seedDirty) {
      at.aSeed.needsUpdate = true;
      this._seedDirty = false;
    }
  }

  update(dt, wf = null) {
    this.time += dt;
    this.points.material.uniforms.uTime.value = this.time;
    if (this.activeCount === 0) return;
    const dragK = Math.max(0, 1 - this.drag * dt);
    for (let activeIndex = this.activeCount - 1; activeIndex >= 0; activeIndex--) {
      const i = this.activeIndices[activeIndex];
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.pos[i * 3 + 1] = -60;
        this.size[i] = 0;
        this.alpha[i] = 0;
        this._removeActiveAt(activeIndex);
        continue;
      }
      this.vel[i * 3 + 1] -= this.gravity * dt;
      if (this.turbulence > 0) {
        const age = this.maxLife[i] - this.life[i];
        const phase = this.seed[i] * 31.7 + age * (4.1 + this.seed[i] * 2.3);
        this.vel[i * 3] += Math.sin(phase) * this.turbulence * dt;
        this.vel[i * 3 + 2] += Math.cos(phase * 1.17) * this.turbulence * dt;
      }
      this.vel[i * 3] *= dragK; this.vel[i * 3 + 1] *= dragK; this.vel[i * 3 + 2] *= dragK;
      const x = this.pos[i * 3] += this.vel[i * 3] * dt;
      const y = this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      const z = this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const clearance = wf ? y - wf.heightAt(x, z) : Infinity;
      if (clearance <= 0) {
        this.life[i] = 0; this.pos[i * 3 + 1] = -60; this.size[i] = 0; this.alpha[i] = 0;
        this._removeActiveAt(activeIndex);
        continue;
      }
      const t = this.life[i] / this.maxLife[i];
      const ageN = 1 - t;
      const birth = this.fadeIn > 0 ? Math.min(ageN / this.fadeIn, 1) : 1;
      this.size[i] = this.size0[i] * (1 + this.grow[i] * (1 - t));
      const air = THREE.MathUtils.smoothstep(clearance, .025, this.size[i] * .30);
      this.alpha[i] = this.alpha0[i] * birth * air * (t * t * (3 - 2 * t));
    }
    this._dynamicDirty = true;
  }
}

export function createWakeMist({heightAt}) {
  const scene = new THREE.Group();
  const texture = makeMistTexture();
  texture.colorSpace = THREE.SRGBColorSpace;
  const mist = new ParticleSystem(scene, 480, texture, {gravity: .78, drag: 1.90, turbulence: .84, rotation: .41, fadeIn: .12});
  let carry = 0;
  const water = {heightAt};
  return {
    mesh: scene,
    resize(focalPixels) { mist.points.material.uniforms.uFocalPixels.value = focalPixels; },
    reset() { carry = 0; mist.clear(); },
    update(dt, {position, heading, turnRate, speed, hullContact = 1, moving}) {
      mist.update(dt, water);
      if (!moving || speed < 1.5) return;
      const aheadX = Math.sin(heading), aheadZ = Math.cos(heading);
      const energy = THREE.MathUtils.smoothstep(speed, 1.5, 13.8);
      const rate = THREE.MathUtils.lerp(.68, 1, hullContact)
        * (26 + 168 * energy) * (1 + Math.min(.50, Math.abs(turnRate)));
      carry += rate * dt;
      const count = Math.floor(carry);
      carry -= count;
      for (let i = 0; i < count; i++) {
        const rail = Math.random() < .38 * hullContact;
        const side = Math.random() < .5 + Math.sign(turnRate) * Math.min(.3, Math.abs(turnRate) * .44) ? 1 : -1;
        const ahead = rail ? .44 + Math.random() * .59 : -(.92 + Math.random() * .42);
        const sideOffset = side * (rail ? .32 : Math.random() * (.12 + .18 * hullContact));
        const x = position.x + aheadX * ahead + aheadZ * sideOffset;
        const z = position.z + aheadZ * ahead - aheadX * sideOffset;
        const lateral = side * (.38 + Math.random() * (rail ? 1.4 + 2.4 * energy : .44 + 1.18 * energy));
        const backward = (rail ? .17 : -.28) * speed + (Math.random() - .5) * .52;
        const rise = .53 + Math.random() * (rail ? .80 + 1.55 * energy : .52 + 1.01 * energy);
        const life = .44 + Math.random() * .65;
        const size = .21 + energy * .27 + Math.random() * (rail ? .27 : .43);
        mist.spawn(x, water.heightAt(x, z) + .055, z, aheadX * backward + aheadZ * lateral,
          rise, aheadZ * backward - aheadX * lateral, life, size, .36 + energy * .44, .63);
      }
    },
  };
}
