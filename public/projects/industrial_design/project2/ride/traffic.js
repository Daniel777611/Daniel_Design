import * as T from '/projects/ux_design/xplow/demo/fieldwork/vendor/three/three.module.js'
import {finish} from './finish.js'
import {junctions,phase,lerp,length,clamp,lanePath} from './streets.js'

function circuit(nodes,offset){
  const loop=nodes.map(i=>junctions[i]),start=lerp(loop.at(-1),loop[0],.5)
  return lanePath([start,...loop,start],offset)
}
// Reserve just the overlapping stretch of two turns. Parallel traffic and
// followers on the same path can cross together while the light is green.
function crossings(){
  const cache=new WeakMap()
  function tail(a,b){
    if(a===b||length(a.points[0],b.points[0])<1.05)return -1
    if(!cache.has(a))cache.set(a,new WeakMap())
    const rows=cache.get(a)
    if(rows.has(b))return rows.get(b)
    let end=-1
    for(let i=a.points.length-1;i>=0;i--){
      if(b.points.some(p=>length(p,a.points[i])<a.radius+b.radius)){
        end=a.at+i+2*a.radius;break
      }
    }
    rows.set(b,end)
    return end
  }
  const busy=junctions.map(()=>[])
  function occupy(f){
    const reach=f.bike?.28:1.86
    for(const s of f.path.stops){
      if(f.d+reach<=s.at+.02||f.d>s.end+reach)continue
      busy[s.id].push([s,f.d])
    }
  }
  function register(path,bike){
    for(const s of path.stops)if(!s.points){
      s.radius=bike?.58:1.18
      s.points=Array.from({length:Math.ceil(s.end-s.at)+1},(_,i)=>path.sample(s.at+i))
    }
  }
  return {
    register,occupy,
    begin(flows){
      for(const row of busy)row.length=0
      for(const f of flows)occupy(f)
    },
    blocked:s=>busy[s.id].some(([other,d])=>tail(other,s)>d)
  }
}

function trafficFlows(){
  const flows=[]
  function populate(nodes,count,offset,bike=false,seed=.42){
    const path=circuit(nodes,offset)
    for(let n=0;n<count;n++){
      const d=path.total*(n+seed)/count
      const cruise=bike?3.8+(n%4)*.39:9.5+(n%4)*.71
      flows.push({bike,path,d,pos:path.sample(d),angle:path.angle(d),speed:cruise,cruise,cycle:n,tint:flows.length,braking:false})
    }
  }
  const routes=[[3,4,5,9,8,7,6],[6,7,8,9,15,14,13,12,10],[6,7,11,10],[0,1,4,7,6,3],[4,5,9,8,14,13,11,7]]
  for(const [i,route] of routes.entries()){
    const lane=i===2||i===3?1.56:4.57
    populate(route,[9,11,6,8,9][i],lane,false,.15+i*.14)
    populate([...route].reverse(),[9,12,6,9,10][i],lane,false,.82-i*.14)
  }
  populate(routes[0],8,7.21,true,.67)
  populate(routes[1],9,7.21,true,.46)
  populate([...routes[2]].reverse(),5,7.21,true,.21)
  populate([...routes[4]].reverse(),7,7.21,true,.77)
  // Never initially stack vehicles from two overlapping circuits.
  return flows.filter((f,i)=>!flows.slice(0,i).some(g=>g.bike===f.bike&&length(g.pos,f.pos)<(g.bike?5:9)))
}

