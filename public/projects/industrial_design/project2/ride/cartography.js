import {junctions,roads,roadLine,CYCLE,clamp} from './streets.js'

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
  return function render(c,{width,height,frame,route,alternatives,at=0,person,face,vehicle,direction,pickup,finish,zoom=10,compact=false}){
    const [left,top,w,h]=frame
    const bounds=[...(route?.pts||[]),person,vehicle,pickup,finish].filter(Boolean)
    const xx=bounds.map(p=>p[0]),zz=bounds.map(p=>p[1])
    const x0=Math.min(...xx),x1=Math.max(...xx),z0=Math.min(...zz),z1=Math.max(...zz)
    const scale=Math.min(zoom,w/Math.max(.01,x1-x0),h/Math.max(.01,z1-z0))
    const x=left+w/2-(x0+x1)*scale/2,y=top+h/2-(z0+z1)*scale/2
    const xy=p=>[x+p[0]*scale,y+p[1]*scale]
    c.save()
    c.fillStyle='#0d101b';c.fillRect(0,0,width,height)
    c.drawImage(raster,x-192*scale,y-192*scale,384*scale,384*scale)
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
    if(finish)dot(finish,7,'#ffffff',cyan)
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
    if(!compact){
      const m=[1,2,5,10,20,50,100].filter(m=>m*scale<=62).at(-1)||1
      c.fillStyle='#d1dded';c.textAlign='left';c.font='500 10px Arial'
      c.fillText(m+' m',19,450);c.fillRect(19,454,m*scale,1.4)
      c.textAlign='center';c.fillText('N',268,450)
      marker([(268-x)/scale,(435-y)/scale],0,6,'white')
    }
    c.restore()
  }
}
