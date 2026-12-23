import { NoColorSpace, RepeatWrapping, TextureLoader, Vector2, Vector3 } from 'three';

const packageURL = new URL('../assets/waydoo/unreal-look/', import.meta.url);
const applied = new WeakSet();

export async function loadWaydooLook(renderer) {
  const response = await fetch(new URL('waydoo-unreal-look.json', packageURL));
  if (!response.ok) throw new Error('The Unreal material package could not be loaded.');
  const look = await response.json();
  if (look.version !== 2 || !look.materials?.[89] || !look.surfaceGrain ||
      !Object.keys(look.surfaceAssignments ?? {}).length || !look.surfaceProfiles) {
    throw new Error('The Unreal material package is incomplete.');
  }
  const loader = new TextureLoader();
  const textures = await Promise.all(Object.entries(look.textures).map(async ([name, asset]) => {
    const texture = await loader.loadAsync(new URL(asset.file, packageURL).href);
    texture.colorSpace = NoColorSpace;
    texture.flipY = false;
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return [name, { texture, texel: 1 / asset.size[0] }];
  }));
  return { ...look, textures: Object.fromEntries(textures), studio: { ...look.studio, baseURL: packageURL } };
}

const normalShader = `
  varying vec3 vWaydooPosition;
  varying vec3 vWaydooNormal;

  vec3 waydooNormalFromGradient(vec3 viewPosition, vec3 normal, vec3 gradient, float face) {
    vec3 surfaceX = dFdx(viewPosition), surfaceY = dFdy(viewPosition);
    vec3 tangentX = cross(surfaceY, normal), tangentY = cross(normal, surfaceX);
    float determinant = dot(surfaceX, tangentX) * face;
    if (abs(determinant) < 1e-12) return normal;
    vec2 heightSlope = vec2(dot(gradient, dFdx(vWaydooPosition)), dot(gradient, dFdy(vWaydooPosition)));
    vec3 viewGradient = sign(determinant) * (heightSlope.x * tangentX + heightSlope.y * tangentY);
    return normalize(abs(determinant) * normal - viewGradient);
  }
`;

const boxNormalShader = `
  uniform sampler2D waydooHeight;
  uniform vec2 waydooTileMm;
  uniform float waydooTexel;
  uniform float waydooBumpStrength;
  uniform float waydooBoxBlendExponent;

  vec2 waydooHeightSlope(vec2 uv) {
    vec2 du = vec2(waydooTexel, 0.0), dv = du.yx;
    const vec3 luminance = vec3(.2126, .7152, .0722);
    vec3 u = texture2D(waydooHeight, uv + du).rgb - texture2D(waydooHeight, uv - du).rgb;
    vec3 v = texture2D(waydooHeight, uv + dv).rgb - texture2D(waydooHeight, uv - dv).rgb;
    return .5 * vec2(dot(u, luminance), -dot(v, luminance));
  }

  vec3 waydooBoxGradient() {
    // GLB local XYZ metres become Unreal local XZY millimetres.
    vec3 p = 1000.0 * vWaydooPosition.xzy;
    vec3 n = normalize(vWaydooNormal.xzy);
    vec3 weight = pow(abs(n), vec3(waydooBoxBlendExponent));
    weight /= weight.x + weight.y + weight.z;
    vec2 tile = vec2(waydooTileMm.x, -waydooTileMm.y);
    vec2 x = waydooHeightSlope(p.yz / tile);
    vec2 y = waydooHeightSlope(p.xz / tile);
    vec2 z = waydooHeightSlope(p.xy / tile);
    vec3 gradient = weight.x * vec3(0.0, x) + weight.y * vec3(y.x, 0.0, y.y) + weight.z * vec3(z, 0.0);
    return waydooBumpStrength * (gradient - n * dot(n, gradient)).xzy;
  }

`;

