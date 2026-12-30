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
export function options(from,to,count=3){
  const head=roads[from.edge][from.side>0?1:0],tail=roads[to.edge][to.side>0?0:1]
  const before=roads[from.edge].find(n=>n!==head),after=roads[to.edge].find(n=>n!==tail)
  const queue=[{ids:[head],cost:0}],results=[]
  if(from.edge===to.edge&&from.side===to.side&&(to.t-from.t)*from.side>0)
    results.push(lanePath([from.p,to.p]))
  // Enter and leave each stop in the direction of its bicycle lane.
  // A route may work around a block but cannot reverse in the middle of a road.
  while(queue.length&&results.length<count){
    queue.sort((a,b)=>b.cost-a.cost)
    const {ids,cost}=queue.pop(),last=ids.at(-1),prior=ids.at(-2)??before
    if(last===tail&&prior!==after){
      results.push(lanePath([from.p,...ids.map(n=>junctions[n]),to.p]))
      if(ids.length>1)continue
    }
    for(const n of links[last]){
      // Revisit an intersection from a different direction when approaching
      // the opposite curb requires circling a block. Never repeat an edge.
      if(n===prior||ids.length>14||ids.some((v,i)=>v===last&&ids[i+1]===n))continue
      queue.push({ids:[...ids,n],cost:cost+length(junctions[last],junctions[n])+(ids.includes(n)?200:0)})
    }
  }
  return results.sort((a,b)=>a.total-b.total)
}
export function lanePath(raw,offset=CYCLE){
  const lines=raw.slice(0,-1).map((p,i)=>roadLine(p,raw[i+1]))
  const pts=[lines[0].point(0,offset)],stops=[],dist=[0],tangents=[]
  function push(p,tangent){
    const step=length(p,pts.at(-1))
    if(step<.00001)return
    dist.push(dist.at(-1)+step);pts.push(p);tangents[pts.length-1]=tangent
  }
  for(let i=0;i<lines.length-1;i++){
    const r=lines[i],s=lines[i+1],id=junctions.indexOf(raw[i+1])
    const cross=r.x*s.z-r.z*s.x,dot=r.x*s.x+r.z*s.z
    const bend=Math.abs(cross)>.36
    const start=r.point(r.size-12.9,offset),end=s.point(12.9,offset)
    const mid=r.point(r.size-offset*cross/(1+dot),offset)
    push(start,[r.x,r.z])
    if(id>=0)stops.push({at:Math.max(0,dist.at(-1)-1.75),id,vertical:Math.abs(r.z)>.65,bend,right:cross>.36})
    for(let j=1;j<=20;j++){
      const t=j/20
      const x=mix(r.x,s.x,t),z=mix(r.z,s.z,t),mag=Math.hypot(x,z)
      push(lerp(lerp(start,mid,t),lerp(mid,end,t),t),[x/mag,z/mag])
    }
    if(id>=0)stops.at(-1).end=dist.at(-1)
  }
  push(lines.at(-1).point(lines.at(-1).size,offset))
  return trace(pts,dist,stops,tangents)
}
function trace(pts,dist,stops=[],tangents=[]){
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
    const span=dist[hi]-dist[lo],u=(d-dist[lo])/span
    const a=tangents[lo],b=tangents[hi]
    if(!a||!b||a[0]===b[0]&&a[1]===b[1])return lerp(pts[lo],pts[hi],u)
    // Cubic Hermite in metres. Both neighbouring intervals share a unit
    // tangent so neither position nor steering speed steps at a map vertex.
    const p=lerp(pts[lo],pts[hi],u*u*(3-2*u))
    const k=u*(1-u)*span
    p[0]+=k*((1-u)*a[0]-u*b[0])
    p[1]+=k*((1-u)*a[1]-u*b[1])
    return p
  }
  return {sample,pts,dist,tangents,stops,total,angle:d=>heading(sample(d-.38),sample(d+.38))}
}

// These short street names belong to the virtual district, not a geocoder.
// Even and odd numbers identify the two curbs on each road.
const names=['Aster','Bay','Cedar','Dale','Elm','Ferry','Grove','Hill','Ivy','Juniper','King',
  'Lake','Mill','North','Oak','Park','Quay','River','Stone','Tower','Union','Vale','West']
