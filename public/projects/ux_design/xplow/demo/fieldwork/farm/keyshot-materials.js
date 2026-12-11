import { ShaderChunk } from 'three';

// Nodes recovered from the final 光影.bip. KeyShot's private
// noise kernel is not portable: the real-time translation uses filtered value
// noise with the recovered scale, endpoints and octave controls.
const texturedPaint={target:'normal',scale:.0002,height:.2,textureSpace:1,maxSlope:.24};
const orangePeel={target:'clearcoat',scale:.01,height:.05,textureSpace:1,maxSlope:.12};
// The native Leather Scale is a control for its proprietary grain pattern,
// not a grain pitch. Calibrate the browser grain to the fine finish in the
// final cockpit image at the authored Scale of 1.
const steeringLeather={target:'leather',scale:1,period:.00038,height:.05,
  bumpScale:1,textureSpace:1,black:0,white:.0195926,maxSlope:.065};
const materialNodes = {
  'Soft Silicone Black #2': {target:'tint',scale:.22,textureSpace:0,black:0,white:.8,levels:5,falloff:1.2,
    calibratedGrainPeriod:.00044,calibratedGrainSlope:.018},
  'Paint Textured Black #1': texturedPaint,
  'Paint Textured Black #2': texturedPaint,
  'Paint Textured Grey #1': texturedPaint,
  'Paint Textured Yellow #1': texturedPaint,
  'Aluminum Textured #2': texturedPaint,
  'Aluminum Textured #3': texturedPaint,
  'Paint Metallic Orange peel Dark Grey #3': orangePeel,
  'Paint Metallic Orange peel Dark Grey #4': orangePeel,
  'Paint Metallic Orange peel Dark Grey #5': orangePeel,
  'Paint Metallic Orange peel Slate Grey #1': orangePeel,
  'Paint Metallic Orange peel Slate Grey #2': orangePeel,
  'Paint Metallic Orange peel Dark Forest Green #1': orangePeel,
  'Paint Metallic Orange peel Dark Forest Green #2': orangePeel,
  'Leather Black 1000mm #1': steeringLeather,
  'Cloth Weave Black 1mm #1': {target:'weave',scale:.001,height:1,textureSpace:1,
    projection:1,warp:.9,weft:.9,value:.02,saturation:.5,maxSlope:.22},
};

// Native metallic_paint nodes from keyshot_materials.json. glTF retains the
// pigment and coverage, but its single base-color channel loses the separate
// metal reflectance. A zero native flake size means an unresolved metal lobe.
const metallicPaint = {
  86:{metal:[.949999988,.949999988,.949999988],ior:1.5},
  87:{metal:[.949999988,.949999988,.949999988],ior:1.649999976},
  93:{metal:[.949999988,.949999988,.949999988],ior:1.5},
  95:{metal:[1,1,1],ior:1.75},
  96:{metal:[1,1,1],ior:1.75},
  100:{metal:[.474510014,.537254989,.568627],ior:1.5},
  117:{metal:[.949999988,.949999988,.949999988],ior:1.5},
  121:{metal:[.721569002,.792156994,.952941],ior:1.5},
  122:{metal:[.721569002,.792156994,.952941],ior:1.5},
  139:{metal:[.4,.596077979,.388235003],ior:1.5},
  141:{metal:[.949999988,.949999988,.949999988],ior:1.5},
  155:{metal:[.4,.596077979,.388235003],ior:1.5},
  167:{metal:[.4,.596077979,.388235003],ior:1.5},
  184:{metal:[.949999988,.949999988,.949999988],ior:1.5},
  205:{metal:[1,1,1],ior:1.75},
};

// Values used for the native KeyShot_Calibrated_Hero/Cab/Detail comparison.
// These are renderer-specific photo calibrations. Original GLB values are
// recorded below, and source pigment, metal RGB, IOR and tint remain intact.
const photoFinish = {
  86:{roughness:.27,clearcoatRoughness:.21},
  92:{roughness:.22},
  210:{roughness:.48},
};

