import * as T from '/projects/ux_design/xplow/demo/fieldwork/vendor/three/three.module.js'
import {stations,clamp} from './streets.js'

const ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t)}
// Lower the existing sidewalk into the two approaches of each charging bay.
// Only the ramp mouths interrupt the solid kerb. The rest stays full height.
function profile(x,z,b){
  const dx=x-b.p[0],dz=z-b.p[1]
  const along=Math.abs(dx*b.r.x+dz*b.r.z),side=dz*b.r.x-dx*b.r.z
  return Math.max(1-ease((along-1.2)/1.5),ease((along-6)/1.25),ease((side+.2)/1.15))
}
export function paving(geo,space){
  const pos=geo.attributes.position,idx=geo.index.array,vertices=[],blocks=[]
  const xyz=i=>[pos.getX(i),pos.getY(i),pos.getZ(i)]
  function mid(a,b){return [(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2]}
  function triangle(a,b,c,near,depth){
    if(depth){
      const u=mid(a,b),v=mid(b,c),w=mid(c,a)
      triangle(a,u,w,near,depth-1);triangle(u,b,v,near,depth-1)
      triangle(w,v,c,near,depth-1);triangle(u,v,w,near,depth-1)
      return
    }
    for(const [x,y,z] of [a,b,c]){
      let level=y
      for(const bay of near)level=Math.min(level,y*profile(x,z,bay))
      vertices.push(x,level,z)
    }
  }
  for(let i=0;i<idx.length;i+=3){
    const corners=[xyz(idx[i]),xyz(idx[i+1]),xyz(idx[i+2])]
    const xs=corners.map(p=>p[0]),zs=corners.map(p=>p[2])
    const near=stations.filter(({p:[x,z]})=>x>=Math.min(...xs)-8&&x<=Math.max(...xs)+8&&z>=Math.min(...zs)-8&&z<=Math.max(...zs)+8)
    const high=corners.filter(p=>p[1]>.1)
    // The export uses one long riser for a whole block. Rebuild these faces
    // in short sections so a dropped entrance cuts through the face too.
    if(!near.length||high.length===3)triangle(...corners,near,near.length?3:0)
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
        if(near.some(b=>profile(cx,cz,b)<.999))continue
      }
      space.segment(x+dx*j/n,z+dz*j/n,x+dx*(j+1)/n,z+dz*(j+1)/n,.075,'curb')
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
  return {slab,lip}
}
