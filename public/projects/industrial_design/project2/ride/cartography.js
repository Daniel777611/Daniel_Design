import {junctions,roads,roadLine,CYCLE,clamp,streetNames,pinned,options,length} from './streets.js'

// The Unreal district's occupancy grid is centred at (0,0), four cells/metre.
// Both instruments project the same X,Z positions as the 3D scene. North = -Z.
export function cartography({areas,distance}){
  const raster=document.createElement('canvas')
  raster.width=raster.height=1536
  const g=raster.getContext('2d'),img=g.createImageData(1536,1536)
  const colors=[[14,16,29],[47,51,69],[28,32,48],[23,26,42],[39,44,62]]
  for(let i=0;i<areas.length;i++){
    const t=areas[i]===1?1:areas[i]===2?2:distance[i]<2?4:distance[i]<15?3:0
    const color=colors[t]
    for(let j=0;j<3;j++)img.data[4*i+j]=color[j]
    img.data[4*i+3]=255
  }
  g.putImageData(img,0,0)
  g.setTransform(4,0,0,4,768,768)
  const streets=roads.map(([a,b])=>roadLine(junctions[a],junctions[b]))
  for(const r of streets){
    for(const offset of [-CYCLE,0,CYCLE]){
      g.strokeStyle=offset?'#31565e':'#59596a'
      g.lineWidth=offset?2.13:.2
      g.beginPath()
      g.moveTo(...r.point(12.9,offset));g.lineTo(...r.point(r.size-12.9,offset));g.stroke()
    }
    for(const d of [11.6,r.size-11.6]){
      g.strokeStyle='#43485b';g.lineWidth=.48
      g.beginPath()
      for(let v=-8;v<=8;v++){g.moveTo(...r.point(d-1.2,v));g.lineTo(...r.point(d+1.2,v))}
      g.stroke()
    }
  }
  return function render(c,{width,height,frame,route,alternatives,at=0,person,face,vehicle,direction,pickup,finish,zoom=10,compact=false,viewport,origin,pin,labels=false}){
    const [left,top,w,h]=frame
    const bounds=[...(route?.pts||[]),person,vehicle,pickup,finish].filter(Boolean)
    const xx=bounds.map(p=>p[0]),zz=bounds.map(p=>p[1])
    const x0=Math.min(...xx),x1=Math.max(...xx),z0=Math.min(...zz),z1=Math.max(...zz)
    const scale=viewport?.scale??Math.min(zoom,w/Math.max(.01,x1-x0),h/Math.max(.01,z1-z0))
    const [cx,cz]=viewport?.center||[(x0+x1)/2,(z0+z1)/2]
    const x=left+w/2-cx*scale,y=top+h/2-cz*scale
    const xy=p=>[x+p[0]*scale,y+p[1]*scale]
    c.save()
    c.fillStyle='#0d101b';c.fillRect(0,0,width,height)
    c.drawImage(raster,x-192*scale,y-192*scale,384*scale,384*scale)
    if(labels){
      const size=compact?16:10
      c.fillStyle='#b1bccc';c.textAlign='center';c.textBaseline='middle'
      c.font='500 '+size+'px Arial'
      for(const [i,r] of streets.entries()){
        if((r.size-23)*scale<c.measureText(streetNames[i]).width)continue
        c.save()
        c.translate(...xy(r.point(r.size/2,0)))
        c.rotate(Math.atan2(r.z,r.x))
        c.fillText(streetNames[i],0,0)
        c.restore()
      }
      c.textBaseline='alphabetic'
    }
    c.lineCap='round';c.lineJoin='round'
    const cyan='#37f3f7'
    function line(path,color,weight,start=0){
      c.beginPath()
      c.moveTo(...xy(path.sample(start)))
      for(let j=1;j<path.pts.length;j++)if(path.dist[j]>start)c.lineTo(...xy(path.pts[j]))
      c.strokeStyle=color;c.lineWidth=weight;c.stroke()
    }
    for(const path of alternatives||[])if(path!==route)line(path,'#307479',2.4)
    if(route){
      line(route,'#0d202b',6.4)
      line(route,'#407782',3.6)
      c.shadowBlur=8;c.shadowColor='#19cddf'
      line(route,cyan,3.3,at)
      c.shadowBlur=0
    }
    function dot(pos,r,fill,outline){
      c.beginPath();c.arc(...xy(pos),r,0,Math.PI*2)
      c.fillStyle=fill;c.fill()
      if(outline){c.strokeStyle=outline;c.lineWidth=2;c.stroke()}
    }
    function marker(p,angle,r,fill){
      c.save()
      c.translate(...xy(p));c.rotate(-angle)
      c.beginPath();c.moveTo(0,-r);c.lineTo(.73*r,.76*r);c.lineTo(0,.49*r);c.lineTo(-.73*r,.76*r);c.closePath()
      c.fillStyle=fill;c.strokeStyle='#081827';c.lineWidth=2;c.stroke();c.fill()
      c.restore()
    }
    if(origin){
      // The origin is the selected physical stand, at the start of the trip.
      const [u,v]=xy(origin)
      c.strokeStyle='#65ffca';c.lineWidth=1.6
      c.beginPath();c.moveTo(u,v);c.lineTo(u,v-19);c.stroke()
      c.fillStyle='#123d38';c.beginPath();c.roundRect(u-13,v-44,26,26,7);c.fill();c.stroke()
      c.fillStyle='#adffe5';c.beginPath()
      for(const [dx,dy] of [[2,-9],[-6,1],[0,1],[-2,9],[6,-1],[1,-1]])c.lineTo(u+dx,v-31+dy)
      c.fill()
    }
    if(finish)dot(finish,compact?8:6,'#ffffff',cyan)
    if(person){
      dot(person,18,'rgba(8,207,254,.21)')
      marker(person,face,12,cyan)
    }
    if(pickup){
      c.save();c.translate(...xy(pickup))
      c.strokeStyle='#ff3340';c.lineWidth=3;c.beginPath();c.moveTo(0,0);c.lineTo(0,-20);c.stroke()
      c.fillStyle='#ff1c2b';c.beginPath();c.roundRect(-14,-27,28,14,7);c.fill();c.restore()
    }
    if(vehicle){
      if(compact){
        dot(vehicle,19,'rgba(5,205,252,.26)');marker(vehicle,direction,15,cyan)
      }else{
        dot(vehicle,10,'#101321',cyan);marker(vehicle,direction,7,'white')
      }
    }
    if(pin){
      const [px,py]=xy(pin),r=compact?11:8
      if(finish){
        c.save();c.setLineDash([3,4]);c.lineWidth=1.5;c.strokeStyle='#e4faffbb'
        c.beginPath();c.moveTo(...xy(finish));c.lineTo(px,py);c.stroke();c.restore()
      }
      c.save();c.translate(px,py)
      c.fillStyle='#ff3345';c.strokeStyle='white';c.lineWidth=1.6
      c.beginPath();c.moveTo(0,0);c.arc(0,-r*1.7,r,2.55,Math.PI*2+.59);c.closePath();c.fill();c.stroke()
      c.fillStyle='white';c.beginPath();c.arc(0,-r*1.7,r*.37,0,Math.PI*2);c.fill();c.restore()
    }
    if(!compact&&!viewport){
      const m=[1,2,5,10,20,50,100].filter(m=>m*scale<=62).at(-1)||1
      c.fillStyle='#d1dded';c.textAlign='left';c.font='500 10px Arial'
      c.fillText(m+' m',19,450);c.fillRect(19,454,m*scale,1.4)
      c.textAlign='center';c.fillText('N',268,450)
      marker([(268-x)/scale,(435-y)/scale],0,6,'white')
    }
    c.restore()
  }
}