const grainFieldShader = `
  uniform vec2 waydooHashControls;

  float waydooHash(vec3 p) {
    p = fract(p * waydooHashControls.x);
    p += dot(p, p.yzx + waydooHashControls.y);
    return fract((p.x + p.y) * p.z);
  }

  vec4 waydooGrainField(vec3 p) {
    vec3 c = floor(p), f = fract(p);
    vec3 u = f * f * (3.0 - 2.0 * f), d = 6.0 * f * (1.0 - f);
    float a = waydooHash(c), b = waydooHash(c + vec3(1,0,0));
    float e = waydooHash(c + vec3(0,1,0)), g = waydooHash(c + vec3(1,1,0));
    float h = waydooHash(c + vec3(0,0,1)), i = waydooHash(c + vec3(1,0,1));
    float j = waydooHash(c + vec3(0,1,1)), k = waydooHash(c + vec3(1,1,1));
    float lo = mix(mix(a,b,u.x),mix(e,g,u.x),u.y);
    float hi = mix(mix(h,i,u.x),mix(j,k,u.x),u.y);
    vec3 slope = vec3(mix(mix(b-a,g-e,u.y),mix(i-h,k-j,u.y),u.z),
                      mix(mix(e-a,g-b,u.x),mix(j-h,k-i,u.x),u.z),hi-lo) * d;
    return vec4(mix(lo, hi, u.z), slope);
  }

  float waydooGrainKeep(vec3 coordinate, vec2 range) {
    return 1.0 - smoothstep(range.x, range.y, max(length(dFdx(coordinate)), length(dFdy(coordinate))));
  }
`;

const coatShader = `
  uniform float waydooCoatPeriodMm;
  uniform float waydooCoatStrength;
  uniform vec2 waydooCoatFilterRange;
  uniform vec3 waydooDiffuseAlbedo;
  uniform vec3 waydooBaseF0;
  uniform vec3 waydooCoatF0;

  vec3 waydooCoatGradient() {
    vec3 p = 1000.0 * vWaydooPosition.xzy / waydooCoatPeriodMm;
    float keep = waydooGrainKeep(p, waydooCoatFilterRange);
    vec3 slope = waydooGrainField(p).yzw;
    vec3 n = normalize(vWaydooNormal.xzy);
    return waydooCoatStrength * keep * (slope - n * dot(n, slope)).xzy;
  }
`;

const dielectricShader = `
  uniform vec2 waydooPeriodsMm;
  uniform vec2 waydooSlopes;
  uniform vec2 waydooGrainFilterRange;
  uniform vec3 waydooMicroOffset;
  uniform vec3 waydooSeamControls;
  uniform float waydooSeamMix;
  uniform float waydooDielectricF0;

  vec3 waydooDielectricGradient() {
    vec3 p = 1000.0 * vWaydooPosition.xzy;
    vec3 grain = p / waydooPeriodsMm.x;
    vec3 micro = p / waydooPeriodsMm.y + waydooMicroOffset;
    vec4 macroSample = waydooGrainField(grain);
    float pore = macroSample.x - waydooSeamControls.x;
    float seam = clamp(waydooSeamControls.y * pore * exp2(-waydooSeamControls.z * pore * pore), -1.0, 1.0);
    vec3 largeSlope = macroSample.yzw * mix(1.0, seam, waydooSeamMix);
    vec3 fineSlope = waydooGrainField(micro).yzw;
    vec3 slope = waydooGrainKeep(grain, waydooGrainFilterRange) * waydooSlopes.x * largeSlope
               + waydooGrainKeep(micro, waydooGrainFilterRange) * waydooSlopes.y * fineSlope;
    vec3 n = normalize(vWaydooNormal.xzy);
    return (slope - n * dot(n, slope)).xzy;
  }
`;

