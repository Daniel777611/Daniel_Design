import {stations,servicePath,phase,clamp} from './streets.js'

// Models are parked before the first call. The assigned unit uses the full
// lighting and interactive display. The other units share its mesh resources.
export function createFleet(scene,zo,wheel,space,ground){
  let current=null
  const units=stations.filter(b=>b.occupied).map(bay=>{
    const copy=zo.clone(),rolling=copy.children[zo.children.indexOf(wheel)]
    for(const child of [...copy.children])if(child.isLight)copy.remove(child)
    copy.position.set(bay.p[0],ground(bay.p,bay.angle),bay.p[1])
    copy.rotation.y=bay.angle
    scene.add(copy)
    return {copy,rolling,bay,job:null}
  })
  function nearest(stop,outbound){
    let shortest=null
    for(const bay of stations){
      if(outbound?!bay.occupied:bay.occupied||bay.reserved)continue
      const path=servicePath(bay,stop,outbound)
      if(path&&(!shortest||path.total<shortest.total))shortest=path
    }
    return shortest
  }
  function dispatch(pickup){
    const path=nearest(pickup,true)
    if(!path)return null
    if(current){
      current.copy.visible=true
      current.copy.position.copy(zo.position)
      current.copy.rotation.copy(zo.rotation)
      current.rolling.rotation.copy(wheel.rotation)
    }
    current=units.find(u=>u.bay===path.bay)
    current.copy.visible=false
    current.bay.occupied=false
    current.bay=null
    zo.position.copy(current.copy.position)
    zo.rotation.copy(current.copy.rotation)
    wheel.rotation.copy(current.rolling.rotation)
    zo.visible=true
    return path
  }
  // Reserve the berth through arrival, including if another ride is requested.
  // A cancelled dispatch continues along its lane to the next legal turn.
  function release(stop,car,angle,cancelled=null){
    const home=nearest(stop,false)
    home.bay.reserved=true
    current.job={pos:car,angle,home,done:false,path:cancelled?.path||home,
      d:cancelled?.at||0,v:cancelled?.speed||0,room:Infinity}
    return current.job
  }
  function update(time,dt){
    for(const unit of units){
      const j=unit.job
      // On dismount the return job can be created after this tick's bodies
      // were registered. Start driving on the next collision pass.
      if(!j?.body)continue
      const {path,d}=j,remaining=path.total-d
      const inbound=path===j.home
      let room=Math.min(remaining,j.room,space.footRoom(j.body,path,d)),limit=inbound&&remaining<12?3.15:5.6
      for(const s of path.stops){
        if(s.bend&&d>s.at-5&&d<s.end)limit=Math.min(limit,3.6)
        if(d<=s.at&&phase(s.id,s.vertical,time)>=4.3)room=Math.min(room,s.at-d)
      }
      j.v=clamp(Math.min(limit,Math.sqrt(6*room)),Math.max(0,j.v-dt*5),j.v+dt*2.55)
      const wanted=Math.min(room,j.v*dt)
      const steer=at=>{
        const dir=path.angle(at)-j.angle
        return j.angle+Math.atan2(Math.sin(dir),Math.cos(dir))*(1-Math.exp(-dt*12))
      }
      const dist=space.travel(j.body,path,d,wanted,steer)
      if(dist<wanted)j.v=dist/dt
      j.d+=dist
      j.pos=path.sample(j.d)
      if(dist>0)j.angle=steer(j.d)
      j.body.place(j.pos,j.angle)
      const obj=unit===current?zo:unit.copy
      const rolling=unit===current?wheel:unit.rolling
      obj.position.set(j.pos[0],ground(j.pos,j.angle),j.pos[1]);obj.rotation.y=j.angle
      rolling.rotation.x-=dist/.18
      if(path.total-j.d<.001){
        if(!inbound){j.path=j.home;j.d=0;continue}
        j.done=true
        unit.bay=j.home.bay
        unit.bay.occupied=true;unit.bay.reserved=false
        unit.job=null
      }
    }
  }
  return {dispatch,release,update,traffic:()=>units.flatMap(u=>u.job?[u.job]:[])}
}
