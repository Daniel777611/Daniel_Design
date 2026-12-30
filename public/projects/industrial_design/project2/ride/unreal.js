import * as T from '/projects/ux_design/xplow/demo/fieldwork/vendor/three/three.module.js'

// One simulation supplies both the WebGPU game and the lightweight fallback.
// Only geometry, lights, CAD transforms and the active eye go to the engine.
// Lighting, shadowing, exposure and BRDF evaluation run inside Unreal.
export function unrealCity(scene,camera,city,screen,canvas){
  const mode=new URLSearchParams(location.search).get('engine')
  const choice=document.getElementById('renderer')
  const enabled=mode!=='lite'&&navigator.gpu&&crossOriginIsolated&&(mode==='ue'||!matchMedia('(pointer:coarse)').matches)
  const frame=document.createElement('iframe')
  const panel=screen.material.map.image
  const batches=new Map(),staticChunks=[],projection=new T.Matrix4(),vp=new T.Matrix4(),temp=new T.Matrix4()
  const color=new T.Color()
  const inverse=new T.Vector3(),lightPos=new T.Vector3()
  let seq=0,started=false,ready=false,active=false,failed=false,last=0,clock=0
  const setTitle=label=>{choice.textContent=label}
  const status=label=>{document.body.dataset.renderer=label}
  const present=on=>{
    active=on
    canvas.style.opacity=on?'0':'1'
    frame.style.opacity=on?'1':'0'
    panel.hidden=true
    status(on?'unreal':'webgl')
    setTitle(on?'Unreal Engine 5.9 · Switch to lightweight':'Load Unreal Engine')
  }
  choice.onclick=()=>{
    if(ready){
      // Unload the GPU world, including its workers, in lightweight mode.
      // Starting again repopulates it from the still-running simulation.
      present(false)
      frame.remove();delete window.zoBridge
      staticChunks.length=0;batches.clear()
      seq=last=clock=completed=firstFrame=0
      ready=started=packed=false
      setTitle('Load Unreal Engine')
    }
    else if(!started){
      if(!crossOriginIsolated||!navigator.gpu){
        if(navigator.gpu)window.open('./index.html?engine=ue','_blank','noopener')
        else setTitle('Unreal requires WebGPU')
        return
      }
      start()
    }
  }
  status('webgl')
  function stop(){
    if(failed)return
    failed=true;present(false)
    frame.remove();delete window.zoBridge
    staticChunks.length=0;batches.clear()
    choice.disabled=true;setTitle(ready?'Lightweight mode':'Lightweight mode · Unreal unavailable')
  }
  async function start(){
    if(started||failed)return
    started=true;setTitle('Checking WebGPU…')
    try{
      const gpu=await navigator.gpu.requestAdapter({powerPreference:'high-performance'})
      // Gen12 LP loses the D3D12 device during shader warmup on Windows.
      // Leave the already running ride intact on these systems.
      if(!gpu||gpu.info?.isFallbackAdapter||
        (gpu.info?.vendor==='intel'&&gpu.info?.architecture==='gen-12lp'&&navigator.platform.startsWith('Win'))){
        stop();return
      }
    }catch{stop();return}
    setTitle('Loading Unreal…')
    frame.tabIndex=-1;frame.setAttribute('aria-hidden','true')
    frame.title='ZO · Unreal Engine 5.9'
    frame.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:0;pointer-events:none;opacity:0'
    panel.style.cssText='position:fixed;left:0;top:0;pointer-events:none;transform-origin:0 0'
    panel.hidden=true
    frame.onload=()=>{
      if(!frame.contentDocument?.querySelector('canvas')){stop();return}
      frame.contentWindow.addEventListener('ue-error',()=>queueMicrotask(stop),{once:true})
    }
    frame.onerror=stop
    window.zoBridge={pull}
    frame.src='./ue/index.html?sw=0'
    canvas.before(frame);canvas.after(panel)
    clock=performance.now()
  }
  // A hidden tab can stop both animation loops for minutes.
  document.addEventListener('visibilitychange',()=>{
    if(started&&clock&&!document.hidden){clock=performance.now();last=0}
  })
  if(enabled)start()
  function geometry(mesh,kind,key){
    const g=mesh.geometry,mat=mesh.material,p=g.attributes.position,n=g.attributes.normal
    const count=g.index?.count??p.count
    const remap=new Map(),index=new Float32Array(count)
    for(let i=0;i<count;i++){
      const ix=g.index?g.index.array[i]:i
      if(!remap.has(ix))remap.set(ix,remap.size)
      index[i]=remap.get(ix)
    }
    const out=new Float32Array(11+remap.size*6+count)
    const roughness=kind===4?.71:mesh.name==='cycle'?.79:mat.roughness??.68
    const albedo=kind===3?.46:kind===4?.14:kind===1?.22:.7
    out.set([3,key,kind,remap.size,count,+mesh.castShadow,mat.metalness??0,roughness,mat.isMeshBasicMaterial?4:0,albedo,0])
    let j=11
    for(const i of remap.keys()){
      out[j++]=p.getX(i);out[j++]=p.getY(i);out[j++]=p.getZ(i)
      out[j++]=n.getX(i);out[j++]=n.getY(i);out[j++]=n.getZ(i)
    }
    out.set(index,j)
    return out
  }
  function batchOf(mesh){
    const key=mesh.geometry.id+'-'+mesh.material.id
    let b=batches.get(key)
    if(!b){
      b={key:++seq,items:[],count:0}
      batches.set(key,b)
      b.buffer=geometry(mesh,0,b.key)
    }
    return b
  }
  function collect(m){
    if(!m.isMesh||m.material.transparent||!m.material.visible||m.material.isShaderMaterial||!m.geometry.attributes.normal||m===screen||m.name==='bicycle')return
    if(m.material.name==='road'||m.material.name==='walk'||m.material.name==='blocks'||m.material.name==='furniture')return
    const b=batchOf(m)
    b.items.push(m);b.count+=m.isInstancedMesh?m.count:1
  }
  function prepare(){
    for(const {x,y,z} of city.lights.points)staticChunks.push(new Float32Array([1,x,y-.32,z]))
    scene.traverse(m=>{
      if(!m.isMesh)return
      const kind={blocks:2,road:4,walk:3,furniture:1}[m.material.name]
      if(kind)staticChunks.push(geometry(m,kind,++seq))
    })
    staticChunks.reverse()
  }
  let packed=false,completed=0,firstFrame=0
  function pull(heap,base,limit,frames){
    if(failed||!started)return 0
    last=performance.now()
    if(!packed){prepare();packed=true}
    let offset=base
    const end=base+limit
    function write(a){heap.set(a,offset);offset+=a.length}
    write(camera.matrixWorld.elements)
    write([T.MathUtils.radToDeg(2*Math.atan(1/camera.projectionMatrix.elements[0])),camera.projectionMatrix.elements[8],city.lights.night.value])
    while(staticChunks.length){
      const a=staticChunks.at(-1)
      if(a.length>limit-19){stop();return 0}
      if(offset+a.length>end)return offset-base
      write(staticChunks.pop())
    }
    for(const b of batches.values()){b.items.length=0;b.count=0}
    scene.traverseVisible(collect)
    for(const b of batches.values())if(b.buffer){
      if(offset+b.buffer.length>end)return offset-base
      write(b.buffer);b.buffer=null
    }
    for(const b of batches.values()){
      if(!b.count&&!b.previous)continue
      const fixed=b.items.length&&b.items.every(m=>m.userData.cityFixed)
      if(fixed&&b.sent)continue
      if(offset+3+19*b.count>end)return offset-base
      write([4,b.key,b.count]);b.previous=b.count;b.sent=true
      for(const m of b.items){
        const mat=m.material
        if(!m.isInstancedMesh){
          write(m.matrixWorld.elements)
          write([mat.color.r,mat.color.g,mat.color.b])
        }else{
          const mx=m.instanceMatrix.array,clr=m.instanceColor?.array
          for(let i=0;i<m.count;i++){
            heap.set(mx.subarray(i*16,i*16+16),offset);offset+=16
            if(clr)color.fromArray(clr,3*i).multiply(mat.color)
            else color.copy(mat.color)
            heap[offset++]=color.r;heap[offset++]=color.g;heap[offset++]=color.b
          }
        }
      }
    }
    scene.traverseVisible(m=>{
      if(!m.isSpotLight||!m.intensity||offset+13>end)return
      m.getWorldPosition(lightPos)
      m.target.getWorldPosition(inverse).sub(lightPos).normalize()
      write([2,lightPos.x,lightPos.y,lightPos.z,inverse.x,inverse.y,inverse.z,m.color.r,m.color.g,m.color.b,m.distance,m.angle*180/Math.PI,m.intensity*1.3])
    })
    if(!firstFrame)firstFrame=last
    if(!ready&&++completed>=25&&last-firstFrame>2500&&
       !frame.contentDocument?.getElementById('cover')?.getClientRects().length){
      ready=true
      requestAnimationFrame(()=>{if(!failed)present(true)})
    }
    return offset-base
  }
  return eye=>{
    if(!started||!clock||failed)return false
    if(performance.now()-(last||clock)>(last?12000:100000)){stop();return false}
    if(!active)return false
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    panel.hidden=!eye||!screen.visible
    if(!panel.hidden){
      const x=innerWidth/2,y=innerHeight/2
      projection.set(x,0,0,x,0,-y,0,y,0,0,0,0,0,0,0,1)
      vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(screen.matrixWorld)
      const w=.204,h=.0943
      temp.makeScale(w/panel.width,-h/panel.height,1).setPosition(-w/2,h/2,0)
      projection.multiply(vp).multiply(temp)
      // Embed the projective quad in CSS Z=0. A singular matrix is culled
      // by the browser, even if its projected four corners are on screen.
      const a=projection.elements
      a[2]=a[6]=a[14]=0;a[10]=1
      panel.hidden=a[15]<=0
      panel.style.transform='matrix3d('+projection.elements.join(',')+')'
    }
    return true
  }
}
