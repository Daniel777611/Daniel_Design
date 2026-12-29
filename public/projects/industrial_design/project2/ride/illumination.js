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
export function illuminate(zo,meshes){
  const wheel=meshes[47].parent
  const front=[[[-.12,1.262,-.596],[.12,1.262,-.596]],[[-.225,.179,-.144],[.225,.179,-.144]]]
  const rear=[],spokes=[],side=[]
  for(const s of [-1,1]){
    front.push([[s*.315,.66,-.348],[s*.27,.961,-.469]])
    side.push([[s*.436,.559,-.155],[s*.436,.445,.081]])
    rear.push([[s*.321,.13,.255],[s*.321,.325,.255]],[[s*.321,.325,.255],[s*.321,.522,.114]])
    for(let n=0;n<3;n++){
      const a=2*Math.PI*n/3
      spokes.push([.05,.148].map(r=>[.465*s,Math.sin(a)*r,Math.cos(a)*r]))
    }
  }
  const cold=diffusers(zo,[...front,...side],0xa6dcff,.118)
  const hot=diffusers(zo,rear,0xff3038,.146)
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
  for(const l of rear)strip(zo,l,.004,meshes[36].material)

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
  const tail=[-1,1].map(s=>lamp(0xff121c,.316*s,.29,.39,1.8))
  return (night,braking)=>{
    cold.value=night?1.08:.62;rolling.value=night?.85:.63
    hot.value=(night?1.1:.7)*(braking?1.45:1)
    beam.intensity=night?34:20
    low.intensity=night?.46:.25
    for(const s of sides)s.intensity=night?.18:.095
    for(const t of tail)t.intensity=(braking?.78:.39)*(night?1:.75)
  }
}
