import * as T from '/projects/ux_design/xplow/demo/fieldwork/vendor/three/three.module.js'

// Share the existing vertex buffers. Small spatial index batches let the main
// camera and the shadow camera reject different parts of the district.
export function districtMesh(scene,geo,material,casts){
  function add(g){
    const m=new T.Mesh(g,material)
    m.castShadow=casts;m.receiveShadow=true
    scene.add(m)
  }
  const pos=geo.attributes.position,idx=geo.index?.array
  if(pos.count<15000){add(geo);return}
  const batches=new Map()
  for(let k=0;k<(idx?.length??pos.count);k+=3){
    const a=idx?idx[k]:k
    const tile=Math.floor(pos.getX(a)/86)*32+Math.floor(pos.getZ(a)/86)
    let part=batches.get(tile)
    if(!part)batches.set(tile,part=[])
    part.push(a,idx?idx[k+1]:k+1,idx?idx[k+2]:k+2)
  }
  const p=new T.Vector3()
  for(const indices of batches.values()){
    const g=new T.BufferGeometry()
    g.setAttribute('position',pos)
    g.setAttribute('normal',geo.attributes.normal)
    g.setIndex(indices)
    const box=new T.Box3()
    for(const i of indices)box.expandByPoint(p.fromBufferAttribute(pos,i))
    g.boundingSphere=box.getBoundingSphere(new T.Sphere())
    add(g)
  }
}

export function canopy(lights){
  const material=new T.MeshStandardMaterial({color:0x537268,roughness:.93,flatShading:true})
  material.onBeforeCompile=s=>{
    s.uniforms.leaves={value:lights.rock}
    s.uniforms.irradiance={value:lights.field}
    s.uniforms.dusk=lights.night
    s.vertexShader='varying vec3 canopyP;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float variation=sin(position.x*94.+position.z*62.+position.y*12.+instanceMatrix[3].x);
      transformed*=1.+variation*.134;
      canopyP=(instanceMatrix*vec4(transformed,1.)).xyz;`)
    s.fragmentShader='uniform sampler2D leaves,irradiance;uniform float dusk;varying vec3 canopyP;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 seed=canopyP.xz+canopyP.yy*vec2(-.48,.84);
      float clump=texture2D(leaves,seed*.013).r;
      float leaf=texture2D(leaves,seed*.075).r;
      float foliage=texture2D(leaves,canopyP.xy*.046).r;
      if(clump+.46*leaf+.46*foliage<.656)discard;
      float under=texture2D(irradiance,canopyP.xz/384.+.5).r;
      diffuseColor.rgb*=.36+1.14*clump+.75*leaf*leaf;
      totalEmissiveRadiance+=dusk*vec3(.18,.107,.032)*under*leaf;`)
  }
  return material
}

// A distant second row behind the surveyed district closes the open skyline
// at the ends of the avenues. It is outside the navigable bounds.
export function skyline(scene,night){
  const mat=new T.MeshBasicMaterial({color:0x43596b})
  mat.onBeforeCompile=s=>{
    s.uniforms.dusk=night
    s.vertexShader='varying vec3 wall;\n'+s.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      wall=(instanceMatrix*vec4(transformed,1.)).xyz;`)
    s.fragmentShader='varying vec3 wall;uniform float dusk;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 w=vec2((wall.x+wall.z)/2.1,wall.y/3.2);
      float light=fract(sin(dot(floor(w),vec2(7.25,38.729)))*233.4);
      vec2 pane=smoothstep(.13,.3,fract(w))*(1.-smoothstep(.72,.84,fract(w)));
      diffuseColor.rgb=mix(vec3(.57,.69,.78),vec3(.064,.198,.265),dusk)
        +dusk*step(.71,light)*pane.x*pane.y*vec3(.33,.20,.13);`)
  }
  const towers=new T.InstancedMesh(new T.BoxGeometry(),mat,224)
  const m=new T.Matrix4()
  for(let i=0;i<224;i++){
    const a=Math.floor(i/56)*Math.PI*.5,c=Math.cos(a),s=Math.sin(a)
    const x=((i%28)-13.5)*16,z=213+Math.floor(i%56/28)*28+Math.sin(i*32)*3
    const h=18+Math.pow(.5+.5*Math.sin(i*65.42),2)*(z>212?80:25)
    towers.setMatrixAt(i,m.makeScale(17+4*Math.sin(i),h,15+5*Math.cos(i)).setPosition(c*x+s*z,h/2,c*z-s*x))
  }
  scene.add(towers)
}
