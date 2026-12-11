export const crops = {
  wheat: {name: 'Winter wheat', zh: '冬小麦', base: 250, yield: 4.8, seed: 72, days: 2, color: '#b6a158'},
  soy: {name: 'Soybeans', zh: '大豆', base: 415, yield: 3.2, seed: 105, days: 2, color: '#8fa46b'},
  corn: {name: 'Sweet corn', zh: '甜玉米', base: 306, yield: 5.9, seed: 145, days: 3, color: '#a9a751'},
  sunflower: {name: 'Sunflower', zh: '向日葵', base: 520, yield: 2.4, seed: 88, days: 2, color: '#c0a961'}
};
export const jobs = {
  seed: {name: 'Precision seeding', zh: '精准播种', cost: 49, speed: 6, draw: 9, next: 'growing'},
  tend: {name: 'Crop care', zh: '田间养护', cost: 63, speed: 5.5, draw: 8, next: 'ready'},
  harvest: {name: 'Harvest', zh: '收割', cost: 95, speed: 5, draw: 12, next: 'empty'}
};
export const stages = {
  empty: '待播种', growing: '生长中', needsCare: '需要养护', ready: '可收割',
  queued: '待启动', running: '作业中', paused: '已暂停'
};
const initialFields = [
  {id: 'A01', name: 'North Meadow', area: 3.2, crop: 'wheat', stage: 'needsCare', age: 2, quality: 73, soil: 65},
  {id: 'A02', name: 'Willow Run', area: 2.6, crop: 'soy', stage: 'ready', age: 3, quality: 83, soil: 72},
  {id: 'B01', name: 'East Ridge', area: 4.1, crop: 'corn', stage: 'empty', age: 0, quality: 62, soil: 83},
  {id: 'B02', name: 'South Terrace', area: 2.4, crop: 'sunflower', stage: 'growing', age: 1, quality: 76, soil: 74},
];
export const vehicleModelName = 'EELITE';
const initialFleet = [
  {id: 'T004', name: vehicleModelName, battery: 86, rate: 1, efficiency: 0.72, hours: 0},
  {id: 'T006', name: vehicleModelName, battery: 68, rate: 1.12, efficiency: 0.79, hours: 0},
  {id: 'T007', name: vehicleModelName, battery: 49, rate: 0.94, efficiency: 0.66, hours: 0}
];
export const weather = [
  {name: '晴间多云', temp: 21, factor: 1},
  {name: '微风晴朗', temp: 24, factor: 1.06},
  {name: '轻雨', temp: 18, factor: 0.87},
  {name: '晴朗', temp: 23, factor: 1.04},
  {name: '阴天', temp: 20, factor: 0.96}
];
export const climate = s => weather[(s.day - 1) % weather.length];
export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
export const startingCash = 12500;
export const round = (n, precision = 0) => Number(n.toFixed(precision));
export const availableJob = f => ({empty: 'seed', needsCare: 'tend', ready: 'harvest'})[f.stage];
export const fieldTask = (s, id) => s.tasks.find(t => t.field === id && t.status !== 'done');
export const vehicleTask = (s, id) => s.tasks.find(t => t.vehicle === id && t.status !== 'done');
export const fieldStatus = (s, f) => fieldTask(s, f.id)?.status ?? f.stage;
export const marketPrice = (s, id, day = s.day) => {
  const shifts = [0, 0.045, -0.062, 0.088, 0.025, -0.04, 0.073, -0.028, 0.051];
  return round(crops[id].base * (1 + shifts[(day - 1 + Object.keys(crops).indexOf(id) * 2) % shifts.length]));
};
export const stock = s => s.batches.reduce((sum, item) => sum + item.tons, 0);
export function freshState() {
  return {
    version: 1, day: 1, cash: startingCash, revenue: 0, cost: 0, avoided: 0, score: 0,
    work: 0, qualitySum: 0, sold: 0, serial: 1, fields: structuredClone(initialFields),
    fleet: structuredClone(initialFleet), tasks: [], batches: [], history: [],
    events: [{day: 1, text: '农场控制中心已上线。A01 需要养护，A02 已可收割。', type: 'system'}],
    focus: 'A01', cab: 'T004', speed: 1
  };
}
function note(s, text, type = 'system') {
  s.events.unshift({day: s.day, text, type});
  s.events.length = Math.min(s.events.length, 18);
}
export function quote(s, field, vehicle, crop) {
  const kind = availableJob(field);
  if (!kind) return null;
  const job = jobs[kind];
  const supply = kind === 'seed' ? crops[crop].seed * field.area : 0;
  const baseline = round(job.cost * field.area);
  const operation = round(baseline * vehicle.efficiency);
  return {kind, total: round(supply + operation), savings: baseline - operation, draw: round(job.draw * field.area / 3 + 5)};
}
export function dispatch(s, fieldId, vehicleId, crop) {
  const f = s.fields.find(item => item.id === fieldId);
  const v = s.fleet.find(item => item.id === vehicleId);
  if (!f || !v || !crops[crop] || fieldTask(s, fieldId) || vehicleTask(s, vehicleId)) return null;
  const q = quote(s, f, v, crop);
  if (!q || q.total > s.cash || v.battery < q.draw + 3) return null;
  const task = {
    id: s.serial++, field: fieldId, vehicle: vehicleId, kind: q.kind, crop,
    cost: q.total, savings: q.savings, draw: q.draw, status: 'queued', progress: 0,
    speed: jobs[q.kind].speed, afs: true, trim: 0, qualityTotal: 0
  };
  s.tasks.push(task);
  s.cash -= q.total;
  s.cost += q.total;
  s.cab = v.id;
  note(s, `${v.id} 已收到 ${f.id} 的${jobs[q.kind].zh}任务。`, 'dispatch');
  return task;
}
export function toggleWork(s, t) {
  if (!t || t.status === 'done') return false;
  const v = s.fleet.find(item => item.id === t.vehicle);
  if (t.status === 'running') { t.status = 'paused'; return true; }
  if (v.battery <= 1) return false;
  t.startedDay ??= s.day;
  t.status = 'running';
  note(s, `${t.vehicle} 开始 ${t.field} 的${jobs[t.kind].zh}作业。`, 'dispatch');
  return true;
}
export function cancelDispatch(s, t) {
  if (!t || t.progress > 0 || t.status === 'done') return false;
  s.tasks = s.tasks.filter(item => item !== t);
  s.cash += t.cost;
  s.cost -= t.cost;
  note(s, `${t.field} 的调度已撤销，作业预算已退回。`);
  return true;
}
export function stopWork(s, t) {
  if (!t || !['running','paused'].includes(t.status)) return null;
  s.tasks = s.tasks.filter(item => item !== t);
  const result={id:t.id,field:t.field,vehicle:t.vehicle,kind:t.kind,day:s.day,
    startedDay:t.startedDay,workSeconds:t.workSeconds??0,progress:round(t.progress)};
  note(s,`${t.vehicle} 结束 ${t.field} 作业 · 覆盖 ${result.progress}%。`,'dispatch');
  return result;
}
export function workQuality(t, actualSpeed = t?.speed) {
  if (!t) return 0;
  const speedError = Math.abs(actualSpeed - jobs[t.kind].speed);
  return round(clamp(99 - speedError * (t.afs ? 4.5 : 6) - (t.afs ? 0 : 4 + Math.abs(t.trim) * 6), 40, 99));
}
function complete(s, t, f, v) {
  const quality = round(t.qualityTotal / 100);
  t.status = 'done';
  f.stage = jobs[t.kind].next;
  s.work = round(s.work + f.area, 1);
  s.qualitySum += quality;
  s.avoided += t.savings;
  s.score += round(f.area * quality * 0.5);
  v.hours = round(v.hours + f.area / t.speed, 2);
  if (t.kind === 'seed') {
    f.crop = t.crop;
    f.age = 0;
    f.quality = round(clamp(f.soil * .42 + quality * .55, 45, 98));
  }
  if (t.kind === 'tend') f.quality = round(clamp(f.quality + (quality - 40) * 0.30, 45, 99));
  if (t.kind === 'harvest') {
    const crop = crops[f.crop];
    const grade = round(clamp(f.quality * .78 + quality * .22, 40, 99));
    const tons = round(f.area * crop.yield * (0.68 + grade / 250), 1);
    s.batches.push({id: t.id, crop: f.crop, field: f.id, tons, grade});
    f.age = 0;
    f.quality = 60;
  }
  s.history.unshift({id:t.id, field: f.id, vehicle: v.id, kind: t.kind, day:s.day, quality, area:f.area, savings:t.savings,
    startedDay:t.startedDay,workSeconds:t.workSeconds??0,rows:[...(t.rows??[])],progress:100,status:'done',crop:t.crop,cost:t.cost});
  note(s, `${f.id} ${jobs[t.kind].zh}完成 · 作业质量 ${quality}%${t.kind === 'harvest' ? ' · 已入库' : ''}。`, 'success');
}
export function advanceWork(s, seconds, canWork = () => true, getControls = () => null) {
  let completed = false;
  for (const t of s.tasks.filter(item => item.status === 'running' && canWork(item))) {
    const f = s.fields.find(item => item.id === t.field);
    const v = s.fleet.find(item => item.id === t.vehicle);
    if (!f || !v) continue;
    const controls = getControls(v,t);
    const speed = (controls?.speed ?? t.speed) / jobs[t.kind].speed;
    const rate = 5.7 * speed * (controls?.implement ?? 1) * v.rate * climate(s).factor * (t.afs ? 1 : 0.78) / (0.8 + f.area * 0.075);
    const added = Math.min(rate * seconds, 100 - t.progress, v.battery / t.draw * 100);
    if(added>0) t.workSeconds=(t.workSeconds??0)+added/rate;
    t.progress += added;
    t.qualityTotal += added * workQuality(t, controls?.speed);
    v.battery = Math.max(0, v.battery - added * t.draw / 100);
    if (t.progress >= 99.9999) { complete(s, t, f, v); completed = true; }
    else if (v.battery <= .01) {
      t.status = 'paused';
      note(s, `${v.id} 电量耗尽，已暂停作业。`, 'system');
      completed = true;
    }
  }
  return completed;
}
export const batchValue = (s, b) => round(b.tons * marketPrice(s, b.crop) * (.7 + b.grade / 250));
export function sell(s, id) {
  const b = s.batches.find(item => item.id === id);
  if (!b) return false;
  const paid = batchValue(s, b);
  s.batches = s.batches.filter(item => item !== b);
  s.revenue += paid;
  s.cash += paid;
  s.sold = round(s.sold + b.tons, 1);
  s.score += round(paid / 20);
  note(s, `${b.field} 的 ${b.tons} 吨${crops[b.crop].zh}已成交，收入 $${paid.toLocaleString('en-US')}。`, 'success');
  return paid;
}
export function charge(s, id) {
  const v = s.fleet.find(item => item.id === id);
  if (!v || v.battery >= 99.5 || s.cash < 35 || vehicleTask(s, id)?.status === 'running') return false;
  v.battery = 100;
  s.cash -= 35;
  s.cost += 35;
  note(s, `${id} 已充满电 · $35。`);
  return true;
}
export function nextDay(s) {
  if (s.tasks.some(t => t.status === 'running')) return false;
  s.day += 1;
  for (const f of s.fields) {
    if (fieldTask(s, f.id)) continue;
    if (f.stage === 'growing') {
      f.age += 1;
      if (f.age >= crops[f.crop].days) f.stage = 'needsCare';
    } else if (f.stage === 'needsCare') {
      f.quality = Math.max(50, f.quality - 2);
    }
  }
  note(s, `第 ${s.day} 天 · ${climate(s).name} · 市场报价与作物状态已更新。`);
  return true;
}
