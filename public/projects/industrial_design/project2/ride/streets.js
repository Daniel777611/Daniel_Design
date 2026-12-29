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
function stop(name,icon,edge,t,side) {
  const [a,b]=roads[edge].map(i=>junctions[i]), p=lerp(a,b,t), d=length(a,b)
  return {name,icon,edge,p,curb:[p[0]-(b[1]-a[1])*side*7.8/d,p[1]+(b[0]-a[0])*side*7.8/d]}
}
export const destinations=[
  stop('Home','home',3,.45,1),stop('Company','office',19,.5,-1),stop('Shopping','bag',7,.52,1)
]
export function closest(pos){
  let best
  roads.forEach(([i,j],edge)=>{
    const a=junctions[i],b=junctions[j],dx=b[0]-a[0],dz=b[1]-a[1],d=length(a,b)
    const t=clamp(((pos[0]-a[0])*dx+(pos[1]-a[1])*dz)/(d*d),0,1)
    const p=lerp(a,b,t),dist=length(p,pos)
    if(!best||dist<best.dist){
      const curb=dist>1.6?lerp(p,pos,Math.min(7.75,dist-1.35)/dist):lerp(p,t>.5?a:b,2.3/length(p,t>.5?a:b))
      best={edge,p,curb,dist,t}
    }
  })
  return best
}

// Split roads at the actual pickup and destination, then take the three
// shortest loop-free paths so the rider's selection changes the drive.
export function options(from,to){
  const points=[...junctions,from.p,to.p],start=junctions.length,end=start+1
  const adjacent=points.map(()=>[])
  roads.forEach(([a,b],edge)=>{
    const line=[a,b]
    if(edge===from.edge)line.push(start)
    if(edge===to.edge)line.push(end)
    line.sort((i,j)=>length(points[i],points[a])-length(points[j],points[a]))
    for(let i=1;i<line.length;i++){
      adjacent[line[i-1]].push(line[i])
      adjacent[line[i]].push(line[i-1])
    }
  })
  const queue=[{ids:[start],cost:0}],results=[]
  while(queue.length&&results.length<3){
    queue.sort((a,b)=>b.cost-a.cost)
    const {ids,cost}=queue.pop(),tail=ids.at(-1)
    if(tail===end){
      results.push(smoothPath(ids.map(i=>points[i]),from,to))
      continue
    }
    for(const next of adjacent[tail]){
      if(!ids.includes(next))queue.push({ids:[...ids,next],cost:cost+length(points[tail],points[next])})
    }
  }
  return results
}
function smoothPath(path,from,to){
  if(path.length===2 && length(from.p,to.p)<26)return makePath([from.curb,to.curb])
  const merge=(p,q)=>lerp(p,q,Math.min(.32,12/Math.max(.01,length(p,q))))
  path[0]=merge(from.p,path[1])
  path[path.length-1]=merge(to.p,path[path.length-2])
  return makePath([from.curb,...path,to.curb])
}
export function makePath(raw){
  const stops=[],pts=[raw[0]],dist=[0]
  function push(p){
    const step=length(p,pts.at(-1))
    if(step<.001)return
    dist.push(dist.at(-1)+step);pts.push(p)
  }
  for(let i=1;i<raw.length-1;i++){
    const a=raw[i-1],b=raw[i],c=raw[i+1],da=length(a,b),db=length(b,c)
    if(Math.min(da,db)<.01)continue
    const k=Math.min(da*.45,db*.45,9),s=lerp(b,a,k/da),e=lerp(b,c,k/db)
    push(s)
    const id=junctions.indexOf(b)
    if(id>=0 && dist.at(-1)+k>15)stops.push({at:dist.at(-1)+k-14,id,vertical:Math.abs(a[1]-b[1])>Math.abs(a[0]-b[0])})
    for(let j=1;j<=14;j++){
      const t=j/14
      push(lerp(lerp(s,b,t),lerp(b,e,t),t))
    }
  }
  push(raw.at(-1))
  const total=dist.at(-1)
  function sample(d){
    if(d<=0)return pts[0]
    if(d>=total)return pts.at(-1)
    let i=1
    while(dist[i]<d)i++
    return lerp(pts[i-1],pts[i],(d-dist[i-1])/(dist[i]-dist[i-1]))
  }
  return {sample,pts,stops,total,angle:d=>heading(sample(d-.5),sample(d+.5))}
}
export function approach(pickup){
  const [a,b]=roads[pickup.edge].map(i=>junctions[i])
  const ahead=pickup.t>.5?a:b
  const origin=lerp(pickup.p,ahead,25/length(pickup.p,ahead))
  return makePath([origin,lerp(origin,pickup.p,.44),pickup.curb])
}
