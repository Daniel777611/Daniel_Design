import * as THREE from 'three';

const {lerp, smoothstep} = THREE.MathUtils;
const soil = new THREE.Color(0x716246);
const grass = new THREE.Color(0x65834c);
const meadow = new THREE.Color(0x939a61);
const limestone = new THREE.Color(0x958b79);
const scree = new THREE.Color(0xb1a38c);
const gravel = new THREE.Color(0x897c63);
const waterLevel = -4.15;
const sun = new THREE.Vector3(-.58,.67,.46).normalize();

function sequence(seed) {
  return () => {
    seed = (Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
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
    return lerp(valley,roadY(x),cut);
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
    shader.vertexShader = `varying vec3 valleyPosition;\n${shader.vertexShader}`.replace('#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nvalleyPosition=(modelMatrix*vec4(transformed,1.0)).xyz;');
    shader.fragmentShader = `${strataShader}\n${shader.fragmentShader}`.replace('#include <color_fragment>', `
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
      diffuseColor.rgb *= mix(valleyTurf,valleyStone,valleyRock);
    `);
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
      void main() {
        vec2 p=valleyPosition.xz;
        vec2 flow=p+vec2(.43*sin(p.y*.044),-elapsed*1.25);
        float width=length(fwidth(p));
        vec2 ripple=vec2(0.0);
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
        vec3 body=mix(vec3(.021,.064,.061),vec3(.077,.113,.086),shore);
        body*=.89+.20*turbulence;
        vec3 reflection=mix(vec3(.058,.087,.076),vec3(.31,.39,.43),smoothstep(.06,.54,reflected.y));
        vec3 gloss=normalize(sunDirection+view);
        float alignment=max(0.0,dot(n,gloss));
        float glint=pow(alignment,210.0)*.63+pow(alignment,32.0)*.071;
        float surfaceGrain=valleyNoise(flow*vec2(1.8,.41));
        float edges=shore*smoothstep(.72,1.0,surfaceGrain)*.065;
        vec3 color=mix(body,reflection,fresnel)+vec3(1.0,.91,.76)*glint+vec3(.19,.23,.16)*edges;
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

function addValleyScenery(group,bounds,profile) {
  const random = sequence(700331);
  const trees=[];
  const stones=[];
  for (let index=0;index<4000;index++) {
    const x = lerp(bounds.minX-370,bounds.maxX+370,random());
    const z = lerp(bounds.minZ-260,bounds.maxZ+155,random());
    if (x>=bounds.minX-4&&x<=bounds.maxX+4&&z>=bounds.minZ-4&&z<=bounds.maxZ+4) continue;
    if (x>bounds.minX&&Math.abs(z-profile.roadCenter(x))<10) continue;
    const fromRiver = Math.abs(x-profile.riverX(z))-profile.riverWidth(z);
    if (fromRiver<7) continue;
    const height = profile.heightAt(x,z);
    const slope = Math.hypot(profile.heightAt(x-1,z)-profile.heightAt(x+1,z),
      profile.heightAt(x,z-1)-profile.heightAt(x,z+1))*.5;
    const patch = .57+.29*Math.sin(x*.041+z*.018)*Math.cos(z*.052-x*.015);
    if (height>113||slope>.94||random()>patch) {
      if (stones.length<235&&slope>.37&&random()<.44) stones.push({x,z,y:height});
    } else if (trees.length<720&&random()<.68) trees.push({x,z,y:height,size:lerp(1.6,5.5,random())});
  }

  const dark = new THREE.Color(0x354b35);
  const lime = new THREE.Color(0x657953);
  const color = new THREE.Color();
  const grassTree = new THREE.MeshStandardMaterial({vertexColors:false,roughness:1});
  const foliage = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),grassTree,trees.length*2);
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.075,.15,1,5),
    new THREE.MeshStandardMaterial({color:0x5c4a36,roughness:1}),trees.length);
  const boulders = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1,0),
    new THREE.MeshStandardMaterial({roughness:1}),stones.length);
  const instance = new THREE.Object3D();
  for (const [index,tree] of trees.entries()) {
    instance.rotation.set(0,random()*Math.PI*2,0);
    instance.position.set(tree.x,tree.y+tree.size*.19,tree.z);
    instance.scale.setScalar(tree.size*.38);
    instance.updateMatrix();
    trunks.setMatrixAt(index,instance.matrix);
    for (let shade=0;shade<2;shade++) {
      const radius = tree.size*(shade ? .27 : .37);
      instance.position.set(tree.x+(random()-.5)*radius,tree.y+tree.size*(shade ? .73 : .56),tree.z+(random()-.5)*radius);
      instance.rotation.set(random()*.25,random()*Math.PI,random()*.18);
      instance.scale.set(radius*.92,radius*(1.2+random()*.35),radius);
      instance.updateMatrix();
      foliage.setMatrixAt(index*2+shade,instance.matrix);
      foliage.setColorAt(index*2+shade,color.copy(dark).lerp(lime,random()*.73+shade*.12));
    }
  }
  for (const [index,stone] of stones.entries()) {
    const size = .7+random()**2*4.8;
    instance.position.set(stone.x,stone.y+.18*size,stone.z);
    instance.rotation.set(random()*.65,random()*Math.PI,random()*.60);
    instance.scale.set(size,size*lerp(.31,.75,random()),size*.87);
    instance.updateMatrix();
    boulders.setMatrixAt(index,instance.matrix);
    boulders.setColorAt(index,color.copy(limestone).lerp(soil,random()*.45));
  }
  foliage.name = 'Wooded valley banks and hillsides';
  boulders.name = 'Weathered escarpment rubble';
  foliage.receiveShadow = boulders.receiveShadow = true;
  group.add(foliage,trunks,boulders);
}

export function createValleyLandscape(scene,{bounds,overviewCenter,nearParcels,nativeObjects}) {
  const roadZ = nearParcels+8;
  const scenery = new THREE.Group();
  scenery.name = 'River-valley landscape';
  const profile = valleyProfile(bounds,overviewCenter,roadZ);
  let ground = makeGround(bounds,overviewCenter,profile);
  let river = makeRiver(overviewCenter,profile);
  if (nativeObjects) {
    nativeObjects.Terrain.traverse(node=>{
      if (!node.isMesh) return;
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
  }
  scenery.add(ground,river,nativeObjects?.Road ?? makeRoad(bounds,profile));
  addValleyScenery(scenery,bounds,profile);
  scene.add(scenery);
  return {
    ground,scenery,heightAt:profile.heightAt,roadY:profile.roadY,roadZ:profile.roadCenter,
    serviceYard:{x:72,z:nearParcels+28,width:36,depth:27,y:0,yaw:0},
  };
}
