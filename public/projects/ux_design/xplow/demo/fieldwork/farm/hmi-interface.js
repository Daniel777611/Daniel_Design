import {clamp} from './engine.js';

// Source measurements use the 1024×640 reference of each 1280×800
// MyWeb artboard. No new elements are drawn outside the original control slots.
export const cabFrames = {
  home:'75-3556', lights:'74-320', camera:'75-2', reverse:'75-848', alerts:'75-9238',
  speed:'75-727', speedHigh:'75-3440', lifter:'75-4041', pto:'75-4187', hydraulic:'74-2',
  route:'75-6359', routeOther:'75-6565', routeMap:'75-7558',
  mode:'75-9312', modeOutside:'75-9425', start:'75-4950', outside:'75-5028',
  work:'75-4756', paused:'75-5221', stop:'75-5740', interrupted:'75-5615', complete:'75-5491'
};

const hit = (x1,y1,x2,y2,action,value) => ({x1,y1,x2,y2,action,value});
const open = (x1,y1,x2,y2,value) => hit(x1,y1,x2,y2,'cab-open',value);
const back = (x1,y1,x2,y2) => hit(x1,y1,x2,y2,'cab-back');
const step = (x1,y1,x2,y2,field,by) => hit(x1,y1,x2,y2,'cab-step',{field,by});
const value = (x1,y1,x2,y2,field,amount) => hit(x1,y1,x2,y2,'cab-value',{field,amount});
const range = (x1,y1,x2,y2,field,from,to,axis='x') => ({
  ...hit(x1,y1,x2,y2,'cab-value',{field}), range:{from,to,axis}
});
const statusButtons = [
  open(87,163,143,221,'speed'),open(354,67,419,125,'speed'),
  open(458,66,510,125,'lights'),open(90,268,141,302,'lights'),
  open(934,38,1016,92,'alerts'),open(934,98,1016,152,'speed'),
];
const homeTop = [open(647,69,838,120,'afs'),...statusButtons];
const homeRail = [
  open(966,196,1023,246,'camera'),
  open(966,254,1023,305,'record'),
  hit(966,312,1023,364,'cab-charge'),
  hit(966,371,1023,426,'cab-help'),
];
const implementCards = [
  hit(441,360,506,417,'cab-lift-mode','float'),
  hit(509,360,576,417,'cab-lift-mode','damping'),
  open(254,183,588,433,'lifter'),open(254,455,588,619,'pto'),
  open(610,183,943,619,'hydraulic'),
];
const settingsBottom = [back(468,560,586,606),hit(667,560,787,606,'cab-apply')];
const afsBottom = [back(468,544,586,589),hit(667,544,787,589,'cab-next')];
const rightImplement = [open(952,246,1023,338,'lifter'),open(952,339,1023,413,'pto'),open(952,414,1023,556,'hydraulic')];
export const alertSignalInset = 18;
const signalButtons = [
  hit(13,313,45,344,'cab-signal','left'),hit(184,313,215,344,'cab-signal','right'),
];
const alertSignalButtons = [
  signalButtons[0],hit(184-alertSignalInset/1.25,313,199,344,'cab-signal','right'),
];
const lightButtons = [
  hit(95,438,135,468,'cab-light','front'),hit(95,529,135,558,'cab-light','rear'),
  hit(41,474,75,520,'cab-light','left'),hit(155,474,187,520,'cab-light','right'),
  hit(88,268,143,302,'cab-light','all'),
];