const noise = `
varying vec3 vKeyShotPoint;
float ksHash(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
// Noise value followed by its analytic gradient. Fade away detail below the
// projected pixel size to keep micro-bump stable when the vehicle moves.
vec4 ksNoise(vec3 p, float footprint) {
  vec3 i = floor(p), f = fract(p);
  vec3 u = f*f*(3.0-2.0*f), d = 6.0*f*(1.0-f);
  float a = ksHash(i), b = ksHash(i+vec3(1,0,0)), c = ksHash(i+vec3(0,1,0)), e = ksHash(i+vec3(1,1,0));
  float g = ksHash(i+vec3(0,0,1)), h = ksHash(i+vec3(1,0,1)), j = ksHash(i+vec3(0,1,1)), k = ksHash(i+vec3(1,1,1));
  float lo = mix(mix(a,b,u.x),mix(c,e,u.x),u.y);
  float hi = mix(mix(g,h,u.x),mix(j,k,u.x),u.y);
  vec3 gradient = vec3(mix(mix(b-a,e-c,u.y),mix(h-g,k-j,u.y),u.z),
    mix(mix(c-a,e-b,u.x),mix(j-g,k-h,u.x),u.z), hi-lo) * d;
  float keep = 1.0-smoothstep(.55,1.35,footprint);
  return vec4(mix(.5,mix(lo,hi,u.z),keep),gradient*keep);
}
float ksFootprint(vec3 p) { return max(length(dFdx(p)),length(dFdy(p))); }
vec3 ksBump(vec3 n, vec3 p, vec3 grad, float height, float maxSlope) {
  vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition);
  vec3 px=dFdx(p), py=dFdy(p);
  vec3 rx=cross(sy,n), ry=cross(n,sx);
  float det=dot(sx,rx);
  vec3 slope=sign(det)*height*(dot(grad,px)*rx+dot(grad,py)*ry)/max(abs(det),1e-12);
  slope*=min(1.0,maxSlope/max(length(slope),1e-7));
  return normalize(n-slope);
}
vec4 ksLeather(vec3 p, float footprint) {
  vec4 base=ksNoise(p,footprint), fine=ksNoise(p*2.0,footprint*2.0);
  float grain=base.x*.82+fine.x*.18;
  float t=clamp((grain-.20)/.60,0.0,1.0);
  // Differentiate the kernel analytically, not a screen-space derivative of
  // a value that has already been filtered with dFdx/dFdy.
  return vec4(t*t*(3.0-2.0*t),(.82*base.yzw+.36*fine.yzw)*10.0*t*(1.0-t));
}
vec4 ksWeave(vec2 p, vec2 widths, float footprint) {
  vec2 g=2.0*fract(p)-1.0;
  vec2 t=clamp(1.0-abs(g)/widths,vec2(0.0),vec2(1.0));
  vec2 profile=t*t*(3.0-2.0*t);
  vec2 grad=-12.0*t*(1.0-t)*sign(g)/widths;
  float warp=mod(floor(p.x)+floor(p.y),2.0);
  vec2 crossing=mix(vec2(profile.x*(1.0-profile.y),profile.y),vec2(profile.x,profile.y*(1.0-profile.x)),warp);
  float keep=1.0-smoothstep(.28,.95,footprint);
  return vec4(mix(vec2(.42),crossing,keep),grad*mix(vec2(.48,1.0),vec2(1.0,.48),warp)*keep);
}
vec4 ksWeaveOnSurface(vec3 p, vec2 widths, out vec3 gradient) {
  float footprint=ksFootprint(p);
  vec3 w=abs(cross(dFdx(p),dFdy(p)));
  w=w*w; w/=max(w.x+w.y+w.z,1e-9);
  vec4 a=ksWeave(p.zy,widths,footprint), b=ksWeave(p.xz,widths,footprint), c=ksWeave(p.xy,widths,footprint);
  gradient=vec3(0.0,a.w,a.z)*w.x+vec3(b.z,0.0,b.w)*w.y+vec3(c.z,c.w,0.0)*w.z;
  return a*w.x+b*w.y+c*w.z;
}
`;

