import {clamp} from './engine.js';

export const hmiZones = {A01:'110', A02:'010', B01:'120', B02:'140'};
export const HMI_LANES = 20;
export const hmiSettings = ['speed','lifter','pto','hydraulic','lights'];
export const defaultRows = [1,4,7,10,13,16,20];
const channel = (flow, time, mode) => ({flow,time,mode});
const defaults = {
  range:'low',
  limits:{low:9.5,high:32},
  lifter:{ceiling:82,floor:20,position:50,damping:53,speed:5,mode:'position'},
  pto:{rpm:540},
  hydraulic:{a:channel(32,40,'extend'),b:channel(32,40,'lock')},
  lights:{front:false,rear:false,left:false,right:false},
  signals:{left:false,right:false},
};

export function cabSettings(vehicle) {
  if (!vehicle.hmi) vehicle.hmi=structuredClone(defaults);
  if (!vehicle.hmi.signals) {
    const {signal}=vehicle.hmi;
    vehicle.hmi.signals={left:signal==='left',right:signal==='right'};
    delete vehicle.hmi.signal;
  }
  return vehicle.hmi;
}
export function toggleTurnSignal(settings, direction) {
  if (direction==='left'||direction==='right') settings.signals[direction]=!settings.signals[direction];
}
// An absolute clock gives all TracTouch instances the same phase.
export const turnSignalPhase = (now=Date.now()) => Math.floor(now/410)%2===0;

export function beginTurnSignalSession(state, key) {
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key,'1');
  } catch { /* Start with fresh single-turn indicators when storage is unavailable. */ }
  for (const vehicle of state.fleet) {
    const {signals}=cabSettings(vehicle);
    signals.left=signals.right=false;
  }
}

// Heading is in degrees, positive to the right, and speed is signed km/h.
export function trackTurnSignal(settings, previous, {yaw,speed,steering}, now) {
  const {left,right}=settings.signals;
  if (left===right||!Number.isFinite(yaw)||!(speed>.5)) return null;
  const direction=right?1:-1;
  const initial={direction,yaw,now,rotation:0,turned:false,straightSince:null};
  if (previous?.direction!==direction||now-previous.now>350) return initial;
  const delta=((yaw-previous.yaw+540)%360+360)%360-180;
  if (Math.abs(delta)>45) return initial;
  const rotation=Math.max(0,previous.rotation+direction*delta);
  const turned=previous.turned||rotation>=15;
  const steeringCentered=!Number.isFinite(steering)||Math.abs(steering)<.05;
  const straight=turned&&steeringCentered&&Math.abs(delta)<=Math.max(.12,(now-previous.now)*.003);
  const straightSince=straight?previous.straightSince??now:null;
  if (straightSince!==null&&now-straightSince>=450) {
    settings.signals[right?'right':'left']=false;
    return null;
  }
  return {direction,yaw,now,rotation,turned,straightSince};
}

export function newCabDraft(vehicle) {
  return structuredClone(cabSettings(vehicle));
}
export function topSpeed(settings) {
  return settings.limits[settings.range];
}
export function setRange(settings, range) {
  if (range==='low'||range==='high') settings.range=range;
}
export function setSpeed(settings, value) {
  const key=settings.range;
  settings.limits[key]=Math.round(clamp(value,0,key==='low'?13:40)*2)/2;
}

const editable = {
  'lifter.ceiling':[0,100,1],
  'lifter.floor':[0,100,1],
  'lifter.position':[0,100,1],
  'lifter.damping':[0,100,1],
  'lifter.speed':[0,100,1],
  'pto.rpm':[50,1200,1],
  'hydraulic.a.flow':[0,100,1],
  'hydraulic.b.flow':[0,100,1],
  'hydraulic.a.time':[0,60,1],
  'hydraulic.b.time':[0,60,1],
};
export function changeSetting(settings, name, amount, operation='set') {
  const limits=editable[name];
  if (!limits||!Number.isFinite(amount)) return;
  const keys=name.split('.');
  const parent=keys.slice(0,-1).reduce((object,key)=>object[key],settings);
  const prop=keys.at(-1);
  const [min,max,step]=limits;
  const next=operation==='step'?parent[prop]+amount:amount;
  parent[prop]=Math.round(clamp(next,min,max)/step)*step;
  if(name.startsWith('lifter.')) {
    if (settings.lifter.ceiling < settings.lifter.floor) {
      if (prop==='floor') settings.lifter.ceiling=settings.lifter.floor;
      else settings.lifter.floor=settings.lifter.ceiling;
    }
    settings.lifter.position=clamp(settings.lifter.position,settings.lifter.floor,settings.lifter.ceiling);
  }
}

export function applySettingPage(vehicle, draft, page) {
  const settings=cabSettings(vehicle);
  if (page==='speed') {
    settings.limits={...draft.limits};
    settings.range=draft.range;
  } else if (['lifter','pto','hydraulic','lights'].includes(page)) {
    settings[page]=structuredClone(draft[page]);
  }
}

export function powerForTask(settings, task) {
  const max=topSpeed(settings);
  if (max<=0) return 0;
  return Math.min(task.speed, max);
}

export function implementRate(settings, task) {
  const rpm=clamp(settings.pto.rpm/540,0,1.2);
  const flow=clamp(settings.hydraulic.a.flow/32,0,1.3);
  const lift=settings.lifter.mode==='float'?.94:settings.lifter.mode==='damping'?.97:1;
  if (task.kind==='seed') return (.72+.28*flow)*lift;
  if (task.kind==='tend') return (.72+.19*rpm+.09*flow)*lift;
  return (.52+.48*rpm)*lift;
}

// These are simulated actuator readings. The active-pass flag comes from
// vehicle movement, so a queued task or a headland turn cannot report work.
export function advanceCabImplement(previous, settings, task, implementActive, seconds) {
  const dt=Number.isFinite(seconds)?Math.max(0,seconds):0;
  const running=task?.status==='running';
  const active=running&&Boolean(implementActive);
  const approach=(current,target,perSecond)=>current+clamp(target-current,-perSecond*dt,perSecond*dt);
  const lift=settings.lifter;
  const liftTarget=running&&task.afs&&!active?lift.ceiling:lift.position;
  const ptoTarget=active&&task.kind!=='seed'?settings.pto.rpm:0;
  const hydraulic={};
  for(const channel of ['a','b']) {
    const target=settings.hydraulic[channel],last=previous?.hydraulic[channel];
    const pumping=active&&target.mode!=='lock'&&target.flow>0;
    const continuous=target.time===0;
    const carry=previous?.active&&previous.taskId===task?.id&&last?.mode===target.mode;
    const time=pumping?Math.min(continuous?60:target.time,(carry?last.time:0)+dt):0;
    const flowTarget=pumping&&(continuous||time<target.time)?target.flow:0;
    hydraulic[channel]={
      flow:target.mode==='lock'?0:approach(last?.flow??0,flowTarget,120),
      time,mode:target.mode,
    };
  }
  return {
    active,taskId:task?.id,
    lifterPosition:approach(previous?.lifterPosition??lift.position,liftTarget,8+lift.speed*.9),
    ptoRpm:approach(previous?.ptoRpm??0,ptoTarget,1000),
    hydraulic,
  };
}
