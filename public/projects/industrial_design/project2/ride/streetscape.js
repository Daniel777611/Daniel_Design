import * as T from '/projects/ux_design/xplow/demo/fieldwork/vendor/three/three.module.js'
import {stations,heading} from './streets.js'

// Find the heads of the lamps already in the exported district. Build one
// irradiance field in city coordinates rather than adding 300 shadow lights.
export function streetLights(scene,furniture){
  const points=[],pos=furniture.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
    if(y<4.26)continue
    let bulb=points.find(p=>Math.abs(p.x-x)<1.5&&Math.abs(p.z-z)<1.5)
    if(!bulb)points.push(bulb={x,y,z})
    if(bulb.y<y)Object.assign(bulb,{x,y,z})
  }
  const size=1024,data=new Uint8Array(size*size)
  const lens=new T.InstancedMesh(new T.SphereGeometry(1,10,6),new T.MeshBasicMaterial({color:0xffedd6,toneMapped:false}),points.length)
  const flares=[]
  points.forEach(({x,y,z},i)=>{
    lens.setMatrixAt(i,new T.Matrix4().makeScale(.153,.075,.153).setPosition(x,y-.155,z))
    flares.push(new T.Vector3(x,y-.17,z))
    const u=(x/384+.5)*size-.5,v=(z/384+.5)*size-.5
    for(let j=Math.max(0,Math.floor(v)-22);j<=Math.min(size-1,Math.ceil(v)+22);j++)
      for(let k=Math.max(0,Math.floor(u)-22);k<=Math.min(size-1,Math.ceil(u)+22);k++){
        const r2=((u-k)**2+(v-j)**2)*(384/size)**2
        data[j*size+k]=Math.min(255,data[j*size+k]+Math.round(245*Math.exp(-r2/14)))
      }
  })
  const field=new T.DataTexture(data,size,size,T.RedFormat)
  field.minFilter=field.magFilter=T.LinearFilter;field.needsUpdate=true
  const night={value:1}
  const halos=new T.Points(new T.BufferGeometry().setFromPoints(flares),new T.ShaderMaterial({
    uniforms:{height:{value:720}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`uniform float height;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        p.z+=.16;
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(1.42*height*projectionMatrix[1][1]/max(.5,-p.z),2.,165.);
      }`,
    fragmentShader:`void main(){
      float d=length(gl_PointCoord-.5)*2.;
      float a=.56*pow(max(0.,1.-d),3.)+.8*exp(-d*d*72.);
      gl_FragColor=vec4(1.,.78,.47,a);
    }`
  }))
  halos.onBeforeRender=r=>{halos.material.uniforms.height.value=r.domElement.height}
  scene.add(lens,halos)
  return {night,field,points,update(on){night.value=on?1:0;lens.visible=halos.visible=on}}
}

