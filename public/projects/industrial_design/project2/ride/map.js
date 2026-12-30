import * as T from '/projects/ux_design/xplow/demo/fieldwork/vendor/three/three.module.js'
import {destinationMap} from './cartography.js'
import {destinations} from './streets.js'

// Live navigation is drawn directly on the glass of the vehicle. Touch
// coordinates come from its UVs, so the keys work even at an oblique angle.
export function createDisplay(zo,controls,map){
  const picker=destinationMap(map,[226,0,594,283],true)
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
  let cache='',loading=false,lastMap=-Infinity,lastMode
  function preload(){
    if(loading)return
    loading=true
    const img=new Image()
    img.onload=()=>{original.face=img;cache=''}
    img.src='./ui/face.jpg'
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
      box(0,270,820,140,28,'#15161afa')
      text('To '+to.name,146,319,21)
      text('Path '+(selected+1)+'   /   Start ride',410,307,19)
      box(314,316,192,46,6,'#383942')
      box(396,330,36,17,6,'#ff2741')
      box(575,293,220,62,31,'#025d67')
      text('Change stop',685,332,23)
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
  function destinationScreen(car,direction,booked){
    picker.render(c,car,direction)
    box(0,0,226,379,0,'#111219f7')
    box(226,283,600,96,0,'#15161afc')
    box(15,18,196,51,25,'#30333f')
    text('Search street',113,51,21)
    destinations.forEach((d,j)=>{
      const y=82+j*69
      box(15,y,196,56,28,picker.target===d?'#076773':'#232632')
      text(d.name,113,y+36,22)
    })
    text(booked?'‹  Back':'Get off',104,341,22,'#bdc4d3')
    for(let i=0;i<2;i++){
      box(748,15+64*i,55,55,28,'#14151aef')
      text(i?'−':'+',776,53+i*64,31)
    }
    const selected=picker.target
    text(selected?selected.name:'Set your stop',414,325,22)
    text(!selected?'Tap or drag the map to pin':!picker.route?'Choose a stop farther away':
      Math.ceil(picker.route.total)+' m  ·  Bike lane drop-off',414,354,18,'#c1ced7')
    box(611,300,192,62,31,picker.route?'#02818a':'#32343c')
    text('See paths',707,339,23,picker.route?'white':'#9ba1ad')
  }
  const keys=['1234567890','QWERTYUIOP','ASDFGHJKL','ZXCVBNM'].flatMap((row,i)=>
    [...row].map((k,j)=>({k,x:40+(i===2?37:0)+j*74,y:81+i*59,w:69})))
  keys.push({k:'Backspace',x:558,y:258,w:217},{k:' ',x:40,y:317,w:513},{k:'Enter',x:558,y:317,w:217})
  function draw(stage,selected,progress,paused,query,elapsed,info){
    const art=original[stage],navigation=['paths','ride','finish','thanks'].includes(stage)
    screen.visible=navigation||!!art||stage==='choose'||stage==='keyboard'
    if(!screen.visible)return
    // Redrawing a 1640 x 758 texture every few cm can stall the GPU. The
    // external views show a tiny instrument. Update its telemetry at 12 Hz,
    // keeping the full texture and immediate state changes and driver view.
    const mode=stage==='ride'&&!info.eye?(paused?'paused':info.wait?'waiting':'moving'):null
    if(mode&&mode===lastMode&&info.time-lastMap<1/12)return
    lastMode=mode
    const stamp=[stage,selected,stage==='face'?Math.round(elapsed*12):stage==='ride'?Math.floor(info.at*12):0,paused,info.wait,query,info.to?.name,picker.revision].join('/')
    if(cache===stamp)return
    cache=stamp;lastMap=info.time
    if(stage==='choose')destinationScreen(info.car,info.direction,!!info.to)
    else if(navigation)routes(stage,selected,progress,paused,info)
    else if(art)c.drawImage(art,0,0,820,379)
    if(stage==='face'&&elapsed>.32){
      const t=(elapsed-.32)/1.38
      if(t<.75){
        const y=65+232*t/.75
        glowline([[310,y],[510,y]],'rgba(90,255,255,.48)',14,1.5)
      }else glowline([[377,180],[401,204],[453,145]],cyan,12,7)
    }
    if(stage==='keyboard'){
      box(0,0,820,379,0,'#191a20')
      text('‹ Map',82,48,21,cyan)
      box(151,13,624,54,20,'#30313a')
      text(query||'Try 50 Elm St',463,48,24,query?'white':'#c1c5cd')
      for(const {k,x,y,w} of keys){
        box(x,y,w,53,12,k==='Enter'?'#077f89':'#2b2d36')
        text(k===' '?'Space':k==='Backspace'?'Delete':k,x+w/2,y+35,23,k.length===1?cyan:'white')
      }
    }
    texture.needsUpdate=true
  }
  function coords(camera,e){
    ray.setFromCamera({x:e.clientX/innerWidth*2-1,y:1-e.clientY/innerHeight*2},camera)
    const [h]=ray.intersectObjects([screen,key],false)
    if(!h)return null
    if(h.object===key)return 'motor'
    return [h.uv.x*820,(1-h.uv.y)*379]
  }
  function mapArea(x,y){return x>226&&y<283&&!(x>740&&y<146)}
  let last
  function gesture(action,camera,e){
    const loc=coords(camera,e)
    if(action==='begin'){
      if(!Array.isArray(loc)||!mapArea(...loc))return false
      last=loc;picker.begin(...loc)
    }else{
      if(Array.isArray(loc))last=loc
      if(action==='move')picker.move(...last)
      else picker.end(...last,action==='cancel')
    }
    return true
  }
  function hit(camera,e,stage,run){
    const invoke=(fn,...args)=>{if(run)fn(...args);return true}
    const pos=coords(camera,e)
    if(!pos)return false
    const motor=stage==='paths'||stage==='ride'
    if(pos==='motor')return motor&&invoke(controls.motor)
    const [x,y]=pos
    if(stage==='paths'&&x>560&&y>275)return invoke(controls.another)
    if(stage==='choose'){
      if(x<226){
        if(y<76)return invoke(controls.keyboard)
        if(y>288)return invoke(controls.back)
        return invoke(picker.select,destinations[Math.floor((y-76)/71)],true)
      }
      if(y>283&&x>=596)return invoke(controls.destination,picker.target)
      if(x>740&&y<146)return invoke(picker.zoom,y<75?1.45:1/1.45)
      return mapArea(x,y)
    }
    if(motor&&y>304&&x>300&&x<524)return invoke(controls.motor)
    if(stage==='paths'&&x<200&&y>24&&y<254)return invoke(controls.select,Math.min(2,Math.floor((y-24)/77)))
    if(stage==='finish'&&y>258&&y<355){
      if(x>198&&x<410)return invoke(controls.checkout)
      if(x>450&&x<666)return invoke(controls.another)
    }
    if(stage==='keyboard'){
      if(y<75&&x<149)return invoke(controls.key,'Escape')
      const found=keys.find(b=>x>=b.x-2.5&&x<b.x+b.w+2.5&&y>=b.y-3&&y<b.y+56)
      if(found)return invoke(controls.key,found.k)
    }
    return false
  }
  return {preload,draw,hit,gesture,picker,screen}
}
