import * as T from '/projects/ux_design/xplow/demo/fieldwork/vendor/three/three.module.js'
import {streetLights,streetDetails,markings,chargingBays} from './streetscape.js'
import {roads,junctions,phase,length,stations} from './streets.js'

export async function unpack(url){
  const res=await fetch(url)
  if(!res.ok)throw new Error('Could not load '+url)
  const bytes=await res.arrayBuffer()
  if(new Uint8Array(bytes)[0]!==31)return bytes
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}

// Keep the colour of a physical white study model. Recesses are shaded in world
// coordinates so they stay registered when the camera walks around a corner.
function surface(colour,type,texture,lights){
  const mat=new T.MeshStandardMaterial({color:colour,roughness:.89,side:T.DoubleSide,flatShading:true})
  mat.customProgramCacheKey=()=>type
  mat.onBeforeCompile=s=>{
    s.uniforms.setback={value:texture}
    s.uniforms.field={value:lights.field}
    s.uniforms.night=lights.night
    s.vertexShader='varying vec3 wp;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nwp=position;')
    s.fragmentShader='uniform sampler2D field; uniform float night; uniform sampler2D setback; varying vec3 wp;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float lightField=texture2D(field,wp.xz/384.+.5).r*night;
      totalEmissiveRadiance+=diffuseColor.rgb*vec3(.81,.53,.28)*lightField*(1.-smoothstep(2.,6.,wp.y));
      float nearWall=texture2D(setback,wp.xz/384.+.5).r*10.625;
      vec3 fn=abs(normalize(cross(dFdx(wp),dFdy(wp))));
      float detail=1.-smoothstep(20.,100.,length(cameraPosition-wp));
      float grain=fract(52.982*fract(dot(wp.xz*1000.+wp.yy*50.,vec2(.06711,.005838))));
      ${type==='blocks'?`
        float u=fn.x>fn.z?wp.z:wp.x;
        float floorY=(wp.y-3.85)/3.35;
        vec2 panel=vec2(u/2.2,floorY);
        vec2 d=abs(fract(panel)-.5);
        vec2 aa=min(fwidth(panel)*.6,.15);
        vec2 box=1.-smoothstep(vec2(.348,.31)-aa,vec2(.348,.31)+aa,d);
        float glazing=box.x*box.y*(1.-smoothstep(.045,.18,fn.y));
        float reveal=smoothstep(.68,.82,fract(floorY));
        float lintel=smoothstep(.478-aa.y,.51+aa.y,d.y);
        float window=smoothstep(3.8,4.,wp.y)*glazing;
        diffuseColor.rgb*=1.-detail*(window*(.19+.27*reveal)+.07*lintel*(1.-fn.y));
        float door=step(wp.y,3.5)*step(.48,wp.y)*smoothstep(.011,.034,fract(u/1.52))*(1.-fn.y);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.66,.7,.74),door);
        diffuseColor.rgb*=.69+.31*smoothstep(.08,4.8,wp.y);
        vec2 cell=floor(panel);
        float occupied=step(.79,fract(sin(dot(cell,vec2(13.464,51.71)))*674.18));
        totalEmissiveRadiance+=night*window*occupied*vec3(.39,.25,.118)*(.56+reveal*.41);
      `:`
        float scale=${type==='road'?'0.02':'1.65'};
        vec2 p=wp.xz/scale;
        vec2 dd=abs(fract(p-.5)-.5)/max(fwidth(p),vec2(.0001));
        if(scale>1.)diffuseColor.rgb*=1.-.125*(1.-min(min(dd.x,dd.y),1.))*detail;
        diffuseColor.rgb*=1.+(grain-.5)*${type==='road'?'.099':'.042'}*detail;
        diffuseColor.rgb*=.62+.38*smoothstep(0.,2.8,nearWall);
        if(scale<1.){
          float grain2=fract(52.982*fract(dot(floor(wp.xz*320.),vec2(.06711,.005838))));
          float stain=sin(wp.z*.62+sin(wp.x*.34))*sin(wp.x*1.8+sin(wp.z));
          diffuseColor.rgb*=1.+detail*((grain2-.5)*.24+stain*.057);
        }
      `}
    `)
  }
  return mat
}

export function buildCity(scene,data){

  let cursor=0
  function read(Type,count){
    const at=cursor
    cursor+=Type.BYTES_PER_ELEMENT*count
    return new Type(data.slice(at,cursor))
  }
  const geometry=[]
  // Quantized Unreal exports: building shells, roads, curb slabs, street furniture.
  for(let i=0;i<4;i++){
    const [n,k,unit]=read(Uint32Array,3)
    const xyz=Float32Array.from(read(Int16Array,n*3),v=>v/unit)
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.BufferAttribute(xyz,3))
    geo.setIndex(new T.BufferAttribute(read(n>65535?Uint32Array:Uint16Array,k),1))
    geo.computeVertexNormals()
    geometry.push(geo)
  }
  const N=1536,distance=read(Uint8Array,N*N),areas=read(Uint8Array,N*N)
  const tex=new T.DataTexture(distance,N,N,T.RedFormat)
  tex.minFilter=tex.magFilter=T.LinearFilter;tex.needsUpdate=true
  const lights=streetLights(scene,geometry[3])
  const mats=[surface(0xfaf8f3,'blocks',tex,lights),surface(0x565c64,'road',tex,lights),surface(0xe7e5df,'walk',tex,lights),
    new T.MeshStandardMaterial({color:0x737e85,flatShading:true,side:T.DoubleSide,roughness:.52,metalness:.35})]
  geometry.forEach((g,i)=>{
    const m=new T.Mesh(g,mats[i])
    m.castShadow=i===0||i===3;m.receiveShadow=true
    scene.add(m)
  })
  const ground=new T.Mesh(new T.PlaneGeometry(850,850),new T.MeshStandardMaterial({color:0xe6e5df}))

  ground.rotation.x=-Math.PI/2;ground.position.y=-.025;ground.receiveShadow=true;scene.add(ground)
  const ix=([x,z])=>Math.round(768+z*4)*N+Math.round(768+x*4)
  const height=p=>areas[ix(p)]===2?.16:0
  const free=p=>distance[ix(p)]>10
  const obstacles=[]
  const walkable=p=>p[0]>-153&&p[0]<162&&p[1]>-159&&p[1]<155&&free(p)&&
    areas[ix(p)]!==0&&!obstacles.some(o=>Math.abs(o[0]-p[0])<.8&&length(p,o)<o[2])

  // One draw call for each family of repeated objects.
  const setCharging=chargingBays(scene,obstacles)
  const batches={},lamps=[],materials=markings()
  const box=new T.BoxGeometry(),rod=new T.CylinderGeometry(1,1,1,10),ball=new T.IcosahedronGeometry(1,1)
  for(const mat of [materials.cycle,materials.concrete,materials.post]){
    mat.onBeforeCompile=shader=>{
      shader.uniforms.field={value:lights.field}
      shader.uniforms.night=lights.night
      shader.vertexShader='varying vec3 wp;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nwp=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;')
      shader.fragmentShader='varying vec3 wp; uniform sampler2D field; uniform float night;\n'+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n totalEmissiveRadiance+=diffuseColor.rgb*vec3(.81,.53,.28)*texture2D(field,wp.xz/384.+.5).r*night;')
    }
  }
  const paint=new T.MeshStandardMaterial({color:0xfbf9ee,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  const white=new T.MeshStandardMaterial({color:0xfaf9f4,flatShading:true})
  const frame=new T.MeshStandardMaterial({color:0x394551,metalness:.33,roughness:.5})
  const led=new T.MeshBasicMaterial({color:0xffffff,toneMapped:false})
  function put(key,geo,mat,x,y,z,w,h,d,angle=0){
    const group=batches[key]??={geo,mat,transforms:[]}
    const m=new T.Matrix4().makeRotationY(angle).scale(new T.Vector3(w,h,d)).setPosition(x,y,z)
    group.transforms.push(m)
  }
  let seed=17
  function random(){seed=(seed*16807)%2147483647;return seed/2147483647}
  for(const [i,j] of roads){
    const a=junctions[i],b=junctions[j],l=length(a,b)
    const dx=(b[0]-a[0])/l,dz=(b[1]-a[1])/l,ang=Math.atan2(-dz,dx)
    function at(t,s){return [a[0]+t*dx-s*dz,a[1]+t*dz+s*dx]}
    function bar(t,s,w,h){
      const [x,z]=at(t,s)
      put('marks',box,paint,x,.018,z,w,.006,h,ang)
    }
    for(const side of [-1,1]){
      streetDetails(put,at,l,ang,side,frame,paint,box,materials)
      for(let k=-8;k<=8;k++)bar(side===1?11.65:l-11.65,k,2.5,.5)
      bar(side===1?13.8:l-13.8,-side*4.3,.32,8.45)
      const id=side===1?i:j,vertical=Math.abs(dz)>.65
      const [cx,cz]=at(side===1?10.9:l-10.9,-side*10.35)
      put('stand',rod,frame,cx,2.48,cz,.084,4.98,.084)
      obstacles.push([cx,cz,.4])
      const [bx,bz]=at(side===1?10.9:l-10.9,-side*7.2)
      put('beam',box,frame,bx,4.94,bz,.14,.14,6.48,ang)
      const [fx,fz]=at(side===1?10.9:l-10.9,-side*4.35)
      put('signal',box,frame,fx,4.46,fz,.32,1.18,.48,ang)
      for(let k=0;k<3;k++){
        put('lights',ball,led,fx+side*dx*.17,4.82-k*.36,fz+side*dz*.17,.16,.15,.16)
        lamps.push({id,vertical,k})
      }
      for(let t=20;t<l-16;t+=17.6){
        const p=at(t,side*10.55)
        if(!free(p)||!height(p)||length(p,[-24,11])<5||stations.some(s=>length(p,s.p)<6))continue
        const [x,z]=p
        obstacles.push([x,z,.53])
        put('trunk',rod,white,x,1.69,z,.113,3.12,.113)
        put('planter',box,white,x,.3,z,1.18,.29,1.18,ang)
        for(let k=0;k<6;k++){
          const f=k*Math.PI*.4,q=k===0?0:.87
          put('canopy',ball,white,x+Math.cos(f)*q,3.4+random()*.65+(k?0:1.24),z+Math.sin(f)*q,1.18,1.02+random()*.64,1.17,random()*5)
        }
      }
    }
  }
  let signal
  for(const [name,{geo,mat,transforms}] of Object.entries(batches)){
    const mesh=new T.InstancedMesh(geo,mat,transforms.length)
    transforms.forEach((m,i)=>mesh.setMatrixAt(i,m))
    mesh.castShadow=!['bicycle','marks','yellow','cycle','grates','drains','lights'].includes(name);mesh.receiveShadow=mat!==led
    if(name==='lights')signal=mesh
    scene.add(mesh)
  }
  const states=[0xff2529,0xffb213,0x09fa92,0x182331].map(c=>new T.Color(c))
  function update(time,night,charging=-1){
    lights.update(night);setCharging(charging)
    lamps.forEach(({id,vertical,k},i)=>{
      const t=phase(id,vertical,time)
      signal.setColorAt(i,states[k===(t<4.3?2:t<5?1:0)?k:3])
    })
    signal.instanceColor.needsUpdate=true
  }
  return {walkable,height,free,update,areas,distance,lights}
}

export function lighting(scene,renderer){
  scene.background=new T.Color(0xc8ddf3)
  scene.fog=new T.FogExp2(0xd4e0eb,.0067)
  const sky=new T.Mesh(new T.SphereGeometry(410,32,16),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{dusk:{value:1}},
    vertexShader:'varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 v;uniform float dusk;
      void main(){
        vec3 dir=normalize(v);
        float sundot=max(0.,dot(dir,normalize(vec3(.5,1.,-.65))));
        vec3 col=mix(vec3(.83,.9,1.),vec3(.2,.46,.91),smoothstep(-.03,.88,dir.y));
        vec3 twilight=mix(vec3(.34,.32,.43),vec3(.018,.05,.126),smoothstep(-.05,.54,dir.y));
        twilight+=vec3(.22,.09,.04)*pow(max(0.,dot(dir,normalize(vec3(-.85,0.,-.64)))),12.);
        gl_FragColor=vec4(mix(col+vec3(1.,.89,.65)*pow(sundot,9.)*.62,twilight,dusk),1.);
        #include <colorspace_fragment>
      }`
  }))
  scene.add(sky)
  const hemi=new T.HemisphereLight(0xcde3ff,0xfff1de,1.28)
  const sun=new T.DirectionalLight(0xffebce,3.85)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-40,right:40,top:40,bottom:-40,near:1,far:265})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.00016;sun.shadow.normalBias=.018;sun.shadow.radius=.96
  scene.add(sun,sun.target,hemi)
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.91
  // Fixed texel steps keep the penumbra stable while following a moving rider.
  return (x,z,night=true)=>{
    sky.material.uniforms.dusk.value=night?1:0
    scene.fog.color.setHex(night?0x999ab5:0xd4e0eb)
    hemi.color.setHex(night?0xbddaff:0xcde3ff)
    hemi.groundColor.setHex(night?0xc5bbce:0xfff1de)
    hemi.intensity=night?.43:1.28
    sun.color.setHex(night?0xffdbc9:0xffebce)
    sun.intensity=night?.76:3.85
    sky.position.set(x,0,z)
    sun.target.position.set(Math.round(x/6)*6,0,Math.round(z/6)*6)
    sun.position.copy(sun.target.position).add(new T.Vector3(-75,94,-57))
  }
}
