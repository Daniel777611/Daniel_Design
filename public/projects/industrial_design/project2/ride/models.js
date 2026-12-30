import * as T from '/projects/ux_design/xplow/demo/fieldwork/vendor/three/three.module.js'

export function models(scene,buffer){
  const rider=new T.Group(),zo=new T.Group()
  scene.add(rider,zo)
  const mounted=new T.Group()
  rider.add(mounted)
  const coat=paint(0x647184,.65),pants=paint(0x3a4049,.71),skin=paint(0xf6f3e9,.55)
  const shoes=paint(0x20232a,.36),bag=paint(0x915a3a,.54),screen=paint(0x121823,.15,.33)
  const shell=new T.MeshPhysicalMaterial({color:0x646973,roughness:.26,metalness:.63,clearcoat:.82,clearcoatRoughness:.14,side:T.DoubleSide}),alloy=paint(0xbac2cd,.23,.71),rubber=paint(0x11131a,.75)
  const red=new T.MeshBasicMaterial({color:0xff2029,toneMapped:false})
  const ice=new T.MeshBasicMaterial({color:0xeeffff,toneMapped:false})
  function paint(color,roughness,metalness=.04){return new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide})}
  function surface(i){
    if([303,306,307].includes(i))return skin
    if([310,315,101,116].includes(i))return shoes
    if(i>=309)return pants
    if([103,104].includes(i))return bag
    if([105,111,118,216,219].includes(i))return skin
    if([112,113,114,115,117].includes(i))return pants
    if(i===218||i===11)return screen
    if(i>=100)return coat
    if(i===8||i===9)return red
    if([27,28,30,32,38,33,39,63,64,47,48,49,56,57,58].includes(i))return ice
    if([18,19,22,10].includes(i))return rubber
    if([5,6,34,35,12,13].includes(i))return alloy
    return shell
  }
  const wheel=new T.Group()
  wheel.position.y=.18;zo.add(wheel)
  const meshes={}
  let cursor=0
  function read(Type,n){
    const start=cursor
    cursor+=Type.BYTES_PER_ELEMENT*n
    return new Type(buffer.slice(start,cursor))
  }
  while(cursor<buffer.byteLength){
    const [id,n]=read(Uint16Array,2),[k]=read(Uint32Array,1)
    // Only the outer rear lenses (61, 62) are visible. Skip the overlapping
    // insert and backing solids, including their coincident emitter faces.
    if([36,40,41,59,60].includes(id)){
      cursor+=n*9+k*2 // 3 int16 positions and 3 int8 normals per vertex, uint16 indices
      continue
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.BufferAttribute(Float32Array.from(read(Int16Array,n*3),x=>x/10000),3))
    geo.setAttribute('normal',new T.BufferAttribute(read(Int8Array,n*3),3,true))
    geo.setIndex(new T.BufferAttribute(read(Uint16Array,k),1))
    const m=meshes[id]=new T.Mesh(geo,surface(id))
    m.castShadow=m.receiveShadow=true
    if(id>300)mounted.add(m)
    else if(id>=100)rider.add(m)
    else if([1,21,3,20,18,22,23,24,25].includes(id)||(id>=44&&id<=58)){
      wheel.add(m);m.position.y=-.18
    }else zo.add(m)
  }
  // Each pivot is in the standing model's bind space. Children inherit parent rotations.
  function joint(parent,xyz,ids){
    const bone=new T.Group()
    bone.bind=new T.Vector3(...xyz)
    bone.position.copy(bone.bind)
    if(parent.bind)bone.position.sub(parent.bind)
    for(const id of ids){
      const m=meshes[id]
      m.position.copy(bone.bind).negate()
      bone.add(m)
    }
    parent.add(bone)
    return bone
  }
  const torso=joint(rider,[0,1.012,0],[108,118,215,216,217,218,219])
  const limbs=[-1,1].map(sign=>{
    const left=sign<0
    const leg=joint(rider,[.107*sign,.985,0],[left?112:113])
    const knee=joint(leg,[.116*sign,.51,.013],left?[114,101]:[115,116])
    const arm=joint(torso,[.198*sign,1.469,.018],[left?109:106])
    const elbow=joint(arm,[.247*sign,1.18,0],left?[110,111]:[107,105])
    const luggage=left?null:joint(elbow,[.24,.79,-.06],[103,104])
    return {sign,leg,knee,arm,elbow,luggage}
  })
  function pose(time,step,walk,phone,board){
    const seated=board>.92
    mounted.visible=seated
    torso.visible=meshes[117].visible=!seated
    mounted.rotation.z=.007*Math.sin(time*2)
    const checking=phone&&board===0
    for(const i of [215,216,217,218,219])meshes[i].visible=checking
    limbs[0].arm.visible=meshes[118].visible=!checking
    torso.rotation.x=-.044*walk-.04*board
    torso.rotation.y=.055*walk*Math.sin(step)
    torso.scale.y=1+Math.sin(time*2.1)*.003
    for(const {sign,leg,knee,arm,elbow,luggage} of limbs){
      leg.visible=!seated
      const s=Math.sin(step)*sign,c=Math.cos(step)*sign
      leg.rotation.x=walk*(s*.46+.115)+board*.08
      knee.rotation.x=-walk*(.125+.58*Math.max(0,-c))-board*.14
      arm.rotation.x=-s*.28*walk+.36*board
      arm.rotation.z=-sign*board*.18
      elbow.rotation.x=.045+.08*walk+.83*board
      if(luggage){
        luggage.visible=board<.2
        luggage.rotation.x=-arm.rotation.x-elbow.rotation.x
      }
    }
  }
  const shadow=document.createElement('canvas')
  shadow.width=shadow.height=128
  const ctx=shadow.getContext('2d'),f=ctx.createRadialGradient(64,64,1,64,64,63)
  f.addColorStop(0,'rgba(15,20,31,.54)');f.addColorStop(.42,'rgba(15,20,31,.23)');f.addColorStop(1,'rgba(15,20,31,0)')
  ctx.fillStyle=f;ctx.fillRect(0,0,128,128)
  function patch(parent,x,w,h){
    const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:new T.CanvasTexture(shadow),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}))
    m.rotation.x=-Math.PI/2;m.position.set(x,.023,0);parent.add(m)
    return m
  }
  const contact=patch(rider,0,1.28,.86)
  patch(zo,0,1.85,1.24);patch(zo,-.4,.3,.43);patch(zo,.4,.3,.43)
  return {rider,zo,wheel,pose,contact,meshes}
}
