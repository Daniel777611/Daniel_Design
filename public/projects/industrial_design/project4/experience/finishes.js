import * as T from 'three';

// A seamless data map shared by all finishes. R follows a polishing belt,
// G is its cross-grain slope, BA hold isotropic stipple and mottling.
function millTexture() {
  const n = 1024,
    bytes = new Uint8Array(n * n * 4);
  let seed = 863;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const row = new Float32Array(n),
    knots = new Float32Array(n);
  for (let y = 0; y < n; y++) {
    row.fill(0);
    for (const step of [16, 64, 256]) {
      for (let x = 0; x < n; x += step) knots[x] = random() - 0.5;
      for (let x = 0; x < n; x++) {
        const edge = x - (x % step),
          f = (x - edge) / step;
        row[x] += (knots[edge] * (1 - f) + knots[(edge + step) % n] * f) / 3;
      }
    }
    for (let x = 0; x < n; x++) {
      const i = 4 * (y * n + x);
      bytes[i] = Math.round(255 * (0.5 + row[x]));
      bytes[i + 2] = random() * 256;
      bytes[i + 3] = random() * 256;
    }
  }
  for (let i = 0; i < bytes.length; i += 4) {
    const a = bytes[(i + n * 4) % bytes.length],
      b = bytes[(i + bytes.length - n * 4) % bytes.length];
    bytes[i + 1] = 128 + Math.round(0.49 * (a - b));
  }
  const t = new T.DataTexture(bytes, n, n);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

// CAD pieces have different quantization scales, many without UVs. Store
// their rest positions in metres so drawer fronts carry their own grain.
function restCoordinates(mesh) {
  const p = mesh.geometry.attributes.position;
  const positions = new Float32Array(3 * p.count),
    point = new T.Vector3();
  for (let i = 0; i < p.count; i++) {
    point
      .fromBufferAttribute(p, i)
      .applyMatrix4(mesh.matrixWorld)
      .toArray(positions, i * 3);
  }
  mesh.geometry.setAttribute('surfacePoint', new T.BufferAttribute(positions, 3));
}

const varying = `
varying vec3 surfaceP;
varying vec3 surfaceN;
`;
const sampling = `
uniform sampler2D mill;
vec4 grainAt(vec3 p, vec3 w){
  return texture2D(mill,p.zy)*w.x+texture2D(mill,p.xz)*w.y+texture2D(mill,p.xy)*w.z - .5;
}
`;
const relief = `
#include <normal_fragment_maps>
vec3 axis=normalize(surfaceN);
vec3 weight=pow(abs(axis),vec3(6.));
weight/=dot(weight,vec3(1.));
vec4 grit=grainAt(surfaceP*3.7,weight);
vec4 satin=grainAt(surfaceP*1.26+vec3(.37,.28,.76),weight);
vec2 fleck=grit.ba+satin.ba*.49;
vec3 crossGrain=normalize(vec3(0.,weight.x+weight.z,weight.y));
vec3 longGrain=normalize(vec3(weight.y+weight.z,0.,weight.x));
float streak=grit.r+satin.r*.53;
float slope=grit.g+satin.g*.38;
`;
const metal = `
vec3 deltaN=crossGrain*(slope*.25+fleck.x*.019)+longGrain*fleck.y*.013;
roughnessFactor+=streak*.17+fleck.y*.034;
diffuseColor.rgb*=1.+streak*.32+fleck.x*.032;
`;
const stone = `
float inclusion=1.-smoothstep(.12,.45,diffuseColor.g);
float pits=smoothstep(.4,.64,abs(fleck.y));
vec3 deltaN=(longGrain*fleck.x+crossGrain*fleck.y)*(.048+.055*pits+.024*inclusion);
roughnessFactor+=fleck.y*.094+inclusion*.06+pits*.1;
diffuseColor.rgb*=1.+fleck.x*.084-.075*pits;
`;
const powder = `
vec3 deltaN=(longGrain*fleck.x+crossGrain*fleck.y)*.039;
roughnessFactor+=fleck.x*.069;
diffuseColor.rgb*=1.+fleck.y*.046;
`;
const gloss = `
vec3 deltaN=(longGrain*fleck.x+crossGrain*fleck.y)*.014;
roughnessFactor+=fleck.y*.035;
diffuseColor.rgb*=1.+fleck.x*.017;
`;

// The room probe has no island. Approximate the local bounce from the
// opposing steel walls and the contact occlusion where they meet the bowl.
const wet = `
// Thin moving sheet on the bowl, bounded by the rolled back wall and drain.
// Overlapping capillary waves perturb the underlying reflection continuously.
float beads=0.;
float film=0.;
float crest=0.;
if(flowTime>=0. && surfaceP.y<.76 && axis.y>.1){
  vec2 d=surfaceP.xz-vec2(-.4573,.055);
  vec2 radial=d/max(length(d),.0001);
  float r=length(d);
  float time=flowTime;
  float noise=texture2D(mill,surfaceP.xz*.021+vec2(.6,.67)).b-.5;
  float arc=length((d+vec2(0.,.017))*vec2(1.0,.95));
  float front=min(time*.7,.093+.008*sin(80.*d.x+2.*time)+.006*sin(109.*d.y+time)+noise*.021);
  film=(1.-smoothstep(front-.022,front+.011,arc))*smoothstep(.043,.046,length(d+vec2(0.,.054)));
  // Isolated beads collect beyond the moving film. Each cap has a
  // curved normal and a rim so glints move with the view.
  vec2 tile=mat2(.8,.6,-.6,.8)*d*76.;
  vec2 samplePoint=mat2(73.,17.,-11.,47.)*floor(tile);
  vec4 drop=textureLod(mill,(samplePoint+.5)/1024.,0.);
  vec2 local=fract(tile)-.5-.71*(drop.ba-.5);
  float radius=.045+.19*drop.r;
  float cap=length(local)/radius;
  beads=(1.-smoothstep(.77,1.06,cap))*smoothstep(.525,.642,drop.g+.04*drop.r);
  beads*=(1.-smoothstep(.099,.194,r))*(1.-film)*smoothstep(.046,.056,length(d+vec2(0.,.054)))*smoothstep(.12,.65,time)*flowAmount;
  deltaN+=beads*vec3(local.x,0.,local.y)/radius;
  roughnessFactor=mix(roughnessFactor,.083,beads);
  film*=flowAmount;
  float wave=sin(418.*r-23.*time+1.7*sin(87.*d.y+4.*time)+noise*2.1);
  float small=sin(745.*r-33.*time+2.*sin(125.*d.x+2.*time));
  float power=exp(-26.*r);
  float peak=exp(-abs(r-.024)*237.);
  float rim=film*(1.-film)*4.;
  float ripple=(.45*wave+.32*small)*power+.36*peak+.08*rim;
  deltaN=mix(deltaN,vec3(radial.x*ripple,.0,radial.y*ripple),film*.86);
  roughnessFactor=mix(roughnessFactor,.197,film);
  crest=film*pow(max(0.,wave),5.)*power*.13+rim*.056+peak*.18;
}
`;
// Glossy ceramic on the original faucet, with a soft contact shadow near the base.
const enamel = `
float baseHeight=max(0.,surfaceP.y-.91438);
float facing=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
float lens=pow(1.-facing,3.);
float rolloff=.84+.16*smoothstep(.045,.3,baseHeight);
outgoingLight*=rolloff*(1.-.56*exp(-baseHeight*105.));
outgoingLight+=vec3(.88,.944,1.)*lens*.39;
`;
const bowl = `
vec2 centered=surfaceP.xz-vec2(-.45722,.001);
vec2 edge=vec2(.3048,.07515)-vec2(abs(centered.x),-centered.y);
float side=min(edge.x,edge.y);
float height=surfaceP.y-.7366-max(0.,centered.y-.05)/6.;
float interior=smoothstep(-.021,-.003,side);
float mouth=smoothstep(.144,.177,surfaceP.y-.7366);
float top=mouth*smoothstep(.68,.98,axis.y);
float recess=exp(-max(.0,side)*17.);
float nearWall=exp(-max(.0,height)*22.);
float collar=smoothstep(.039,.048,length(centered));
float daylight=.54+.46*smoothstep(-.33,.33,centered.x);
float fill=.027+.128*daylight+.016*axis.y;
float shade=1.-.61*recess*nearWall;
float brush=1.+.45*streak+.035*fleck.y;
vec3 steelBounce=vec3(.93,.972,1.)*fill*brush*shade;
vec3 steelReflection=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.24,.67,.09))),.48);
outgoingLight=mix(steelReflection, steelReflection*.87+steelBounce,interior*(1.-top));
outgoingLight*=mix(.70,1.,collar)*(1.-.32*beads);
float apron=(1.-interior)*(1.-smoothstep(.899,.914,surfaceP.y));
outgoingLight*=1.-.23*apron*(1.-smoothstep(.7,.9,surfaceP.y));
outgoingLight=mix(outgoingLight,outgoingLight*vec3(.895,.935,.958)+vec3(.95,.99,1.)*crest,film);
outgoingLight*=1.-.21*exp(-abs(.878-surfaceP.y)*19.)*(1.-mouth)*interior;
outgoingLight*=1.-.27*(1.-interior)*exp(-abs(surfaceP.y-.69)*36.);
`;

// Brushed metal, stone, powder coating and glaze each perturb both the
// specular lobe and the surface normal. Mips suppress shimmer at a distance.
export function islandFinishes(flowTime, flowAmount) {
  const mill = millTexture(),
    cache = new Map();
  return (mesh, section, finish, base) => {
    if (finish === 'glass') return;
    restCoordinates(mesh);
    const sink = section === 'Basin';
    const tap = section === 'Tap' && finish === 'porcelain';
    const kind = sink ? 'bowl' : tap ? 'tap' : finish;
    if (!cache.has(kind)) {
      const m = base.clone();
      if (sink) {
        m.color.setHex(0x787d82);
        m.metalness = 0.84;
        m.roughness = 0.305;
      }
      if (tap) {
        m.metalness = 0.135;
        m.roughness = 0.155;
        m.envMapIntensity = 1.54;
      }
      const polish = finish === 'steel' || finish === 'trim';
      const surface = polish
        ? metal
        : finish === 'marble'
          ? stone
          : finish === 'porcelain'
            ? gloss
            : powder;
      m.onBeforeCompile = (shader) => {
        shader.uniforms.mill = { value: mill };
        if (sink) {
          shader.uniforms.flowTime = flowTime;
          shader.uniforms.flowAmount = flowAmount;
        }
        shader.vertexShader =
          'attribute vec3 surfacePoint;\n' +
          varying +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            `
          #include <begin_vertex>
          surfaceP=surfacePoint;
          surfaceN=normal;
        `,
          );
        shader.fragmentShader =
          (sink ? 'uniform float flowTime, flowAmount;\n' : '') +
          varying +
          sampling +
          shader.fragmentShader.replace(
            '#include <normal_fragment_maps>',
            relief +
              surface +
              (sink ? wet : '') +
              `
           normal=normalize(normal+mat3(viewMatrix)*deltaN);
           roughnessFactor=clamp(roughnessFactor,.082,.98);
        `,
          );
        if (sink || tap)
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            (sink ? bowl : enamel) + '\n#include <opaque_fragment>',
          );
      };
      // Only shader variants need distinct programs. Color and roughness are uniforms.
      const program = sink || tap ? kind : polish ? 'brushed' : surface === powder ? 'powder' : kind;
      m.customProgramCacheKey = () => program;
      cache.set(kind, m);
    }
    mesh.material = cache.get(kind);
  };
}