function installSurfaceShader(material, kind, uniforms, functions, gradient, physicalCode, useCoat = false) {
  const previousCompile = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey();
  material.customProgramCacheKey = () => `${previousKey}:waydoo-unreal-surfaces-v2:${kind}`;
  material.onBeforeCompile = function (shader, renderer) {
    previousCompile.call(this, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `varying vec3 vWaydooPosition;\nvarying vec3 vWaydooNormal;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvWaydooPosition = position;\nvWaydooNormal = objectNormal;',
    );
    shader.fragmentShader = `${normalShader}${functions}\n${shader.fragmentShader}`.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>\nnormal = waydooNormalFromGradient(-vViewPosition, normal, ${gradient}(), faceDirection);`,
    );
    if (physicalCode) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${physicalCode}`,
      );
    }
    if (useCoat) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <clearcoat_normal_fragment_maps>',
        '#include <clearcoat_normal_fragment_maps>\n#ifdef USE_CLEARCOAT\nclearcoatNormal = waydooNormalFromGradient(-vViewPosition, clearcoatNormal, waydooCoatGradient(), faceDirection);\n#endif',
      );
    }
  };
  material.needsUpdate = true;
}

function hashUniform(grain) {
  return { value: new Vector2(grain.hashScale, grain.hashOffset) };
}

const layeredReflectance = `
  material.diffuseColor = waydooDiffuseAlbedo;
  material.specularColor = waydooBaseF0;
  #ifdef USE_CLEARCOAT
    material.clearcoatF0 = waydooCoatF0;
  #endif
`;

function bindBitmapFinish(material, source, height, grain, satin) {
  const { scalars, vectors } = source;
  const useCoat = 'CoatRoughness' in scalars;
  const bitmap = satin?.bitmap ?? {
    tileMm: [10 * scalars.BitmapTileUcm, 10 * scalars.BitmapTileVcm],
    slope: scalars.BitmapBumpHeight * scalars.BitmapBumpScale,
    boxBlendExponent: 6.0,
  };
  material.roughness = satin?.roughness ?? scalars.Roughness;
  const uniforms = {
    waydooHeight: { value: height.texture },
    waydooTileMm: { value: new Vector2(...bitmap.tileMm) },
    waydooTexel: { value: height.texel },
    waydooBumpStrength: { value: bitmap.slope },
    waydooBoxBlendExponent: { value: bitmap.boxBlendExponent },
  };
  if (!useCoat) {
    material.color.setRGB(...vectors.BaseColor);
    material.metalness = 0;
    if (material.isMeshPhysicalMaterial) {
      const fresnel = ((material.ior - 1) / (material.ior + 1)) ** 2;
      material.specularIntensity = .08 * scalars.Specular / Math.max(fresnel, .001);
    }
    installSurfaceShader(material, 'bitmap', uniforms, boxNormalShader, 'waydooBoxGradient');
    return;
  }

  const coat = satin?.coatGrain ?? {
    periodMm: 10 * scalars.CoatNoisePeriodCm,
    slope: scalars.CoatNoiseBumpHeight * scalars.CoatNoiseMagnitude * scalars.CoatNoiseBumpScale,
    filterRangeCells: [.45, 1.25],
  };
  material.clearcoatRoughness = satin?.clearCoatRoughness ?? scalars.CoatRoughness;
  if (satin) {
    if (!material.isMeshPhysicalMaterial) throw new Error('The satin silver mesh requires a physical clearcoat material.');
    material.color.setRGB(...satin.baseColorLinear);
    material.metalness = satin.metalness;
    material.clearcoat = satin.clearCoat;
  }
  Object.assign(uniforms, {
    waydooHashControls: hashUniform(grain),
    waydooCoatPeriodMm: { value: coat.periodMm },
    waydooCoatStrength: { value: coat.slope },
    waydooCoatFilterRange: { value: new Vector2(...coat.filterRangeCells) },
    waydooDiffuseAlbedo: { value: new Vector3(...(satin?.baseDiffuseAlbedo ?? vectors.BaseDiffuseAlbedo)) },
    waydooBaseF0: { value: new Vector3(...(satin?.baseF0 ?? vectors.BaseF0)) },
    waydooCoatF0: { value: new Vector3(...(satin?.coatF0 ?? vectors.CoatF0)) },
  });
  installSurfaceShader(material, 'layered', uniforms, boxNormalShader + grainFieldShader + coatShader,
    'waydooBoxGradient', layeredReflectance, true);
}

function bindDielectricFinish(material, profile, grain) {
  material.color.setRGB(...profile.baseColorLinear);
  material.roughness = profile.roughness;
  material.metalness = profile.metalness;
  if (material.isMeshPhysicalMaterial) material.clearcoat = 0;
  const uniforms = {
    waydooHashControls: hashUniform(grain),
    waydooDielectricF0: { value: profile.f0 },
    waydooPeriodsMm: { value: new Vector2(profile.grainPeriodMm, profile.microPeriodMm) },
    waydooSlopes: { value: new Vector2(profile.grainSlope, profile.microSlope) },
    waydooGrainFilterRange: { value: new Vector2(...grain.filterRangeCells) },
    waydooMicroOffset: { value: new Vector3(...grain.microCellOffset) },
    waydooSeamControls: { value: new Vector3(grain.seamCenter, grain.seamGain, grain.seamExponent) },
    waydooSeamMix: { value: profile.seamMix },
  };
  installSurfaceShader(material, 'dielectric', uniforms, grainFieldShader + dielectricShader,
    'waydooDielectricGradient', 'material.specularColor = vec3(waydooDielectricF0);\nmaterial.specularF90 = 1.0;');
}

function geometryId(mesh) {
  const match = mesh.name.match(/(?:^|_)Shell_(\d+)(?:_|$)/);
  return Number(mesh.userData.sourceGeometryId ?? match?.[1]);
}

export function applyWaydooMaterials(model, look) {
  const variants = new WeakMap();
  const meshes = [];
  const unassigned = new Set(Object.keys(look.surfaceAssignments));
  model.traverse(mesh => {
    if (!mesh.isMesh) return;
    meshes.push(mesh);
    const id = geometryId(mesh);
    const assignment = look.surfaceAssignments[id];
    if (!assignment) return;
    const surface = look.surfaceProfiles[assignment.profile];
    const applyVariant = material => {
      if (!material?.isMeshStandardMaterial || material.userData.sourceMaterialId !== assignment.sourceMaterialId) {
        return material;
      }
      unassigned.delete(String(id));
      mesh.userData.waydooNativeProfile = assignment.profile;
      if (applied.has(material) && material.userData.waydooNativeProfile === assignment.profile) return material;
      if (!variants.has(material)) variants.set(material, new Map());
      const finishes = variants.get(material);
      if (!finishes.has(assignment.profile)) {
        const variant = material.clone();
        if (surface?.model === 'opaqueDielectric') {
          bindDielectricFinish(variant, surface, look.surfaceGrain);
        } else if (surface?.model === 'layeredMetallicCoat') {
          const source = look.materials[assignment.sourceMaterialId];
          bindBitmapFinish(variant, source, look.textures[source.heightTexture], look.surfaceGrain, surface);
        } else {
          throw new Error(`Unknown Unreal surface profile: ${assignment.profile}`);
        }
        variant.userData.waydooNativeProfile = assignment.profile;
        applied.add(variant);
        finishes.set(assignment.profile, variant);
      }
      return finishes.get(assignment.profile);
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(applyVariant) : applyVariant(mesh.material);
  });
  if (unassigned.size) {
    throw new Error(`The Unreal surface package did not match these original Waydoo meshes: ${[...unassigned].join(', ')}`);
  }

  for (const mesh of meshes) {
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (!material?.isMeshStandardMaterial || applied.has(material)) continue;
      const source = look.materials[material.userData.sourceMaterialId];
      if (!source) continue;
      bindBitmapFinish(material, source, look.textures[source.heightTexture], look.surfaceGrain);
      applied.add(material);
    }
  }
  return {
    meshCount: meshes.length,
    triangleCount: meshes.reduce((total, mesh) => total + (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3, 0),
    surfaceAssignmentCount: Object.keys(look.surfaceAssignments).length,
  };
}