function speedControls(high) {
  const presets=high?[15,25,35]:[3.5,7.5,9.5];
  return [
    hit(752,207,820,252,'cab-range','high'),hit(820,207,890,252,'cab-range','low'),
    range(310,379,888,410,'speed',0,high?40:13),
    step(308,413,355,443,'speed',-.5),step(842,413,890,443,'speed',.5),
    ...presets.map((n,i)=>value(401+i*141,455,514+i*141,485,'speed',n)),
    back(439,549,558,594),hit(639,549,758,594,'cab-apply')
  ];
}
function vertical(x,top,bottom,field,max) {
  return [
    range(x-13,top-8,x+13,bottom+8,field,max,0,'y'),
    step(x+17,top-15,x+62,top+14,field,1),
    step(x+17,bottom-14,x+62,bottom+15,field,-1)
  ];
}
function rowControls(second) {
  return [
    ...Array.from({length:20},(_,i)=>{
      const x=408.5+(i%5)*109, y=262+Math.floor(i/5)*56.5;
      return hit(x-35,y-22,x+35,y+22,'cab-row',i+(second?21:1));
    }),
    hit(934,303,973,338,'cab-row-page',0),hit(934,356,973,390,'cab-row-page',1),
    hit(510,474,582,522,'cab-row-group','all'),hit(670,474,744,522,'cab-row-group','alternate'),
    open(950,507,1023,585,'routeMap'),...afsBottom
  ];
}
const workButtons = [
  hit(714,112,769,147,'cab-pause'),open(853,48,912,80,'stop'),...rightImplement,
  ...statusButtons,
];
const controls = {
  home:[...homeTop,...homeRail,...implementCards],
  lights:[...lightButtons,back(458,66,510,125),...homeTop.filter(x=>x.value!=='lights'),...homeRail,...implementCards],
  camera:[back(966,195,1023,247),...homeTop,...homeRail.slice(1),open(277,71,323,118,'reverse')],
  reverse:[back(966,195,1023,247),...homeTop,...homeRail.slice(1),open(277,71,323,118,'camera')],
  alerts:[back(199,150,825,488),back(0,0,1024,640)],
  speed:[...speedControls(false),...homeTop,...homeRail],
  speedHigh:[...speedControls(true),...homeTop,...homeRail],
  lifter:[
    range(402,270,443,405,'lifter.ceiling',100,50,'y'),
    range(402,405,443,539,'lifter.floor',50,0,'y'),
    step(356,263,400,295,'lifter.ceiling',1),step(356,310,400,344,'lifter.ceiling',-1),
    step(356,468,400,501,'lifter.floor',1),step(356,513,400,545,'lifter.floor',-1),
    ...vertical(663,274,529,'lifter.damping',100),...vertical(889,274,529,'lifter.speed',100),
    ...settingsBottom,...homeTop
  ],
  pto:[
    range(338,384,915,415,'pto.rpm',50,1200),step(338,417,383,449,'pto.rpm',-10),step(871,417,917,449,'pto.rpm',10),
    ...[540,720,1000].map((rpm,i)=>value(430+i*141,478,544+i*141,509,'pto.rpm',rpm)),
    ...settingsBottom,...homeTop
  ],
  hydraulic:[
    hit(521,260,576,298,'cab-hydraulic-lock','a'),hit(906,260,961,298,'cab-hydraulic-lock','b'),
    ...vertical(351,323,522,'hydraulic.a.flow',100),...vertical(513,323,522,'hydraulic.a.time',60),
    ...vertical(735,323,522,'hydraulic.b.flow',100),...vertical(897,323,522,'hydraulic.b.time',60),
    ...settingsBottom,...homeTop
  ],
  route:[...rowControls(false),...statusButtons],
  routeOther:[...rowControls(true),...statusButtons],
  routeMap:[back(556,41,926,146),...statusButtons],
  mode:[hit(476,293,610,459,'cab-start-mode','now'),hit(642,292,778,459,'cab-start-mode','outside'),...afsBottom,...statusButtons],
  modeOutside:[hit(476,293,610,459,'cab-start-mode','now'),hit(642,292,778,459,'cab-start-mode','outside'),...afsBottom,...statusButtons],
  start:[back(468,544,586,589),hit(667,544,787,589,'cab-start'),...statusButtons],
  outside:[back(567,544,686,590),...statusButtons],
  work:workButtons,
  paused:workButtons,
  stop:[back(467,486,587,533),hit(667,486,787,533,'cab-stop')],
  interrupted:[back(535,522,659,573),...rightImplement],
  complete:[back(535,522,659,573),...rightImplement],
};

export function cabFrame(data) {
  const view=data.hmiView;
  if (view==='speed' && data.draft?.range==='high') return 'speedHigh';
  if (view==='route' && data.rowPage===1) return 'routeOther';
  if (view==='mode' && data.startMode==='outside') return 'modeOutside';
  if (view==='home'||view==='work') {
    if (data.task?.status==='paused') return 'paused';
    if (data.task?.status==='running'||view==='work') return 'work';
  }
  return cabFrames[view]?view:'home';
}

export function hitCab(frame,x,y,capturedField) {
  if (!cabFrames[frame]) return null;
  const contains = r => x>=r.x1&&x<=r.x2&&y>=r.y1&&y<=r.y2;
  const items=controls[frame];
  const item=capturedField
    ?items?.find(control=>control.range&&control.value.field===capturedField)
    :(frame==='alerts'?alertSignalButtons:signalButtons).find(contains)??items?.find(contains);
  if(!item) return null;
  if(!item.range) return {action:item.action,value:item.value};
  const {from,to,axis}=item.range;
  const normalized=axis==='x'?(x-item.x1)/(item.x2-item.x1):(y-item.y1)/(item.y2-item.y1);
  return {action:item.action,continuous:true,value:{field:item.value.field,amount:from+clamp(normalized,0,1)*(to-from)}};
}
