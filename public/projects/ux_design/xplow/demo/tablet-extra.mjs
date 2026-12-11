import { climate, jobs, vehicleTask } from './fieldwork/farm/engine.js';

export const extraFrames = {
  people: 'employees-en.webp',
  'employee-detail': 'employees-en.webp',
  statistics: 'statistics-en.webp',
  settings: 'settings-en.webp',
};

const cardColor = '#f5f6f6';
const dark = '#3d3d3d';
const green = '#008a3f';
const employeeCard = index => ({
  x:132 + 922 * (index % 2), y:176 + 263 * Math.floor(index / 2), width:912, height:244,
});
const employeeName = index => `Operator ${String(index + 1).padStart(2, '0')}`;
const statsTabs = [
  { x:1544, y:766, width:196, height:48, action:'stats-metric', value:'temperature', label:'Temperature' },
  { x:1740, y:766, width:197, height:48, action:'stats-metric', value:'precipitation', label:'Precipitation' },
];
const unitTabs = [
  { x:162, y:512, width:228, height:66, action:'metric-units', value:'metric', label:'Metric units' },
  { x:410, y:512, width:228, height:66, action:'metric-units', value:'imperial', label:'US customary units' },
];

export function extraControls(frame, data) {
  switch (frame) {
    case 'people':
      return data.state.fleet.slice(0, 6).map((vehicle, index) => ({
        ...employeeCard(index), action:'employee', value:vehicle.id,
        label:`Open employee ${employeeName(index)}`,
      }));
    case 'employee-detail':
      return [{ x:134, y:73, width:100, height:64, action:'tablet-view', value:'people', label:'Back to employees' }];
    case 'statistics': return statsTabs;
    case 'settings': return unitTabs;
    default: return [];
  }
}

function surface(ctx, x, y, width, height, fill = cardColor, radius = 22) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fill();
}

function employeeMark(ctx, text, index, x, y) {
  surface(ctx, x - 32, y - 32, 64, 64, '#deeee4', 32);
  text(ctx, String(index + 1).padStart(2, '0'), x, y + 8, 24, 'center', green, 600);
}

function employeeData(state, vehicle, zoneId) {
  const work = vehicleTask(state, vehicle.id);
  return {
    work, vehicle:`EELITE ${vehicle.id}`,
    zone:zoneId[work?.field] ?? '—',
    operation:jobs[work?.kind]?.name ?? 'Unassigned',
  };
}

function drawEmployees(ctx, data, text, status, zoneId) {
  text(ctx, 'Employees', 132, 113, 42, 'left', dark, 600);
  text(ctx, 'Demo operators and current equipment assignments', 132, 149, 22, 'left', '#626666', 400, 750);
  for (const [index, vehicle] of data.state.fleet.slice(0, 6).entries()) {
    const {x, y, width, height} = employeeCard(index);
    const assignment = employeeData(data.state, vehicle, zoneId);
    surface(ctx, x, y, width, height);
    employeeMark(ctx, text, index, x + 68, y + 64);
    text(ctx, employeeName(index), x + 120, y + 60, 34, 'left', dark, 600);
    text(ctx, 'Field operator', x + 120, y + 94, 22);
    text(ctx, '›', x + width - 52, y + 77, 40, 'center', green);
    for (const [label, value, dx] of [
      ['Equipment', assignment.vehicle, 140],
      ['Zone', assignment.zone, 380],
      ['Work Type', assignment.operation, 597],
      ['Status', status(assignment.work, vehicle), 804],
    ]) {
      text(ctx, value, x + dx, y + 160, 26, 'center', dark, 500, 190);
      text(ctx, label, x + dx, y + 196, 22, 'center');
    }
  }
}

function drawEmployee(ctx, data, text, status, zoneId) {
  const {fleet} = data.state;
  const index = Math.max(0, fleet.findIndex(vehicle => vehicle.id === data.selectedEmployee));
  const vehicle = fleet[index];
  text(ctx, '‹', 154, 116, 43, 'center', dark);
  text(ctx, 'Employees', 197, 111, 27, 'left', dark, 600);
  if (!vehicle) return;
  const assignment = employeeData(data.state, vehicle, zoneId);
  surface(ctx, 132, 163, 1834, 330);
  employeeMark(ctx, text, index, 224, 245);
  text(ctx, employeeName(index), 290, 245, 40, 'left', dark, 600);
  text(ctx, 'Field operator · Demo employee', 290, 286, 24, 'left', '#626666', 400, 580);
  for (const [off, [label, value]] of [
    ['Equipment', assignment.vehicle],
    ['Zone', assignment.zone],
    ['Work Type', assignment.operation],
    ['Status', status(assignment.work, vehicle)],
  ].entries()) {
    const x = 292 + off * 412;
    text(ctx, value, x, 386, 34, 'left', dark, 500, 350);
    text(ctx, label, x, 424, 24);
  }
}

