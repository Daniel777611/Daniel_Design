import {length,lookUp} from './streets.js'
import {destinationMap} from './cartography.js'

const $=id=>document.getElementById(id)
export function createApp(destinations,actions){
  const ctx=$('tracker').getContext('2d')
  ctx.setTransform(3,0,0,3,0,0)
  const picker=destinationMap(actions.map,[0,208,300,249])
  let screen='',timer,notice,shown,lastPickup
  const input=$('search'),pad=$('mapPad')
  const places=destinations.map(stop=>{
    const element=document.createElement('button')
    element.textContent=stop.name
    element.onclick=()=>choose(stop)
    $('places').append(element)
    return element
  })
  function choose(stop){
    picker.select(stop,true)
    setChoice()
  }
  function setChoice(){
    input.value=picker.target?.name||''
    $('appMessage').hidden=true
    actions.refresh()
  }
  function hint(text){
    clearTimeout(notice)
    $('appMessage').textContent=text
    $('appMessage').hidden=false
    notice=setTimeout(()=>$('appMessage').hidden=true,2500)
  }
  function display(name){
    screen=name
    $('phone').dataset.screen=name
    $('art').hidden=name!=='splash'
    $('details').hidden=name==='splash'
    $('question').textContent=({pickup:'Your pickup',destination:'Where to?',dispatch:'On the way'})[name]||''
    shown=null
    $('pick').hidden=name!=='pickup'
    $('choose').hidden=name!=='destination'
    $('dispatch').hidden=name!=='dispatch'
    $('appMessage').hidden=true
    actions.refresh()
  }
  function open(stage,pickup){
    clearTimeout(timer)
    if(['pickup','ready'].includes(stage)){display('dispatch');return}
    lastPickup=pickup
    picker.reset(pickup,null)
    input.value=''
    places.forEach((b,i)=>b.disabled=length(destinations[i].curb,pickup.curb)<=8)
    display('splash')
    timer=setTimeout(()=>display('pickup'),930)
  }
  function update(stage,{person,face,car,direction,path,at,pickup,to}){
    if(!screen||screen==='splash')return
    const ready=stage==='ready',dispatch=screen==='dispatch'
    const pass=dispatch?'dispatch'+stage+Math.round(at*15):screen+picker.revision+face.toFixed(2)
    if(shown===pass)return
    shown=pass
    if(screen==='destination'){
      picker.render(ctx,person,face)
      places.forEach((b,n)=>b.setAttribute('aria-pressed',picker.target===destinations[n]))
      $('fare').textContent=!picker.target&&input.value?'Street not found · Tap the map to pin':picker.label+(picker.route?'  ·  $3':'')
      $('confirm').disabled=!picker.route
      return
    }
    const distance=Math.round(length(person,pickup.curb))
    $('locate').textContent='Bike lane  ·  '+distance+' m away'
    $('pickupCaption').textContent='Meet ZO at the red pin'
    actions.map(ctx,{width:300,height:650,frame:[39,181,222,215],
      route:dispatch?path:null,at:dispatch?at:0,person,face,pickup:pickup.curb,
      vehicle:dispatch?car:null,origin:dispatch?path.bay.p:null,direction,zoom:10})
    if(!dispatch)return
    const progress=ready?1:at/path.total
    $('question').textContent=ready?'ZO is here':at<1?'Leaving the station':'Picking you up'
    $('dispatchTo').textContent=to?'To '+to.name:'Choose a stop on board'
    $('arrival').firstElementChild.style.width=100*progress+'%'
    $('eta').textContent=ready?'Ready to board':Math.ceil(path.total-at)+' m to pickup'
    $('getOn').hidden=!ready
    $('cancel').hidden=ready
    $('arrival').hidden=ready
  }
  function submit(later=false){
    if(!later&&!picker.route){
      hint(picker.target?'Choose a stop farther away.':'Try a map street such as 50 Elm St, or tap the map.')
      return
    }
    input.blur()
    if(!actions.request(later?null:picker.target)){hint('All vehicles are in use. Please try again shortly.');return}
    display('dispatch')
  }
  const coords=e=>{
    const box=$('tracker').getBoundingClientRect()
    return [(e.clientX-box.left)*300/box.width,(e.clientY-box.top)*650/box.height]
  }
  pad.onpointerdown=e=>{
    if(!e.isPrimary)return
    input.blur();pad.setPointerCapture(e.pointerId)
    picker.begin(...coords(e))
  }
  pad.onpointermove=e=>{
    if(!pad.hasPointerCapture(e.pointerId))return
    picker.move(...coords(e));actions.refresh()
  }
  pad.onpointerup=e=>{
    if(!pad.hasPointerCapture(e.pointerId))return
    picker.end(...coords(e));setChoice()
  }
  pad.onpointercancel=()=>{picker.end(0,0,true);actions.refresh()}
  const zoom=factor=>{picker.zoom(factor);actions.refresh()}
  $('zoomIn').onclick=()=>zoom(1.5)
  $('zoomOut').onclick=()=>zoom(1/1.5)
  pad.onwheel=e=>{e.preventDefault();zoom(e.deltaY>0?.85:1.18)}
  $('art').onclick=()=>{if(screen==='splash'){clearTimeout(timer);display('pickup')}}
  $('locate').onclick=()=>hint('Your nearest pickup point is marked in red.')
  $('confirmPickup').onclick=()=>display('destination')
  $('confirm').onclick=()=>submit()
  $('onBoard').onclick=()=>submit(true)
  $('cancel').onclick=actions.cancel
  $('getOn').onclick=actions.board
  $('putAway').onclick=actions.close
  input.oninput=()=>{
    picker.select(lookUp(input.value),true)
    if(!input.value)picker.reset(lastPickup,null)
    $('appMessage').hidden=true
    actions.refresh()
  }
  input.onkeydown=e=>{if(e.key==='Enter')submit()}
  return {open,update,close(){clearTimeout(timer);input.blur()}}
}
