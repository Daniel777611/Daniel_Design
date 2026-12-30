import * as T from '/projects/ux_design/xplow/demo/fieldwork/vendor/three/three.module.js'
import {stations,clamp} from './streets.js'

const ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t)}
// Lower the existing sidewalk into the two approaches of each charging bay.
// Only the ramp mouths interrupt the solid kerb. The rest stays full height.
function profile(x,z,b){
  const dx=x-b.p[0],dz=z-b.p[1]
  const along=Math.abs(dx*b.r.x+dz*b.r.z),side=dz*b.r.x-dx*b.r.z
  return Math.max(ease((along-6.35)/1.25),ease((side-1.45)/1.18))
}
// The district export contains only the asphalt surface. Close each outside
// edge down to the subgrade before splitting into render/physics tiles.
export function roadBed(top){
  const p=top.attributes.position,idx=top.index.array,edges=new Map()
  const bottom=-.24,verts=[],faces=[]
  for(let i=0;i<p.count;i++)verts.push(p.getX(i),p.getY(i),p.getZ(i))
  for(let i=0;i<p.count;i++)verts.push(p.getX(i),bottom,p.getZ(i))
  const edge=(a,b)=>{
    const id=Math.min(a,b)*p.count+Math.max(a,b)
    if(edges.has(id))edges.delete(id)
    else edges.set(id,[a,b])
  }
  for(let i=0;i<idx.length;i+=3){
    const a=idx[i],b=idx[i+1],c=idx[i+2]
    faces.push(a,b,c,c+p.count,b+p.count,a+p.count)
    edge(a,b);edge(b,c);edge(c,a)
  }
  for(const [a,b] of edges.values()){
    const j=verts.length/3
    for(const i of [a,b])verts.push(p.getX(i),p.getY(i),p.getZ(i),p.getX(i),bottom,p.getZ(i))
    faces.push(j,j+1,j+2,j+2,j+1,j+3)
  }
  const base=new T.BufferGeometry()
  base.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  base.setIndex(faces);base.computeVertexNormals()
  return base
}

