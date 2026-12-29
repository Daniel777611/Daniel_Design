import * as T from '/projects/ux_design/xplow/demo/fieldwork/vendor/three/three.module.js'

// The film artwork is the texture of the glass on the vehicle itself. Touch
// coordinates come from its UVs, so the keys work even at an oblique angle.
export function createDisplay(zo,controls){
  const panel=document.createElement('canvas')
  panel.width=1640;panel.height=758
  const c=panel.getContext('2d',{alpha:false})
  c.scale(2,2)
  const texture=new T.CanvasTexture(panel)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  const screen=new T.Mesh(new T.PlaneGeometry(.204,.0943),new T.MeshBasicMaterial({
    map:texture,toneMapped:false,fog:false
  }))
  screen.rotation.x=-Math.PI/2+Math.atan(.205)
  screen.position.set(0,1.285,-.545)
  screen.visible=false
  zo.add(screen)
  const key=new T.Mesh(new T.BoxGeometry(.072,.038,.048),new T.MeshBasicMaterial({visible:false}))
  key.position.set(0,1.246,-.4)
  zo.add(key)
  const original={},ray=new T.Raycaster()
  let cache='',loading=false
  function preload(){
    if(loading)return
    loading=true
    for(const name of ['face','paths','navigation','arrive','keyboard','thanks','bend','arrow']){
      const img=new Image()
      img.onload=()=>{original[name]=img;cache=''}
      img.src='./ui/'+name+(['bend','arrow'].includes(name)?'.png':'.jpg')
    }
  }
  function box(x,y,w,h,r,color,stroke=false){
    c.beginPath();c.roundRect(x,y,w,h,r)
    if(stroke){c.lineWidth=1.6;c.strokeStyle=color;c.stroke()}
    else{c.fillStyle=color;c.fill()}
  }
  function text(str,x,y,size,color='white'){
    c.font='500 '+size+'px Arial';c.textAlign='center';c.fillStyle=color
    c.fillText(str,x,y)
  }
  const cyan='#41ffff',mins=[7,8,10],miles=[1.5,1.9,2.1]
  function glowline(points,color,blur,width){
    c.save()
    c.shadowBlur=blur;c.shadowColor=color;c.lineWidth=width
    c.strokeStyle=color;c.lineJoin='round';c.beginPath()
    points.forEach(([x,y])=>c.lineTo(x,y))
    c.stroke();c.restore()
  }
  function routes(i,progress,navigating){
    const x=navigating?29:9
    const time=n=>Math.ceil(mins[n]*(1-progress))+' min'
    const distance=n=>(miles[n]*(1-progress)).toFixed(1)+' mile'
    if(!navigating&&i===0)return
    if(!navigating){
      c.save();c.beginPath();c.rect(200,10,578,259);c.clip()
      const a=[356,36],b=[716,240],d=[736,204]
      glowline([[280,166],a,b,d],'#0a0a15',0,20)
      glowline([[280,166],a,b,d],'#185a63',0,4)
      const via=i===1?[[322,98],[626,268],[657,207]]:[[288,159],[528,266],[580,163]]
      glowline([[322,98],[626,268],[657,207]],'#185a63',0,4)
      glowline([[288,159],[528,266],[580,163]],'#185a63',0,4)
      glowline([[242,239],...via,b,d],cyan,12,4)
      box(728,196,16,16,8,'#fff')
      c.restore()
    }
    for(let j=0;j<3;j++){
      const y=(navigating?34:33)+j*76
      if(!j)box(x-5,y-5,190,74,30,'#0c0c16')
      box(x,y,180,64,26,'#17171bee')
      if(j===i){
        c.save();c.shadowBlur=7;c.shadowColor=cyan
        box(x,y,180,64,26,cyan,true);c.restore()
      }
      text('Path '+(j+1),x+42,y+21,12,'#ababaf')
      text(time(j),x+109,y+24,16)
      text(distance(j),x+109,y+45,12)
    }
    const right=navigating?697:665
    box(right,25,103,105,16,'#05050a')
    text(distance(i),right+52,62,20)
    text(time(i),right+52,105,20)
  }
  function navigation(i,progress,paused){
    routes(i,progress,true)
    if(i===2){
      glowline([[430,222],[436,89]],'#3b3d4b',0,14)
      glowline([[430,231],[432,180],[300,186],[310,85]],cyan,12,4)
    }
    if(original.arrow){
      c.save()
      c.translate(429,243)
      if(i)c.rotate((i===2?-1:1)*.32*Math.sin(progress*Math.PI))
      c.drawImage(original.arrow,-27,-27,54,54)
      c.restore()
    }
    box(228,10,443,80,16,'#020205')
    const x=263+388*progress
    box(263,53,388,5,0,cyan)
    box(263,53,388*progress,5,0,'#005252')
    const src=original.arrive||original.navigation
    const sx=src.naturalWidth/820,sy=src.naturalHeight/379
    c.drawImage(src,(original.arrive?638:478)*sx,16*sy,27*sx,36*sy,x-12,16,27,36)
    text(Math.round(progress*100)+'%',449,75,13,cyan)
    if(paused){
      box(225,277,370,37,4,'#161619')
      text('Paused  ·  Press the Red button to resume',410,303,18)
    }
  }
  function draw(stage,selected,progress,paused,query,choices,elapsed){
    const name=({ride:'navigation',finish:'arrive'})[stage]||stage
    const art=name==='navigation'&&selected===1&&original.bend?original.bend:original[name]
    screen.visible=!!art
    if(!art)return
    const stamp=[name,selected,stage==='face'?Math.round(elapsed*12):Math.round(progress*100),paused,query].join('/')
    if(cache===stamp)return
    cache=stamp
    c.drawImage(art,0,0,820,379)
    if(stage==='face'&&elapsed>.32){
      const t=(elapsed-.32)/1.38
      if(t<.75){
        const y=65+232*t/.75
        glowline([[310,y],[510,y]],'rgba(90,255,255,.48)',14,1.5)
      }else glowline([[377,180],[401,204],[453,145]],cyan,12,7)
    }
    if(stage==='paths')routes(selected,0,false)
    if(stage==='ride')navigation(selected,progress,paused)
    if((stage==='finish'||stage==='thanks')&&selected){
      box(42,42,50,20,4,'#16161c')
      text('Path '+(selected+1),67,56,12,'#ababaf')
    }
    if(stage==='keyboard'){
      text(query,413,108,19)
      choices.forEach((v,i)=>{
        const x=177+i*160
        box(x,139,151,40,19,'#33343b')
        text(v,x+76,165,16,cyan)
      })
    }
    texture.needsUpdate=true
  }
  function hit(camera,e,stage,run){
    const invoke=(fn,...args)=>{if(run)fn(...args);return true}
    ray.setFromCamera({x:e.clientX/innerWidth*2-1,y:1-e.clientY/innerHeight*2},camera)
    const motor=stage==='paths'||stage==='ride'
    const [h]=ray.intersectObjects([screen,key],false)
    if(!h)return false
    if(h.object===key)return motor&&invoke(controls.motor)
    const x=h.uv.x*820,y=(1-h.uv.y)*379
    if(motor&&y>304&&x>300&&x<524)return invoke(controls.motor)
    if(stage==='paths'&&x<200&&y>24&&y<254)return invoke(controls.select,Math.min(2,Math.floor((y-24)/77)))
    if(stage==='finish'&&y>258&&y<355){
      if(x>198&&x<410)return invoke(controls.checkout)
      if(x>450&&x<666)return invoke(controls.another)
    }
    if(stage==='keyboard'){
      if(y<50)return invoke(controls.key,'Escape')
      if(y>128&&y<188&&x>170&&x<650)return invoke(controls.destination,Math.floor((x-170)/160))
      const row=Math.floor((y-204)/36)
      if(row===3&&x>500&&x<615)return invoke(controls.key,'Enter')
      if(row===2&&x>529&&x<610)return invoke(controls.key,'Backspace')
      if(row>=0&&row<3){
        const letter=['QWERTYUIOP','ASDFGHJKL','ZXCVBNM'][row][Math.floor((x-[243,252,270][row])/36.7)]
        if(letter)return invoke(controls.key,letter)
      }
    }
    return false
  }
  return {preload,draw,hit}
}
