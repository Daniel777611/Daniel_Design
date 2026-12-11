import * as game from './engine.js';
import { defaultRows } from './hmi-controls.js';

const assignments = [['T004','A02'],['T006','A01'],['T007','B01']];

function startJob(state, vehicle, field, reverseRoute = false) {
  const task = game.dispatch(state, field.id, vehicle.id, field.crop);
  if (!task) return null;
  task.rows = [...defaultRows];
  task.preview = true;
  task.reverseRoute = reverseRoute;
  game.toggleWork(state, task);
  return task;
}

export function createFleetPreview() {
  const state = game.freshState();
  for (const [vehicle,field] of assignments) {
    startJob(state, state.fleet.find(v=>v.id===vehicle), state.fields.find(f=>f.id===field));
  }
  state.focus = 'A02';
  state.cab = 'T004';
  return state;
}

export function continueFleetPreview(state, mounted) {
  let started = false;
  const selection = state.cab;
  for (const [id,fieldId] of assignments) {
    if (id===mounted || game.vehicleTask(state,id) || game.fieldTask(state,fieldId)) continue;
    const finished = state.tasks.findLast(t=>t.vehicle===id);
    if (!finished?.preview || finished.previewContinued || finished.status!=='done') continue;
    const vehicle = state.fleet.find(v=>v.id===id);
    const field = state.fields.find(f=>f.id===fieldId);
    // A preview season compresses the waiting period between sowing and crop care.
    const growing = field.stage==='growing';
    const nextField = growing ? {...field,stage:'needsCare'} : field;
    const estimate = game.quote(state, nextField, vehicle, field.crop);
    if (!estimate) continue;
    while (state.batches.length && (state.cash<estimate.total+35 || state.batches.length>24)) {
      game.sell(state,state.batches[0].id);
    }
    if (vehicle.battery<estimate.draw+3) game.charge(state,id);
    if (state.cash<estimate.total || vehicle.battery<estimate.draw+3) continue;
    if (growing) {
      field.stage = nextField.stage;
      field.age = game.crops[field.crop].days;
    }
    const task = startJob(state, vehicle, field, !finished.reverseRoute);
    if (!task) continue;
    finished.previewContinued = true;
    started = true;
  }
  if (started) {
    state.cab = selection;
    const recent = new Set(state.history.slice(0,36).map(record=>record.id));
    state.tasks = state.tasks.filter(t=>t.status!=='done' || recent.has(t.id));
    state.history.length = Math.min(state.history.length,36);
  }
  return started;
}

export function buildAfsRoute(points, workPasses = true) {
  const segments = [];
  let last = points[0], total = 0, work = 0;
  const append = (end, active, turn = null) => {
    const dx = end.x-last.x, dz = end.z-last.z;
    const distance = Math.hypot(dx,dz);
    if (distance<1e-6) return;
    segments.push({start:last,end,offset:total,distance,work,active,turn,yaw:Math.atan2(-dx,-dz)});
    total += distance;
    if (active) work += distance;
    last = end;
  };
  const workPass = (a,b) => workPasses && (a.row != null || b.row != null
    ? a.row != null && a.row === b.row
    : Math.abs(b.z-a.z)>1e-4 && Math.abs(b.x-a.x)<1e-4);
  for (let i=1;i<points.length-1;i++) {
    const a=points[i-1], b=points[i], c=points[i+1];
    const incoming=Math.hypot(b.x-a.x,b.z-a.z), outgoing=Math.hypot(c.x-b.x,c.z-b.z);
    const cross=(b.x-a.x)*(c.z-b.z)-(b.z-a.z)*(c.x-b.x);
    if (Math.abs(cross)<1e-6) {append(b,workPass(a,b));continue;}
    const radius=Math.min(3,incoming*.45,outgoing*.45);
    const inPoint={x:b.x+(a.x-b.x)*radius/incoming,z:b.z+(a.z-b.z)*radius/incoming};
    const outPoint={x:b.x+(c.x-b.x)*radius/outgoing,z:b.z+(c.z-b.z)*radius/outgoing};
    append(inPoint,workPass(a,b));
    for (let step=1;step<=9;step++) {
      const t=step/9, u=1-t;
      append({x:u*u*inPoint.x+2*u*t*b.x+t*t*outPoint.x,z:u*u*inPoint.z+2*u*t*b.z+t*t*outPoint.z},false,cross>0?'right':'left');
    }
  }
  if (points.length>1) append(points.at(-1),workPass(points.at(-2),points.at(-1)));
  return {segments,total,work};
}

export function sampleAfsRoute(route, distance) {
  const bounded = game.clamp(distance,0,route.total);
  const index = route.segments.findIndex(segment=>segment.offset+segment.distance>bounded);
  const segment = index<0 ? route.segments.at(-1) : route.segments[index];
  if (!segment) return null;
  const {start,end,offset,work,active,turn,yaw} = segment;
  const along=bounded-offset, t=along/segment.distance;
  const signal = turn ?? (index>=0 ? route.segments.slice(index+1).find(next=>next.turn&&next.offset-bounded<=3)?.turn : null);
  return {x:start.x+(end.x-start.x)*t,z:start.z+(end.z-start.z)*t,yaw,active,signal,work:work+(active?along:0)};
}

export function distanceForWork(route, work) {
  const segment=route.segments.find(part=>part.active&&part.work+part.distance>=work);
  return segment ? segment.offset+Math.max(0,work-segment.work) : route.total;
}

// A forward, reverse, forward headland manoeuvre ends at the same lane
// endpoint facing the other way, without spinning the tractor in place.
export const turnaroundRadius = 3;
export const turnaroundLength = Math.PI*turnaroundRadius;
export function sampleTurnaround({x,z,yaw,direction}, distance) {
  const angle=game.clamp(distance/turnaroundRadius,0,Math.PI);
  const phase=Math.PI/3;
  const side=direction==='left'?1:-1;
  const forward=turnaroundRadius*(Math.sin(angle)-2*(Math.sin(Math.min(angle,2*phase))-Math.sin(Math.min(angle,phase))));
  const across=side*turnaroundRadius*(1-Math.cos(angle)-2*(Math.cos(Math.min(angle,phase))-Math.cos(Math.min(angle,2*phase))));
  return {x:x-Math.sin(yaw)*forward-Math.cos(yaw)*across,z:z-Math.cos(yaw)*forward+Math.sin(yaw)*across,
    yaw:yaw+side*angle,reverse:angle>=phase&&angle<2*phase};
}
