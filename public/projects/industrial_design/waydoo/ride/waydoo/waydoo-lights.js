import { AdditiveBlending, BufferAttribute, BufferGeometry, MathUtils, Points, ShaderMaterial, SpotLight, Vector3 } from 'three';

function mountLamp(model, {lensName, emitterName, lumens, lensIntensity, spillRange}) {
  const lens = model.getObjectByName(lensName);
  const emitter = model.getObjectByName(emitterName);
  if (!lens?.isMesh || !emitter?.material?.emissive) {
    throw new Error(`Missing Waydoo lamp geometry: ${lensName}, ${emitterName}`);
  }

  // The original inner emitter and cover retain their own KeyShot materials.
  const emitterIntensity = emitter.material.emissiveIntensity;
  const emitterColor = emitter.material.emissive;
  lens.material.emissive.copy(emitterColor);

  lens.geometry.computeBoundingBox();
  emitter.geometry.computeBoundingBox();
  const coverBounds = lens.geometry.boundingBox;
  const coverCenter = coverBounds.getCenter(new Vector3());
  const emitterCenter = emitter.geometry.boundingBox.getCenter(new Vector3());
  lens.worldToLocal(emitter.localToWorld(emitterCenter));
  const direction = coverCenter.clone().sub(emitterCenter);
  if (direction.lengthSq() < 1e-10) throw new Error(`Cannot establish optical axis for ${lensName}`);
  direction.normalize();

  // Use the authored emitter-to-cover axis. Its exit point follows the lamp
  // through steering, hull lift and rear foil retraction.
  const halfSize = coverBounds.getSize(new Vector3()).multiplyScalar(0.5);
  const coverThickness = Math.abs(direction.x) * halfSize.x
    + Math.abs(direction.y) * halfSize.y + Math.abs(direction.z) * halfSize.z;
  const coneAngle = MathUtils.degToRad(50);
  const browserCandela = 0.115 * lumens / (2 * Math.PI * (1 - Math.cos(coneAngle)));
  const lamp = new SpotLight(emitterColor, 0, spillRange, coneAngle, 0.56, 2);
  lamp.name = `${lensName}_spill`;
  lamp.position.copy(coverCenter).addScaledVector(direction, coverThickness + 0.0015);
  lamp.target.position.copy(lamp.position).addScaledVector(direction, 0.2);
  lens.add(lamp, lamp.target);

  const source = {
    position: new Vector3(),
    direction: new Vector3(),
    color: emitterColor.clone(),
    candela: 0,
    coneCos: Math.cos(coneAngle),
  };
  const target = new Vector3();
  return {
    source,
    setEnabled(enabled) {
      emitter.material.emissiveIntensity = enabled ? emitterIntensity : 0;
      lens.material.emissiveIntensity = enabled ? lensIntensity : 0;
      lamp.intensity = enabled ? browserCandela : 0;
      source.candela = lamp.intensity;
    },
    syncSource() {
      lamp.getWorldPosition(source.position);
      lamp.target.getWorldPosition(target);
      source.direction.subVectors(target, source.position).normalize();
    },
  };
}

export function createWaydooLights(model) {
  const tail = mountLamp(model, {
    lensName: 'Shell_9721', emitterName: 'Shell_9734', lumens: 100, lensIntensity: 0.38, spillRange: 2.15,
  });
  const lift = mountLamp(model, {
    lensName: 'RearFoil_11840', emitterName: 'RearFoil_11847', lumens: 50, lensIntensity: 0.72, spillRange: 1.20,
  });
  const sources = [tail.source, lift.source];
  let liftOn = false;
  tail.setEnabled(true);
  lift.setEnabled(false);

  return {
    getWaterSources() {
      tail.syncSource();
      lift.syncSource();
      return sources;
    },
    update(foil) {
      const nextLiftOn = foil >= .01;
      if (nextLiftOn === liftOn) return;
      liftOn = nextLiftOn;
      lift.setEnabled(liftOn);
    },
  };
}

export function createWaydooLampGlare() {
  const geometry = new BufferGeometry();
  const positions = new Float32Array(6);
  const directions = new Float32Array(6);
  const colors = new Float32Array(6);
  const intensities = new Float32Array(2);
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('opticalAxis', new BufferAttribute(directions, 3));
  geometry.setAttribute('lightColor', new BufferAttribute(colors, 3));
  geometry.setAttribute('candela', new BufferAttribute(intensities, 1));
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: {focalPixels: {value: 440}},
    vertexShader: `
      uniform float focalPixels;
      attribute vec3 opticalAxis, lightColor;
      attribute float candela;
      varying vec3 hue;
      varying float energy;
      void main() {
        vec4 eye = modelViewMatrix * vec4(position, 1.0);
        float angle = max(0.0, dot(opticalAxis, normalize(cameraPosition - position)));
        energy = min(.65, candela * .12) * smoothstep(.08, .83, angle);
        hue = lightColor;
        gl_PointSize = clamp(focalPixels * .29 / max(.10, -eye.z), 9.0, 145.0);
        gl_Position = projectionMatrix * eye;
      }
    `,
    fragmentShader: `
      varying vec3 hue;
      varying float energy;
      void main() {
        if (energy < .001) discard;
        vec2 xy = gl_PointCoord * 2.0 - 1.0;
        float radial = exp(-15.0 * dot(xy, xy));
        float streak = exp(-370.0 * xy.y * xy.y - 3.4 * xy.x * xy.x);
        float edge = 1.0 - smoothstep(.7, 1.0, max(abs(xy.x), abs(xy.y)));
        gl_FragColor = vec4(hue, energy * edge * (radial * .58 + streak * .13));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new Points(geometry, material);
  mesh.name = 'Waydoo optical lamp bloom';
  mesh.frustumCulled = false;
  mesh.renderOrder = 9;
  return {
    mesh,
    resize(focalPixels) { material.uniforms.focalPixels.value = focalPixels; },
    update(sources) {
      for (let index = 0; index < sources.length; index++) {
        const source = sources[index];
        source.position.toArray(positions, index * 3);
        source.direction.toArray(directions, index * 3);
        source.color.toArray(colors, index * 3);
        intensities[index] = source.candela;
      }
      for (const attribute of Object.values(geometry.attributes)) attribute.needsUpdate = true;
    },
  };
}