export const streetNames=names.map((n,i)=>n+(i<11?' St':' Ave'))
export function pinned(pos){
  const target=closest(pos)
  const number=2*Math.round(target.t*50)+(target.side<0?1:0)
  return {...target,name:number+' '+streetNames[target.edge],pin:pos}
}
export function lookUp(value){
  const text=value.trim().toLowerCase().replace(/\s+/g,' ')
  if(!text)return null
  const saved=destinations.find(d=>d.name.toLowerCase()===text)
  if(saved)return saved
  const parts=/^(?:(\d{1,2}) )?([a-z]+)(?: (?:st|ave|street|avenue))?$/.exec(text)
  if(!parts)return null
  const edge=names.findIndex(n=>n.toLowerCase()===parts[2])
  if(edge<0)return null
  const n=Number(parts[1]||50)
  const spot=stop('','',edge,Math.floor(n/2)/50,n%2?-1:1)
  const size=length(...roads[edge].map(i=>junctions[i]))
  const t=clamp(spot.t,18/size,1-18/size)
  return pinned(stop('','',edge,t,spot.side).curb)
}

function join(...pieces){
  const pts=[],dist=[],stops=[],tangents=[]
  let offset=0
  for(const path of pieces){
    for(let i=pts.length?1:0;i<path.pts.length;i++){
      pts.push(path.pts[i]);tangents.push(path.tangents[i])
      dist.push(offset+path.dist[i])
    }
    for(const s of path.stops)stops.push({at:s.at+offset,end:s.end+offset,id:s.id,vertical:s.vertical,right:s.right,bend:s.bend})
    offset+=path.total
  }
  return trace(pts,dist,stops,tangents)
}

// Position each physical stand on a surveyed, clear sidewalk segment. The
// approach and exit curves meet the bike lane tangent to its direction.
export const stations=[
  [3,1,90],[19,-1,89],[7,1,99],[4,1,78,true],[4,1,63,true],
  [3,1,35,true],[19,-1,40,true],[7,1,34,true],[1,-1,74,true],
  [12,1,34,true],[22,-1,60,true],[0,1,100],[8,-1,94],[10,1,44],[21,1,48],[5,1,53],[16,-1,34]
].map(([edge,side,span,occupied=false],index)=>{
  const [a,b]=roads[edge].map(i=>junctions[i])
  const r=side>0?roadLine(a,b):roadLine(b,a)
  const port=sign=>stop('','',edge,side>0?(span+sign*8)/r.size:1-(span+sign*8)/r.size,side)
  function ramp(sign){
    const pts=[],dist=[]
    for(let i=0;i<=32;i++){
      const u=sign>0?i/32:1-i/32
      const p=r.point(span+sign*u*8,mix(10.97,CYCLE,u*u*(3-2*u)))
      dist.push(i?dist.at(-1)+length(pts.at(-1),p):0)
      pts.push(p)
    }
    return trace(pts,dist)
  }
  return {index,occupied,p:r.point(span,10.97),r,span,edge,side,
    angle:heading(r.point(0),r.point(1)),entry:port(-1),exit:port(1),out:ramp(1),into:ramp(-1)}
})
export function servicePath(bay,stop,outbound){
  const from=outbound?bay.exit:stop,to=outbound?stop:bay.entry
  const link=options(from,to,1)[0]
  if(!link)return null
  const trip=outbound?join(bay.out,link):join(link,bay.into)
  trip.bay=bay
  trip.heightAt=d=>{
    const pos=trip.sample(d)
    const along=Math.abs((pos[0]-bay.p[0])*bay.r.x+(pos[1]-bay.p[1])*bay.r.z)
    return .16*(1-smoothStep(1.2,2.7,along))+.03*(1-smoothStep(.95,1.45,along))
  }
  return trip
}
function smoothStep(lo,hi,t){
  const u=clamp((t-lo)/(hi-lo),0,1)
  return u*u*(3-2*u)
}