// Shared micro-height for ceramic, painted joinery, plaster, peel and cloth.
// Keep the original UVs and use the albedo as relief on the timber itself.
export function roomFinishes(world, walnut, stone) {
  const n = 256,
    noise = new Uint8Array(n * n);
  let seed = 1107;
  for (let i = 0; i < noise.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    noise[i] = seed >>> 24;
  }
  const pore = new T.DataTexture(noise, n, n, T.RedFormat);
  pore.generateMipmaps = true;
  pore.wrapS = pore.wrapT = T.RepeatWrapping;
  pore.anisotropy = 4;
  pore.magFilter = T.LinearFilter;
  pore.minFilter = T.LinearMipmapLinearFilter;
  pore.needsUpdate = true;
  const coarse = pore.clone(),
    fine = pore.clone();
  coarse.repeat.set(4, 4);
  fine.repeat.set(12, 12);
  const done = new Set();
  world.traverse((o) => {
    const m = o.material;
    if (
      !o.isMesh ||
      !m?.isMeshStandardMaterial ||
      m.transparent ||
      m.normalMap ||
      m.bumpMap ||
      o.geometry.attributes.surfacePoint ||
      !o.geometry.attributes.uv ||
      done.has(m)
    )
      return;
    done.add(m);
    if (m.map?.image === walnut.image) {
      m.bumpMap = m.map;
      m.bumpScale = 0.00063;
    } else if (m.map === stone.map) {
      m.normalMap = stone.normalMap;
      m.normalScale.set(0.22, 0.22);
      m.roughnessMap = stone.roughnessMap;
    } else if (!m.map && m.roughness > 0.21) {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const size = o.geometry.boundingBox;
      const span = size ? size.max.distanceTo(size.min) : 1;
      m.bumpMap = span > 2 ? fine : span > 0.48 ? coarse : pore;
      m.bumpScale = m.roughness > 0.7 ? 0.00012 : m.roughness > 0.37 ? 0.000072 : 0.00003;
    }
  });
}
