import * as T from '/projects/ux_design/xplow/demo/fieldwork/vendor/three/three.module.js'
import {streetLights,streetDetails,markings,chargingBays} from './streetscape.js'
import {roads,junctions,phase,length,stations} from './streets.js'

import {streetSpace} from './solids.js'
import {paving} from './paving.js'
import {districtMesh,canopy,skyline} from './district-mesh.js'

export async function unpack(url){
  const res=await fetch(url)
  if(!res.ok)throw new Error('Could not load '+url)
  const bytes=await res.arrayBuffer()
  if(new Uint8Array(bytes)[0]!==31)return bytes
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}

// One mipmapped mineral grain field in world space. It breaks up specular
// highlights without making the asphalt crawl as the camera moves.
function aggregate(){
  const size=512,bytes=new Uint8Array(size*size)
  let seed=8719
  for(let i=0;i<bytes.length;i++){seed=seed*16807%2147483647;bytes[i]=seed%256}
  const tex=new T.DataTexture(bytes,size,size,T.RedFormat)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.generateMipmaps=true
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter
  tex.anisotropy=4;tex.needsUpdate=true
  return tex
}
const streetShader=`
  vec2 cam=wp.xz-cameraPosition.xz;
  float h=max(.3,cameraPosition.y-wp.y);
  float range=length(cam);
  float grazing=1.-h*inversesqrt(h*h+dot(cam,cam));
  float grit=texture2D(rock,wp.xz*.21).r-.5;
  float chips=texture2D(rock,wp.xz*.069).r-.5;
  float wear=texture2D(rock,wp.xz*.0031).r;
  float wet=smoothstep(.12,.90,wear+.22*grit);
  float fade=1.-smoothstep(8.,65.,range);
  vec2 ray=cam/h;
  vec2 glint=wp.xz+ray*(4.7+chips*1.82+grit*.8);
  float lamps=texture2D(field,glint/384.+.5).r;
  float streak=texture2D(field,(glint-ray*1.65)/384.+.5).r;
  float reflection=(pow(lamps,4.)+.32*pow(streak,3.))*(.32+.74*wet);
  vec3 amber=vec3(1.,.42,.116);
  vec3 steel=vec3(.083,.204,.285);
  float sky=smoothstep(.04,.58,texture2D(setback,(wp.xz+ray*3.2)/384.+.5).r);
  float fieldHere=texture2D(field,wp.xz/384.+.5).r;
  diffuseColor.rgb*=1.+fade*(.40*grit+.21*chips-.22*wet);
  totalEmissiveRadiance+=night*(amber*reflection*.71+
    (sky*.75+.25)*steel*(.072+.24*wet)*grazing*grazing+
    vec3(.108,.049,.022)*fieldHere)*max(.12,.8+grit*.72+chips*.32);
`
const facadeShader=`
  float u=fn.x>fn.z?wp.z:wp.x;
  float floorY=(wp.y-3.85)/3.35;
  vec2 panel=vec2(u/2.2,floorY);
  vec2 d=abs(fract(panel)-.5);
  vec2 aa=clamp(fwidth(panel)*.56,vec2(.0001),vec2(.18));
  float vertical=1.-smoothstep(.045,.18,fn.y);
  float block=fract(sin(dot(floor(vec2(u*.047,0.)),vec2(156.3,45.1)))*512.);
  vec2 size=vec2(.352+block*.06,.34);
  vec2 mask=1.-smoothstep(size-aa,size+aa,d);
  float window=smoothstep(3.8,4.,wp.y)*mask.x*mask.y*vertical;
  float mullion=smoothstep(.004,.014+aa.x,d.x)*smoothstep(.004,.014+aa.y,abs(fract(panel.y)-.69));
  float inset=.65+.35*smoothstep(.12,.36,fract(panel.y));
  float lintel=smoothstep(.466-aa.y,.512+aa.y,d.y);
  float fillet=1.-smoothstep(.0,.035+aa.y,abs(fract(panel.y)-.125));
  float top=step(3.65,wp.y);
  diffuseColor.rgb*=1.-(window*.79+top*vertical*(.21*lintel+.25*fillet))*detail;
  vec2 cell=floor(panel);
  float occupied=fract(sin(dot(cell,vec2(13.464,51.71)))*674.18);
  float curtain=step(.43,occupied)*step(fract(panel.x),.2+occupied*.26);
  float glow=mix(.035,1.,step(.665,occupied))*(.43+.65*occupied)*(1.-curtain*.48);
  vec3 tint=mix(vec3(1.,.418,.137),vec3(.108,.47,.68),step(.904,occupied));
  totalEmissiveRadiance+=night*window*(glow*tint*mullion*inset+vec3(.018,.055,.092));
  // Recessed shop windows and lit soffits at street level.
  float base=vertical*(1.-top);
  float bay=abs(fract(u/4.45)-.5);
  float edge=clamp(fwidth(u)*.16,.001,.15);
  float arch=mix(length(vec2(bay,max(0.,wp.y-1.86)*.268)),
    max(bay,max(0.,wp.y-1.75)*.287),step(.56,fract(sin(floor(u/22.25)*35.2)*193.)));
  float pane=(1.-smoothstep(.405-edge,.422+edge,arch))*step(.34,wp.y)*base;
  float frame=smoothstep(.005,.017+edge,abs(bay-.218))*smoothstep(.012,.05,abs(wp.y-2.41));
  float lamp=exp(-abs(arch-.416)*56.)*base;
  float soffit=exp(-abs(wp.y-3.59)*18.)*vertical;
  float b=fract(sin(floor(u/4.45)*13.5+1.21)*456.15);
  vec3 interior=mix(vec3(.097,.37,.50),vec3(1.25,.465,.107),step(.34,b));
  float shelf=step(.84,fract(wp.y*2.7))*step(wp.y,1.89);
  float rack=.39+.38*step(.48,fract(u*1.43+fract(wp.y*.9)*.1))-.19*shelf;
  float reveal2=exp(-abs(arch-.38)*48.)*pane;
  diffuseColor.rgb*=1.-.63*reveal2;
  float cornice=exp(-abs(wp.y-3.64)*6.)*vertical;
  float stripes=step(.76,fract(u*2.6));
  diffuseColor.rgb*=1.-.55*cornice;
  vec3 V=normalize(cameraPosition-wp);
  float glancing=1.-abs(dot(V,fn));
  float strip=step(.73,fract(u*.52+V.x*3.+V.z*2.));
  totalEmissiveRadiance+=mix(vec3(.35,.48,.68),vec3(.085,.24,.315),night)*pane*frame*
    (.08+.14*stripes+.4*glancing+.17*strip);
  totalEmissiveRadiance+=window*vec3(.11,.24,.32)*(.12+glancing*.47);
  float showLight=.1+smoothstep(.55,3.06,wp.y)+.72*exp(-abs(wp.y-2.8)*22.);
  diffuseColor.rgb*=1.-.25*base-.64*pane;
  totalEmissiveRadiance+=night*detail*(interior*(.24+.6*b)*pane*frame*showLight*rack+
    vec3(1.,.39,.087)*(.48*lamp+.46*soffit+.24*base*(1.-pane)));
`

