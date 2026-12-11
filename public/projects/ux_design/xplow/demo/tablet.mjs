import { fieldTask, jobs } from './fieldwork/farm/engine.js';
import { mapOutlines, parcelLabels, zoneIds as zoneId } from './parcel-layout.mjs';
import { drawExtraView, extraControls, extraFrames } from './tablet-extra.mjs';

const frameIds = {
  fields: '11-2',
  fieldDetail: '11-250',
  fieldComplete: '11-588',
  fleet: '10-1520',
  equipment: '10-1648',
  records: '11-968',
  report: '11-1222',
};

// Source derivatives omit sample values or accidental icon backings so live
// controls can be painted without touching neighboring artwork.
const liveArtboards = {
  fields:'11-2.live.svg', fieldDetail:'11-250.live.svg', fieldComplete:'11-588.live.svg',
  fleet:'10-1520.live.svg', equipment:'10-1648.live.svg', records:'11-968.live.svg', report:'11-1222.live.svg',
  ...extraFrames,
};

// Bounds were measured on undistorted views of the source artboards. The
// canvases use the native frame dimensions and the ray hits use their UVs.
const tabletSize = {width:2000, height:1200, measureWidth:1024, measureHeight:615};
const target = (x1, y1, x2, y2, action, value) => ({x1, y1, x2, y2, action, value});
const tabletView = (x1, y1, x2, y2, view) => target(x1, y1, x2, y2, 'tablet-view', view);

const rail = [
  tabletView(0, 35, 48, 77, 'fields'),
  tabletView(0, 98, 48, 141, 'fleet'),
  tabletView(0, 161, 48, 204, 'people'),
  tabletView(0, 230, 48, 270, 'records'),
  tabletView(0, 291, 48, 335, 'statistics'),
  tabletView(0, 359, 48, 398, 'settings'),
];
// Each map uses the authored polygons for its own 2000 × 1200 artboard.
const zoneTargets = outlines => Object.entries(outlines).map(([field, points]) => ({
  points:points.map(([x,y])=>[x*tabletSize.measureWidth/tabletSize.width,y*tabletSize.measureHeight/tabletSize.height]),
  action:'field', value:field,
}));
const zones = zoneTargets(mapOutlines.fields);
const zonesWithPane = zoneTargets(mapOutlines.fieldDetail);
const zonesWithCompletedPane = zoneTargets(mapOutlines.fieldComplete);
const paneClose = {...tabletView(963, 48, 997, 78, 'fields'), label:'Close field details'};
const newTask = target(806, 319, 916, 353, 'dispatch');

const tabletTargets = {
  fields: [...rail, ...zones],
  fieldDetail: [...rail, paneClose, newTask, ...zonesWithPane],
  fieldComplete: [...rail, paneClose, target(742, 399, 851, 434, 'field-report'), target(870, 399, 981, 434, 'dispatch'), ...zonesWithCompletedPane],
  fleet: [
    ...rail,
    target(67, 41, 535, 159, 'vehicle', 'T004'),
    target(539, 164, 1007, 281, 'vehicle', 'T006'),
    target(67, 288, 535, 406, 'vehicle', 'T007'),
  ],
  equipment: [...rail, {...tabletView(85, 37, 117, 78, 'fleet'), label:'Back to fleet'}],
  records: [...rail],
  report: [
    ...rail, {...tabletView(85, 37, 117, 78, 'records'), label:'Back to work records'},
    target(501,185,578,211,'report-metric','work'),
    target(605,185,681,211,'report-metric','speed'),
    target(709,185,786,211,'report-metric','energy'),
    target(813,185,890,211,'report-metric','pto'),
    target(918,185,995,211,'report-metric','time'),
  ],
};

function currentTabletFrame({tabletView = 'fields', fieldFocused, selectedField, state}) {
  switch (tabletView) {
    case 'fleet': return 'fleet';
    case 'vehicle-detail': return 'equipment';
    case 'records': return 'records';
    case 'report': return 'report';
    case 'people':
    case 'employee-detail':
    case 'statistics':
    case 'settings': return tabletView;
    default: {
      if (tabletView !== 'field-detail' && !fieldFocused) return 'fields';
      const finished = state.history.some(t => t.field === selectedField);
      const active = state.tasks.some(t => t.field === selectedField && t.status !== 'done');
      return finished && !active ? 'fieldComplete' : 'fieldDetail';
    }
  }
}

