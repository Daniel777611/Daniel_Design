import * as T from '/projects/ux_design/xplow/demo/fieldwork/vendor/three/three.module.js'
import {roads,junctions,length,heading,lerp} from './streets.js'

// Background commuters use the 748 pedestrian meshes. Instance only people close
// to the camera, including their separate arm and leg joints.
export function commuters(scene,meshes,city){
  const coat=new T.MeshStandardMaterial({color:0xc6c9cc})
  const commuter=new T.MeshStandardMaterial({color:0xfaf9f2})
  const parts=[101,105,106,107,108,109,110,111,112,113,114,115,116,117,118].map(id=>{
    const inst=new T.InstancedMesh(meshes[id].geometry,[108,109,110,106,107].includes(id)?coat:commuter,7)
    inst.frustumCulled=false;inst.castShadow=inst.receiveShadow=true
    scene.add(inst)
    return [id,inst]
  })
  const walks=[]
  roads.forEach(([i,j],k)=>{
    const a=junctions[i],b=junctions[j],d=length(a,b)
    for(const sign of [-1,1]){
      const pt=t=>{
        const p=lerp(a,b,t/d)
        return [p[0]-(b[1]-a[1])*sign*11.83/d,p[1]+(b[0]-a[0])*sign*11.83/d]
      }
      let start=null
      for(let t=15;t<=d-14;t+=.75){
        const p=pt(t)
        if(t<d-15&&city.height(p)&&city.walkable(p)){
          if(start===null)start=t
        }else if(start!==null){
          if(t-start>14)walks.push({a:pt(start),b:pt(t-.75),offset:k*1.317+sign*.41,scale:.925+.06*Math.sin(k+sign)})
          start=null
        }
      }
    }
  })
  const base=new T.Matrix4(),local=new T.Matrix4(),m=new T.Matrix4()
  const offset=new T.Matrix4()
  return (time,player)=>{
    const near=[]
    for(const w of walks){
      const distance=time*1.16+w.offset*12,l=length(w.a,w.b)
      const t=distance/l,dir=Math.floor(t)%2===0
      const pos=lerp(w.a,w.b,dir?t-Math.floor(t):1-t+Math.floor(t))
      const range=length(player,pos)
      if(range<74)near.push({pos,range,angle:heading(w.a,w.b)+(dir?0:Math.PI),swing:Math.sin(distance*4.85),scale:w.scale})
    }
    near.sort((a,b)=>a.range-b.range)
    const n=Math.min(7,near.length)
    for(const [,inst] of parts)inst.count=n
    for(let i=0;i<n;i++){
      const {pos,angle,scale,swing}=near[i]
      base.makeRotationY(angle).scale(new T.Vector3(scale,scale,scale)).setPosition(pos[0],.164,pos[1])
      for(const [id,inst] of parts){
        let amp=0,pivot=0
        if([101,112,114].includes(id)){amp=-.34;pivot=.98}
        if([116,113,115].includes(id)){amp=.34;pivot=.98}
        if([109,110,111].includes(id)){amp=.23;pivot=1.46}
        if([105,106,107].includes(id)){amp=-.23;pivot=1.46}
        local.makeRotationX(amp*swing).setPosition(0,pivot,0).multiply(offset.makeTranslation(0,-pivot,0))
        inst.setMatrixAt(i,m.multiplyMatrices(base,local))
      }
    }
    for(const [,inst] of parts)inst.instanceMatrix.needsUpdate=true
  }
}

// Short projected chevrons are locked to the actual route, including curved turns.
export function directions(scene){
  const shape=new T.Shape()
  shape.moveTo(-.67,-.18);shape.lineTo(0,.26);shape.lineTo(.67,-.18)
  shape.lineTo(.67,.03);shape.lineTo(0,.51);shape.lineTo(-.67,.03)
  const geo=new T.ShapeGeometry(shape)
  geo.rotateX(-Math.PI/2)
  const m=new T.InstancedMesh(geo,new T.MeshBasicMaterial({color:0x68f9f5,transparent:true,opacity:.84,toneMapped:false,depthWrite:false}),9)
  scene.add(m);m.frustumCulled=false
  const transform=new T.Matrix4()
  return (path,at)=>{
    m.visible=!!path
    if(!path)return
    m.count=0
    for(let d=Math.ceil((at+2)/4)*4;d<Math.min(at+36,path.total-1);d+=4){
      const p=path.sample(d)
      m.setMatrixAt(m.count++,transform.makeRotationY(path.angle(d)).setPosition(p[0],.032,p[1]))
    }
    m.instanceMatrix.needsUpdate=true
  }
}