function drawStatCard(ctx, text, x, title, metrics, subtitle) {
  surface(ctx, x, 80, 594, 605);
  text(ctx, title, x + 34, 150, 33, 'left', dark, 600, 500);
  text(ctx, subtitle, x + 34, 193, 22, 'left', '#626666', 400, 500);
  for (const [index, [value, label]] of metrics.entries()) {
    const y = 295 + 137 * index;
    text(ctx, value, x + 34, y, 43, 'left', green, 600, 520);
    text(ctx, label, x + 36, y + 43, 25, 'left', '#626666', 400, 500);
  }
}

function temperature(state, units) {
  const celsius = climate(state)?.temp;
  if (celsius == null) return '—';
  return units === 'imperial' ? `${Math.round(celsius * 9 / 5 + 32)}°F` : `${celsius}°C`;
}

function drawStatistics(ctx, data, text) {
  const {state, readings} = data;
  const {fleet, tasks, history} = state;
  const units = data.settings?.units;
  const active = tasks.filter(task => task.status === 'running').length;
  const measuredPercent = value => value == null ? '—' : `${Math.round(value)}%`;
  drawStatCard(ctx, text, 132, 'Farm Overview', [[fleet.length, 'Vehicles'], [active, 'Active operations'], [history.length, 'Completed operations']], 'Current demo session');
  drawStatCard(ctx, text, 754, 'Field Survey', [
    [measuredPercent(readings?.cropHealth), 'Crop health'],
    [measuredPercent(readings?.moisture), 'Soil moisture'],
    [readings?.total ? `${readings.scanned} / ${readings.total}` : '—', 'Rows scanned'],
  ], readings?.zone ? `Zone ${readings.zone} · ${readings.crop ?? 'Crop survey'}` : 'Select a field to view readings');
  drawStatCard(ctx, text, 1370, 'Operating Conditions', [
    [temperature(state, units), 'Simulated air temperature'],
    [`Day ${state.day}`, 'Demo session'],
    [data.selectedVehicle ? `EELITE ${data.selectedVehicle}` : '—', 'Selected vehicle'],
  ], 'Farm simulation');
  text(ctx, 'Reference weather data from the original XPLOW project', 769, 724, 22, 'left', '#626666', 400, 1000);
  surface(ctx, 132, 737, 594, 427);
  text(ctx, 'Survey Coverage', 166, 810, 31, 'left', dark, 600);
  text(ctx, readings?.total ? `${Math.round(100 * readings.scanned / readings.total)}%` : '—', 166, 945, 64, 'left', green, 600);
  text(ctx, 'Share of selected rows scanned', 168, 996, 24, 'left', '#626666', 400, 460);
}

function drawSettings(ctx, data, text) {
  const imperial = data.settings?.units === 'imperial';
  surface(ctx, 132, 80, 1832, 226, '#c4e2d8');
  text(ctx, 'Settings', 173, 181, 47, 'left', dark, 600);
  text(ctx, 'XPLOW portfolio demo', 174, 229, 24);
  surface(ctx, 132, 330, 1832, 365);
  text(ctx, 'Display Units', 161, 420, 36, 'left', dark, 600);
  text(ctx, 'Choose the units used for vehicle and field readings in this demo.', 162, 472, 25, 'left', '#626666', 400, 1120);
  for (const tab of unitTabs) {
    const selected = (tab.value === 'imperial') === imperial;
    surface(ctx, tab.x, tab.y, tab.width, tab.height, selected ? '#007a3a' : '#e4ebe8', 9);
    text(ctx, tab.value === 'metric' ? 'Metric' : 'US customary', tab.x + tab.width * .5, tab.y + 43, 25, 'center', selected ? '#fff' : dark, 600);
  }
  text(ctx, imperial ? 'mph, acres, °F' : 'km/h, hectares, °C', 162, 635, 25);
}

export function drawExtraView(ctx, frame, data, text, status, zoneId) {
  switch (frame) {
    case 'people': drawEmployees(ctx, data, text, status, zoneId); break;
    case 'employee-detail': drawEmployee(ctx, data, text, status, zoneId); break;
    case 'statistics': drawStatistics(ctx, data, text); break;
    case 'settings': drawSettings(ctx, data, text); break;
  }
}