function contains(control, x, y) {
  if (control.points) {
    return control.points.every(([ax, ay], i, points) => {
      const [bx, by] = points[(i + 1) % points.length];
      return (bx - ax) * (y - ay) >= (by - ay) * (x - ax);
    });
  }
  return x >= control.x1 && x <= control.x2 && y >= control.y1 && y <= control.y2;
}

// Ink bounds and baselines measured on the two native field-panel frames.
const tabletZoneLabels = {
  fieldDetail: {original:'010', top:203, width:38, height:20, baseline:222, color:'#8d8d8d'},
  fieldComplete: {original:'110', top:359, width:31, height:18, baseline:376, color:'#8f8f8f'},
};

function tabletRecords(data) {
  const tasks=data.state.tasks??[];
  const completed=(data.state.history??[]).map(item=>({
    ...tasks.find(task=>task.id===item.id),...item,status:'done',progress:100,
  }));
  return [...completed,...tasks.filter(task=>task.status!=='done')].sort((a,b)=>b.id-a.id);
}

function completedFieldRecord(data) {
  return tabletRecords(data).find(record=>record.field===data.selectedField&&record.status==='done');
}

function tabletText(ctx,value,x,y,size=22,align='left',color='#626666',weight=400,width=300) {
  ctx.font=`${weight} ${size}px "Inter", Arial, sans-serif`;
  ctx.fillStyle=color;
  ctx.textAlign=align;
  ctx.textBaseline='alphabetic';
  ctx.fillText(String(value),x,y,width);
}

const taskStatus = {
  done: 'Completed', queued: 'Pending', running: 'In Progress', paused: 'Paused',
  terminated: 'Terminated',
};

function tabletStatus(task,vehicle) {
  if(vehicle?.interrupted) return 'Interrupted';
  if(!task) return 'Idle';
  return taskStatus[task.status]??'Pending';
}

const speedValue = (speed, units) => (speed * (units === 'imperial' ? .621371 : 1)).toFixed(1);
const speedUnit = units => units === 'imperial' ? 'mph' : 'km/h';
const areaValue = (area, units) => units === 'imperial' ? `${(area * 2.47105).toFixed(1)} ac` : `${area.toFixed(1)} ha`;

function drawFleetValues(ctx,data) {
  const units=data.settings?.units;
  const cards=[['T004',132,80],[null,1054,80],[null,132,321],['T006',1054,321],['T007',132,563]];
  for(const [id,x,y] of cards) {
    const vehicle=data.state.fleet.find(item=>item.id===id);
    const task=data.state.tasks.find(item=>item.vehicle===id&&item.status!=='done');
    const telemetry=data.fleetTelemetry?.[id];
    tabletText(ctx,vehicle?'EELITE '+id:'Unassigned',x+34,y+49,25,'left','#3d3d3d',400,400);
    tabletText(ctx,vehicle?`${speedValue(telemetry?.speed??0,units)} ${speedUnit(units)}`:'—',x+864,y+55,22,'right');
    tabletText(ctx,vehicle?Math.round(vehicle.battery)+'%':'—',x+432,y+144,38,'center',vehicle?.battery<=20?'#c8151b':'#11af4b',400,170);
    tabletText(ctx,vehicle?(zoneId[telemetry?.field??task?.field]??'—'):'—',x+615,y+144,30,'center','#626666',400,170);
    tabletText(ctx,vehicle?tabletStatus(task,vehicle):'—',x+797,y+144,26,'center','#626666',400,170);
  }
  tabletText(ctx,data.state.fleet.length+' units',128,1169);
  tabletText(ctx,data.state.tasks.filter(task=>task.status==='running').length+' in progress',243,1169,22,'left','#11af4b');
  tabletText(ctx,data.state.fleet.filter(vehicle=>vehicle.battery<=20||vehicle.interrupted).length+' warnings',405,1169,22,'left','#dd6666');
}