function shell(sections){
  const geom=new T.BufferGeometry(),verts=[],indices=[]
  for(const [z,w,b,t] of sections){
    for(const [x,h] of [[-.9,0],[-1,.21],[-.99,.78],[-.9,.96],[-.64,1],[.64,1],[.9,.96],[.99,.78],[1,.21],[.9,0]])
      verts.push(w*x,b+(t-b)*h,z)
  }
  const last=verts.length/3-10
  for(let row=0;row<last;row+=10)for(let i=0;i<10;i++){
    const a=row+i,b=row+(i+1)%10
    indices.push(a,b,b+10,a,b+10,a+10)
  }
  for(let i=1;i<=8;i++)indices.push(0,i,i+1,last,last+i+1,last+i)
  geom.setAttribute('position',new T.Float32BufferAttribute(verts,3));geom.setIndex(indices)
  geom.computeVertexNormals()
  return geom
}
function poolMap(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=128
  const c=canvas.getContext('2d'),g=c.createRadialGradient(64,64,0,64,64,64)
  g.addColorStop(0,'white');g.addColorStop(.45,'rgba(255,255,255,.55)');g.addColorStop(1,'rgba(255,255,255,0)')
  c.fillStyle=g;c.fillRect(0,0,128,128)
  return new T.CanvasTexture(canvas)
}
export function traffic(scene,lamps,space){
  const flows=trafficFlows(),batches=new Map(),root=new T.Matrix4(),local=new T.Matrix4(),result=new T.Matrix4()
  // Only the nearest headlamps need full 3D spill on passing people and
  // street furniture. All other vehicles retain their beams on the road.
  const beams=[0,1].map(()=>{
    const light=new T.SpotLight(0xc9e4ff,0,9.8,.49,.87,2)
    scene.add(light,light.target)
    return light
  })
  function headlamps(person,night){
    let first=null,second=null
    for(const f of flows){
      const x=f.pos[0]-person[0],z=f.pos[1]-person[1]
      f.proximity=x*x+z*z
      if(f.proximity>400||f.bike)continue
      if(!first||f.proximity<first.proximity){second=first;first=f}
      else if(!second||f.proximity<second.proximity)second=f
    }
    for(let i=0;i<2;i++){
      const light=beams[i],f=i?second:first
      if(!f||!night){light.intensity=0;continue}
      const [x,z]=f.pos,dx=-Math.sin(f.angle),dz=-Math.cos(f.angle)
      light.intensity=23*clamp((400-f.proximity)/280,0,1)
      light.position.set(x+dx*2.3,.61,z+dz*2.3)
      light.target.position.set(x+dx*7.5,.06,z+dz*7.5)
    }
  }
  const gates=crossings()
  for(const f of flows)gates.register(f.path,f.bike)
  const halo=new T.PlaneGeometry()
  const flat=new T.PlaneGeometry().rotateX(-Math.PI/2),box=new T.BoxGeometry(),ball=new T.SphereGeometry(1,12,8)
  const tyre=new T.CylinderGeometry(1,1,1,22).rotateZ(Math.PI/2),tube=new T.CylinderGeometry(1,1,1,7)
  const ring=new T.TorusGeometry(.322,.022,7,27).rotateY(Math.PI/2)
  const body=shell([[-2.24,.7,.2,.66],[-2.08,.88,.15,.76],[-1.55,.94,.16,.83],[-.91,.94,.15,.89],[1.52,.94,.15,.94],[2.06,.89,.18,.91],[2.21,.76,.25,.82]])
  const glass=shell([[-1.23,.826,.81,.85],[-.46,.718,.85,1.344],[-.24,.714,.86,1.389],[.79,.705,.86,1.38],[1.77,.82,.87,.948]])
  const roof=shell([[-.49,.65,1.33,1.355],[-.26,.686,1.366,1.41],[.77,.676,1.35,1.4],[.97,.65,1.28,1.314]])
  const color=new T.Color(),v=new T.Vector3(),u=new T.Vector3(),q=new T.Quaternion(),up=new T.Vector3(0,1,0)
  const scale=new T.Vector3(),radial=poolMap()
  const mats={
    paint:new T.MeshPhysicalMaterial({side:T.DoubleSide,metalness:.42,roughness:.235,clearcoat:.91,clearcoatRoughness:.115}),
    trim:new T.MeshStandardMaterial({roughness:.53}),
    windows:new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.115,metalness:.78}),
    light:new T.MeshBasicMaterial({toneMapped:false}),
    glow:new T.MeshBasicMaterial({map:radial,transparent:true,opacity:.64,toneMapped:false,depthWrite:false,blending:T.AdditiveBlending}),
    shadow:new T.MeshBasicMaterial({map:radial,transparent:true,opacity:.82,depthWrite:false})
  }
  finish(mats.paint,lamps,1)
  finish(mats.windows,lamps,1.35)
  finish(mats.trim,lamps,.17)
  mats.glow.side=T.DoubleSide
  const colors=[0xffa207,0x384552,0xe2e1dc,0x15394b,0xa1221d,0x667886,0xffac0e,0x222532,0xbfc6d2,0xfee8c3]
  function put(geo,mat,tint,x=0,y=0,z=0,w=1,h=1,d=1,rot=null){
    const id=geo.id+'_'+mat
    let m=batches.get(id)
    if(!m){
      const cap=(geo===box||geo===tube||geo===tyre||geo===ball)?2200:400
      m=new T.InstancedMesh(geo,mats[mat],cap);m.frustumCulled=false
      m.castShadow=mat==='paint'||mat==='trim'||mat==='windows'
      m.receiveShadow=m.castShadow;m.count=0;scene.add(m);batches.set(id,m)
      if(mat==='glow')m.renderOrder=2
    }
    if(rot)local.makeRotationFromQuaternion(rot)
    else local.identity()
    local.scale(scale.set(w,h,d)).setPosition(x,y,z)
    m.setMatrixAt(m.count,result.multiplyMatrices(root,local))
    m.setColorAt(m.count++,color.setHex(tint))
  }
  function link(a,b,r,tint){
    v.set(...a);u.set(...b).sub(v)
    const d=u.length()
    v.addScaledVector(u,.5)
    q.setFromUnitVectors(up,u.normalize())
    put(tube,'trim',tint,v.x,v.y,v.z,r,d,r,q)
  }
  const placard=new T.PlaneGeometry(),reverse=new T.Quaternion().setFromAxisAngle(up,Math.PI)
  const sign=document.createElement('canvas')
  sign.width=192;sign.height=50
  const label=sign.getContext('2d')
  label.fillStyle='#ffdc86';label.fillRect(0,0,192,50)
  label.fillStyle='#1e2023';label.font='bold 42px Arial';label.textAlign='center';label.fillText('T A X I',96,41)
  const signMap=new T.CanvasTexture(sign)
  signMap.colorSpace=T.SRGBColorSpace
  mats.taxi=new T.MeshBasicMaterial({map:signMap,toneMapped:false})
  const black=0x171b22,metal=0x9fa8ad,white=0xe8f7ff
  function automobile(f,night){
    const paint=colors[f.tint%colors.length]
    put(body,'paint',paint);put(glass,'windows',0x5c7687);put(roof,'paint',paint)
    const taxi=f.tint%10===0||f.tint%10===6
    if(taxi){
      put(box,'trim',black,0,1.428,.16,.62,.058,.24)
      put(box,'light',0xffd488,0,1.526,.16,.523,.145,.175)
      for(const sign of [-1,1])put(placard,'taxi',0xffffff,0,1.526,sign*.091+.16,.516,.137,1,sign<0?reverse:null)
    }
    put(box,'trim',metal,0,.758,-2.109,1.45,.02,.035)
    put(box,'trim',metal,0,.34,2.2,1.36,.025,.04)
    put(box,'trim',black,0,.196,2.039,1.55,.08,.14)
    put(box,'trim',black,0,.236,-2.168,1.48,.063,.17)
    put(box,'trim',0x262935,0,.617,-2.239,.696,.147,.04)
    put(box,'trim',metal,0,.65,-2.262,.675,.016,.013)
    put(box,'trim',metal,0,.698,2.22,.92,.012,.02)
    put(box,'trim',black,0,.31,-2.226,1.22,.22,.038)
    put(box,'trim',black,0,.65,2.19,1.26,.175,.055)
    for(const s of [-1,1]){
      put(box,'trim',0xd0d0c9,0,.465,s*2.24,.45,.125,.03)
      link([s*.807,.88,-1.18],[s*.704,1.334,-.46],.041,paint)
      link([s*.704,1.35,.76],[s*.805,.932,1.72],.052,paint)
      link([s*.7,1.354,-.46],[s*.7,1.362,.76],.024,metal)
      link([s*.798,.897,.095],[s*.703,1.368,.095],.046,black)
      put(box,'trim',metal,s*.819,.893,.202,.032,.021,2.58)
      put(box,'trim',black,s*.935,.223,.02,.021,.088,2.67)
      put(box,'trim',metal,s*.947,.278,.02,.008,.014,2.52)
      put(box,'trim',0x333439,s*.941,.546,.145,.006,.531,.005)
      put(box,'trim',metal,s*.83,.926,-.8,.31,.028,.047)
      put(ball,'paint',paint,s*.97,.961,-.8,.14,.067,.087)
      put(box,'trim',metal,s*.923,.809,.06,.032,.035,.17)
      put(box,'trim',metal,s*.923,.833,1.02,.032,.035,.17)
      for(const z of [-1.405,1.412]){
        put(tyre,'trim',black,s*.83,.335,z,.222,.333,.333)
        put(tyre,'trim',metal,s*.946,.335,z,.028,.228,.228)
        put(tyre,'trim',0x424955,s*.962,.335,z,.011,.158,.158)
        put(tyre,'trim',metal,s*.972,.335,z,.013,.067,.067)
        for(let k=0;k<5;k++){
          const a=k*Math.PI*.4-f.cycle
          const dx=s*.976
          link([dx,.335,z],[dx,.335+Math.cos(a)*.20,z+Math.sin(a)*.20],.017,metal)
        }
      }
      put(box,'trim',black,s*.586,.60,-2.194,.421,.13,.074)
      put(box,'light',white,s*.578,.63,-2.24,.381,.042,.055)
      put(box,'light',white,s*.736,.597,-2.239,.035,.096,.041)
      put(box,'light',0xffad36,s*.845,.608,-2.14,.033,.04,.092)
      put(box,'light',0xff2919,s*.781,.648,2.18,.064,.145,.115)
      put(box,'light',0xff542e,s*.657,.594,2.191,.311,.027,.075)
      put(box,'light',f.braking?0xff5453:0xff1725,s*.596,.721,2.178,.444,.077,.12)
      put(box,'light',0xff3022,s*.831,.703,2.075,.041,.12,.22)
      if(night){
        put(halo,'glow',0x98b9d6,s*.602,.59,-2.273,1.08,.51,1)
        put(halo,'glow',f.braking?0xfd3035:0xb11424,s*.596,.721,2.25,.98,.39,1)
        put(flat,'glow',0x9bb4d2,s*.78,.036,-4.16,2.61,1,6.69)
        put(flat,'glow',f.braking?0xfb2025:0x9f1928,s*.62,.035,2.32,1.42,1,f.braking?2.65:1.72)
      }
    }
    if(f.braking)put(box,'light',0xff2235,0,1.263,1.19,.54,.033,.08)
    put(flat,'shadow',0x050911,0,.029,0,3.84,1,6.96)
  }
  function cyclist(f,night){
    const frame=colors[(f.tint*3)%colors.length],jacket=colors[(f.tint+5)%colors.length],skin=0xcba78b
    for(const z of [-.59,.54]){
      put(ring,'trim',black,0,.345,z)
      put(tyre,'trim',metal,0,.345,z,.105,.044,.044)
      for(let n=0;n<5;n++){
        const a=Math.PI*n/5-f.cycle*2.8,y=.31*Math.sin(a),d=.31*Math.cos(a)
        link([0,.345+y,z+d],[0,.345-y,z-d],.004,metal)
      }
    }
    for(const pair of [[[.34,.54],[.78,.2]],[[.78,.2],[.33,.05]],[[.33,.05],[.34,.54]],[[.33,.05],[.73,-.425]],[[.78,.2],[.73,-.425]],[[.34,-.59],[.97,-.328]],[[.33,.05],[.88,.243]]])
      link([0,...pair[0]],[0,...pair[1]],.023,frame)
    link([-.26,.964,-.33],[.26,.964,-.33],.016,black)
    put(ball,'trim',black,0,.898,.24,.095,.037,.15)
    const nod=.012*Math.sin(f.cycle*2)
    put(ball,'trim',black,0,1.009+nod,.18,.161,.13,.153)
    link([0,1.02+nod,.176],[0,1.37+nod,-.05],.15,jacket)
    put(ball,'trim',jacket,0,1.38+nod,-.05,.201,.13,.144)
    link([0,1.37,-.04],[0,1.55,-.138],.068,skin)
    put(ball,'trim',skin,0,1.575+nod,-.16,.103,.133,.112)
    put(ball,'trim',0xdadcdc,0,1.66+nod,-.153,.124,.085,.15)
    for(const s of [-1,1]){
      const elbow=[s*.238,1.17,-.11],knee=[s*.12,.68+s*.145*Math.cos(f.cycle),-.184-s*.08*Math.sin(f.cycle)]
      const foot=[s*.117,.374+s*.16*Math.cos(f.cycle),.063+s*.16*Math.sin(f.cycle)]
      link([s*.148,1.389+nod,-.055],elbow,.052,jacket)
      link(elbow,[s*.22,.978,-.33],.039,skin)
      link([s*.087,1.019+nod,.18],knee,.076,black);link(knee,foot,.051,0x323746)
      link([0,.33,.05],foot,.012,metal)
      put(ball,'trim',0xe3ddd4,foot[0],foot[1],foot[2]-.042,.05,.039,.12)
    }
    put(ball,'light',white,0,.93,-.391,.044,.041,.036)
    put(ball,'light',0xff001c,0,.829,.363,.039,.044,.037)
    if(night){
      put(halo,'glow',0xa5c4e8,0,.93,-.43,.38,.34,1)
      put(halo,'glow',0xe22838,0,.829,.406,.32,.29,1)
      put(flat,'glow',0xa2b9ce,0,.035,-1.64,1.28,1,3.45)
      put(flat,'glow',0xb71a21,0,.035,.72,.64,1,1.21)
    }
    put(flat,'shadow',0x0b1016,0,.029,0,1.33,1,2.3)
  }
  function clearance(f,p,r){
    const dx=p[0]-f.pos[0],dz=p[1]-f.pos[1],sn=Math.sin(f.angle),cs=Math.cos(f.angle)
    const along=-dx*sn-dz*cs,across=Math.abs(dx*cs-dz*sn)
    if(along<.04||across>r)return Infinity
    return along
  }
  function advance(time,person,zo,night,dt){
    const shuttles=zo.filter(Boolean)
    for(const f of flows)f.body=space.body(f,f.bike?'bike':'car',f.pos,f.angle)
    gates.begin(flows)
    // Give an approaching ZO priority over new, conflicting turns.
    for(const rider of shuttles){
      rider.room=Infinity
      for(const other of shuttles)if(other!==rider&&Math.cos(rider.angle-other.angle)>.45)
        rider.room=Math.min(rider.room,Math.max(0,clearance(rider,other.pos,1)-1.75))
      if(!rider.path)continue
      gates.register(rider.path,true)
      for(const s of rider.path.stops){
        const gap=s.at-rider.d
        if(gap<0||gap>10||phase(s.id,s.vertical,time)>=4.3)continue
        if(gates.blocked(s))rider.room=Math.min(rider.room,gap)
        else gates.occupy({...rider,bike:true,d:s.at})
      }
      gates.occupy({...rider,bike:true})
    }
    for(const f of flows){
      let room=Infinity
      for(const s of f.path.stops){
        const gap=s.at-f.d-(f.bike?.28:1.86)
        if(gap<-.02||gap>24)continue
        if(phase(s.id,s.vertical,time)>=4.3||gap<15&&gates.blocked(s))room=Math.min(room,Math.max(0,gap))
        if(s.bend)room=Math.min(room,gap+(s.right?2:6))
      }
      for(const g of flows){
        if(f===g||Math.abs(f.pos[0]-g.pos[0])>20||Math.abs(f.pos[1]-g.pos[1])>20)continue
        if(Math.cos(f.angle-g.angle)<.44)continue
        room=Math.min(room,clearance(f,g.pos,f.bike?.94:1.62)-(f.bike?1.94:3.22)-(g.bike?.73:2.27))
      }
      for(const z of shuttles)room=Math.min(room,clearance(f,z.pos,f.bike?1:1.67)-(f.bike?2:3.63))
      room=Math.min(room,clearance(f,person,f.bike?.83:1.32)-(f.bike?1.9:3.24))
      const goal=Math.min(f.cruise,Math.sqrt(Math.max(0,room)*6.5))
      f.braking=f.speed>goal+.4||goal<.6
      f.speed=clamp(goal,Math.max(0,f.speed-dt*6),f.speed+dt*2.65)
      const wanted=Math.min(f.speed*dt,Math.max(0,room))
      const travel=space.travel(f.body,f.path,f.d,wanted)
      if(travel<wanted)f.speed=travel/dt
      const prev=f.d
      f.d=(f.d+travel)%f.path.total
      const reach=f.bike?.28:1.86
      if(f.path.stops.some(s=>prev+reach<=s.at+.02&&f.d+reach>s.at+.02))gates.occupy(f)
      f.cycle+=travel*(f.bike?1.45:2.98)
      f.pos=f.path.sample(f.d);f.angle=f.path.angle(f.d);f.body.place(f.pos,f.angle)
      for(const z of shuttles)if(Math.cos(f.angle-z.angle)>.45)
        z.room=Math.min(z.room,Math.max(0,clearance(z,f.pos,f.bike?1.18:1.69)-(f.bike?2:3.2)))
    }
    headlamps(person,night)
    return zo[0]?.room??Infinity
  }
  advance.draw=(person,night,visible)=>{
    for(const m of batches.values())m.count=0
    for(const f of flows){
      if(length(f.pos,person)>(f.bike?65:112)||!visible(f.pos,f.bike?5:11))continue
      root.makeRotationY(f.angle).setPosition(f.pos[0],.01,f.pos[1])
      if(f.bike)cyclist(f,night)
      else automobile(f,night)
    }
    for(const m of batches.values()){
      for(const buffer of [m.instanceMatrix,m.instanceColor]){
        if(!buffer||!m.count)continue
        buffer.clearUpdateRanges()
        buffer.addUpdateRange(0,m.count*buffer.itemSize)
        buffer.needsUpdate=true
      }
    }
  }
  advance.reflect=map=>{
    mats.paint.envMap=mats.windows.envMap=map
    mats.paint.envMapIntensity=1.58
    mats.windows.envMapIntensity=1.28
  }
  return advance
}
