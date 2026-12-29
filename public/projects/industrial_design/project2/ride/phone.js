import {length,options} from './streets.js'

const $=id=>document.getElementById(id)
export function createApp(destinations,actions){
  const ctx=$('tracker').getContext('2d')
  ctx.setTransform(3,0,0,3,0,0)
  let preview,shown,previous
  let screen='',timer,notice,selected
  const input=$('search')
  const places=destinations.map((stop,i)=>{
    const element=document.createElement('button')
    element.setAttribute('aria-label',stop.name)
    element.textContent=stop.name
    element.onclick=()=>choose(i)
    $('places').append(element)
    return element
  })
  function choose(i){
    selected=i
    input.value=i>=0?destinations[i].name:''
    places.forEach((b,n)=>b.setAttribute('aria-pressed',i===n))
    $('appMessage').hidden=true
    actions.refresh()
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
    $('art').hidden=name!=='splash'
    $('details').hidden=name==='splash'
    $('question').textContent=({pickup:'Your pickup',destination:'Where do you want to go?',dispatch:'On the way'})[name]||''
    shown=null
    $('pick').hidden=name!=='pickup'
    $('choose').hidden=name!=='destination'
    $('dispatch').hidden=name!=='dispatch'
    $('appMessage').hidden=true
    actions.refresh()
  }
  function open(stage,person){
    clearTimeout(timer)
    if(['pickup','ready'].includes(stage)){display('dispatch');return}
    screen='';preview=null;previous=-1
    places.forEach((b,i)=>b.disabled=length(destinations[i].curb,person)<12)
    choose(-1)
    display('splash')
    timer=setTimeout(()=>display('pickup'),930)
  }
  function update(stage,{person,face,car,direction,path,at,pickup,to}){
    if(!screen||screen==='splash')return
    const ready=stage==='ready',dispatch=screen==='dispatch',choosing=screen==='destination'
    const pass=dispatch?'dispatch'+stage+Math.round(at*12):screen+selected+face.toFixed(2)
    if(shown===pass)return
    shown=pass
    if(choosing&&previous!==selected){
      previous=selected
      preview=selected>=0&&!places[selected].disabled?options(pickup,destinations[selected])[0]:null
    }
    const route=dispatch?path:choosing?preview:null
    const finish=choosing&&preview?destinations[selected].curb:null
    const distance=Math.round(length(person,pickup.curb))
    $('locate').textContent='Bike lane  ·  '+distance+' m away'
    $('pickupCaption').textContent='Meet ZO at the red pin'
    $('fare').textContent=preview?'Estimated fare   $3   ·   '+Math.ceil(preview.total)+' m':'Choose a destination'
    actions.map(ctx,{width:300,height:650,frame:choosing?[36,267,228,152]:[35,148,230,265],
      route,at:dispatch?at:0,person,face,pickup:pickup.curb,finish,vehicle:dispatch?car:null,direction,zoom:choosing&&preview?4:10})
    if(!dispatch)return
    const progress=ready?1:at/path.total
    $('question').textContent=ready?'ZO is here':'Picking you up'
    $('dispatchTo').textContent='To '+to.name
    $('arrival').firstElementChild.style.width=100*progress+'%'
    $('eta').textContent=ready?'Ready to board':Math.ceil(path.total-at)+' m to pickup'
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
    actions.request(destinations[i])
    display('dispatch')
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
    actions.refresh()
  }
  input.onkeydown=e=>{if(e.key==='Enter')submit()}
  return {open,update,close(){clearTimeout(timer);input.blur()}}
}