// Vector_7 from the original 10-1648 Figma artboard, at its native position.
const equipmentWarningPath = 'M1280.08 377.802L1263.14 407.136C1262.73 407.844 1263.25 408.729 1264.06 408.729H1297.94C1298.75 408.729 1299.26 407.844 1298.86 407.136L1281.92 377.802C1281.51 377.093 1280.49 377.093 1280.08 377.802ZM1282.66 387.238L1282.09 398.649C1282.06 399.215 1281.59 399.659 1281.03 399.659C1280.46 399.659 1279.99 399.215 1279.97 398.649L1279.4 387.238C1279.37 386.631 1279.85 386.122 1280.46 386.122H1281.6C1282.2 386.122 1282.69 386.631 1282.66 387.238ZM1281.01 405.753C1280.49 405.753 1280.05 405.6 1279.69 405.295C1279.33 404.989 1279.15 404.485 1279.15 403.785C1279.15 403.084 1279.33 402.589 1279.69 402.302C1280.05 402.014 1280.49 401.87 1281.01 401.87C1281.5 401.87 1281.93 402.014 1282.29 402.302C1282.66 402.589 1282.85 403.084 1282.85 403.785C1282.85 404.485 1282.66 404.989 1282.29 405.295C1281.93 405.6 1281.5 405.753 1281.01 405.753Z';

function drawEquipmentValues(ctx,data) {
  const vehicle=data.state.fleet.find(item=>item.id===data.selectedVehicle)??data.vehicle;
  if(!vehicle) return;
  const task=data.state.tasks.find(item=>item.vehicle===vehicle.id&&item.status!=='done');
  const telemetry=data.fleetTelemetry?.[vehicle.id];
  const implement=telemetry?.implement;
  const settings=data.fleetSettings?.[vehicle.id]??vehicle.hmi;
  const battery=Math.max(0,Math.min(100,Math.round(vehicle.battery)));
  const batteryInk=battery<=20?'#c8151b':'#11af4b';
  tabletText(ctx,'EELITE '+vehicle.id,707,123,30,'center','#3d3d3d',600,580);
  tabletText(ctx,battery+'%',1232,128,22,'right');
  ctx.fillStyle=batteryInk;
  ctx.fillRect(1250.6,112.25,39.2*battery/100,14.5);
  const units=data.settings?.units;
  tabletText(ctx,speedValue(telemetry?.speed??0,units),280,970,43,'center','#3d3d3d');
  if(units==='imperial') {
    ctx.drawImage(ctx.canvas,173,985,68,22,247,985,68,22);
    tabletText(ctx,speedUnit(units),280,1003,22,'center','#939393');
  }
  tabletText(ctx,Math.round(task?.progress??0)+'%',592,970,43,'center','#3d3d3d');
  tabletText(ctx,implement?.ptoRpm??settings?.pto?.rpm??'—',909,970,43,'center','#3d3d3d');
  const lift=implement?.lifterPosition??settings?.lifter?.position;
  tabletText(ctx,lift===undefined?'—':Math.round(lift)+'%',1220,970,43,'center','#3d3d3d');
  for(const [i,key] of ['a','b','c','d'].entries()) {
    const value=implement?.hydraulic?.[key]?.flow??settings?.hydraulic?.[key]?.flow;
    tabletText(ctx,value===undefined?'—':Math.round(value)+'%',280+i*315,1098,22,'center');
  }
  for(const y of [191,261,332,569,708]) tabletText(ctx,'—',1943,y,21,'right');
  tabletText(ctx,vehicle.id,1943,638,21,'right');
  const records=tabletRecords(data).filter(item=>item.vehicle===vehicle.id);
  const afsKnown=records.every(item=>item.afs!==undefined);
  const afsHours=records.filter(item=>item.afs).reduce((sum,item)=>sum+(item.workSeconds??0),0)/3600;
  tabletText(ctx,'—',1943,947,21,'right');
  tabletText(ctx,afsKnown?afsHours.toFixed(2)+' hr':'—',1943,1016,21,'right');
  tabletText(ctx,Number(vehicle.hours??0).toFixed(2)+' hr',1943,1086,21,'right');
  tabletText(ctx,'—',1943,1154,21,'right');
  ctx.fillStyle=battery<=20?'#DB3E3E':vehicle.interrupted?'#C48B23':'#A8ABAB';
  ctx.fill(new Path2D(equipmentWarningPath),'evenodd');
}

