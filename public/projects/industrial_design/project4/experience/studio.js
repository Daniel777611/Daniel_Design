import * as T from 'three';

// Capture the actual windows and joinery once, without the island reflecting itself.
function lightProbe(renderer, scene, kitchen) {
  const pmrem = new T.PMREMGenerator(renderer);
  kitchen.island.visible = kitchen.shadows.visible = false;
  renderer.shadowMap.enabled = false;
  const probe = pmrem.fromScene(scene, 0, 0.055, 32, { size: 256, position: new T.Vector3(0, 1.18, 0) });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.needsUpdate = true;
  kitchen.island.visible = kitchen.shadows.visible = true;
  scene.environment = probe.texture;
  scene.environmentIntensity = 0.76;
  pmrem.dispose();
}

// Parallax-correct the reflection probe against the inside of the room.
// This anchors a reflected window to the room as the visitor walks past it.
function roomReflections(island) {
  const finishes = new Set();
  island.traverse((o) => {
    if (o.isMesh && o.material.isMeshStandardMaterial) finishes.add(o.material);
  });
  for (const m of finishes) {
    const finish = m.onBeforeCompile,
      programKey = m.customProgramCacheKey();
    m.onBeforeCompile = (shader, renderer) => {
      finish.call(m, shader, renderer);
      const outgoing = T.ShaderChunk.envmap_physical_pars_fragment.replace(
        'reflectVec = inverseTransformDirection( reflectVec, viewMatrix );',
        `reflectVec = inverseTransformDirection( reflectVec, viewMatrix );
       vec3 eyeRay = (vec4(-vViewPosition,0.) * viewMatrix).xyz;
       vec3 position = cameraPosition + eyeRay;
       vec3 bounds = mix(vec3(-9.60,0.,-5.60), vec3(5.40,3.42,4.3), step(vec3(0.),reflectVec));
       vec3 distanceToBox = (bounds-position) * sign(reflectVec) / max(abs(reflectVec),vec3(.00001));
       float t = min(min(distanceToBox.x,distanceToBox.y),distanceToBox.z);
       reflectVec=normalize(position + max(0.,t) * reflectVec - vec3(0.,1.18,0.));`,
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <envmap_physical_pars_fragment>',
        outgoing,
      );
      if (m.metalness > 0.25 && programKey !== 'bowl') {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
       vec3 localP = cameraPosition + (vec4(-vViewPosition,0.)*viewMatrix).xyz;
       // Ground bounce falls off at the toe kick and under the marble overhang.
       float bounce = .72 + .28*smoothstep(.0,.70,localP.y);
       bounce *= 1.-.24*exp(-26.*abs(.875-localP.y))*(1.-smoothstep(.84,.898,localP.y));
       outgoingLight *= bounce;
       #include <opaque_fragment>`,
        );
      }
    };
    m.customProgramCacheKey = () => programKey + (m.metalness > 0.25 ? 'alloy' : 'polish');
  }
}

// Horizontal floor at y = -2 mm. The virtual eye is reflected in this plane.
// Mipmapped radiance keeps highlights soft as distance and roughness increase.
function floorMirror(renderer, scene, camera, { floor, shadows }) {
  const virtual = new T.PerspectiveCamera();
  const target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  });
  const mat = floor.material;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.floorView = { value: target.texture };
    shader.vertexShader =
      'varying vec4 floorClip;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
    floorClip = gl_Position;`,
      );
    shader.fragmentShader =
      'uniform sampler2D floorView;\nvarying vec4 floorClip;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
    vec2 reflectionUV = floorClip.xy / floorClip.w * vec2(.5,-.5) + .5;
    vec3 n = inverseTransformDirection(normal,viewMatrix);
    float grazing = 1. - saturate(dot(normal,normalize(vViewPosition)));
    reflectionUV += vec2(n.x,n.z)*.066;
    vec3 light = textureLod(floorView, reflectionUV, 1.15 + 5.0*roughnessFactor).rgb;
    float reflectance = (.04+.48*pow(grazing,4.)) * (1.-.8*roughnessFactor);
    outgoingLight = mix(outgoingLight - reflectedLight.indirectSpecular, light, reflectance);
    #include <opaque_fragment>`,
      );
  };
  return {
    resize(w, h) {
      const factor = Math.min(0.55, 880 / Math.max(w, h));
      target.setSize(Math.max(1, Math.round(w * factor)), Math.max(1, Math.round(h * factor)));
    },
    render() {
      virtual.copy(camera);
      virtual.position.y = 2 * floor.position.y - camera.position.y;
      virtual.rotation.x = -camera.rotation.x;
      floor.visible = shadows.visible = false;
      renderer.setRenderTarget(target);
      renderer.render(scene, virtual);
      floor.visible = shadows.visible = true;
    },
  };
}
const vertexShader = `
 varying vec2 sampleUv;
 void main(){
   sampleUv = uv;
   gl_Position = vec4(position.xy, 0., 1.);
 }
`;
const depths = `
 varying vec2 sampleUv;
 uniform sampler2D sceneDepth;
 uniform vec2 zRange;
 uniform vec2 pixel;
 float distanceAt(vec2 p){
   return zRange.x*zRange.y / (zRange.y - texture2D(sceneDepth,p).r * (zRange.y-zRange.x));
 }
`;