export function paving(geo,space){
  const pos=geo.attributes.position,idx=geo.index.array,vertices=[],blocks=[]
  const xyz=i=>[pos.getX(i),pos.getY(i),pos.getZ(i)]
  // Keep the collision surface and the visible surface coincident. Only
  // subdivide triangles intersecting a ramp, including long imported slabs.
  const byCell=new Map()
  const bin=(x,z)=>Math.floor(x/3)*1024+Math.floor(z/3)
  function floorAt([x,z]){
    const cell=byCell.get(bin(x,z))
    if(!cell)return 0
    let y=0
    for(const f of cell){
      const u=(x-f.x)*f.u+(z-f.z)*f.v,v=(x-f.x)*f.w+(z-f.z)*f.q
      if(u>=-1e-5&&v>=-1e-5&&u+v<=1.00001)y=Math.max(y,f.y+u*f.du+v*f.dv)
    }
    return y
  }
  function top([x,y,z],[a,h,b],[c,k,e]){
    const area=(a-x)*(e-z)-(c-x)*(b-z)
    if(Math.abs(area)<1e-8)return
    const f={x,y,z,u:(e-z)/area,v:(x-c)/area,w:(z-b)/area,q:(a-x)/area,du:h-y,dv:k-y}
    for(let i=Math.floor(Math.min(x,a,c)/3);i<=Math.floor(Math.max(x,a,c)/3);i++)
      for(let j=Math.floor(Math.min(z,b,e)/3);j<=Math.floor(Math.max(z,b,e)/3);j++){
        const id=i*1024+j
        if(!byCell.has(id))byCell.set(id,[])
        byCell.get(id).push(f)
      }
  }
  // Clip long, thin CAD triangles in bay coordinates. Cut only at the
  // boundaries of a ramp. Uniform subdivision of a whole block would create
  // hundreds of thousands of almost coincident vertices.
  function split(poly,distance){
    const left=[],right=[]
    let a=poly.at(-1),da=distance(a)
    for(const b of poly){
      const db=distance(b)
      if((da<0)!==(db<0)){
        const t=da/(da-db),hit=a.map((v,i)=>v+(b[i]-v)*t)
        left.push(hit);right.push(hit)
      }
      ;(db<0?left:right).push(b)
      a=b;da=db
    }
    return [left,right].filter(side=>side.length>2)
  }
  function triangle(a,b,c,near){
    let pieces=[[a,b,c]]
    for(const {p,r} of near){
      const along=([x,y,z])=>(x-p[0])*r.x+(z-p[1])*r.z
      const across=([x,y,z])=>(z-p[1])*r.x-(x-p[0])*r.z
      const strips=[]
      for(const poly of pieces){
        const xs=poly.map(along),zs=poly.map(across)
        if(Math.max(...xs)<-7.61||Math.min(...xs)>7.61||Math.min(...zs)>2.65){
          strips.push(poly);continue
        }
        let parts=[poly]
        for(const at of [-7.6,-6.97,-6.35,6.35,6.97,7.6])
          parts=parts.flatMap(sub=>split(sub,v=>along(v)-at))
        for(const at of [1.45,2.04,2.63])
          parts=parts.flatMap(sub=>split(sub,v=>across(v)-at))
        strips.push(...parts)
      }
      pieces=strips
    }
    for(const poly of pieces){
      const lowered=poly.map(([x,y,z])=>{
        let level=y
        for(const bay of near)level=Math.min(level,y*profile(x,z,bay))
        return [x,level,z]
      })
      for(let j=2;j<poly.length;j++){
        const tri=[lowered[0],lowered[j-1],lowered[j]]
        vertices.push(...tri[0],...tri[1],...tri[2])
        if(a[1]>.1&&b[1]>.1&&c[1]>.1)top(...tri)
      }
    }
  }
  for(let i=0;i<idx.length;i+=3){
    const corners=[xyz(idx[i]),xyz(idx[i+1]),xyz(idx[i+2])]
    const xs=corners.map(p=>p[0]),zs=corners.map(p=>p[2])
    const near=stations.filter(({p:[x,z]})=>x>=Math.min(...xs)-8&&x<=Math.max(...xs)+8&&z>=Math.min(...zs)-8&&z<=Math.max(...zs)+8)
    const high=corners.filter(p=>p[1]>.1)
    // The export uses one long riser for a whole block. Rebuild these faces
    // in short sections so a dropped entrance cuts through the face too.
    if(!near.length||high.length===3)triangle(...corners,near)
    if(high.length!==2)continue
    const [[x,h,z],[u,k,v]]=high
    const dx=u-x,dz=v-z,len=Math.hypot(dx,dz)
    if(len<.03)continue
    const n=Math.ceil(len/(near.length?.25:1.25))
    for(let j=0;j<n;j++){
      const t=(j+.5)/n,cx=x+dx*t,cz=z+dz*t
      if(near.length){
        const point=t=>{
          const a=x+dx*t,b=z+dz*t
          return [a,(h+(k-h)*t)*Math.min(...near.map(bay=>profile(a,b,bay))),b]
        }
        const a=point(j/n),b=point((j+1)/n)
        vertices.push(...a,...b,b[0],0,b[2],...a,b[0],0,b[2],a[0],0,a[2])
        if(near.some(b=>profile(cx,cz,b)<.18))continue
      }
      space.segment(x+dx*j/n,z+dz*j/n,x+dx*(j+1)/n,z+dz*(j+1)/n,.085,'curb')
      const angle=Math.atan2(-dz,dx)
      blocks.push(new T.Matrix4().makeRotationY(angle).scale(new T.Vector3(len/n-.008,h+(k-h)*t,.16))
        .setPosition(cx,(h+(k-h)*t)*.5+.006,cz))
    }
  }
  const lip=new T.Group(),parts=new Map()
  const stone=new T.MeshStandardMaterial({color:0xb7b7b0,roughness:.69}),box=new T.BoxGeometry()
  for(const m of blocks){
    const tile=Math.floor(m.elements[12]/74)*32+Math.floor(m.elements[14]/74)
    if(!parts.has(tile))parts.set(tile,[])
    parts.get(tile).push(m)
  }
  for(const list of parts.values()){
    const row=new T.InstancedMesh(box,stone,list.length)
    list.forEach((m,i)=>row.setMatrixAt(i,m))
    row.castShadow=row.receiveShadow=true
    lip.add(row)
  }
  const slab=new T.BufferGeometry()
  slab.setAttribute('position',new T.Float32BufferAttribute(vertices,3));slab.computeVertexNormals()
  // A tyre can rise on a dropped apron. The undropped curb remains a
  // blocking edge. The stand is a separate 30 mm rubber contact surface.
  function ground(p,yaw){
    const cx=.421*Math.cos(yaw),cz=-.421*Math.sin(yaw)
    let y=Math.max(floorAt([p[0]-cx,p[1]-cz]),floorAt([p[0]+cx,p[1]+cz]))
    for(const b of stations){
      const x=p[0]-b.p[0],z=p[1]-b.p[1]
      if(Math.abs(x)>2||Math.abs(z)>2)continue
      if(Math.abs(z*b.r.x-x*b.r.z)<.83)y=Math.max(y,.03*(1-ease((Math.abs(x*b.r.x+z*b.r.z)-1.25)/.14)))
    }
    return Math.max(.014,y+.003)
  }
  return {slab,lip,floorAt,ground}
}
