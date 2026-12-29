import {length} from './streets.js'

const $=id=>document.getElementById(id)
export function createApp(destinations,actions){
  // Switch the entire screen together, including its hit targets, even if
  // the next full-resolution image is still loading on a slow connection.
  const screens={}
  for(const name of ['splash','pickup','destination','dispatch']){
    const img=new Image()
    img.src='./ui/'+name+'.png'
    img.alt=''
    img.draggable=false
    img.id='art'
    screens[name]=img
  }
  const tracker=$('tracker'),ctx=tracker.getContext('2d')
  function moveZO(t){
    const img=screens.dispatch
    if(!img.naturalWidth)return
    const s=img.naturalWidth/295
    ctx.setTransform(tracker.width/144,0,0,tracker.height/98,0,0)
    ctx.drawImage(img,52*s,260*s,144*s,98*s,0,0,144,98)
    // Remove the baked position and travel along the same street as in the film.
    ctx.fillStyle='#0a0a16'
    ctx.fillRect(14,9,29,40)
    ctx.strokeStyle='#282833';ctx.lineWidth=7
    ctx.beginPath();ctx.moveTo(0,34);ctx.lineTo(109,59);ctx.stroke()
    ctx.beginPath();ctx.moveTo(8,64);ctx.lineTo(43,0);ctx.stroke()
    ctx.save()
    ctx.translate(23+t*88,44+t*15)
    ctx.strokeStyle='#82ffff';ctx.shadowColor='#00ffff';ctx.shadowBlur=10;ctx.lineWidth=2
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(89*(1-t),15*(1-t));ctx.stroke()
    ctx.shadowBlur=0
    ctx.globalCompositeOperation='lighten'
    ctx.drawImage(img,67*s,270*s,26*s,37*s,-8,-34,26,37)
    ctx.restore()
  }
  let screen='',timer,notice,selected
  const input=$('search')
  const places=destinations.map((stop,i)=>{
    const element=document.createElement('button')
    element.setAttribute('aria-label',stop.name)
    element.onclick=()=>choose(i)
    $('places').append(element)
    return element
  })
  function choose(i){
    selected=i
    input.value=i>=0?destinations[i].name:''
    places.forEach((b,n)=>b.setAttribute('aria-pressed',i===n))
    $('appMessage').hidden=true
  }
  function hint(text){
    clearTimeout(notice)
    $('appMessage').textContent=text
    $('appMessage').hidden=false
    notice=setTimeout(()=>$('appMessage').hidden=true,2200)
  }
  function display(name){
    screen=name
    $('phone').dataset.screen=name
    $('art').replaceWith(screens[name])
    $('pick').hidden=name!=='pickup'
    $('choose').hidden=name!=='destination'
    $('dispatch').hidden=name!=='dispatch'
    $('appMessage').hidden=true
  }
  function open(stage,person){
    clearTimeout(timer)
    if(['pickup','ready'].includes(stage)){display('dispatch');return}
    places.forEach((b,i)=>b.disabled=length(destinations[i].curb,person)<12)
    choose(-1)
    display('splash')
    timer=setTimeout(()=>display('pickup'),930)
  }
  function update(stage,progress){
    if(screen!=='dispatch')return
    const ready=stage==='ready'
    moveZO(progress)
    $('arrival').firstElementChild.style.width=100*progress+'%'
    $('eta').textContent=ready?'ZO has arrived':Math.max(1,Math.ceil(6*(1-progress)))+' sec · Arriving'
    $('getOn').hidden=!ready
    $('cancel').hidden=ready
    $('arrival').hidden=ready
  }
  function submit(){
    const i=actions.match(input.value)
    if(i<0||places[i].disabled){
      hint(places[i]?.disabled?'You’re already here. Choose another stop.':'Choose Home, Company or Shopping.')
      input.focus()
      return
    }
    choose(i)
    input.blur()
    display('dispatch')
    actions.request(destinations[i])
  }
  $('art').onclick=()=>{if(screen==='splash'){clearTimeout(timer);display('pickup')}}
  $('locate').onclick=()=>hint('Your nearest pickup point is marked in red.')
  $('confirmPickup').onclick=()=>display('destination')
  $('confirm').onclick=submit
  $('cancel').onclick=actions.cancel
  $('getOn').onclick=actions.board
  $('putAway').onclick=actions.close
  input.oninput=()=>{
    selected=actions.match(input.value)
    places.forEach((b,i)=>b.setAttribute('aria-pressed',i===selected))
    $('appMessage').hidden=true
  }
  input.onkeydown=e=>{if(e.key==='Enter')submit()}
  return {open,update,close(){clearTimeout(timer);input.blur()}}
}