function drawRecordValues(ctx,data) {
  const records=tabletRecords(data);
  for(const [i,item] of records.slice(0,13).entries()) {
    const y=219+i*72;
    tabletText(ctx,item.status==='done'?'Day '+item.day:'—',149,y,23,'left','#626262',400,330);
    tabletText(ctx,jobs[item.kind]?.name??'—',515,y,23,'left','#777',400,310);
    tabletText(ctx,zoneId[item.field]??item.field,875,y,23);
    tabletText(ctx,'EELITE '+item.vehicle,1235,y,23,'left','#626262',400,330);
    ctx.fillStyle=item.status==='done'?'#d1e6dd':'#ede8dd';
    ctx.beginPath();ctx.roundRect(1598,y-32,140,43,4);ctx.fill();
    tabletText(ctx,tabletStatus(item),1668,y,23,'center',item.status==='done'?'#11af4b':'#a78335',400,130);
  }
  if(!records.length) tabletText(ctx,'No work records yet',149,219,23);
  tabletText(ctx,records.length+(records.length===1?' record':' records'),128,1169);
}

function drawReportMetricTabs(ctx,selected,sourceArt) {
  if(!sourceArt?.naturalWidth)return;
  const tabs=['work','speed','energy','pto','time'];
  const left=989,top=375,size=27,spacing=204;
  for(const [i,metric] of tabs.entries()) {
    // The Figma report has one checked glyph and four unchecked glyphs.
    // Move only the matching glyph crop when selection changes.
    const authored=metric===selected?0:i===0?1:i;
    ctx.drawImage(sourceArt,left+authored*spacing,top,size,size,left+i*spacing,top,size,size);
  }
}

function drawReportMetric(ctx,metric,item,data) {
  const active=item.status!=='done';
  let label,value='—',note;
  switch(metric) {
    case 'speed': {
      const measured=active?data.fleetTelemetry?.[item.vehicle]?.speed:undefined;
      label=measured===undefined?'Target work speed':'Current speed';
      const speed=measured??item.speed;
      if(speed!==undefined) value=`${speedValue(speed,data.settings?.units)} ${speedUnit(data.settings?.units)}`;
      note=measured===undefined?'Row-by-row speeds are unavailable for this operation.':'Live vehicle speed. Row-by-row speeds are unavailable.';
      break;
    }
    case 'energy':
      label='Battery use';
      if(item.draw!==undefined) value=(item.draw*Math.min(100,item.progress??0)/100).toFixed(1)+'%';
      note=item.draw===undefined?'Battery use is unavailable for this operation.':'Estimated from work progress. Energy in kWh and per-row readings are unavailable.';
      break;
    case 'pto': {
      const measured=active?data.fleetTelemetry?.[item.vehicle]?.implement?.ptoRpm:undefined;
      label=measured!==undefined?'Current PTO speed':active?'PTO speed setting':'PTO speed';
      const rpm=measured??(active?data.fleetSettings?.[item.vehicle]?.pto?.rpm:undefined);
      if(rpm!==undefined) value=rpm+' rpm';
      note=measured!==undefined?'Live vehicle reading. Row-by-row PTO readings are unavailable.':active?'Vehicle setting. Row-by-row PTO readings are unavailable.':'PTO speed is unavailable for this operation.';
      break;
    }
    default:
      label='Total work time';
      if(item.workSeconds!==undefined) value=Number(item.workSeconds).toFixed(1)+' s';
      note=item.workSeconds===undefined?'Work time is unavailable for this operation.':'Total operating time. Per-row timings are unavailable.';
  }
  tabletText(ctx,label,1060,620,29,'center','#626666',400,1200);
  tabletText(ctx,value,1060,756,86,'center','#3d3d3d',500,1500);
  tabletText(ctx,note,1060,840,24,'center','#7f8787',400,1500);
}

