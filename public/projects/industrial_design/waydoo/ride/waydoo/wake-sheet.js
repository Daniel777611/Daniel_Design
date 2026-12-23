import * as THREE from 'three';

export function createWakeSheets({heightAt} = {}) {
  const geometry = new THREE.PlaneGeometry(1, 1, 24, 8);
  const uniforms = {
    origin: {value: new THREE.Vector3()}, course: {value: new THREE.Vector2()},
    elapsed: {value: 0}, pressure: {value: 0}, hullContact: {value: 1}, turn: {value: 0},
  };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, side: THREE.DoubleSide, depthWrite: false,
    vertexShader: `
      uniform vec3 origin;
      uniform vec2 course;
      uniform float elapsed, pressure, hullContact, turn, sideSign, bow;
      uniform vec4 waterHeights;
      varying vec2 ribbon;
      varying vec3 liquid;
      varying float sprayPressure;
      void main() {
        ribbon = uv;
        float t = uv.x;
        float arc = 4.0 * t * (1.0 - t);
        float bias = 1.0 + sideSign * turn * .37;
        float flow = pressure * mix(mix(.48, .67, hullContact), hullContact, bow);
        float width = mix(.12, .26, bow);
        vec2 lateral = vec2(course.y, -course.x);
        float pulse = .94 + .06 * sin(elapsed * 9.7 + sideSign * 1.3 + t * 8.1);
        float across = sideSign * (width + (.31 + pressure * 1.17) * t * bias + (uv.y - .5) * arc * .28);
        float along = mix(-.99, .79, bow) - t * (.60 + pressure * 1.11) + (uv.y - .5) * .18;
        float crest = arc * flow * bias * pulse * (.23 + .42 * uv.y);
        float fine = sin(t * 27.0 - elapsed * 12.6 + uv.y * 9.4) * .037 * arc * flow;
        vec2 xz = origin.xz + lateral * across + course * along;
        float section = t * 3.0;
        float waterY = section < 1.0 ? mix(waterHeights.x, waterHeights.y, section)
          : section < 2.0 ? mix(waterHeights.y, waterHeights.z, section - 1.0)
          : mix(waterHeights.z, waterHeights.w, section - 2.0);
        liquid = vec3(xz.x, waterY + crest + fine + .029, xz.y);
        sprayPressure = flow * bias;
        gl_Position = projectionMatrix * viewMatrix * vec4(liquid, 1.0);
      }
    `,
    fragmentShader: `
      uniform float elapsed, sideSign, bow;
      varying vec2 ribbon;
      varying vec3 liquid;
      varying float sprayPressure;
      float hash(vec2 cell) {
        vec3 h = fract(vec3(cell.xyx) * .1031);
        h += dot(h, h.yzx + 33.33);
        return fract((h.x + h.y) * h.z);
      }
      float noise(vec2 p) {
        vec2 cell = floor(p);
        vec2 u = fract(p);
        u = u * u * (3.0 - 2.0 * u);
        return mix(mix(hash(cell), hash(cell + vec2(1.0, 0.0)), u.x),
          mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0, 1.0)), u.x), u.y);
      }
      void main() {
        vec2 phase = vec2(sideSign * 4.1 + bow * 11.3, bow * 2.9);
        vec2 flow = vec2(ribbon.x - elapsed * .64, ribbon.y);
        float folds = noise(flow * vec2(8.0, 5.2) + phase);
        float grain = noise(flow * vec2(14.0, 20.0) + phase + (folds - .5) * 1.6);
        float breakup = smoothstep(.23, .80, .70 * folds + .30 * grain);
        float brokenEdge = ribbon.y + (folds - .5) * .33;
        float edge = smoothstep(.02, .26, brokenEdge) * (1.0 - smoothstep(.57, .98, brokenEdge));
        float wakeFalloff = smoothstep(0.0, .20, ribbon.x)
          * (1.0 - smoothstep(mix(.42, .28, bow), mix(.98, .78, bow), ribbon.x));
        vec3 normal = normalize(cross(dFdx(liquid), dFdy(liquid)));
        float incidence = abs(dot(normal, normalize(cameraPosition - liquid)));
        float scatter = .65 + .35 * pow(1.0 - incidence, 2.0);
        float opacity = sprayPressure * edge * wakeFalloff * scatter * (.034 + .47 * breakup);
        gl_FragColor = vec4(mix(vec3(.42, .60, .73), vec3(.82, .93, 1.0), breakup), opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Group();
  const sheets = [];
  for (const bow of [0, 1]) {
    for (const side of [-1, 1]) {
      const sheetMaterial = material.clone();
      const heights = new THREE.Vector4();
      sheetMaterial.uniforms = {...uniforms, sideSign: {value: side}, bow: {value: bow}, waterHeights: {value: heights}};
      const sheet = new THREE.Mesh(geometry, sheetMaterial);
      sheet.frustumCulled = false;
      sheet.renderOrder = 2;
      mesh.add(sheet);
      sheets.push({bow, side, heights});
    }
  }
  material.dispose();
  mesh.visible = false;
  return {
    mesh,
    reset() { mesh.visible = false; },
    update(time, {position, heading, turnRate, speed, waterY, hullContact, moving}) {
      mesh.visible = moving && speed > 2.1;
      if (!mesh.visible) return;
      uniforms.origin.value.set(position.x, waterY, position.z);
      uniforms.course.value.set(Math.sin(heading), Math.cos(heading));
      uniforms.elapsed.value = time;
      uniforms.pressure.value = THREE.MathUtils.smoothstep(speed, 1.9, 8.4);
      uniforms.hullContact.value = hullContact;
      uniforms.turn.value = THREE.MathUtils.clamp(turnRate, -1, 1);
      const {x: forwardX, y: forwardZ} = uniforms.course.value;
      const pressure = uniforms.pressure.value;
      for (const {bow, side, heights} of sheets) {
        const bias = 1 + side * uniforms.turn.value * .37;
        for (let sample = 0; sample < 4; sample++) {
          const t = sample / 3;
          const across = side * ((bow ? .26 : .12) + (.31 + pressure * 1.17) * t * bias);
          const along = (bow ? .79 : -.99) - t * (.60 + pressure * 1.11);
          const x = position.x + forwardZ * across + forwardX * along;
          const z = position.z - forwardX * across + forwardZ * along;
          heights.setComponent(sample, heightAt?.(x, z) ?? waterY);
        }
      }
    },
  };
}