export function streetDetails(put,at,l,angle,side,frame,paint,box,materials){
  const mark=(type,t,s,width,depth,height,material,y,rotation=0,geo=box)=>{
    const [x,z]=at(t,s*side)
    put(type,geo,material,x,y,z,width,height,depth,angle+rotation*side)
  }
  // Two motor lanes and a buffered cycle lane on each side of the centreline.
  mark('yellow',l/2,.14,l-28,.089,.006,materials.yellow,.012)
  for(let t=17;t<l-15;t+=7.4)mark('marks',t,3.09,3.1,.115,.006,paint,.012)
  mark('cycle',l/2,7.69,l-27,2.29,.005,materials.cycle,.009)
  for(const d of [6.04,6.62,8.74])mark('marks',l/2,d,l-27,.113,.005,paint,.017)
  for(let t=16;t<l-16;t+=3.7)mark('marks',t,6.33,.69,.09,.005,paint,.017,-.74)
  for(let t=19;t<l-17;t+=11.1){
    mark('separator',t,6.32,2.36,.33,.095,materials.concrete,.056)
    mark('post',t,6.32,.046,.046,.64,materials.post,.39,0,materials.rod)
    mark('band',t,6.32,.048,.048,.085,frame,.59,0,materials.rod)
  }
  for(let t=22;t<l-13;t+=31){
    mark('bicycle',t,7.68,2,1.12,1,materials.bike,.022,side===1?0:Math.PI,materials.flat)
  }
  for(let t=26;t<l-15;t+=26){
    mark('grates',t,8.95,.8,.39,.007,frame,.017)
    for(let k=-3;k<4;k++)mark('drains',t+k*.098,8.95,.036,.35,.005,materials.concrete,.024)
  }
}
export function markings(){
  const art=document.createElement('canvas');art.width=256;art.height=144
  const g=art.getContext('2d')
  g.lineWidth=9;g.lineJoin='round';g.lineCap='round';g.strokeStyle='#f4f4e9'
  for(const x of [50,205]){g.beginPath();g.arc(x,92,38,0,Math.PI*2);g.stroke()}
  g.beginPath()
  for(const [x,y] of [[50,92],[94,39],[173,39],[122,92],[50,92],[94,39],[122,92]])g.lineTo(x,y)
  g.moveTo(205,92);g.lineTo(168,16);g.lineTo(196,16)
  g.moveTo(91,39);g.lineTo(86,24);g.moveTo(72,23);g.lineTo(104,23);g.stroke()
  const mat=(color)=>new T.MeshStandardMaterial({color,roughness:.85})
  return {post:mat(0xd8d8ce),concrete:mat(0x969891),yellow:mat(0xd6b56c),cycle:mat(0x466565),
    rod:new T.CylinderGeometry(1,1,1,8),flat:new T.PlaneGeometry().rotateX(-Math.PI/2),
    bike:new T.MeshStandardMaterial({map:new T.CanvasTexture(art),alphaTest:.4,side:T.DoubleSide})}
}
export function chargingBays(scene,obstacles){
  const housing=new T.MeshStandardMaterial({color:0x303a46,roughness:.35,metalness:.52})
  const line=new T.MeshStandardMaterial({color:0xdde1de,roughness:.44})
  const rubber=new T.MeshStandardMaterial({color:0x242936})
  const badge=document.createElement('canvas')
  badge.width=384;badge.height=200
  const c=badge.getContext('2d')
  c.fillStyle='#171d25';c.fillRect(0,0,384,200);c.fillStyle='white';c.font='bold 90px Arial';c.fillText('ZO',119,102)
  c.fillStyle='#fe243c';c.beginPath();c.roundRect(34,60,70,28,14);c.fill()
  c.fillStyle='#8bf4ea';c.font='bold 35px Arial';c.fillText('CHARGING',47,165)
  const label=new T.MeshBasicMaterial({map:new T.CanvasTexture(badge),toneMapped:false})
  const states=stations.map(({p,r,span})=>{
    const group=new T.Group()
    group.position.set(p[0],0,p[1]);group.rotation.y=heading(p,r.point(span+1,10.97))
    scene.add(group)
    const strip=new T.MeshBasicMaterial({color:0x669999,toneMapped:false})
    function block(mat,x,y,z,w,h,d){
      const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),mat)
      mesh.position.set(x,y,z);mesh.castShadow=mesh.receiveShadow=mat.isMeshStandardMaterial
      group.add(mesh)
    }
    block(rubber,0,.015,0,1.58,.03,2.5)
    for(const x of [-.685,.685])block(line,x,.033,0,.043,.008,2.29)
    // The side terminal leaves a clear, continuous path out of the stand.
    block(housing,.99,.45,0,.36,.9,1.32)
    block(line,1.04,.98,0,.58,.17,1.34)
    block(housing,1.08,1.51,0,.19,1.1,.19)
    block(label,1.08,2.02,0,1.03,.53,.22)
    group.children.at(-1).rotation.y=-Math.PI/2
    block(strip,.795,.81,0,.04,.043,1.22)
    block(strip,.795,.16,0,.04,.045,1.23)
    for(const dx of [-.72,.72])block(strip,dx,.04,0,.036,.024,2.24)
    obstacles.push([...r.point(span,12),.95],[...p,.91])
    return strip
  })
  return ()=>states.forEach((mat,j)=>mat.color.setHex(stations[j].occupied?0x45ffb9:0x669999))
}
