import * as THREE from 'three';
function daylightColor(temperature) {
  const k = THREE.MathUtils.clamp(temperature, 4000, 7000);
  const x = .244063 + 99.11 / k + 2.9678e6 / k ** 2 - 4.607e9 / k ** 3;
  const y = -3 * x * x + 2.87 * x - .275;
  const X = x / y;
  const Z = (1 - x - y) / y;
  const rgb = [3.24045 * X - 1.53714 - .49853 * Z,
    -.96927 * X + 1.87601 + .04156 * Z,
    .05564 * X - .20403 + 1.05723 * Z];
  return new THREE.Color().setRGB(...rgb.map(channel => channel / Math.max(...rgb)));
}

function makeLights(fixtures, bounds) {
  const lights = new THREE.Group();
  lights.name = 'Unreal Waydoo studio fixtures';
  const center = bounds.getCenter(new THREE.Vector3());
  for (const {station, position, direction, size, lumens, kelvin} of fixtures) {
    const origin = new THREE.Vector3().fromArray(position);
    const distance = origin.distanceTo(center);
    // WebGL spot fill approximates the rectangular Unreal fixture coverage.
    const angle = THREE.MathUtils.clamp(Math.atan2(Math.hypot(...size) * .5, distance) + .30, .52, 1.12);
    const output = lumens / (2 * Math.PI) * .034;
    const lamp = new THREE.SpotLight(daylightColor(kelvin), output, 24, angle, .6);
    lamp.name = station;
    lamp.position.copy(origin);
    lamp.target.position.fromArray(direction).normalize().add(origin);
    lights.add(lamp, lamp.target);
  }
  return lights;
}

function makeFloor() {
  const material = new THREE.ShaderMaterial({
    toneMapped: false,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 floorPoint;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        floorPoint = world.xz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      varying vec2 floorPoint;
      void main() {
        vec2 spread = floorPoint / vec2(2.25, 2.9);
        vec2 underbody = floorPoint / vec2(.68, 1.3);
        float falloff = exp(-dot(spread, spread));
        float shadow = exp(-dot(underbody, underbody));
        vec3 graphite = vec3(.042, .043, .047) * (1.0 - shadow * .52);
        gl_FragColor = vec4(graphite, falloff * .84);
        #include <colorspace_fragment>
      }
    `,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(52, 52), material);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -.012;
  return floor;
}

export function createWaydooStudio(renderer, bounds, studioProfile) {
  if (!studioProfile?.cameras || !studioProfile.lights?.length) {
    throw new Error('The authored Waydoo Unreal studio profile is missing.');
  }
  let height = -bounds.min.y + .015;
  const {cameras, lights: fixtures} = studioProfile;
  const lights = makeLights(fixtures, bounds);
  const floor = makeFloor();
  const reflection = new THREE.WebGLRenderTarget(1, 1, {
    type: renderer.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType,
    depthBuffer: true,
  });
  const reflectedCamera = new THREE.PerspectiveCamera();
  const reflectionClip = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)];
  const viewProjection = new THREE.Matrix4();
  const texelSize = new THREE.Vector2();
  const clearColor = new THREE.Color();
  const look = new THREE.Vector3();

  return {
    get height() { return height; },
    setHeight(y) {
      if (!Number.isFinite(y)) throw new Error('Invalid Waydoo studio waterline.');
      height = y;
      lights.position.y = y;
    },
    cameras, lights, floor,
    resize(width, height, riding) {
      const ratio = riding ? Math.min(.52, 850 / Math.max(width, height)) : Math.min(.77, 1160 / Math.max(width, height));
      reflection.setSize(Math.max(1, Math.round(width * ratio)), Math.max(1, Math.round(height * ratio)));
      texelSize.set(1 / reflection.width, 1 / reflection.height);
    },
    reflect(scene, camera, ocean) {
      reflectedCamera.copy(camera, false);
      reflectedCamera.position.y *= -1;
      camera.getWorldDirection(look);
      look.y *= -1;
      reflectedCamera.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      reflectedCamera.up.y *= -1;
      reflectedCamera.lookAt(look.add(reflectedCamera.position));
      reflectedCamera.updateMatrixWorld(true);
      viewProjection.multiplyMatrices(reflectedCamera.projectionMatrix, reflectedCamera.matrixWorldInverse);

      const savedTarget = renderer.getRenderTarget();
      const savedAlpha = renderer.getClearAlpha();
      const savedBackground = scene.background;
      const savedClipping = renderer.clippingPlanes;
      renderer.getClearColor(clearColor);
      ocean.sky.visible = ocean.surface.visible = false;
      scene.background = null;
      try {
        renderer.setClearColor(0x000000, 0);
        renderer.setRenderTarget(reflection);
        renderer.clippingPlanes = reflectionClip;
        renderer.render(scene, reflectedCamera);
      } finally {
        renderer.clippingPlanes = savedClipping;
        renderer.setRenderTarget(savedTarget);
        renderer.setClearColor(clearColor, savedAlpha);
        scene.background = savedBackground;
        ocean.sky.visible = ocean.surface.visible = true;
      }
      ocean.setProductReflection(reflection.texture, viewProjection, texelSize);
    },
  };
}
