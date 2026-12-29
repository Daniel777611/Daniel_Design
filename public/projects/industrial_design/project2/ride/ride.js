import * as T from '/projects/ux_design/xplow/demo/fieldwork/vendor/three/three.module.js'
import {lighting,buildCity,unpack} from './city.js'
import {commuters,directions} from './district.js'
import {models} from './models.js'
import {renderMap} from './map.js'
import {mix,lerp,length,clamp,heading,closest,phase,route,approach,destinations} from './streets.js'

const $=id=>document.getElementById(id)
const exit=()=>{
  if(window.parent===window)location.assign('/industrial_design/projects/project2#zo-experience')
  else window.parent.postMessage('zo-exit',location.origin)
}
$('exit').onclick=exit
$('retry').onclick=()=>location.reload()
$('full').hidden=!document.fullscreenEnabled
$('full').onclick=async()=>{
  if(document.fullscreenElement)await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
}
async function start(){
  const scene=new T.Scene(),canvas=$('view')
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
  const camera=new T.PerspectiveCamera(46,1,.065,540)
  const [cityData,assets]=await Promise.all([unpack('./district.dat'),unpack('./zo.bin.gz')])
  const city=buildCity(scene,cityData),lights=lighting(scene,renderer)
  const {rider,zo,pose,wheel,contact,meshes}=models(scene,assets)
  const pedestrians=commuters(scene,meshes,city),guide=directions(scene)
  const map=$('map').getContext('2d')
  const smooth=(a,b,dt,k)=>mix(a,b,1-Math.exp(-k*dt))
  const turn=(a,b,dt,k)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*(1-Math.exp(-k*dt))
  const stride=(p,yaw,s)=>[p[0]-s*Math.sin(yaw),p[1]-s*Math.cos(yaw)]
  const phone=$('phone'),keys=new Set()
  let person=[-21.8,10.35],face=-1.27,yaw=-1.06,pitch=.165,orbit=0,time=0,walk=0,step=0
  let car=[0,0],direction=0,stage='walk',to=destinations[0],pickup,trip,inbound,path
  let at=0,speed=0,wait=false,lastUI=-1,board=0,elapsed=0,origin,previous='',tracking=false
  let offset=0,app=false,walkX=0,walkY=0,movingFinger=null,drag=null
  const flags=['walk','arrived']
  const riding=()=>stage==='ride'||stage==='mount'||stage==='dismount'
  function resize(){
    camera.aspect=innerWidth/innerHeight
    camera.fov=camera.aspect<.9?56:46
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.75))
    renderer.setSize(innerWidth,innerHeight,false)
  }
  resize()
  addEventListener('resize',resize)
  const destinationsUI=destinations.map(stop=>{
    const b=document.createElement('button')
    b.innerHTML='<svg><use href="#'+stop.icon+'"/></svg>'+stop.name
    b.onclick=()=>{to=stop;preview()}
    $('places').appendChild(b)
    return b
  })
  function preview(){
    pickup=closest(person)
    const nearby=stop=>length(stop.curb,person)<12
    if(nearby(to))to=destinations.find(d=>!nearby(d))
    destinationsUI.forEach((b,i)=>{
      b.setAttribute('aria-pressed',destinations[i]===to)
      b.disabled=nearby(destinations[i])
    })
    trip=route(pickup,to)
    updateUI()
  }
  function resetControl(){
    keys.clear();walkX=walkY=0;movingFinger=drag=null
    $('knob').style.transform=''
  }
  function showPhone(open){
    if(open&&['mount','dismount'].includes(stage))return
    app=open;phone.hidden=!app
    document.body.classList.toggle('app',app)
    resetControl()
    $('tips').hidden=true
    if(open&&flags.includes(stage))preview()
    else updateUI()
    if(open)$('putAway').focus({preventScroll:true})
    else $('phoneKey').focus({preventScroll:true})
  }
  function switchStage(name){
    stage=name;elapsed=0;speed=0;at=0;wait=false
    document.body.dataset.stage=stage
    document.body.classList.toggle('locked',!flags.includes(stage))
    resetControl()
    updateUI()
  }
  function request(){
    if(!flags.includes(stage))return
    inbound=approach(pickup)
    path=inbound;car=path.sample(0);direction=path.angle(0)
    zo.visible=true;tracking=true
    switchStage('pickup')
    showPhone(false)
  }
  function getOn(){
    if(stage!=='ready')return
    origin=person;path=trip;tracking=true;orbit=0
    switchStage('mount');showPhone(false)
  }
  function updateUI(){
    const select=flags.includes(stage),ready=stage==='ready',enroute=stage==='ride'
    const remaining=Math.ceil((path?.total||0)-at)
    const label=stage==='walk'?'City ride':stage==='arrived'?previous:enroute?'To '+to.name:'Pickup'
    $('zone').textContent=label
    $('primary').hidden=!ready
    $('primary').textContent='Get on ZO  →'
    $('phoneKey').hidden=['mount','dismount'].includes(stage)
    $('phoneKey').querySelector('span').textContent=select?'Open phone':'Trip map'
    const status={
      walk:elapsed<9?'Choose a destination on your phone':'',
      pickup:'ZO is on the way  ·  '+remaining+' m',
      ready:'Your ZO is here',mount:'Boarding ZO',
      ride:(wait?'Waiting at the light':to.name)+'   ·   '+remaining+' m',
      dismount:'Arriving at '+to.name,arrived:'You’ve arrived at '+previous
    }[stage]
    if($('status').textContent!==status)$('status').textContent=status
    if(!app)return
    $('places').hidden=!select
    $('cancel').hidden=stage!=='pickup'&&!ready
    $('from').textContent=select?'Current location':'Destination · '+to.name
    $('question').textContent=select?'Where to?':enroute?'On board':ready?'Ready to ride':'Meeting your ZO'
    $('summary').textContent=select?Math.ceil(trip.total)+' m   ·   Pickup near you':status
    $('confirm').textContent=select?'Request ZO':ready?'Get on ZO':'Back to city'
    renderMap(map,person,stage==='pickup'||ready?car:null,pickup,to,trip,enroute?at:0)
  }
  $('phoneKey').onclick=()=>showPhone(true)
  $('primary').onclick=getOn
  $('confirm').onclick=()=>{
    if(flags.includes(stage))request()
    else if(stage==='ready')getOn()
    else showPhone(false)
  }
  $('cancel').onclick=()=>{
    zo.visible=false;tracking=false
    switchStage('walk');showPhone(false)
  }
  $('putAway').onclick=()=>showPhone(false)
  $('help').onclick=()=>{$('tips').hidden=!$('tips').hidden}
  $('hideHelp').onclick=()=>{$('tips').hidden=true}
  addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey)return
    if(e.code.startsWith('Arrow'))e.preventDefault()
    if(e.repeat)return
    if(e.code==='Escape'){
      e.preventDefault()
      if(!$('tips').hidden)$('tips').hidden=true
      else if(app)showPhone(false)
      else exit()
    }else if(e.code==='KeyP')showPhone(!app)
    else if(e.code==='KeyE'&&stage==='ready')getOn()
    else if(!app)keys.add(e.code)
  })
  addEventListener('keyup',e=>keys.delete(e.code))
  addEventListener('blur',resetControl)
  canvas.onpointerdown=e=>{
    if(app){showPhone(false);return}
    if(drag)return
    canvas.setPointerCapture(e.pointerId)
    drag={id:e.pointerId,x:e.clientX,y:e.clientY}
    tracking=false;$('tips').hidden=true
  }
  canvas.onpointermove=e=>{
    if(e.pointerId!==drag?.id)return
    const delta=(e.clientX-drag.x)*.006
    if(riding())orbit-=delta
    else yaw-=delta
    pitch=clamp(pitch+(e.clientY-drag.y)*.004,-.08,.91)
    drag.x=e.clientX;drag.y=e.clientY
  }
  canvas.onlostpointercapture=()=>drag=null
  const stick=$('stick')
  function tilt(e){
    if(e.pointerId!==movingFinger)return
    const box=stick.getBoundingClientRect(),r=box.width*.34
    walkX=(e.clientX-box.left-box.width/2)/r
    walkY=(e.clientY-box.top-box.height/2)/r
    const l=Math.max(1,Math.hypot(walkX,walkY))
    walkX/=l;walkY/=l
    $('knob').style.transform='translate('+walkX*r+'px,'+walkY*r+'px)'
  }
  stick.onpointerdown=e=>{movingFinger=e.pointerId;stick.setPointerCapture(movingFinger);tilt(e)}
  stick.onpointermove=tilt
  stick.onlostpointercapture=()=>{movingFinger=null;walkX=walkY=0;$('knob').style.transform=''}
  const pressed=(a,b)=>Number(keys.has(a)||keys.has(b))
  function stepAlong(target){
    const x=[target[0],person[1]]
    if(city.walkable(x))person=x
    const z=[person[0],target[1]]
    if(city.walkable(z))person=z
  }
  function explore(dt){
    const x=walkX+pressed('KeyD','ArrowRight')-pressed('KeyA','ArrowLeft')
    const z=walkY+pressed('KeyS','ArrowDown')-pressed('KeyW','ArrowUp')
    const mag=Math.hypot(x,z)
    if(app||mag<.08)return
    const dir=yaw+Math.atan2(-x,-z)
    face=turn(face,dir,dt,12)
    const start=person
    stepAlong(stride(person,dir,dt*2.65*Math.min(1,mag)))
    const moved=length(start,person)
    if(moved>.0001){
      step+=moved*4.15;walk=smooth(walk,1,dt,18)
      if(stage==='arrived'&&length(person,car)>5){zo.visible=false;switchStage('walk')}
    }
  }
  function drive(dt){
    const ride=stage==='ride'
    let room=path.total-at
    wait=false
    for(const s of path.stops){
      if(s.at<at-.05||s.clear)continue
      const light=phase(s.id,s.vertical,time),gap=s.at-at
      if(light<4.3){
        if(gap<.18)s.clear=true
      }else if(gap<room){
        room=Math.max(0,gap)
        wait=gap<.7
      }
    }
    const goal=Math.min(ride?10:5.5,Math.sqrt(9*room))
    speed=clamp(goal,Math.max(0,speed-dt*6),speed+dt*4.4)
    const delta=Math.min(room,speed*dt)
    at+=delta
    car=path.sample(at)
    direction=turn(direction,path.angle(at),dt,10)
    wheel.rotation.x-=delta/.18
    if(ride){
      face=direction;person=car
      if(!drag)orbit=smooth(orbit,0,dt,1.4)
      yaw=turn(yaw,heading(path.sample(Math.max(0,at-1)),path.sample(Math.min(path.total,at+4)))+orbit,dt,4.2)
    }
    if(path.total-at<.015){
      if(ride){
        const side=heading(to.p,to.curb)
        // Use a free spot on the pavement, away from the street furniture.
        origin=[0,-.24,.24,-.46,.46].map(a=>stride(car,side+a,3.74))
          .find(p=>city.height(p)&&city.walkable(p))||stride(car,direction,-1.48)
        switchStage('dismount')
        if(app)showPhone(false)
      }else switchStage('ready')
    }
  }
  const ease=x=>x*x*(3-2*x)
  function boardVehicle(dt){
    const entering=stage==='mount'
    const duration=entering?clamp(length(origin,car)*.4+.52,1.1,4.6):1.18
    const t=clamp(elapsed/duration,0,1)
    const f=entering?t:1-t
    const pos=lerp(origin,car,ease(f))
    const moved=length(pos,person)
    step+=moved*4.2
    walk=Math.min(1,moved/(dt*2))*(1-f**4)
    person=pos
    board=ease(clamp((f-.64)/.36,0,1))
    if(entering){
      direction=turn(direction,path.angle(0),dt,5)
      face=turn(face,f<.55?heading(origin,car):direction,dt,10)
      yaw=turn(yaw,direction+orbit,dt,3.7)
      pitch=smooth(pitch,.245,dt,4)
    }else{
      const leave=heading(car,origin)
      face=turn(face,leave,dt,6)
      yaw=turn(yaw,leave+.6,dt,2)
    }
    if(t===1){
      if(entering)switchStage('ride')
      else{
        previous=to.name;tracking=false
        switchStage('arrived')
      }
    }
  }
  const point=new T.Vector3()
  function cameraFollow(dt){
    const [x,z]=person
    if((stage==='pickup'||stage==='ready')&&tracking){
      const aim=heading(person,car)
      yaw=turn(yaw,aim+(camera.aspect<.85?.38:.8),dt,4.8)
      face=turn(face,aim,dt,7)
      pitch=smooth(pitch,stage==='ready'?.225:.14,dt,5)
    }
    const pivot=rider.position.y+1.005-.12*board
    const range=(board>.1?5.05:4.35)+(innerWidth<700?.76:0)
    let distance=range*Math.cos(pitch)
    for(let n=.2;n<=distance+.3;n+=.16){
      if(!city.free(stride(person,yaw,-n))){
        distance=Math.max(.32,n-.28);break
      }
    }
    const [cx,cz]=stride(person,yaw,-distance)
    const top=Math.max(0,1-distance/3.48)*3.22
    camera.position.set(cx,pivot+range*Math.sin(pitch)+top,cz)
    camera.lookAt(x,pivot,z)
    // Keep both the rider and the arriving ZO in frame on narrow displays.
    camera.clearViewOffset()
    camera.updateMatrixWorld()
    let targetOffset=0
    if(tracking&&(stage==='pickup'||stage==='ready')){
      point.copy(zo.position);point.y+=.73;point.project(camera)
      if(point.z<1)targetOffset=clamp(point.x*.49,-.42,.42)
    }
    offset=smooth(offset,targetOffset,dt,9)
    if(Math.abs(offset)>.001)camera.setViewOffset(innerWidth,innerHeight,innerWidth*offset*.5,0,innerWidth,innerHeight)
    const nearing=stage==='ride'&&path.total-at<53
    const mark=stage==='ready'||stage==='pickup'||nearing
    $('marker').hidden=!mark
    if(mark){
      if(nearing)point.set(to.curb[0],1.65,to.curb[1])
      else {point.copy(zo.position);point.y+=1.56}
      point.project(camera)
      if(point.z>1||point.z<0||Math.abs(point.x)>1.12||nearing&&path.total-at<4)$('marker').hidden=true
      $('marker').style.left=clamp(50+point.x*50,12,88)+'%'
      $('marker').style.top=clamp(50-point.y*50,18,75)+'%'
      $('meters').textContent=nearing?to.name:stage==='ready'?'ZO  ·  Ready':'ZO  ·  '+Math.ceil(length(car,person))+' m'
    }
  }
  function update(dt){
    time+=dt;elapsed+=dt
    walk*=Math.exp(-dt*8)
    if(flags.includes(stage))explore(dt)
    else if(stage==='ride'||stage==='pickup')drive(dt)
    else if(riding())boardVehicle(dt)
    const h=city.height(person)
    rider.position.set(person[0],smooth(rider.position.y,h+board*.301,dt,30),person[1])
    rider.rotation.y=face
    zo.position.set(car[0],city.height(car),car[1])
    zo.rotation.y=direction
    contact.visible=board<.1
    pose(time,step,walk,app&&!riding(),board)
    pedestrians(time,person)
    guide(stage==='ride'?path:null,at)
    city.update(time)
    cameraFollow(dt)
    lights(...person)
    if(time-lastUI>.12){updateUI();lastUI=time}
    renderer.render(scene,camera)
  }
  const env=new T.WebGLCubeRenderTarget(128,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  const probe=new T.CubeCamera(.1,400,env)
  zo.visible=rider.visible=false
  lights(...person)
  probe.position.set(-17,1.8,4)
  pedestrians(0,person);guide(null,0);city.update(0)
  probe.update(renderer,scene)
  zo.traverse(m=>{if(m.material?.isMeshStandardMaterial){m.material.envMap=env.texture;m.material.envMapIntensity=.96}})
  rider.visible=true
  rider.position.y=city.height(person)
  switchStage('walk')
  update(.016)
  $('loading').hidden=true
  document.querySelector('main').hidden=false
  let last=performance.now()
  renderer.setAnimationLoop(now=>{
    if(!document.hidden)update(clamp((now-last)*.001,.001,.1))
    last=now
  })
}
start().catch(e=>{
  console.error(e)
  $('loading').querySelector('p').textContent='The city couldn’t load. Check your connection and WebGL support.'
  $('retry').hidden=false
})