export function keyShotSurfaceMaterial(material, metresPerPositionUnit, restOffset, worldPerSourceMetre=1) {
  const name=material.userData.sourceMaterial??material.name;
  const node=materialNodes[name];
  const paint=metallicPaint[material.userData.sourceMaterialId];
  if ((!node&&!paint) || !material.isMeshStandardMaterial) return material;
  // Native-baked texture channels take precedence over procedural translation.
  if (node&&((['tint','weave','leather'].includes(node.target)&&material.map)||(node.target==='normal'&&(material.bumpMap||material.normalMap))||
      (node.target==='clearcoat'&&material.clearcoatNormalMap))) return material;
  material=material.clone();
  const calibration=photoFinish[material.userData.sourceMaterialId];
  if(calibration) {
    const sourceValues=Object.fromEntries(Object.keys(calibration).map(key=>[key,material[key]]));
    material.userData.keyShotPhotoCalibration={sourceValues,applied:{...calibration},
      reference:'KeyShot_Calibrated_Hero / Cab / Detail; renderer translation'};
    Object.assign(material,calibration);
  }
  if(node) material.userData.keyShotTexture={...node};
  if(paint) {
    material.userData.keyShotMetallicPaint={...paint,flakeSize:0};
    material.ior=paint.ior;
  }
  const previous=material.onBeforeCompile;
  const cache=material.customProgramCacheKey();
  const pitch=node?(node.period??1)*node.scale:1;
  material.customProgramCacheKey=()=>`${cache}:keyshot-source-v3:${name}:${metresPerPositionUnit}:${worldPerSourceMetre}`;
  material.onBeforeCompile=function(shader,renderer) {
    previous.call(this,shader,renderer);
    const gl=x=>Number(x).toFixed(9);
    if(paint) {
      const f0=((paint.ior-1)/(paint.ior+1))**2;
      shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
        material.specularColor=mix(vec3(${gl(f0)}),vec3(${paint.metal.map(gl).join(',')}),metalnessFactor);
        #ifdef USE_CLEARCOAT
        material.clearcoatF0=vec3(${gl(f0)});
        #endif`);
    }
    if(!node) return;
    shader.uniforms.ksRestOffset={value:restOffset.clone().multiplyScalar(1/pitch)};
    shader.vertexShader=`uniform vec3 ksRestOffset;\nvarying vec3 vKeyShotPoint;\n${shader.vertexShader}`.replace('#include <begin_vertex>',
      `#include <begin_vertex>\nvKeyShotPoint = position * ${gl(metresPerPositionUnit/pitch)} + ksRestOffset;`);
    shader.fragmentShader=shader.fragmentShader.replace('void main() {',`${noise}\nvoid main() {`);
    if (node.target==='tint') {
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        float ksColor = 0.0, ksWeight=0.0, ksAmplitude=1.0, ksFrequency=1.0;
        float ksPixel = ksFootprint(vKeyShotPoint);
        for (int octave=0; octave<${node.levels}; octave++) {
          ksColor += ksNoise(vKeyShotPoint*ksFrequency,ksPixel*ksFrequency).x*ksAmplitude;
          ksWeight += ksAmplitude;
          ksAmplitude *= .5; ksFrequency *= 2.0;
        }
        diffuseColor.rgb *= mix(${gl(node.black)}, ${gl(node.white)}, pow(ksColor/ksWeight, ${gl(node.falloff)}));`);
      // This fine relief is a documented photo calibration, separate from the
      // native fractal color connection. Filtering suppresses subpixel sparkle.
      const grainScale=pitch/node.calibratedGrainPeriod;
      const grainHeight=node.calibratedGrainPeriod*node.calibratedGrainSlope*worldPerSourceMetre;
      shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        vec3 ksRubberPoint=vKeyShotPoint*${gl(grainScale)};
        normal=ksBump(normal,ksRubberPoint,ksNoise(ksRubberPoint,ksFootprint(ksRubberPoint)).yzw,
          ${gl(grainHeight)},${gl(node.calibratedGrainSlope)});`);
    } else if(node.target==='leather'||node.target==='weave') {
      const leather=node.target==='leather';
      const appearance=leather
        ?`float ksLeatherFootprint=ksFootprint(vKeyShotPoint);
          vec4 ksGrain=ksLeather(vKeyShotPoint,ksLeatherFootprint);
          vec3 ksGradient=ksGrain.yzw;
          diffuseColor.rgb=vec3(mix(${gl(node.black)},${gl(node.white)},mix(.5,ksGrain.x,.4)));`
        :`vec3 ksGradient;
          vec2 ksThreads=ksWeaveOnSurface(vKeyShotPoint, vec2(${gl(node.warp)},${gl(node.weft)}),ksGradient).xy;
          vec3 ksCloth=ksThreads.x*vec3(.6724,.452122,.275415)+ksThreads.y*vec3(.7744,.613402,.379456)
             +max(0.0,1.0-ksThreads.x-ksThreads.y)*vec3(.1024,.0713958,.0459674);
          float ksSpecularWeave=clamp(dot(ksThreads,vec2(.6724,.81)),0.0,1.0);
          diffuseColor.rgb=mix(vec3(max(ksCloth.r,max(ksCloth.g,ksCloth.b))),ksCloth,${gl(node.saturation)})*${gl(node.value)};`;
      const height=pitch*node.height*worldPerSourceMetre*(leather ? .65*node.bumpScale : .22);
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>\n${appearance}`)
        .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>\nnormal=ksBump(normal,vKeyShotPoint,ksGradient,${gl(height)},${gl(node.maxSlope)});`);
      if(leather) shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        // Unresolved grain contributes to the specular lobe, not random flashes.
        float ksSubpixel=smoothstep(.38,1.3,ksLeatherFootprint);
        roughnessFactor=pow(pow(roughnessFactor,4.0)+ksSubpixel*0.00045,0.25);`);
      else shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',
        ShaderChunk.lights_physical_fragment.replace('vec3 specularColorFactor = specularColor;',
          'vec3 specularColorFactor = specularColor * ksSpecularWeave;'));
    } else if (node.target==='normal') {
      shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>\nnormal=ksBump(normal,vKeyShotPoint,ksNoise(vKeyShotPoint,ksFootprint(vKeyShotPoint)).yzw,${gl(node.height*pitch*worldPerSourceMetre)},${gl(node.maxSlope)});`);
    } else {
      shader.fragmentShader=shader.fragmentShader.replace('#include <clearcoat_normal_fragment_maps>',
        `#include <clearcoat_normal_fragment_maps>\n#ifdef USE_CLEARCOAT\nclearcoatNormal=ksBump(clearcoatNormal,vKeyShotPoint,ksNoise(vKeyShotPoint,ksFootprint(vKeyShotPoint)).yzw,${gl(node.height*pitch*worldPerSourceMetre)},${gl(node.maxSlope)});\n#endif`);
    }
  };
  material.needsUpdate=true;
  return material;
}