function drawReportValues(ctx,data,sourceArt) {
  const metric=['work','speed','energy','pto','time'].includes(data.reportMetric)?data.reportMetric:'work';
  drawReportMetricTabs(ctx,metric,sourceArt);
  const records=tabletRecords(data);
  const item=records.find(record=>String(record.id)===String(data.selectedReport))??records.find(record=>record.field===data.selectedField)??records[0];
  if(!item) {
    tabletText(ctx,'No work records yet',1000,123,28,'center');
    for(const x of [512,836,1190,1523,1832]) tabletText(ctx,'—',x,237,48,'center','#3d3d3d',500,280);
    tabletText(ctx,'Complete an operation to view its report.',1060,742,26,'center',undefined,400,900);
    return;
  }
  const day=item.day??item.startedDay;
  tabletText(ctx,`EELITE ${item.vehicle} · ${day===undefined?'Pending':'Day '+day}`,1000,123,28,'center','#3d3d3d',400,1000);
  tabletText(ctx,zoneId[item.field]??item.field,512,237,52,'center','#3d3d3d',600,260);
  tabletText(ctx,jobs[item.kind]?.name??'—',836,237,43,'center','#3d3d3d',600,280);
  const area=item.area??data.state.fields.find(field=>field.id===item.field)?.area??0;
  tabletText(ctx,areaValue(area*Math.min(100,item.progress??0)/100,data.settings?.units),1190,237,44,'center','#3d3d3d',600,280);
  tabletText(ctx,item.workSeconds===undefined?'—':(item.workSeconds/60).toFixed(1)+' min',1523,237,42,'center','#3d3d3d',600,280);
  tabletText(ctx,tabletStatus(item),1832,237,42,'center',item.status==='done'?'#11af4b':'#626666',600,280);
  const rows=item.rows??[];
  if(metric!=='work') drawReportMetric(ctx,metric,item,data);
  else if(rows.length) {
    const step=Math.min(40,650/rows.length);
    const completedRows=Math.max(0,Math.min(100,item.progress??0))*rows.length/100;
    ctx.lineWidth=12;ctx.lineCap='round';
    for(const [i,row] of rows.entries()) {
      const y=455+i*step;
      tabletText(ctx,row,236,y+7,20,'right','#7f8787',400,50);
      const coverage=Math.max(0,Math.min(1,completedRows-i));
      ctx.strokeStyle=coverage===1?'#11af4b':'#d0d8d6';
      ctx.beginPath();ctx.moveTo(280,y);ctx.lineTo(1924,y);ctx.stroke();
      if(coverage>0&&coverage<1) {
        ctx.strokeStyle='#11af4b';
        ctx.beginPath();ctx.moveTo(280,y);ctx.lineTo(280+(1924-280)*coverage,y);ctx.stroke();
      }
    }
  } else tabletText(ctx,'No row coverage recorded',1060,742,26,'center',undefined,400,900);
  tabletText(ctx,`Work progress ${Math.round(item.progress??0)}%${rows.length?' · '+rows.length+(rows.length===1?' row selected':' rows selected'):''}`,174,1157,22,'left','#7f8787',400,1200);
}

function tabletValueKey(frame,data) {
  if (frame === 'fields') return [frame];
  return [frame,data.selectedField,data.selectedVehicle,data.selectedEmployee,data.selectedReport,data.reportMetric,data.state.day,
    data.settings?.units,data.statsMetric,data.readings,
    data.state.fleet.map(vehicle=>[vehicle.id,Math.round(vehicle.battery),vehicle.hours,vehicle.interrupted,
      data.fleetTelemetry?.[vehicle.id],data.fleetSettings?.[vehicle.id]??vehicle.hmi]),
    data.state.fields.map(field=>[field.id,field.area]),
    data.state.tasks.map(task=>[task.id,task.field,task.vehicle,task.kind,task.status,Math.round(task.progress??0),
      Math.round(task.workSeconds??0),task.startedDay,task.rows,task.afs,task.speed,task.draw]),
    data.state.history.map(item=>[item.id,item.field,item.vehicle,item.kind,item.day,item.startedDay,item.area,item.quality,
      Math.round(item.workSeconds??0)])];
}

function highlightPlot(ctx, frame, selectedField) {
  const plot = tabletTargets[frame].find(control => control.action === 'field' && control.value === selectedField);
  if (!plot) return;
  const points = plot.points.map(([x, y]) => [
    x * tabletSize.width / tabletSize.measureWidth,
    y * tabletSize.height / tabletSize.measureHeight,
  ]);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.closePath();
  ctx.fillStyle = '#10a94f';
  ctx.fill();
  const [x, y] = points.reduce(([cx, cy], [px, py]) => [cx + px / points.length, cy + py / points.length], [0, 0]);
  tabletText(ctx, zoneId[selectedField], x, y + 6, 19, 'center', '#fff', 600, 44);
  ctx.restore();
}

