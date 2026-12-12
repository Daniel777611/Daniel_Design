import * as THREE from 'three';
import {dusk} from './sunset-rig.js';
import {texture, sunDirection as sun, riverMirror, valleyHaze} from './dusk-sky.js';
import {addWoodland, plantMeadow} from './valley-vegetation.js';
import {addRiverCabin} from './river-cabin.js';

const {lerp, smoothstep} = THREE.MathUtils;
const soil = new THREE.Color(0x716246);
const grass = new THREE.Color(0x65834c);
const meadow = new THREE.Color(0x939a61);
const limestone = new THREE.Color(0x958b79);
const scree = new THREE.Color(0xb1a38c);
const gravel = new THREE.Color(0x897c63);
const waterLevel=dusk.riverLevel;

function sequence(seed) {
  return () => {
    seed = (Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
}

// Ease the north-west watershed down to a saddle where the river leaves the valley.
// Apply the same contour to the Unreal vertices and the CPU planting surface.
function passHeight(x,y,z) {
  if(y<=0)return y;
  const lowland=smoothstep(-z,85,315)*(1-smoothstep(x,-135,128));
  const ridge=smoothstep(y,25,145)*(.22+.061*Math.cos(x*.085+z*.034)+.026*Math.sin(x*.194));
  return y * (1-lowland*(.805+.055*Math.cos(x*.045+z*.031))) * (1-ridge);
}

function valleyProfile(bounds, center, roadZ) {
  const riverX = z => bounds.minX-67 + 14*Math.sin((z-center.z)*.013) + 5*Math.sin(z*.027+1.9);
  const riverWidth = z => 17.8+3.4*Math.sin(z*.011-.7)+1.9*Math.cos(z*.023);
  const roadCenter = x => {
    const east = Math.max(0,x-103);
    return roadZ + east*.37*smoothstep(east,0,174)+21*smoothstep(east,108,270)*Math.sin(east*.011);
  };
  const roadY = x => {
    const east = Math.max(0,x-bounds.maxX-10);
    return 24*smoothstep(east,14,260)+7*smoothstep(east,280,540);
  };
  function heightAt(x,z) {
    if(x>=bounds.minX&&x<=bounds.maxX&&z>=bounds.minZ&&z<=bounds.maxZ) return 0;

    const channel = riverX(z);
    const riverBank = riverWidth(z);
    const crossRiver = Math.abs(x-channel);
    const incision = -9.9*(1-smoothstep(crossRiver,riverBank-8,riverBank+13));
    const west = channel-riverBank-11-x;
    const east = x-bounds.maxX;
    const north = bounds.minZ-z;
    const south = z-bounds.maxZ;
    const patch = Math.sin(x*.028+z*.019)*Math.sin(z*.033-x*.017);

    // An eroded bank backs onto successive rock faces on the river's far side.
    const cliffReach = 22+5*Math.sin(z*.019)+3*Math.sin(z*.067+1.3);
    const cliffHeight = 27+12*Math.sin(z*.013+1.7)+6*Math.cos(z*.031);
    const cliff = smoothstep(west,11,cliffReach)*Math.exp(-Math.max(0,west)*.0025)*cliffHeight;
    const westSpine = west-106-39*Math.sin(z*.010+1.6)-15*Math.cos(z*.025);
    const westMass = smoothstep(west,19,89)*Math.exp(-((westSpine/124)**2))*
      (62+22*Math.sin(z*.014-.6)+18*Math.cos(z*.009+2.2));
    const eastSpine = east-165-36*Math.cos(z*.015)-17*Math.sin(z*.026);
    const eastMass = smoothstep(east,13,104)*Math.exp(-((eastSpine/123)**2))*
      (79+21*Math.sin(z*.011+1.6)+11*Math.cos(z*.036));
    const northSpine = north-150-37*Math.sin(x*.023);
    const northMass = smoothstep(north,15,126)*Math.exp(-((northSpine/123)**2))*
      (93+29*Math.sin(x*.020-.6)+17*Math.cos(x*.039+2));
    const southShoulder = smoothstep(south,21,128)*Math.exp(-(((south-181)/115)**2))*
      (17+18*Math.abs(Math.sin(x*.009+1.1)));
    const foothill = smoothstep(Math.max(west,east,north,south),5,110)*
      (7+3.5*patch+2.2*Math.sin(x*.047+z*.041));
    const erosion = (Math.sin(x*.053+z*.024)+.52*Math.cos(z*.094-x*.037)) *
      (1.25 + Math.sin(z*.013-x*.027)**2*1.4);
    const chain = Math.max(westMass,eastMass,northMass,southShoulder) +
      .24*(westMass+eastMass+northMass+southShoulder);
    const brokenSlope = (chain*.034 + cliff*.06)*erosion;
    const valley = (cliff+chain+foothill+brokenSlope)*smoothstep(crossRiver,riverBank+7,riverBank+23)+incision;
    // The paved cut follows a grade through the mountains. Keep the road bed
    // and the shoulder on that grade wherever the public route climbs.
    const cut = x>bounds.maxX ? 1-smoothstep(Math.abs(z-roadCenter(x)),13,27) : 0;
    return passHeight(x,lerp(valley,roadY(x),cut),z);
  }
  return {heightAt, riverX, riverWidth, roadCenter, roadY};
}

function gridAxis(stops) {
  const positions = [stops[0][0]];
  for (let index=1;index<stops.length;index++) {
    const [end,interval] = stops[index];
    const start = positions.at(-1);
    const pieces = Math.ceil((end-start)/interval);
    for (let i=1;i<=pieces;i++) positions.push(lerp(start,end,i/pieces));
  }
  return positions;
}

// Sample the two triangles of each exported terrain cell when placing roots
// and rocks. The original continuous height can sit above a coarse mesh ridge.
function surfaceSampler(terrain, fallback) {
  const allX=new Set(),allZ=new Set(),buffers=[];
  terrain.traverse(obj=>{
    if(!obj.isMesh)return;
    const p=obj.geometry.attributes.position;
    buffers.push(p);
    for(let i=0;i<p.count;i++){
      allX.add(p.getX(i)); allZ.add(p.getZ(i));
    }
  });
  const xs=[...allX].sort((a,b)=>a-b),zs=[...allZ].sort((a,b)=>a-b);
  const nx=xs.length,nz=zs.length;
  if(nx*nz>500000||nx<2||nz<2)return fallback;
  const ys=new Float32Array(nx*nz).fill(NaN);
  const xi=new Map(xs.map((x,i)=>[x,i])),zi=new Map(zs.map((z,i)=>[z,i]));
  for(const p of buffers)for(let i=0;i<p.count;i++) {
    ys[xi.get(p.getX(i))+nx*zi.get(p.getZ(i))]=p.getY(i);
  }
  function index(axis,t){
    let lo=0,hi=axis.length-1;
    while(hi-lo>1){
      const mid=(lo+hi)>>1;
      if(axis[mid]>t)hi=mid; else lo=mid;
    }
    return lo;
  }
  return (x,z)=>{
    if(x<xs[0]||x>xs[nx-1]||z<zs[0]||z>zs[nz-1])return fallback(x,z);
    const i=index(xs,x),j=index(zs,z),base=i+j*nx;
    const u=(x-xs[i])/(xs[i+1]-xs[i]),v=(z-zs[j])/(zs[j+1]-zs[j]);
    const a=ys[base],b=ys[base+1],c=ys[base+nx],d=ys[base+nx+1];
    const y=u+v<=1 ? a*(1-u-v)+b*u+c*v : d*(u+v-1)+c*(1-u)+b*(1-v);
    return Number.isFinite(y)?y:fallback(x,z);
  };
}

const strataShader = `
  varying vec3 valleyPosition;
  float valleyHash(vec2 p) {
    vec3 h=fract(vec3(p.xyx)*.1031);
    h+=dot(h,h.yzx+33.33);
    return fract((h.x+h.y)*h.z);
  }
  float valleyNoise(vec2 p) {
    vec2 cell=floor(p), f=fract(p);
    f=f*f*(3.0-2.0*f);
    return mix(mix(valleyHash(cell),valleyHash(cell+vec2(1,0)),f.x),
      mix(valleyHash(cell+vec2(0,1)),valleyHash(cell+vec2(1)),f.x),f.y);
  }
`;

function makeGround(bounds,center,profile) {
  const xs = gridAxis([[-1010],[-470,16],[bounds.minX-174,7],[bounds.minX-20,2.8],
    [bounds.maxX+10,7],[1080,6]]);
  const zs = gridAxis([[center.z-960],[bounds.minZ-200,16],[bounds.minZ-35,7],
    [bounds.maxZ+365,5.3],[center.z+940,16]]);
  const count = xs.length*zs.length;
  const coordinates = new Float32Array(count*3);
  const colors = new Float32Array(count*3);
  const faces = new Uint32Array((xs.length-1)*(zs.length-1)*6);
  const tint = new THREE.Color();
  const rock = new THREE.Color();
  let vertex = 0;
  for (const z of zs) for (const x of xs) {
    const y = profile.heightAt(x,z);
    const slope = Math.hypot(profile.heightAt(x+1.25,z)-profile.heightAt(x-1.25,z),
      profile.heightAt(x,z+1.25)-profile.heightAt(x,z-1.25))/2.5;
    const dry = .50+.25*Math.sin(x*.043+Math.sin(z*.019))+.19*Math.cos(z*.051-x*.013);
    const wetness = 1-smoothstep(Math.abs(x-profile.riverX(z))-profile.riverWidth(z),9,30);
    const exposure = smoothstep(slope,.32,.94);
    tint.copy(grass).lerp(meadow,dry).lerp(soil,wetness*.51);
    rock.copy(limestone).lerp(scree,.12+.41*smoothstep(y,19,110));
    tint.lerp(rock,exposure).lerp(gravel,wetness*smoothstep(-y,.1,5.5)*.67);
    const index = vertex++*3;
    coordinates.set([x,y,z],index);
    tint.toArray(colors,index);
  }
  let index = 0;
  for (let z=0;z<zs.length-1;z++) for (let x=0;x<xs.length-1;x++) {
    const a = z*xs.length+x;
    const b = a+xs.length;
    faces.set([a,b,a+1,a+1,b,b+1],index);
    index+=6;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(coordinates,3));
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
  geometry.setIndex(new THREE.BufferAttribute(faces,1));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({vertexColors:true, roughness:.93});
  material.onBeforeCompile = shader => {
    shader.uniforms.hay={value:texture('withered_grass')};
    shader.uniforms.turf={value:texture('grass_ground')};
    shader.uniforms.shale={value:texture('rock_face_03')};
    shader.uniforms.earth={value:texture('forest_ground_04')};
    shader.vertexShader = `varying vec3 valleyPosition;\n${shader.vertexShader}`.replace('#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nvalleyPosition=(modelMatrix*vec4(transformed,1.0)).xyz;');
    shader.fragmentShader = `${strataShader}\nuniform sampler2D hay,turf,shale,earth;\n${shader.fragmentShader}`.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 valleyXZ=valleyPosition.xz;
      vec3 valleySlope=normalize(cross(dFdx(valleyPosition),dFdy(valleyPosition)));
      float valleyRock=smoothstep(.14,.55,1.0-abs(valleySlope.y));
      float valleyLarge=valleyNoise(valleyXZ*.085);
      float valleyGrain=valleyNoise(valleyXZ*.54+valleyLarge*1.8);
      float valleyFine=valleyNoise(valleyXZ*2.6);
      float valleyMicro=valleyNoise(valleyXZ*17.0);
      valleyMicro=mix(valleyMicro,.5,smoothstep(.05,.48,length(fwidth(valleyXZ))));
      float valleyHeight=valleyPosition.y+.37*sin(valleyPosition.x*.046)+1.6*valleyLarge;
      vec2 valleyLayer=vec2(dot(valleyXZ,vec2(.065,.047)),valleyHeight*.56);
      float valleyBedding=valleyNoise(valleyLayer)+.38*valleyNoise(valleyLayer*vec2(.6,4.2));
      float valleyFissure=abs(sin(dot(valleyXZ,vec2(.44,-.16))+.17*valleyHeight+valleyGrain*2.9));
      float valleyTurf=.74+.34*valleyLarge+.18*valleyGrain+.09*valleyFine+.11*valleyMicro;
      float valleyStone=.64+.33*valleyBedding+.23*valleyGrain-.12*(1.0-smoothstep(.015,.13,valleyFissure));
      vec2 rotated=mat2(.8,.6,-.6,.8)*valleyXZ;
      vec3 turfColor=texture2D(turf,rotated/10.).rgb;
      vec3 hayColor=texture2D(hay,valleyXZ/4.6).rgb;
      vec3 earthColor=texture2D(earth,rotated/5.5).rgb;
      vec3 rockColor=texture2D(shale,(abs(valleySlope.x)>abs(valleySlope.z)?valleyXZ.yx:valleyXZ)*vec2(.1,.035)+vec2(0.,valleyHeight*.125)).rgb;
      float mottling=valleyNoise(.026*rotated+.46*valleyLarge);
      float meadow=smoothstep(.24,.77,.52*mottling+.31*valleyLarge+.17*valleyGrain);
      float dryArea=1.-smoothstep(17.,60.,length((valleyXZ-vec2(-152.,-118.))*vec2(1.,.58)));
      meadow=mix(meadow,.87,dryArea*.76);
      vec3 pasture=mix(turfColor*vec3(1.07,1.16,.84),hayColor*vec3(1.04,.86,.56),meadow);
      pasture*=.79+.41*valleyGrain+.19*valleyFine;
      pasture*=mix(1.,.33+.45*valleyNoise(valleyXZ*4.3),dryArea);
      float worn=1.-smoothstep(0.,.64,valleyPosition.y+1.);
      float track=abs(valleyXZ.x+147.5+5.*sin(valleyXZ.y*.036)+.23*valleyGrain);
      float trail=(1.-smoothstep(1.35,2.25,track+valleyLarge*.72))*smoothstep(-118.,-109.,valleyXZ.y)*(1.-smoothstep(0.,4.,valleyXZ.y));
      float road=(1.-smoothstep(4.,6.3,abs(valleyXZ.y-3.84)+valleyGrain))*(1.-smoothstep(100.,145.,valleyXZ.x))*smoothstep(-135.,-126.,valleyXZ.x);
      pasture=mix(pasture,earthColor*1.4,max(max(worn,trail),road));
      float buildingDistance=length(max(abs(valleyXZ-vec2(-153.,-118.))-vec2(5.25,4.5),0.));
      pasture*=.39+.61*smoothstep(.0,1.6,buildingDistance);
      diffuseColor.rgb=mix(pasture*valleyTurf,rockColor*valleyStone*vec3(1.19,1.35,1.45),valleyRock);
      // Distant field margins stay coherent as the surface mips out.
      float distanceFade=smoothstep(38.,185.,length(cameraPosition-valleyPosition));
      vec3 grassMix=mix(vec3(.098,.113,.036),vec3(.295,.217,.101),smoothstep(.22,.83,mottling));
      float grassland=1.-max(valleyRock,max(worn,max(trail,road)));
      diffuseColor.rgb=mix(diffuseColor.rgb,grassMix,.52*distanceFade*grassland);
      diffuseColor.rgb*=.79+.36*mottling;
      diffuseColor.rgb*=mix(vec3(1.),vec3(.50,.61,.65),smoothstep(.2,36.,valleyPosition.y));
    `);
    shader.fragmentShader=valleyHaze(shader.fragmentShader,'valleyPosition.y');
  };
  const ground = new THREE.Mesh(geometry,material);
  ground.name = 'Grass valley, eroded limestone cliffs and mountain slopes';
  ground.receiveShadow = true;
  return ground;
}

function makeRiver(center,profile) {
  const vertices = [];
  const uv = [];
  const faces = [];
  const segments = 244;
  const bands = 8;
  for (let segment=0;segment<=segments;segment++) {
    const z = center.z+lerp(-925,925,segment/segments);
    const mid = profile.riverX(z);
    const radius = profile.riverWidth(z)+10;
    for (let band=0;band<=bands;band++) {
      vertices.push(mid+(band/bands*2-1)*radius,waterLevel,z);
      uv.push(band/bands,segment/segments);
      if (segment===segments||band===bands) continue;
      const a = segment*(bands+1)+band;
      const b = a+bands+1;
      faces.push(a,b,a+1,a+1,b,b+1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(faces);
  const material = new THREE.ShaderMaterial({
    fog:true,
    uniforms:THREE.UniformsUtils.merge([THREE.UniformsLib.fog,{
      elapsed:{value:0}, sunDirection:{value:sun},
    }]),
    vertexShader:`
      #include <fog_pars_vertex>
      varying vec3 valleyPosition;
      varying vec2 riverUV;
      void main() {
        valleyPosition=(modelMatrix*vec4(position,1.0)).xyz;
        riverUV=uv;
        vec4 mvPosition=viewMatrix*vec4(valleyPosition,1.0);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader:`
      #include <fog_pars_fragment>
      ${strataShader}
      uniform float elapsed;
      uniform vec3 sunDirection;
      varying vec2 riverUV;
      uniform sampler2D reflectionMap;
      uniform mat4 mirrorMatrix;
      uniform float hasReflection;
      void main() {
        vec2 p=valleyPosition.xz;
        vec2 flow=p+vec2(.43*sin(p.y*.044),-elapsed*1.25);
        float width=length(fwidth(p));
        float wrinkle=valleyNoise(flow*vec2(2.6,6.8));
        vec2 ripple=vec2(wrinkle-.5,valleyNoise(flow*vec2(4.,10.))-.5)*.077*(1.-smoothstep(.08,.6,width));
        flow+=valleyNoise(flow*.73)*.63;
        ripple+=vec2(.46,.89)*cos(dot(flow,vec2(.46,.89))*1.73+elapsed*.47)*.051;
        ripple+=vec2(-.85,.53)*cos(dot(flow,vec2(-.85,.53))*2.79-elapsed*.91)*.033;
        ripple+=vec2(.18,.98)*cos(dot(flow,vec2(.18,.98))*6.24+elapsed*.56)*.018*(1.0-smoothstep(.22,1.25,width));
        ripple+=vec2(1.0,.38)*cos(dot(flow,vec2(1.,.38))*10.4)*.010*(1.0-smoothstep(.10,.62,width));
        vec3 n=normalize(vec3(ripple.x,1.0,ripple.y));
        vec3 view=normalize(cameraPosition-valleyPosition);
        vec3 reflected=reflect(-view,n);
        float fresnel=.022+.978*pow(1.0-clamp(dot(view,n),0.0,1.0),5.0);
        float shore=smoothstep(.50,.69,abs(riverUV.x*2.0-1.0));
        float turbulence=valleyNoise(flow*.22)+.35*valleyNoise(flow*.69);
        vec3 body=mix(vec3(.031,.064,.070),vec3(.134,.119,.065),shore)*(.81+.26*turbulence);
        vec3 reflection=mix(vec3(.96,.50,.265),vec3(.25,.32,.46),smoothstep(.05,.77,reflected.y));
        if(hasReflection>.5){
          vec4 projected=mirrorMatrix*vec4(valleyPosition,1.);
          vec2 uv=projected.xy/projected.w*.5+.5;
          float grain=valleyNoise(flow*vec2(1.8,3.3));
          uv+=vec2(ripple.x*.038,(ripple.y+.048*(grain-.5))*.093);
          reflection=texture2D(reflectionMap,clamp(uv,.002,.998)).rgb;
        }
        vec3 gloss=normalize(sunDirection+view);
        float alignment=max(0.,dot(n,gloss));
        float glint=pow(alignment,390.)*1.3+pow(alignment,49.)*.19;
        float sunPath=pow(max(dot(normalize(reflected.xz),normalize(sunDirection.xz)),0.),123.);
        vec3 color=mix(body,reflection,.28+.7*fresnel)+vec3(1.,.63,.32)*glint*sunPath*3.7;
        gl_FragColor=vec4(color,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });
  const river = new THREE.Mesh(geometry,material);
  river.name = 'Flowing river';
  river.onBeforeRender = () => { material.uniforms.elapsed.value=performance.now()*.001; };
  return river;
}

function asphaltGrain() {
  const size = 128;
  const values = new Uint8Array(size*size*4);
  const random = sequence(8819);
  for (let index=0;index<values.length;index+=4) {
    const color = 184+Math.floor(random()*70);
    values.set([color,color,color,255],index);
  }
  const texture = new THREE.DataTexture(values,size,size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function makeRoad(bounds,profile) {
  const group = new THREE.Group();
  group.name = 'Paved public access road';
  const first = bounds.minX+2;
  const last = 1075;
  function strip(left,right,start,end,material,step=3,lift=.050) {
    const divisions = Math.max(1,Math.ceil((end-start)/step));
    const vertices=[];
    const coords=[];
    const faces=[];
    for (let i=0;i<=divisions;i++) {
      const x = lerp(start,end,i/divisions);
      for (const side of [left,right]) {
        vertices.push(x,profile.roadY(x)+lift,profile.roadCenter(x)+side);
        coords.push(x/3.8,side/3.8);
      }
      if (i<divisions) faces.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(coords,2));
    geometry.setIndex(faces);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry,material);
    mesh.receiveShadow = true;
    return mesh;
  }
  const asphalt = new THREE.MeshStandardMaterial({color:0x575858,roughness:.91,map:asphaltGrain()});
  const shoulder = new THREE.MeshStandardMaterial({color:0x8d8773,roughness:1});
  const marking = new THREE.MeshStandardMaterial({color:0xe0ded0,roughness:.88});
  const centerLine = new THREE.MeshStandardMaterial({color:0xcab064,roughness:.88});
  group.add(strip(-4.25,4.25,first,last,shoulder,2.5,.037));
  group.add(strip(-3.55,3.55,first,last,asphalt,2.5,.058));
  group.add(strip(-3.35,-3.22,first,last,marking,2.5,.071));
  group.add(strip(3.22,3.35,first,last,marking,2.5,.071));

  const dash = new THREE.BoxGeometry(3.0,.011,.11);
  const count = Math.floor((last-first)/9);
  const dashes = new THREE.InstancedMesh(dash,centerLine,count);
  const transform = new THREE.Object3D();
  for (let index=0;index<count;index++) {
    const x = first+4+index*9;
    const slope = (profile.roadCenter(x+1)-profile.roadCenter(x-1))*.5;
    const grade = (profile.roadY(x+1)-profile.roadY(x-1))*.5;
    transform.position.set(x,profile.roadY(x)+.077,profile.roadCenter(x));
    transform.rotation.set(0,-Math.atan(slope),Math.atan(grade),'YXZ');
    transform.updateMatrix();
    dashes.setMatrixAt(index,transform.matrix);
  }
  dashes.receiveShadow = true;
  group.add(dashes);
  return group;
}

export function createValleyLandscape(scene,{bounds,overviewCenter,nearParcels,nativeObjects,fieldAt}) {
  const roadZ = nearParcels+8;
  const scenery = new THREE.Group();
  scenery.name = 'River-valley landscape';
  const profile = valleyProfile(bounds,overviewCenter,roadZ);
  let ground = makeGround(bounds,overviewCenter,profile);
  let river = makeRiver(overviewCenter,profile);
  const waterMaterial=river.material;
  if (nativeObjects) {
    nativeObjects.Terrain.traverse(node=>{
      if (!node.isMesh) return;
      const points=node.geometry.attributes.position;
      for(let i=0;i<points.count;i++){
        points.setY(i,passHeight(points.getX(i),points.getY(i),points.getZ(i)));
      }
      points.needsUpdate=true;
      node.geometry.computeVertexNormals();
      node.material = ground.material;
      node.receiveShadow = true;
    });
    nativeObjects.River.traverse(node=>{
      if (!node.isMesh) return;
      node.material = river.material;
      node.onBeforeRender = river.onBeforeRender;
    });
    nativeObjects.Road.traverse(node=>{ if (node.isMesh) node.receiveShadow = true; });
    ground.geometry.dispose();
    river.geometry.dispose();
    ground = nativeObjects.Terrain;
    river = nativeObjects.River;
    river.position.y+=waterLevel+4.15;
  }
  scenery.add(ground,river,nativeObjects?.Road ?? makeRoad(bounds,profile));
  profile.heightAt=surfaceSampler(ground,profile.heightAt);
  addWoodland(scenery,bounds,profile);
  addRiverCabin(scenery,texture,nativeObjects?.Riverhouse);
  const grass=plantMeadow(scene,profile,fieldAt);
  const mirror=riverMirror(river,waterMaterial,waterLevel);
  scene.add(scenery);
  return {
    updateWeather(renderer,eye,now) {
      grass(eye.position,now);
      mirror(renderer,scene,eye,now);
    },
    ground,scenery,heightAt:profile.heightAt,roadY:profile.roadY,roadZ:profile.roadCenter,
    serviceYard:{x:72,z:nearParcels+28,width:36,depth:27,y:0,yaw:0},
  };
}
