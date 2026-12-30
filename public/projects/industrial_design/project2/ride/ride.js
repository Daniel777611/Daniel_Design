import * as T from '/projects/ux_design/xplow/demo/fieldwork/vendor/three/three.module.js'
import {lighting,buildCity,unpack} from './city.js'
import {createFleet} from './fleet.js'
import {traffic} from './traffic.js'
import {commuters} from './district.js'
import {models} from './models.js'
import {cartography} from './cartography.js'
import {createApp} from './phone.js'
import {unrealCity} from './unreal.js'
import {illuminate} from './illumination.js'
import {createDisplay} from './map.js'
import {stations,mix,lerp,length,clamp,heading,closest,phase,options,lookUp,destinations} from './streets.js'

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
  const {space}=city,walker={}
  let vehicle
  const pedestrians=commuters(scene,meshes,city),moveTraffic=traffic(scene,city.lights,space)
  const vehicleLights=illuminate(zo,meshes)
  const fleet=createFleet(scene,zo,wheel,space,city.ground)
  const smooth=(a,b,dt,k)=>mix(a,b,1-Math.exp(-k*dt))
  const turn=(a,b,dt,k)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*(1-Math.exp(-k*dt))
  const stride=(p,yaw,s)=>[p[0]-s*Math.sin(yaw),p[1]-s*Math.cos(yaw)]
  const phone=$('phone'),keys=new Set()
  let person=[-21.8,10.35],face=-1.27,yaw=-1.06,pitch=.165,orbit=0,time=0,walk=0,step=0
  let car=[0,0],direction=0,stage='walk',to=destinations[0],pickup,trips,path
  let at=0,speed=0,wait=false,lastUI=-1,board=0,elapsed=0,origin,previous='',tracking=false
  let offset=0,app=false,walkX=0,walkY=0,movingFinger=null,drag=null
  const flags=['walk','arrived']
  const roadPitch=.065
  let selected=0,query='',paused=false,night=true,view='follow',focused=false,lookPitch=roadPitch,lookYaw=0
  let dock=null,clearance=Infinity,editFrom,editStage,mapDrag=null
  let pitchNow=roadPitch,yawNow=0,boomHeight=0
  const screenAngle=Math.atan2(2.004-1.285,.545-.11)
  const onboard=()=>['face','paths','ride','finish','choose','keyboard','thanks'].includes(stage)
  const riding=()=>onboard()||stage==='mount'||stage==='dismount'
  const first=()=>onboard()&&view==='first'
  // 36 mm full-frame gate, cropped to the viewport. The instrument
  // inspection view has a separate close focus for tapping small controls.
  function driverFov(){
    const sensorHeight=36/Math.max(1,camera.aspect)
    return T.MathUtils.radToDeg(2*Math.atan(sensorHeight/(2*50)))
  }
  function resize(){
    camera.aspect=innerWidth/innerHeight
    camera.fov=camera.aspect<.9?56:46
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.75))
    renderer.setSize(innerWidth,innerHeight,false)
  }
  resize()
  addEventListener('resize',resize)
  const views=[...document.querySelectorAll('[data-view]')]
  const map=cartography(city)
  const device=createApp(destinations,{map,refresh:updateUI,request,board:getOn,close:()=>showPhone(false),cancel:()=>{
    if(stage!=='pickup')return
    dock=fleet.release(pickup,car,direction,{path,at,speed})
    tracking=false
    showPhone(false);switchStage('walk')
  }})
  const display=createDisplay(zo,{motor,select:selectRoute,checkout,another,key:inputKey,destination:continueTo,
    keyboard:()=>{query='';switchStage('keyboard')},back:backFromMap},map)
  const useEngine=unrealCity(scene,camera,city,display.screen,canvas)
  function resetControl(){
    mapDrag=null
    keys.clear();walkX=walkY=0;movingFinger=drag=null
    $('knob').style.transform=''
    canvas.classList.remove('target')
  }
  function showPhone(open){
    if(open&&riding())return
    app=open;phone.hidden=!app
    document.body.classList.toggle('app',app)
    resetControl()
    $('tips').hidden=true
    if(open){
      display.preload()
      if(flags.includes(stage))pickup=closest(person)
      device.open(stage,pickup)
      $('putAway').focus({preventScroll:true})
    }else device.close()
    updateUI()
  }
  function switchStage(name){
    stage=name;elapsed=0;speed=0;at=0;wait=paused=false;lastUI=-1
    document.body.dataset.stage=stage
    document.body.classList.toggle('locked',!flags.includes(stage))
    document.body.classList.toggle('onboard',onboard())
    resetControl()
    updateUI()
  }
  function request(dest){
    if(!flags.includes(stage))return false
    const from=closest(person),dispatch=fleet.dispatch(from)
    if(!dispatch)return false
    dock=null
    to=dest;pickup=from
    trips=to?options(pickup,to):[]
    path=dispatch;car=path.sample(0);direction=path.bay.angle
    tracking=true
    switchStage('pickup')
    return true
  }
  function getOn(){
    if(stage!=='ready')return
    showPhone(false)
    origin=person;selected=0;path=trips[0]||path;tracking=true;orbit=0
    switchStage('mount')
  }
  function changeView(name,focus=false){
    view=name;focused=focus;lookYaw=0;lookPitch=focus?screenAngle:roadPitch
    orbit=0;pitch=.19
    yaw=direction+(view==='front'?Math.PI:0)
    canvas.classList.remove('target')
    updateUI()
  }
  function toggleDisplay(){
    if(onboard())changeView('first',!focused)
  }
  function selectRoute(i){
    if(stage!=='paths'||!trips[i])return
    selected=i;path=trips[i]
    updateUI()
  }
  function motor(){
    if(stage==='paths'){
      switchStage('ride')
      if(focused)changeView('first')
    }else if(stage==='ride'){
      paused=!paused;speed=0
      if(!paused&&focused)changeView('first')
      updateUI()
    }
  }
  function checkout(){
    if(stage!=='finish')return
    switchStage('thanks');changeView('first',true)
  }
  function another(){
    if(!['paths','finish','face'].includes(stage))return
    editStage=stage
    editFrom=stage==='finish'?to:pickup
    display.picker.reset(editFrom,stage==='paths'?to:null)
    query='';switchStage('choose');changeView('first',true)
  }
  function backFromMap(){
    if(editStage==='face'){
      // No destination was chosen on the phone. The rider can still get off.
      to={...pickup,name:'Pickup'}
      switchStage('dismount')
      return
    }else switchStage(editStage)
    changeView('first',true)
  }
  function continueTo(destination){
    if(stage!=='choose')return
    if(!destination||length(editFrom.curb,destination.curb)<=8){
      $('status').textContent=destination?'Choose a stop farther away.':'Tap the map to set a stop.'
      lastUI=time+1.7
      return
    }
    pickup=editFrom;to=destination
    trips=options(pickup,to);selected=0;path=trips[0]
    switchStage('paths');changeView('first',true)
  }
  function inputKey(k){
    if(k==='Escape')switchStage('choose')
    else if(k==='Enter'){
      const found=lookUp(query)
      if(found){display.picker.select(found,true);switchStage('choose')}
      else{$('status').textContent='Try a street on the map, such as 50 Elm St.';lastUI=time+2}
    }else if(k==='Backspace')query=query.slice(0,-1)
    else if(/^[a-z0-9 ]$/i.test(k)&&query.length<21)query+=k
  }
  function updateUI(){
    const ready=stage==='ready',on=onboard(),enroute=stage==='ride'
    const remaining=Math.max(0,Math.ceil((path?.total||0)-at))
    const label=stage==='walk'?'City ride':stage==='arrived'?previous:on&&to?'To '+to.name:'Pickup'
    if($('zone').textContent!==label)$('zone').textContent=label
    $('primary').hidden=!ready
    if(ready&&!$('primary').textContent)$('primary').textContent='Get on ZO  →'
    $('phoneKey').hidden=riding()
    $('phoneKey').querySelector('span').textContent=flags.includes(stage)?'Open phone':'Pickup details'
    $('views').hidden=!on
    views.forEach(b=>b.setAttribute('aria-pressed',b.dataset.view===view))
    $('dash').hidden=!on
    $('dash').textContent=focused?'Look ahead':'View display'
    $('motor').hidden=!enroute&&stage!=='paths'
    $('motor').querySelector('span').textContent=!enroute?'Start':paused?'Resume':'Stop'
    const status={
      walk:elapsed<9?'Choose a destination on your phone':'',
      pickup:'ZO is on the way  ·  '+remaining+' m',
      ready:'Your ZO is here',mount:'Boarding ZO',
      face:'Face ID  ·  Simulation',
      paths:focused?'Path '+(selected+1)+'  ·  Choose a path, then press Start':'View the display to choose a path',
      ride:paused?'Ride paused':wait?'Waiting for a clear path':
        first()&&!focused&&elapsed<5?'Drag down to see the controls':
        to?.name+'   ·   '+Math.round(100*at/(path?.total||1))+'%',
      finish:focused?'Arrived at '+to?.name:'View the display to check out',
      choose:'Tap or drag the map to choose a stop',keyboard:'Search the city map',
      thanks:'Trip complete',
      dismount:'Arriving at '+to?.name,arrived:previous+'  ·  '+(dock?.done?'ZO is charging':'ZO is returning to charge')
    }[stage]
    if($('status').textContent!==status)$('status').textContent=status
    if(app)device.update(stage,{person,face,car,direction,path,at:ready?path.total:at,pickup,to})
  }
  $('phoneKey').onclick=()=>showPhone(true)
  $('primary').onclick=getOn
  $('motor').onclick=motor
  $('dash').onclick=toggleDisplay
  views.forEach(b=>b.onclick=()=>changeView(b.dataset.view))
  $('light').onclick=()=>{
    night=!night
    $('light').setAttribute('aria-label',night?'Switch to daylight':'Switch to dusk')
    $('light').classList.toggle('day',!night)
  }
  $('help').onclick=()=>{$('tips').hidden=!$('tips').hidden}
  $('hideHelp').onclick=()=>{$('tips').hidden=true}
  addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey)return
    if(e.target.tagName==='INPUT'&&e.code!=='Escape')return
    if(e.code.startsWith('Arrow'))e.preventDefault()
    if(e.repeat)return
    if(e.code==='Escape'){
      e.preventDefault()
      if(!$('tips').hidden)$('tips').hidden=true
      else if(app)showPhone(false)
      else if(stage==='keyboard')inputKey('Escape')
      else if(stage==='choose')backFromMap()
      else exit()
    }else if(stage==='keyboard'&&focused&&!['Tab','Shift'].includes(e.key)){e.preventDefault();inputKey(e.key)}
    else if(onboard()){
      if(stage==='choose'&&e.key==='Enter'){e.preventDefault();continueTo(display.picker.target);return}
      if(e.code==='KeyV')changeView(views[(views.findIndex(b=>b.dataset.view===view)+1)%3].dataset.view)
      if(e.code==='KeyF')toggleDisplay()
      if(e.code==='Space'){e.preventDefault();motor()}
      if(stage==='paths'&&/^[123]$/.test(e.key))selectRoute(+e.key-1)
      if(stage==='finish'&&e.code==='Enter'){e.preventDefault();checkout()}
    }else if(e.code==='KeyP')showPhone(!app)
    else if(e.code==='KeyE'&&stage==='ready')getOn()
    else if(!app)keys.add(e.code)
  })
  addEventListener('keyup',e=>keys.delete(e.code))
  addEventListener('blur',resetControl)
  canvas.onpointerdown=e=>{
    if(app){showPhone(false);return}
    if(drag||mapDrag!==null)return
    canvas.setPointerCapture(e.pointerId)
    if(stage==='choose'&&first()&&display.gesture('begin',camera,e)){
      mapDrag=e.pointerId;return
    }
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false}
    tracking=false;$('tips').hidden=true
  }
  canvas.onpointermove=e=>{
    if(e.pointerId===mapDrag){display.gesture('move',camera,e);return}
    if(!drag){
      canvas.classList.toggle('target',onboard()&&first()&&!!display.hit(camera,e,stage,false))
      return
    }
    if(e.pointerId!==drag.id)return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    if(!drag.moved&&Math.hypot(dx,dy)<4)return
    drag.moved=true
    if(first()){
      focused=false
      lookYaw=clamp(lookYaw-dx*.0055,-2.55,2.55)
      lookPitch=clamp(lookPitch+dy*.005,-1.23,1.55)
    }else{
      if(riding())orbit-=dx*.006
      yaw-=dx*.006
      pitch=clamp(pitch+dy*.004,-.08,.91)
    }
    drag.x=e.clientX;drag.y=e.clientY
  }
  canvas.onpointerup=e=>{
    if(e.pointerId===mapDrag){display.gesture('end',camera,e);mapDrag=null;return}
    if(e.pointerId===drag?.id&&!drag.moved&&first())display.hit(camera,e,stage,true)
    drag=null
  }
  canvas.onlostpointercapture=e=>{
    if(e.pointerId===mapDrag){display.gesture('cancel',camera,e);mapDrag=null}
    drag=null
  }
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
    if(city.walkable(x)&&space.open(x,walker))person=x
    const z=[person[0],target[1]]
    if(city.walkable(z)&&space.open(z,walker))person=z
  }
  function explore(dt){
    const x=walkX+pressed('KeyD','ArrowRight')-pressed('KeyA','ArrowLeft')
    const z=walkY+pressed('KeyS','ArrowDown')-pressed('KeyW','ArrowUp')
    const mag=Math.hypot(x,z)
    if(app||mag<.08)return
    tracking=false
    const dir=yaw+Math.atan2(-x,-z)
    face=turn(face,dir,dt,12)
    const start=person
    stepAlong(stride(person,dir,dt*2.65*Math.min(1,mag)))
    const moved=length(start,person)
    if(moved>.0001){
      step+=moved*4.15;walk=smooth(walk,1,dt,18)
      if(stage==='arrived'&&length(person,origin)>4)switchStage('walk')
    }
  }
  function drive(dt){
    const ride=stage==='ride'
    const gapToWalker=space.footRoom(vehicle,path,at)
    let room=Math.min(path.total-at,clearance,gapToWalker),limit=ride?7.6:5.6
    wait=gapToWalker<.7
    if(!ride){
      if(elapsed<.9)return
      if(at<path.bay.out.total)limit=2.45
    }
    for(const s of path.stops){
      if(s.bend&&at>s.at-5&&at<s.end)limit=Math.min(limit,s.right?3.65:6.1)
      if(s.at<at-.05||s.clear)continue
      const light=phase(s.id,s.vertical,time),gap=s.at-at
      if(light<4.3){
        if(gap<.18)s.clear=true
      }else if(gap<room){
        room=Math.max(0,gap)
        wait=gap<.7
      }
    }
    const goal=Math.min(limit,Math.sqrt(9*room))
    speed=clamp(goal,Math.max(0,speed-dt*6),speed+dt*4.4)
    const wanted=Math.min(room,speed*dt)
    const steer=d=>turn(direction,heading(path.sample(d-1.05),path.sample(d+1.65)),dt,11)
    const delta=space.travel(vehicle,path,at,wanted,steer)
    if(delta<wanted){speed=delta/dt;wait=true}
    at+=delta
    car=path.sample(at)

    // A short wheelbase for steering, a longer sight line for the chase rig.
    // Average across the turn instead of aiming at one polyline edge.
    if(delta>0)direction=steer(at)
    vehicle.place(car,direction)
    wheel.rotation.x-=delta/.18
    if(ride){
      face=direction;person=car
      if(!drag)orbit=smooth(orbit,0,dt,1.4)
      const aim=heading(path.sample(at-2.4),path.sample(at+5.4))
      yaw=turn(yaw,aim+orbit+(view==='front'?Math.PI:0),dt,4.2)
    }
    if(path.total-at<.00001){
      car=path.sample(path.total)
      if(ride){
        const side=heading(to.p,to.curb)
        // Use a free spot on the pavement, away from the street furniture.
        origin=[0,-.24,.24,-.46,.46].map(a=>stride(car,side+a,3.74))
          .find(p=>city.height(p)&&city.walkable(p)&&space.open(p,walker))||stride(car,direction,-1.48)
        switchStage('finish')
        changeView('first',true)
      }else switchStage('ready')
    }
  }
  const ease=x=>x*x*(3-2*x)
  function boardVehicle(dt){
    const entering=stage==='mount'
    const duration=entering?clamp(length(origin,car)*.4+.52,1.1,4.6):1.18
    const t=clamp(elapsed/duration,0,1)
    const f=entering?t:1-t
    // Enter from the open rear. A straight sidewalk-to-deck interpolation
    // would move both feet through the side housing and its wheel.
    const rear=stride(car,direction,-1.14)
    const pos=f<.69?lerp(origin,rear,ease(f/.69)):lerp(rear,car,ease((f-.69)/.31))
    const moved=length(pos,person)
    step+=moved*4.2
    walk=Math.min(1,moved/(dt*2))*(1-f**4)
    person=pos
    board=ease(clamp((f-.715)/.195,0,1))
    if(entering){
      if(to)direction=turn(direction,path.angle(0),dt,5)
      face=turn(face,f<.55?heading(origin,rear):direction,dt,10)
      yaw=turn(yaw,direction+orbit,dt,3.7)
      pitch=smooth(pitch,.245,dt,4)
    }else{
      const leave=f>.69?direction+Math.PI:heading(rear,origin)
      face=turn(face,leave,dt,6)
      yaw=turn(yaw,heading(origin,car)-.4,dt,4)
    }
    if(t===1){
      if(entering){
        face=direction;switchStage('face')
        changeView('first',true)
      }
      else{
        previous=to.name;tracking=true
        dock=fleet.release(to,car,direction)
        switchStage('arrived')
      }
    }
  }
  function returnToBay(dt){
    fleet.update(time,dt)
    if(!dock)return
    car=dock.pos;direction=dock.angle
    if(stage==='arrived'&&tracking&&!drag){
      const aim=heading(person,dock.pos)
      yaw=turn(yaw,aim-.4,dt,5)
      face=turn(face,aim,dt,4)
      pitch=smooth(pitch,.13,dt,3)
    }
  }
  const point=new T.Vector3()
  function cameraFollow(dt){
    const [x,z]=person
    const eye=first()
    meshes[307].visible=!eye
    if(eye){
      // Eye point is fixed to the deck. Changing the field of view magnifies
      // the real handlebar, keeping fingers and the physical key in perspective.
      boomHeight=0
      const [cx,cz]=stride(person,direction,.11)
      camera.position.set(cx,zo.position.y+2.004,cz)
      pitchNow=smooth(pitchNow,lookPitch,dt,17)
      yawNow=smooth(yawNow,lookYaw,dt,17)
      camera.rotation.set(-pitchNow,direction+yawNow,0,'YXZ')
      camera.near=.016
      const lens=2*Math.atan(.204/(2*.84*Math.min(.9*camera.aspect,.94)))*180/Math.PI
      const desired=focused?lens:driverFov()
      camera.fov=Math.abs(camera.fov-desired)<.015?desired:smooth(camera.fov,desired,dt,12)
      camera.clearViewOffset()
      camera.updateMatrixWorld()
      return
    }
    pitchNow=roadPitch;yawNow=0
    camera.near=.065
    camera.fov=camera.aspect<.9?56:46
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
    const lift=board>.92&&!drag?space.boomLift(person,yaw,distance,zo):0
    boomHeight=smooth(boomHeight,lift,dt,lift>boomHeight?9:3)
    camera.position.set(cx,pivot+range*Math.sin(pitch)+top+boomHeight,cz)
    // Track the unoccupied vehicle into its bay, then return to the pedestrian.
    const focus=point.set(x,pivot,z)
    // Open on the actual stand and keep the departure visible behind the phone.
    const departure=stage==='pickup'&&tracking&&elapsed<5.8
    if(departure){
      const {r,span}=path.bay
      const [a,b]=r.point(span+5+at*.87,6.15)
      // Along a single block, glide back to the waiting pedestrian. Avoid
      // sweeping through buildings for pickups around a corner.
      const t=path.stops.length?1:1-ease(clamp((elapsed-3.3)/2.5,0,1))
      camera.position.x=mix(camera.position.x,a,t)
      camera.position.y=mix(camera.position.y,1.83,t)
      camera.position.z=mix(camera.position.z,b,t)
      focus.set(mix(x,car[0],t),mix(pivot,.95,t),mix(z,car[1],t))
    }
    if(dock&&stage==='arrived'){
      if(dock.done)dock.hold=(dock.hold||0)+dt
      const follow=tracking&&!app&&!(dock.hold>3.6)&&length(person,car)<27
      const blend=follow?ease(clamp((dock.d-.25)/6,0,1)):0
      dock.mix=smooth(dock.mix||0,blend,dt,follow?5:3)
      const t=dock.mix
      const [a,b]=stride(stride(car,direction,-4.8),direction+Math.PI/2,3.65)
      camera.position.x=mix(camera.position.x,a,t)
      camera.position.y=mix(camera.position.y,2.45,t)
      camera.position.z=mix(camera.position.z,b,t)
      focus.set(mix(x,car[0],t),mix(pivot,.99,t),mix(z,car[1],t))
      if(dock.hold>3.6&&t<.01)tracking=false
    }
    camera.lookAt(focus)
    // Keep both the rider and the arriving ZO in frame on narrow displays.
    camera.clearViewOffset()
    camera.updateMatrixWorld()
    let targetOffset=0
    if((!departure||elapsed>5.15)&&tracking&&(stage==='pickup'||stage==='ready'||stage==='arrived')){
      point.copy(zo.position);point.y+=.73;point.project(camera)
      if(point.z<1)targetOffset=clamp(point.x*.49,-.42,.42)
    }
    if(app&&innerWidth>700&&innerHeight>560)targetOffset+=.31
    offset=smooth(offset,targetOffset,dt,9)
    if(Math.abs(offset)>.001)camera.setViewOffset(innerWidth,innerHeight,innerWidth*offset*.5,0,innerWidth,innerHeight)
  }
  // Simulate everyone but upload only visible instances. Oversize the
  // bounds for cast shadows, bicycle wheels and the full headlight pool.
  const frustum=new T.Frustum(),vp=new T.Matrix4(),bounds=new T.Sphere()
  function visible(p,radius){
    bounds.center.set(p[0],1,p[1]);bounds.radius=radius
    return frustum.intersectsSphere(bounds)
  }
  function update(dt){
    time+=dt;elapsed+=dt
    const active=zo.visible&&!dock?{pos:car,angle:direction,path:stage==='ride'||stage==='pickup'?path:null,d:at}:null
    space.begin()
    const other=fleet.traffic(),foot=flags.includes(stage)||stage==='pickup'||stage==='ready'
    if(foot||stage==='mount'||stage==='dismount')space.body(walker,'pedestrian',person)
    if(active)vehicle=space.body(zo,'zo',car,direction)
    for(const unit of other)unit.body=space.body(unit,'zo',unit.pos,unit.angle)
    for(const b of stations)if(b.occupied)space.body(b,'zo',b.p,b.angle)
    pedestrians(time,person,dt)
    clearance=moveTraffic(time,person,[active,...other],night,dt)
    walk*=Math.exp(-dt*8)
    if(flags.includes(stage))explore(dt)
    else if((stage==='ride'&&!paused)||stage==='pickup')drive(dt)
    else if(stage==='mount'||stage==='dismount')boardVehicle(dt)
    else if(stage==='face'&&elapsed>1.7){if(to)switchStage('paths');else another()}
    else if(stage==='thanks'&&elapsed>1.7)switchStage('dismount')
    if(stage==='paths'){
      direction=turn(direction,path.angle(0),dt,4)
      face=direction
      if(!first()&&!drag)yaw=turn(yaw,direction+orbit+(view==='front'?Math.PI:0),dt,5)
    }
    returnToBay(dt)
    const h=mix(city.height(person),city.ground(car,direction),board)
    rider.position.set(person[0],Math.max(h+board*.301,smooth(rider.position.y,h+board*.301,dt,30)),person[1])
    rider.rotation.y=face
    zo.position.set(car[0],city.ground(car,direction),car[1])
    zo.rotation.y=direction
    contact.visible=board<.1
    pose(time,step,walk,app&&!riding(),board)
    city.update(time,night)
    cameraFollow(dt)
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    pedestrians.draw(visible)
    moveTraffic.draw(person,night,visible)
    lights(...person,night)
    vehicleLights(night,paused||wait||stage==='ready'||stage==='finish')
    display.draw(stage,selected,stage==='ride'?at/path.total:0,paused,query,elapsed,{trips,car,direction,to,at,time,wait,eye:first()})
    if(time-lastUI>.12){updateUI();lastUI=time}
    if(!useEngine(first())){
      renderer.render(scene,camera)
    }
  }
  const hdr=renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float')
  const env=new T.WebGLCubeRenderTarget(256,{type:hdr?T.HalfFloatType:T.UnsignedByteType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  const probe=new T.CubeCamera(.1,400,env)
  zo.visible=rider.visible=false
  lights(...person,night)
  probe.position.set(-17,1.8,4)
  pedestrians(0,person);pedestrians.draw();city.update(0,night)
  probe.update(renderer,scene)
  const finished=new Set()
  zo.traverse(m=>{
    const mat=m.material
    if(!mat?.isMeshStandardMaterial||finished.has(mat))return
    finished.add(mat)
    mat.envMap=env.texture;mat.envMapIntensity=1.36
  })
  moveTraffic.reflect(env.texture)
  rider.traverse(m=>{
    const mat=m.material
    if(!mat?.isMeshStandardMaterial||finished.has(mat))return
    finished.add(mat);mat.envMap=env.texture;mat.envMapIntensity=.4
  })
  rider.visible=true
  rider.position.y=city.height(person)
  switchStage('walk')
  update(.016)
  $('loading').hidden=true
  document.querySelector('main').hidden=false
  // Spread an occasional long frame over the next few samples. The weights
  // sum to one, so steady cadence runs at real speed. Do not
  // catch up hidden-tab time or apply smoothing to manual camera input.
  let last=0,stepTime=1/60
  document.addEventListener('visibilitychange',()=>{last=0;stepTime=1/60})
  renderer.setAnimationLoop(now=>{
    const raw=last?(now-last)*.001:1/60
    last=now
    if(document.hidden){last=0;return}
    const dt=clamp(raw,.001,.1)
    if(stage==='ride'&&!paused&&!drag){
      stepTime=mix(stepTime,dt,.38)
    }else stepTime=dt
    update(stepTime)
  })
}
start().catch(e=>{
  console.error(e)
  $('loading').querySelector('p').textContent='The city couldn’t load. Check your connection and WebGL support.'
  $('retry').hidden=false
})