function drawLiveValues(ctx, frame, data, reportSourceArt) {
  if (Object.hasOwn(extraFrames, frame)) {
    ctx.save();
    drawExtraView(ctx, frame, data, tabletText, tabletStatus, zoneId);
    ctx.restore();
    return;
  }
  const paint={fleet:drawFleetValues,equipment:drawEquipmentValues,records:drawRecordValues,report:drawReportValues}[frame];
  if(paint) {ctx.save();paint(ctx,data,reportSourceArt);ctx.restore();return;}
  const slot=tabletZoneLabels[frame];
  if(!slot) return;
  highlightPlot(ctx, frame, data.selectedField);
  const label=zoneId[data.selectedField];
  const changedLabel=label && label!==slot.original;
  const completed=frame==='fieldComplete';
  const task=completed?completedFieldRecord(data):fieldTask(data.state,data.selectedField);
  const mapOnly=data.state.fields.find(field=>field.id===data.selectedField)?.mapOnly;
  const selectedTractor=!completed&&!task&&!mapOnly&&data.selectedVehicle;
  if(!changedLabel && !task && !mapOnly && !selectedTractor) return;

  ctx.save();
  ctx.font='400 22px "Inter", Arial, sans-serif';
  ctx.textAlign='left';
  ctx.textBaseline='alphabetic';
  const valueX=1678;
  if(changedLabel) {
    // Restore only the old digits from blank pixels in the same source panel.
    const {top,width,height,baseline,color}=slot;
    ctx.drawImage(ctx.canvas,1770,top,width,height,valueX,top,width,height);
    ctx.fillStyle=color;
    ctx.fillText(label,valueX,baseline,54);
  }
  if(task) {
    const status=tabletStatus(task)+(task.status==='running'?' '+Math.round(task.progress)+'%':'');
    const start=task.startedDay??task.day;
    const values=['EELITE '+task.vehicle,status,start===undefined?'—':`Day ${start}`,
      task.workSeconds===undefined?'—':(task.workSeconds/60).toFixed(1)+' min',jobs[task.kind]?.name??'—'];
    const baselines=completed?[442,508,574,640,706]:[289,355,421,487,553];
    if(completed) tabletText(ctx,`${Math.round(task.progress)}%`,1680,232,58,'center','#2e3334',400,154);
    ctx.textAlign='left';
    ctx.font='400 22px "Inter", Arial, sans-serif';
    ctx.fillStyle='#777';
    values.forEach((value,i)=>ctx.fillText(value,valueX,baselines[i],230));
  }
  if(mapOnly) {
    ctx.fillStyle='#fff';
    ctx.fillRect(1563,610,340,94);
    tabletText(ctx,'No operation data',1680,660,21,'center','#626666',600,230);
  }
  if(selectedTractor) {
    tabletText(ctx,`Selected tractor: EELITE ${selectedTractor}`,1680,597,20,'center','#52605a',500,340);
  }
  ctx.restore();
}

const viewLabels = {
  fields: 'Field map', fleet: 'Equipment fleet', people: 'Employees',
  records: 'Work records', statistics: 'Statistics', settings: 'Settings',
};
const metricLabels = {
  work: 'Work coverage', speed: 'Speed', energy: 'Energy use', pto: 'PTO speed', time: 'Work time',
};

function controlLabel(control) {
  const {action, value} = control;
  switch (action) {
    case 'tablet-view': return viewLabels[value];
    case 'field': return parcelLabels[value];
    case 'vehicle': return `Open EELITE ${value}`;
    case 'dispatch': return 'Dispatch a new task';
    case 'report-metric': return metricLabels[value];
    default: return 'Open work report';
  }
}

function displayTargets(frame, data) {
  const mapOnly=data.state.fields.find(field=>field.id===data.selectedField)?.mapOnly;
  const targets = (tabletTargets[frame] ?? rail).flatMap(control => {
    if (control.action === 'dispatch') {
      return mapOnly ? [] : [{...control,label:`Create task with EELITE ${data.selectedVehicle}`}];
    }
    if (control.action !== 'field-report') return [control];
    const record = completedFieldRecord(data);
    return record ? [{...control, action:'tablet-report', value:record.id, label:'Open completed work report'}] : [];
  });
  for (const control of extraControls(frame, data)) {
    const sx=tabletSize.measureWidth/tabletSize.width;
    const sy=tabletSize.measureHeight/tabletSize.height;
    const {x,y,width,height,action,value,label}=control;
    targets.push({...target(x*sx,y*sy,(x+width)*sx,(y+height)*sy,action,value),label});
  }
  if (frame === 'records') {
    const scale = tabletSize.measureHeight / tabletSize.height;
    tabletRecords(data).slice(0, 13).forEach((record, index) => {
      const top = (174 + index * 72) * scale;
      targets.push({
        ...target(65, top, 1005, top + 72 * scale, 'tablet-report', record.id),
        label: `Open work report for field ${record.field}, EELITE ${record.vehicle}`,
      });
    });
  }
  return targets;
}

