import * as T from '/projects/ux_design/xplow/demo/fieldwork/vendor/three/three.module.js'

// One batch of light diffusion per moving assembly, no screen-wide bloom.
// Blending disks overlap along a strip. Occluded strips remain occluded.
function diffusers(parent,segments,color,size){
  const points=[]
  for(const [a,b] of segments){
    const v=new T.Vector3(...a),w=new T.Vector3(...b)
    const n=Math.ceil(v.distanceTo(w)/size*8)
    for(let j=0;j<=n;j++)points.push(v.clone().lerp(w,j/n))
  }
  const mat=new T.ShaderMaterial({
    uniforms:{hue:{value:new T.Color(color)},radius:{value:size},strength:{value:1},height:{value:720}},
    vertexShader:`
      uniform float radius,height;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(.5*height*radius*projectionMatrix[1][1]/max(.1,-p.z),1.,110.);
      }`,
    fragmentShader:`
      uniform vec3 hue;
      uniform float strength;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        float glow=pow(max(0.,1.-r),3.)*.125+exp(-r*r*92.)*.22;
        gl_FragColor=vec4(hue,glow*strength);
      }`,
    transparent:true,blending:T.AdditiveBlending,depthWrite:false
  })
  const glow=new T.Points(new T.BufferGeometry().setFromPoints(points),mat)
  glow.onBeforeRender=r=>{mat.uniforms.height.value=r.domElement.height}
  parent.add(glow)
  return mat.uniforms.strength
}
// Follow the two original 8.3 mm lens faces. A single feathered ribbon per
// side wraps the fillet so the light doesn't double up at the bend.
function rearLamps(zo,meshes){
  const running=new T.MeshBasicMaterial({color:0xff6165,toneMapped:false,side:T.DoubleSide})
  const stop=running.clone()
  stop.color.setHex(0xffafa3)
  meshes[61].material=meshes[62].material=running

  // Lens centreline in vehicle space, with dark end stops for the falloff.
  const profile=[
    [.3338,.106,.2518,0],[.3338,.131,.2518,1],[.3338,.3153,.2518,1],
    [.3337,.3196,.2511,1],[.3334,.3234,.2493,1],[.3095,.521,.113,1],
    [.307,.54,.10,0]
  ]
  const xyz=[],uv=[],indices=[]
  for(const side of [-1,1]){
    const start=xyz.length/3
    for(const [x,y,z,fade] of profile){
      const n=xyz.length/3
      for(const edge of [-1,1]){
        xyz.push(.00015+x*side+edge*.055,y+.0007,z+.001)
        uv.push(edge,fade)
      }
      if(n>start)indices.push(n-2,n-1,n,n,n-1,n+1)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  const glow=new T.ShaderMaterial({
    uniforms:{gain:{value:.62}},
    vertexShader:`
      varying vec2 falloff;
      void main(){
        falloff=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 falloff;
      uniform float gain;
      void main(){
        float d=falloff.x*falloff.x;
        float a=(.55*exp(-44.*d)+.26*exp(-5.*d))*smoothstep(0.,1.,falloff.y);
        gl_FragColor=vec4(1.,.045,.055,a*gain);
      }`,
    transparent:true,blending:T.AdditiveBlending,depthWrite:false
  })
  const bloom=new T.Mesh(geometry,glow)
  zo.add(bloom)

  // Aim at the road behind the platform. A point light here reflects across
  // the entire footboard seam and through the rider's shoes.
  const spill=[-1,1].map(s=>{
    const light=new T.SpotLight(0xff1724,0,1.85,1.22,1,1.45)
    light.position.set(.334*s,.30,.254)
    light.target.position.set(.334*s,0,1.14)
    zo.add(light,light.target)
    return light
  })
  // Fleet clones retain the running materials when this unit brakes.
  const active=glow.clone()
  return (night,braking)=>{
    meshes[61].material=meshes[62].material=braking?stop:running
    bloom.material=active
    active.uniforms.gain.value=(night?.86:.48)*(braking?1.46:1)
    for(const t of spill)t.intensity=(braking?.89:.48)*(night?1:.55)
  }
}
export function illuminate(zo,meshes){
  const wheel=meshes[47].parent
  const front=[[[-.12,1.262,-.596],[.12,1.262,-.596]],[[-.225,.179,-.144],[.225,.179,-.144]]]
  const spokes=[],side=[]
  for(const s of [-1,1]){
    front.push([[s*.315,.66,-.348],[s*.27,.961,-.469]])
    side.push([[s*.436,.559,-.155],[s*.436,.445,.081]])
    for(let n=0;n<3;n++){
      const a=2*Math.PI*n/3
      spokes.push([.05,.148].map(r=>[.465*s,Math.sin(a)*r,Math.cos(a)*r]))
    }
  }
  const cold=diffusers(zo,[...front,...side],0xa6dcff,.118)
  const rear=rearLamps(zo,meshes)
  const rolling=diffusers(wheel,spokes,0xcaf2ff,.057)
  // The CAD model has a separate opaque cover over the recessed front LEDs.
  // Surface emitters follow the centreline of the corresponding lenses.
  const rod=new T.CylinderGeometry(1,1,1,8),up=new T.Vector3(0,1,0)
  function strip(parent,pair,r,material){
    const [a,b]=pair.map(p=>new T.Vector3(...p)),d=b.clone().sub(a)
    const mesh=new T.Mesh(rod,material)
    mesh.position.lerpVectors(a,b,.5)
    mesh.scale.set(r,d.length(),r)
    mesh.quaternion.setFromUnitVectors(up,d.normalize())
    parent.add(mesh)
  }
  for(const l of front)strip(zo,l,.0055,meshes[28].material)
  for(const l of side)strip(zo,l,.0034,meshes[28].material)
  for(const l of spokes)strip(wheel,l,.0028,meshes[28].material)

  // Actual lights illuminate nearby buildings, the platform, rider and road.
  const beam=new T.SpotLight(0xc6e3ff,0,10,.57,.78,2)
  beam.position.set(0,1.24,-.64)
  beam.target.position.set(0,0,-3.45)
  zo.add(beam,beam.target)
  function lamp(hex,x,y,z,range){
    const light=new T.PointLight(hex,0,range,2)
    light.position.set(x,y,z);zo.add(light)
    return light
  }
  const low=lamp(0xb8dbff,0,.27,-.34,1.85)
  const sides=[-1,1].map(s=>lamp(0xc5ddff,.52*s,.29,0,1.18))
  return (night,braking)=>{
    cold.value=night?1.08:.62;rolling.value=night?.85:.63
    rear(night,braking)
    beam.intensity=night?34:20
    low.intensity=night?.46:.25
    for(const s of sides)s.intensity=night?.18:.095
  }
}