// Keep the colour of a physical white study model. Recesses are shaded in world
// coordinates so they stay registered when the camera walks around a corner.
function surface(colour,type,texture,lights){
  const mat=new T.MeshStandardMaterial({color:colour,roughness:type==='road'?.52:.84,side:T.DoubleSide,flatShading:true})
  mat.customProgramCacheKey=()=>type
  mat.onBeforeCompile=s=>{
    s.uniforms.rock={value:lights.rock}
    s.uniforms.setback={value:texture}
    s.uniforms.field={value:lights.field}
    s.uniforms.night=lights.night
    s.vertexShader='varying vec3 wp;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nwp=position;')
    s.fragmentShader='uniform sampler2D rock; uniform sampler2D field; uniform float night; uniform sampler2D setback; varying vec3 wp;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float lightField=texture2D(field,wp.xz/384.+.5).r*night;
      totalEmissiveRadiance+=diffuseColor.rgb*vec3(.81,.53,.28)*lightField*(1.-smoothstep(2.,6.,wp.y));
      float nearWall=texture2D(setback,wp.xz/384.+.5).r*10.625;
      vec3 fn=abs(normalize(cross(dFdx(wp),dFdy(wp))));
      float detail=1.-smoothstep(20.,100.,length(cameraPosition-wp));

      ${type==='blocks'?facadeShader:type==='road'?streetShader:`
        vec2 p=wp.xz/1.43;
        vec2 gap=abs(fract(p-.5)-.5)/max(fwidth(p),vec2(.0001));
        float grain1=texture2D(rock,wp.xz*.14).r;
        diffuseColor.rgb*=.83+.22*grain1-.32*(1.-min(min(gap.x,gap.y),1.))*detail;
        diffuseColor.rgb*=.55+.45*smoothstep(0.,1.85,nearWall);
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
  const ix=([x,z])=>Math.round(768+z*4)*N+Math.round(768+x*4)
  const free=(p,r=0)=>distance[ix(p)]>Math.max(10,24*r)
  const space=streetSpace(free)
  const {slab,lip}=paving(geometry[2],space)
  geometry[2]=slab;scene.add(lip)
  const poles=geometry[3].attributes.position,posts=[]
  for(let i=0;i<poles.count;i++){
    if(poles.getY(i)>.42)continue
    const x=poles.getX(i),z=poles.getZ(i)
    if(posts.some(p=>Math.abs(p[0]-x)<.55&&Math.abs(p[1]-z)<.55))continue
    posts.push([x,z]);space.post(x,z,.17)
  }
  const lights=streetLights(scene,geometry[3])
  lights.rock=aggregate()
  skyline(scene,lights.night)
  const mats=[surface(0xfaf8f3,'blocks',tex,lights),surface(0x4e5962,'road',tex,lights),surface(0xceccc2,'walk',tex,lights),
    new T.MeshStandardMaterial({color:0x737e85,flatShading:true,side:T.DoubleSide,roughness:.52,metalness:.35})]
  geometry.forEach((g,i)=>districtMesh(scene,g,mats[i],i===0||i===3))
  const ground=new T.Mesh(new T.PlaneGeometry(850,850),new T.MeshStandardMaterial({color:0xe6e5df}))

  ground.rotation.x=-Math.PI/2;ground.position.y=-.025;ground.receiveShadow=true;scene.add(ground)
  const height=p=>areas[ix(p)]===2?.16:0
  const obstacles=[]
  const walkable=p=>p[0]>-153&&p[0]<162&&p[1]>-159&&p[1]<155&&free(p)&&
    areas[ix(p)]!==0&&!obstacles.some(o=>Math.abs(o[0]-p[0])<.8&&length(p,o)<o[2])

  // One draw call for each family of repeated objects.
  const setCharging=chargingBays(scene,obstacles)
  for(const {r,span} of stations)space.segment(...r.point(span-.66,11.95),...r.point(span+.66,11.95),.24,'terminal')
  const batches={},lamps=[],materials=markings()
  const box=new T.BoxGeometry(),rod=new T.CylinderGeometry(1,1,1,10),ball=new T.IcosahedronGeometry(1,1)
  for(const mat of [materials.cycle,materials.concrete,materials.post]){
    mat.customProgramCacheKey=()=>mat===materials.cycle?'cycle':'hardware'
    mat.onBeforeCompile=shader=>{
      shader.uniforms.rock={value:lights.rock};shader.uniforms.setback={value:tex}
      shader.uniforms.field={value:lights.field}
      shader.uniforms.night=lights.night
      shader.vertexShader='varying vec3 wp;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nwp=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;')
      shader.fragmentShader='varying vec3 wp; uniform sampler2D rock; uniform sampler2D setback; uniform sampler2D field; uniform float night;\n'+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n totalEmissiveRadiance+=diffuseColor.rgb*vec3(.81,.53,.28)*texture2D(field,wp.xz/384.+.5).r*night;'+(mat===materials.cycle?streetShader:''))
    }
  }
  const paint=new T.MeshStandardMaterial({color:0xfbf9ee,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  const crown=canopy(lights),bark=new T.MeshStandardMaterial({color:0x594943,roughness:.84})
  const frame=new T.MeshStandardMaterial({color:0x394551,metalness:.33,roughness:.5})
  const led=new T.MeshBasicMaterial({color:0xffffff,toneMapped:false})
  function put(key,geo,mat,x,y,z,w,h,d,angle=0){
    if(key==='separator'){
      const dx=Math.cos(angle)*w/2,dz=-Math.sin(angle)*w/2
      space.segment(x-dx,z-dz,x+dx,z+dz,d/2,'separator')
    }
    if(key==='stand'||key==='planter')space.post(x,z,key==='stand'?.12:.71)
    if(key==='canopy')key+='-'+Math.floor(x/70)+'-'+Math.floor(z/70)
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
        put('trunk',rod,bark,x,1.69,z,.113,3.12,.113)
        put('planter',box,materials.concrete,x,.3,z,1.18,.29,1.18,ang)
        for(let k=0;k<6;k++){
          const f=k*Math.PI*.4,q=k===0?0:.87
          put('canopy',ball,crown,x+Math.cos(f)*q,3.56+random()*.85+(k?0:1.24),z+Math.sin(f)*q,1.32,1.26+random()*.64,1.38,random()*5)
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
  function update(time,night){
    lights.update(night);setCharging()
    lamps.forEach(({id,vertical,k},i)=>{
      const t=phase(id,vertical,time)
      signal.setColorAt(i,states[k===(t<4.3?2:t<5?1:0)?k:3])
    })
    signal.instanceColor.needsUpdate=true
  }
  return {walkable,height,free,update,areas,distance,lights,space}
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
        vec3 twilight=mix(vec3(.27,.55,.67),vec3(.017,.066,.175),smoothstep(-.05,.54,dir.y));
        twilight+=vec3(.36,.15,.047)*pow(max(0.,dot(dir,normalize(vec3(-.85,0.,-.64)))),12.);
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
    scene.fog.color.setHex(night?0x68a7bd:0xd4e0eb)
    hemi.color.setHex(night?0xaedffc:0xcde3ff)
    hemi.groundColor.setHex(night?0x93b2cd:0xfff1de)
    hemi.intensity=night?.68:1.28
    sun.color.setHex(night?0xffd3ad:0xffebce)
    sun.intensity=night?.88:3.85
    sky.position.set(x,0,z)
    sun.target.position.set(Math.round(x/6)*6,0,Math.round(z/6)*6)
    sun.position.copy(sun.target.position).add(new T.Vector3(-75,94,-57))
  }
}