function controlBounds(control) {
  let {x1, y1, x2, y2} = control;
  if (control.points) {
    const x = control.points.map(point => point[0]);
    const y = control.points.map(point => point[1]);
    x1 = Math.min(...x);
    y1 = Math.min(...y);
    x2 = Math.max(...x);
    y2 = Math.max(...y);
  }
  const px = 100 / tabletSize.measureWidth;
  const py = 100 / tabletSize.measureHeight;
  const polygon = control.points?.map(([x,y]) => `${(x-x1)/(x2-x1)*100}% ${(y-y1)/(y2-y1)*100}%`).join(', ');
  return {left:x1 * px, top:y1 * py, width:(x2 - x1) * px, height:(y2 - y1) * py, polygon};
}

export function createTabletScreen(canvas, onFrame, onError) {
  canvas.width = tabletSize.width;
  canvas.height = tabletSize.height;
  const ctx = canvas.getContext('2d', {alpha:false});
  if (!ctx) throw new Error('Unable to create the XPLOW canvas.');

  const assets = new Map();
  let data;
  let requestedFrame;
  let shownFrame;
  let drawnValues;
  let reportSourceArt;

  function show(frame, image) {
    if (frame !== requestedFrame) return;
    const values = JSON.stringify(tabletValueKey(frame, data));
    const changedFrame = frame !== shownFrame;
    if (!changedFrame && values === drawnValues) return;

    if (frame === 'statistics') {
      const top = data.statsMetric === 'precipitation' ? canvas.height : 0;
      ctx.drawImage(image, 0, top, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
    } else {
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    }
    drawLiveValues(ctx, frame, data, reportSourceArt);
    shownFrame = frame;
    drawnValues = values;
    if (changedFrame) onFrame?.(frame);
  }

  function loadReportGlyphs() {
    if (reportSourceArt) return;
    reportSourceArt = new Image();
    reportSourceArt.onload = () => {
      const report = assets.get('report');
      if (requestedFrame === 'report' && report?.naturalWidth) {
        drawnValues = undefined;
        show('report', report);
      }
    };
    // The checked glyph on the report background stays visible while the other selection loads.
    reportSourceArt.src = new URL('./frames/11-1222.svg', import.meta.url).href;
  }

  function load(frame) {
    const cached = assets.get(frame);
    if (cached) return cached;
    const image = new Image();
    assets.set(frame, image);
    image.onload = () => show(frame, image);
    image.onerror = () => {
      assets.delete(frame);
      if (frame === requestedFrame) onError?.(new Error(`Unable to load XPLOW frame ${frameIds[frame] ?? frame}.`), frame);
    };
    image.src = new URL(`./frames/${liveArtboards[frame]}`, import.meta.url).href;
    return image;
  }

  function draw(nextData) {
    if (!nextData?.state) return;
    data = nextData;
    const frame = currentTabletFrame(data);
    requestedFrame = frame;
    if (frame === 'report') loadReportGlyphs();
    const image = load(frame);
    if (image.complete && image.naturalWidth) show(frame, image);
  }

  function visibleTargets() {
    return shownFrame && shownFrame === requestedFrame ? displayTargets(shownFrame, data) : [];
  }

  function hit(uv) {
    if (!uv) return null;
    const x = uv.x * tabletSize.measureWidth;
    const y = (1 - uv.y) * tabletSize.measureHeight;
    const control = visibleTargets().find(candidate => contains(candidate, x, y));
    if (!control) return null;
    const {action, value} = control;
    return value === undefined ? {action} : {action, value};
  }

  function controls() {
    return visibleTargets().map(control => ({
      ...controlBounds(control), action:control.action, value:control.value, label:control.label ?? controlLabel(control),
    }));
  }

  return {draw, hit, controls};
}