// Estimate contact shading from a 21 cm neighbourhood in camera space.
// Use the nearer derivative at an edge to keep the silhouette clean.
const occlusionShader =
  depths +
  `
 uniform vec2 film;
 vec3 point(vec2 p){return vec3((p-.5)*film,-1.)*distanceAt(p);}
 vec3 delta(vec3 center,vec2 stepUV){
  vec3 a = point(sampleUv+stepUV)-center, b = center-point(sampleUv-stepUV);
  return abs(a.z)<abs(b.z)?a:b;
 }
 void main(){
  vec3 p=point(sampleUv);
  vec3 norm=normalize(cross(delta(p,vec2(pixel.x,0.)),delta(p,vec2(0.,pixel.y))));
  float phi = 6.2831853*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))));
  vec2 direction=vec2(cos(phi),sin(phi));
  float ao=0.;
  for(int i=0;i<14;i++){
   float r=(float(i)+.6)/14.;
   vec2 offset=direction*(.005+.205*r*r)/(-p.z*film);
   vec3 v=point(sampleUv+offset)-p;
   float d=max(.0001,length(v));
   ao+=max(0.,(dot(v,norm)-.0015)/d-.042) * (1.-smoothstep(.015,.21,d));
   direction=mat2(-.73737,.67549,-.67549,-.73737)*direction;
  }
  gl_FragColor=vec4(max(.22,1.-ao*(2.2/14.)),-p.z,0.,1.);
 }
`;

const finishShader =
  depths +
  `
 uniform sampler2D radiance;
 uniform sampler2D shading;
 void main(){
  vec3 color = texture2D(radiance,sampleUv).rgb;
  float z=distanceAt(sampleUv);
  float occ=.01, total=.01;
  for(int y=-1;y<=1;y++){
   for(int x=-1;x<=1;x++){
    vec2 samplePos=sampleUv+vec2(float(x),float(y))*pixel*2.;
    vec2 val=texture2D(shading,samplePos).rg;
    float wt=1./(1.+abs(val.g-z)*(65./z));
    occ+=val.x*wt;
    total+=wt;
   }
  }
  vec2 dp=sampleUv-.5;
  color *= (occ/total)*(1.-.38*dot(dp,dp));
  gl_FragColor=vec4(max(vec3(0.),color),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }
`;

export function studio(renderer, scene, camera, kitchen) {
  // Keep the physical camera and material maps on devices without HDR targets.
  if (!renderer.extensions.has('EXT_color_buffer_float')) {
    const bounce = new T.HemisphereLight(0xfaffff, 0xb5977b, 1.32);
    scene.add(bounce);
    return {
      resize() {},
      render() {
        renderer.render(scene, camera);
      },
    };
  }
  lightProbe(renderer, scene, kitchen);
  roomReflections(kitchen.island);
  const mirror = floorMirror(renderer, scene, camera, kitchen);
  const gl = renderer.getContext();
  const sampleCounts = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES);
  const samples = Array.from(sampleCounts || []).find((count) => count <= 4) || 0;
  const frame = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    samples,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  });
  const shading = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthBuffer: false,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
  });
  const screenCamera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const uniforms = {
    sceneDepth: { value: frame.depthTexture },
    radiance: { value: frame.texture },
    shading: { value: shading.texture },
    zRange: { value: new T.Vector2(camera.near, camera.far) },
    pixel: { value: new T.Vector2() },
    film: { value: new T.Vector2() },
  };
  const screen = new T.PlaneGeometry(2, 2);
  function pass(fragmentShader) {
    const m = new T.Mesh(
      screen,
      new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthWrite: false, depthTest: false }),
    );
    m.frustumCulled = false;
    return m;
  }
  const ao = pass(occlusionShader),
    finish = pass(finishShader);
  return {
    resize() {
      const { width: w, height: h } = renderer.domElement;
      mirror.resize(w, h);
      frame.setSize(w, h);
      shading.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
      uniforms.pixel.value.set(1 / w, 1 / h);
      uniforms.film.value.set(
        2 / camera.projectionMatrix.elements[0],
        2 / camera.projectionMatrix.elements[5],
      );
    },
    render() {
      mirror.render();
      renderer.setRenderTarget(frame);
      renderer.render(scene, camera);
      renderer.setRenderTarget(shading);
      renderer.render(ao, screenCamera);
      renderer.setRenderTarget(null);
      renderer.render(finish, screenCamera);
    },
  };
}
