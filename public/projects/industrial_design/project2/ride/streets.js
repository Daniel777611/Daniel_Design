// Junction centres in the Robotaxi district, converted to the web scene's metres.
// Map, curb pickup, road markings and vehicle navigation all use the same edges.
export const junctions = [
  [-361.97,-113.5],[-148.4,-110.86],[70.61,-108.02],
  [-363.88,17.38],[-153.19,19.16],[70.86,5.58],
  [-365.77,117.64],[-157.01,116.72],[-40.41,116.66],[71.93,115.37],
  [-367.91,231.71],[-159.74,224.52],
  [-370.26,328.97],[-161.17,331.25],[-55.71,332.71],[74.73,334.9]
].map(([x,z])=>[(x+157)*.68,(z-117)*.68])
export const roads = [
  [0,1],[1,2],[3,4],[4,5],[6,7],[7,8],[8,9],[10,11],[12,13],[13,14],[14,15],
  [0,3],[3,6],[6,10],[10,12],[1,4],[4,7],[7,11],[11,13],[8,14],[2,5],[5,9],[9,15]
]
export const mix = (a,b,t)=>a+(b-a)*t
export const lerp = (a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t)]
export const length = (a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
export const clamp = (v,lo,hi)=>Math.max(lo,Math.min(hi,v))
export const heading = (a,b)=>Math.atan2(a[0]-b[0],a[1]-b[1])
export const phase = (id,vertical,time)=>(time+id*1.7+(vertical?5:0))%10

// Positive offset is always to the right in travel coordinates (world +Z is south).
export const CYCLE=7.66
export function roadLine(a,b){
  const size=length(a,b),x=(b[0]-a[0])/size,z=(b[1]-a[1])/size
  return {size,x,z,point:(d,offset=0)=>[a[0]+d*x-z*offset,a[1]+d*z+x*offset]}
}
function stop(name,icon,edge,t,side) {
  const [a,b]=roads[edge].map(i=>junctions[i]),r=roadLine(a,b)
  return {name,icon,edge,t,side,p:r.point(r.size*t),curb:r.point(r.size*t,CYCLE*side)}
}
export const destinations=[
  stop('Home','home',3,.45,1),stop('Company','office',19,.5,-1),stop('Shopping','bag',7,.52,1)
]
export function closest(pos){
  let best
  roads.forEach(([i,j],edge)=>{
    const a=junctions[i],b=junctions[j],r=roadLine(a,b)
    // Leave room for the crossing, signal posts and the turn at both ends.
    const t=clamp((pos[0]-a[0])*r.x+(pos[1]-a[1])*r.z,18,r.size-18)/r.size
    for(const side of [-1,1]){
      const candidate=stop('Pickup','',edge,t,side),dist=length(pos,candidate.curb)
      if(!best||dist<best.dist)best={...candidate,dist}
    }
  })
  return best
}

const links=junctions.map(()=>[])
for(const [a,b] of roads){links[a].push(b);links[b].push(a)}
export function options(from,to){
  const head=roads[from.edge][from.side>0?1:0],tail=roads[to.edge][to.side>0?0:1]
  const before=roads[from.edge].find(n=>n!==head),after=roads[to.edge].find(n=>n!==tail)
  const queue=[{ids:[head],cost:0}],results=[]
  if(from.edge===to.edge&&from.side===to.side&&(to.t-from.t)*from.side>0)
    results.push(lanePath([from.p,to.p]))
  // Enter and leave each stop in the direction of its bicycle lane.
  // A route may work around a block but cannot reverse in the middle of a road.
  while(queue.length&&results.length<3){
    queue.sort((a,b)=>b.cost-a.cost)
    const {ids,cost}=queue.pop(),last=ids.at(-1),prior=ids.at(-2)??before
    if(last===tail&&prior!==after){
      results.push(lanePath([from.p,...ids.map(n=>junctions[n]),to.p]))
      continue
    }
    for(const n of links[last]){
      if(n===prior||ids.includes(n)&&n!==tail||ids.length>11)continue
      queue.push({ids:[...ids,n],cost:cost+length(junctions[last],junctions[n])})
    }
  }
  return results.sort((a,b)=>a.total-b.total)
}
export function lanePath(raw,offset=CYCLE){
  const lines=raw.slice(0,-1).map((p,i)=>roadLine(p,raw[i+1]))
  const pts=[lines[0].point(0,offset)],stops=[],dist=[0]
  function push(p){
    const step=length(p,pts.at(-1))
    if(step<.00001)return
    dist.push(dist.at(-1)+step);pts.push(p)
  }
  for(let i=0;i<lines.length-1;i++){
    const r=lines[i],s=lines[i+1],id=junctions.indexOf(raw[i+1])
    const cross=r.x*s.z-r.z*s.x,dot=r.x*s.x+r.z*s.z
    const bend=Math.abs(cross)>.36
    const start=r.point(r.size-12.9,offset),end=s.point(12.9,offset)
    const mid=r.point(r.size-offset*cross/(1+dot),offset)
    push(start)
    if(id>=0)stops.push({at:Math.max(0,dist.at(-1)-1.75),id,vertical:Math.abs(r.z)>.65,bend,right:cross>.36})
    for(let j=1;j<=20;j++){
      const t=j/20
      push(lerp(lerp(start,mid,t),lerp(mid,end,t),t))
    }
    if(id>=0)stops.at(-1).end=dist.at(-1)
  }
  push(lines.at(-1).point(lines.at(-1).size,offset))
  return trace(pts,dist,stops)
}
function trace(pts,dist,stops=[]){
  const total=dist.at(-1)
  function sample(d){
    if(d<=0)return pts[0]
    if(d>=total)return pts.at(-1)
    let lo=0,hi=dist.length-1
    while(hi-lo>1){
      const m=(hi+lo)>>1
      if(dist[m]<d)lo=m
      else hi=m
    }
    return lerp(pts[lo],pts[hi],(d-dist[lo])/(dist[hi]-dist[lo]))
  }
  return {sample,pts,dist,stops,total,angle:d=>heading(sample(d-.38),sample(d+.38))}
}
export function approach(pickup){
  const a=junctions[roads[pickup.edge][pickup.side>0?0:1]]
  const line=roadLine(a,pickup.p)
  const start=line.point(Math.max(10,line.size-29))
  return lanePath([start,pickup.p])
}
export const stations=destinations.map(stop=>{
  const target=junctions[roads[stop.edge][stop.side>0?1:0]]
  const r=roadLine(stop.p,target)
  const pts=[],dist=[]
  const span=23
  for(let i=0;i<=60;i++){
    const u=i/60,t=clamp((u-.47)/.46,0,1)
    const p=r.point(u*span,mix(CYCLE,10.97,t*t*(3-2*t)))
    dist.push(i?dist[i-1]+length(pts.at(-1),p):0)
    pts.push(p)
  }
  return {p:pts.at(-1),path:trace(pts,dist),r,span,edge:stop.edge,side:stop.side}
})
