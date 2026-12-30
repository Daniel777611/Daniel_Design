// The player, traffic and ZO share the same metre-scale ground plane.
// Circles along each body overlap to cover the mirrors, wheels and deck.
const sizes={
  pedestrian:[.39,0,0],zo:[.54,-.146,.344],bike:[.402,-.538,.58],car:[1.135,-1.58,1.66]
}
const key=(x,z)=>Math.floor(x/5)*1024+Math.floor(z/5)
export function streetSpace(free){
  const map=new Map(),moving=[],pool=[],nearby=[]
  // Index each segment in all tiles it could touch, including the widest body.
  function segment(x,z,u,v,r,kind){
    const dx=u-x,dz=v-z,pad=r+1.2
    const wall={x,z,dx,dz,len:dx*dx+dz*dz||1,r,kind}
    for(let i=Math.floor((Math.min(x,u)-pad)/5);i<=Math.floor((Math.max(x,u)+pad)/5);i++)
      for(let j=Math.floor((Math.min(z,v)-pad)/5);j<=Math.floor((Math.max(z,v)+pad)/5);j++){
        const id=i*1024+j
        if(!map.has(id))map.set(id,[])
        map.get(id).push(wall)
      }
  }
  const post=(x,z,r)=>segment(x,z,x,z,r,'post')
  function blocked(x,z,r,walking){
    if(!free([x,z],r))return true
    const walls=map.get(key(x,z))
    if(!walls)return false
    for(const w of walls){
      if(walking&&w.kind==='curb')continue
      const a=x-w.x,b=z-w.z
      const t=Math.min(1,Math.max(0,(a*w.dx+b*w.dz)/w.len))
      if((a-w.dx*t)**2+(b-w.dz*t)**2<(w.r+r)**2)return true
    }
    return false
  }
  function place([x,z],yaw=0){
    this.x=x;this.z=z;this.yaw=yaw
    const n=this.xs.length-1,sn=Math.sin(yaw),cs=Math.cos(yaw)
    for(let i=0;i<=n;i++){
      const d=n?this.back+(this.front-this.back)*i/n:0
      this.xs[i]=x-d*sn;this.zs[i]=z-d*cs
    }
  }
  function body(who,type,p,angle=0){
    const [radius,back,front]=sizes[type]
    const n=Math.ceil((front-back)/(radius*.64))
    const b=pool[moving.length]??={xs:[],zs:[],place}
    b.who=who;b.type=type;b.radius=radius
    b.back=back;b.front=front;b.xs.length=b.zs.length=n+1
    b.place(p,angle);moving.push(b)
    return b
  }
  function open(p,who){
    if(blocked(p[0],p[1],sizes.pedestrian[0],true))return false
    for(const b of moving){
      if(b.who===who||Math.abs(b.x-p[0])>3||Math.abs(b.z-p[1])>3)continue
      for(let j=0;j<b.xs.length;j++)
        if((p[0]-b.xs[j])**2+(p[1]-b.zs[j])**2<(b.radius+sizes.pedestrian[0])**2)return false
    }
    return true
  }
  // Lift the chase camera over nearby traffic before it crosses the camera
  // boom. Do not make vehicles disappear just because they pass behind ZO.
  function boomLift(p,yaw,distance,self){
    const sn=Math.sin(yaw),cs=Math.cos(yaw)
    let lift=0
    for(const b of moving){
      if(b.who===self||Math.abs(b.x-p[0])>distance+4||Math.abs(b.z-p[1])>distance+4)continue
      for(let j=0;j<b.xs.length;j++){
        const x=b.xs[j]-p[0],z=b.zs[j]-p[1],along=x*sn+z*cs
        if(along<.25||along>distance+2.2)continue
        const near=Math.max(0,Math.min(1,(distance+2.2-along)/1.5))
        const side=Math.max(0,Math.min(1,(b.radius+1.1-Math.abs(x*cs-z*sn))/.9))
        lift=Math.max(lift,near*side*(b.type==='car'?1.28:1.65))
      }
    }
    return lift
  }
  // Look ahead around the actual bend rather than through the inside corner.
  // This lets ZO brake gently before the hard sweep reaches a pedestrian.
  function footRoom(b,path,d){
    let room=Infinity
    for(const o of moving){
      if(o.type!=='pedestrian'||Math.abs(o.x-b.x)>10||Math.abs(o.z-b.z)>10)continue
      for(let t=.35;t<Math.min(room,10,path.total-d+.3);t+=.22){
        const [x,z]=path.sample(d+t)
        if((x-o.x)**2+(z-o.z)**2<1.18**2){room=Math.max(0,t-.65);break}
      }
    }
    return room
  }
  function travel(b,path,d,wanted,yawAt=null){
    if(wanted<=0)return 0
    const [r,back,front]=sizes[b.type],n=b.xs.length-1
    // Only collect neighbours once for the whole sweep, including their
    // current positions if they have already advanced during this frame.
    nearby.length=0
    for(const o of moving){
      if(o!==b&&Math.abs(o.x-b.x)<6+wanted&&Math.abs(o.z-b.z)<6+wanted)nearby.push(o)
    }
    // Sweep the exact heading the visible chassis will use, including the
    // inside rear corner. Limit the arc moved by the furthest extremity.
    const endAngle=yawAt?yawAt(d+wanted):path.angle(Math.min(d+wanted,path.total))
    const da=Math.atan2(Math.sin(endAngle-b.yaw),Math.cos(endAngle-b.yaw))
    const steps=Math.max(1,Math.ceil((wanted+Math.abs(da)*Math.max(front,-back))/.075))
    for(let step=1;step<=steps;step++){
      const arc=d+wanted*step/steps
      const at=arc>path.total?arc-path.total:arc
      const p=path.sample(at),a=yawAt?yawAt(at):path.angle(at),sn=Math.sin(a),cs=Math.cos(a)
      for(let i=0;i<=n;i++){
        const offset=back+(front-back)*i/n
        const x=p[0]-sn*offset,z=p[1]-cs*offset
        if(blocked(x,z,r,false))return wanted*(step-1)/steps
        for(const o of nearby){
          const limit=(r+o.radius)**2
          for(let j=0;j<o.xs.length;j++){
            const dx=x-o.xs[j],dz=z-o.zs[j],dist=dx*dx+dz*dz
            if(dist<limit)
              return wanted*(step-1)/steps
          }
        }
      }
    }
    return wanted
  }
  return {boomLift,footRoom,segment,post,blocked,body,open,travel,begin(){moving.length=0}}
}