// The same coordinate transform drives phone taps and handlebar UV hits.
// Panning moves the city beneath a fixed reticle. A tap places a pin directly.
export function destinationMap(map,frame,compact=false){
  const [left,top,w,h]=frame,mid=[left+w/2,top+h/2]
  const fit=Math.min(w/341,h/314)
  const view={center:[0,-5],scale:fit*1.22}
  let point,trip,start,drag,revision=0
  function world([x,y],center=view.center){
    return [center[0]+(x-mid[0])/view.scale,center[1]+(y-mid[1])/view.scale]
  }
  function select(stop,refit=false){
    point=stop
    trip=stop&&length(start.curb,stop.curb)>8?options(start,stop)[0]:null
    if(refit&&trip){
      const pts=trip.pts.concat([stop.pin||stop.curb])
      const xs=pts.map(p=>p[0]),zs=pts.map(p=>p[1])
      const a=Math.min(...xs),b=Math.max(...xs),c=Math.min(...zs),d=Math.max(...zs)
      view.center=[(a+b)/2,(c+d)/2]
      view.scale=Math.min(4*fit,(w-80)/Math.max(b-a,1),(h-75)/Math.max(d-c,1))
    }
    revision++
  }
  function begin(x,y){
    drag={x,y,center:view.center,pan:false}
  }
  function move(x,y){
    if(!drag)return
    const dx=x-drag.x,dy=y-drag.y
    if(!drag.pan&&Math.hypot(dx,dy)<4)return
    drag.pan=true
    view.center=[clamp(drag.center[0]-dx/view.scale,-158,162),clamp(drag.center[1]-dy/view.scale,-160,152)]
    revision++
  }
  function end(x,y,cancel=false){
    if(!drag)return
    const p=drag.pan?view.center:world([x,y])
    drag=null;revision++
    if(cancel)return
    select(pinned([clamp(p[0],-158,162),clamp(p[1],-160,152)]))
  }
  function render(ctx,person,face){
    const selected=drag?.pan?null:point
    map(ctx,{width:compact?820:300,height:compact?379:650,frame,viewport:view,
      route:drag?.pan?null:trip,person,face,finish:selected?.curb,pin:selected?.pin||selected?.curb,compact,labels:true})
    if(drag?.pan){
      ctx.save();ctx.translate(...mid)
      ctx.lineWidth=2;ctx.strokeStyle='#ffffff';ctx.beginPath();ctx.arc(0,0,9,0,Math.PI*2);ctx.stroke()
      ctx.fillStyle='#ff3345';ctx.beginPath();ctx.arc(0,0,5,0,Math.PI*2);ctx.fill();ctx.restore()
    }
  }
  function reset(origin,selection){
    start=origin;drag=null
    view.center=[0,-5];view.scale=fit*1.22
    select(selection,true)
  }
  return {select,reset,begin,move,end,render,
    zoom(factor){view.scale=clamp(view.scale*factor,fit,fit*9);revision++},
    get revision(){return revision},
    get target(){return point},get route(){return trip},
    get label(){return !point?'Tap or drag the map to drop a pin':trip?point.name+'  ·  '+Math.ceil(trip.total)+' m':'Choose a stop farther away'}
  }
}
