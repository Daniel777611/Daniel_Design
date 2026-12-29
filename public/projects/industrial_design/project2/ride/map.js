import {junctions,roads,destinations,length,lerp} from './streets.js'

// Top-down navigation in the same X/Z space as the rider. No remote map tiles.
export function renderMap(ctx,player,car,pickup,to,route,progress){
  const c=ctx.canvas,w=c.width,h=c.height
  const line=(pts,colour,width)=>{
    ctx.lineWidth=width;ctx.strokeStyle=colour;ctx.beginPath()
    pts.forEach(p=>ctx.lineTo(...screen(p)));ctx.stroke()
  }
  const dot=(pt,r,colour)=>{
    ctx.fillStyle=colour;ctx.beginPath();ctx.arc(...screen(pt),r,0,Math.PI*2);ctx.fill()
  }
  const focus=route.pts.concat([player,pickup.curb])
  const xs=focus.map(p=>p[0]),zs=focus.map(p=>p[1])
  const x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs)
  const zoom=Math.min(4.7,535/(x1-x0||1),355/(z1-z0||1))
  const screen=([x,z])=>[w/2+(x-(x0+x1)/2)*zoom,410+(z-(z0+z1)/2)*zoom]
  ctx.lineJoin='round';ctx.lineCap='round'
  ctx.fillStyle='#111420';ctx.fillRect(0,0,w,h)
  ctx.save()
  ctx.strokeStyle='#1a1d2a';ctx.lineWidth=1
  for(let i=0;i<900;i+=24){
    ctx.beginPath();ctx.moveTo(0,i);ctx.lineTo(w,i);ctx.moveTo(i,0);ctx.lineTo(i,h);ctx.stroke()
  }
  for(const [a,b] of roads)line([junctions[a],junctions[b]],'#292e42',zoom*10)
  for(const [a,b] of roads)line([junctions[a],junctions[b]],'#3b4154',1.9)
  ctx.font='600 20px Arial';ctx.fillStyle='#abb3c8';ctx.textAlign='center'
  for(const stop of destinations){
    if(stop===to||length(stop.curb,player)<28)continue
    const [x,y]=screen(stop.curb)
    if(x<54||x>w-54||y<165||y>660)continue
    ctx.fillText(stop.name,x,y-14);dot(stop.curb,5,'#919db4')
  }
  line(route.pts,'#4fabad',6)
  const ahead=[]
  for(let i=progress;i<route.total;i+=2)ahead.push(route.sample(i))
  ahead.push(to.curb)
  ctx.shadowBlur=14;ctx.shadowColor='#5ce9ef';line(ahead,'#61efee',6);ctx.shadowBlur=0
  dot(to.curb,18,'#fb273a');dot(to.curb,7,'#fff')
  const [x,y]=screen(to.curb)
  ctx.fillStyle='#fff';ctx.font='bold 26px Arial';ctx.fillText(to.name,x,y-32)
  if(car&&length(car,player)>1){
    dot(car,19,'#ff3843');ctx.fillStyle='#fff';ctx.font='bold 17px Arial'
    const [a,b]=screen(car);ctx.fillText('ZO',a,b+6)
  }
  dot(player,33,'#60dce537');dot(player,15,'white');dot(player,10,'#27dbe9')
  ctx.restore()
}
