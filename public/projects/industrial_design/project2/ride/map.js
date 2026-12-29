import * as T from '/projects/ux_design/xplow/demo/fieldwork/vendor/three/three.module.js'

// Live navigation is drawn directly on the glass of the vehicle. Touch
// coordinates come from its UVs, so the keys work even at an oblique angle.
export function createDisplay(zo,controls,map){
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
    for(const name of ['face','keyboard']){
      const img=new Image()
      img.onload=()=>{original[name]=img;cache=''}
      img.src='./ui/'+name+'.jpg'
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
  const cyan='#41ffff'
  function glowline(points,color,blur,width){
    c.save()
    c.shadowBlur=blur;c.shadowColor=color;c.lineWidth=width
    c.strokeStyle=color;c.lineJoin='round';c.beginPath()
    points.forEach(([x,y])=>c.lineTo(x,y))
    c.stroke();c.restore()
  }
  function routes(stage,selected,progress,paused,{trips,at,car,direction,to,wait}){
    const planning=stage==='paths',moving=stage==='ride',end=!planning&&!moving
    const path=trips[selected]
    const travelled=planning?0:moving?at:path.total
    const rate=planning?0:end?1:progress
    map(c,{width:820,height:379,frame:planning?[240,41,398,185]:[240,114,398,end?150:189],
      route:path,alternatives:planning?trips:null,at:travelled,vehicle:car,direction,finish:to.curb,compact:true})
    const meters=j=>Math.max(0,Math.ceil(trips[j].total-(j===selected?travelled:0)))
    const eta=j=>Math.ceil(meters(j)/7.6)+' sec'
    for(let j=0;j<trips.length;j++){
      if(!planning&&j!==selected)continue
      const x=planning?10:29,y=planning?33+76*j:34
      box(x,y,180,64,26,'#17171bf5')
      if(j===selected){
        c.save();c.shadowBlur=7;c.shadowColor=cyan
        box(x,y,180,64,26,cyan,true);c.restore()
      }
      text('Path '+(j+1),x+42,y+24,15,'#c1c1cd')
      text(eta(j),x+115,y+26,19)
      text(meters(j)+' m',x+115,y+47,15)
    }
    box(696,25,103,105,16,'#05050aee')
    text(meters(selected)+' m',748,62,20)
    text(eta(selected),748,105,20)
    if(!planning){
      box(228,10,443,80,16,'#020205eb')
      box(263,53,380,5,2,cyan)
      box(263,53,380*rate,5,2,'#005252')
      box(255+380*rate,34,16,16,8,cyan)
      text(Math.round(rate*100)+'%',449,77,15,cyan)
    }
    if(planning){
      box(0,270,820,140,28,'#17171bf0')
      text('Select your path then press the Red button to Go!',410,299,21)
      box(314,316,192,46,6,'#383942')
      box(396,330,36,17,6,'#ff2741')
    }else if(end){
      box(0,139,820,275,28,'#19191bef')
      if(stage==='finish'){
        text('Arrived at '+to.name,410,207,23)
        box(216,275,180,64,26,'#048b91')
        box(467,275,181,64,26,'#05b5bc',true)
        text('Check Out',306,314,21)
        text('To Other Place',557,314,21)
      }else{
        box(391,193,70,70,35,cyan,true)
        glowline([[408,228],[420,240],[442,215]],cyan,7,4)
        text('Thank you!',426,322,23)
      }
    }else if(paused||wait){
      box(220,320,406,44,16,'#161619ef')
      text(paused?'Paused  ·  Press the Red button to resume':'Waiting for the signal',423,348,18)
    }
  }
  function draw(stage,selected,progress,paused,query,choices,elapsed,info){
    const art=original[stage],navigation=['paths','ride','finish','thanks'].includes(stage)
    screen.visible=navigation||!!art
    if(!screen.visible)return
    const stamp=[stage,selected,stage==='face'?Math.round(elapsed*12):stage==='ride'?Math.floor(info.at*12):0,paused,info.wait,query,info.to.name].join('/')
    if(cache===stamp)return
    cache=stamp
    if(navigation)routes(stage,selected,progress,paused,info)
    else c.drawImage(art,0,0,820,379)
    if(stage==='face'&&elapsed>.32){
      const t=(elapsed-.32)/1.38
      if(t<.75){
        const y=65+232*t/.75
        glowline([[310,y],[510,y]],'rgba(90,255,255,.48)',14,1.5)
      }else glowline([[377,180],[401,204],[453,145]],cyan,12,7)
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
