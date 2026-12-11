import {jobs} from './engine.js';
import {defaultRows,hmiZones,topSpeed} from './hmi-controls.js';
import {alertSignalInset} from './hmi-interface.js';
import {nativePaths} from './hmi-native-art.js';

const S=1.25;
const ink='#3b3b3b';
const font=(size,weight=500)=>`${weight} ${size}px "Noto Sans", "Noto Sans SC", "Microsoft YaHei", "Segoe UI", sans-serif`;

function paint(ctx,x,y,w,h,color) {
  ctx.fillStyle=color;
  ctx.fillRect(x,y,w,h);
}
function erase(ctx,x,y,w,h) {
  const p=ctx.getImageData(Math.round(x*S),Math.round(y*S),1,1).data;
  paint(ctx,x,y,w,h,`rgb(${p[0]},${p[1]},${p[2]})`);
}
function text(ctx,value,x,y,size,align='left',color=ink,weight=500) {
  ctx.fillStyle=color;
  ctx.font=font(size,weight);
  ctx.textAlign=align;
  ctx.textBaseline='alphabetic';
  ctx.fillText(String(value),x,y);
}
function pill(ctx,x,y,w,h,color) {
  ctx.fillStyle=color;
  ctx.beginPath();ctx.roundRect(x,y,w,h,h*.5);ctx.fill();
}
const implementInk = '#3d3d3d';
const parsedArt = new Map();
function drawNativePath(ctx, id, fill, stroke, width) {
  if (!parsedArt.has(id)) parsedArt.set(id, new Path2D(nativePaths[id]));
  const path = parsedArt.get(id);
  ctx.save();ctx.scale(1/S,1/S);
  if (fill) {ctx.fillStyle=fill;ctx.fill(path,'evenodd');}
  if (stroke) {ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke(path);}
  ctx.restore();
}

export function cabOperationalReadouts(telemetry) {
  if (!telemetry) return null;
  const whole = (value,max) => Number.isFinite(value) ? Math.round(Math.max(0,Math.min(max,value))) : undefined;
  const channel = value => ({
    flow:whole(value?.flow,100),time:whole(value?.time,60),
    mode:['lock','extend','retract','float'].includes(value?.mode)?value.mode:undefined,
  });
  return {
    lifterPosition:whole(telemetry.lifterPosition,100),
    ptoRpm:whole(telemetry.ptoRpm,1200),
    hydraulic:{a:channel(telemetry.hydraulic?.a),b:channel(telemetry.hydraulic?.b)},
  };
}

const slowStatusFrames = new Set(['speed','reverse']);
const parkedStatusFrames = new Set(['lights','route','routeOther','routeMap','mode','modeOutside','start','outside','paused','complete','interrupted']);
const localizedAfsHeaders = new Set(['route','routeOther','routeMap','work','paused','stop','complete','interrupted']);

function replaceCabLabel(ctx, value, box, x, baseline, size, align='center', color=ink) {
  erase(ctx,...box);
  text(ctx,value,x,baseline,size,align,color);
}

function drawEnglishAfsLabels(ctx, frame) {
  if (localizedAfsHeaders.has(frame)) {
    replaceCabLabel(ctx,'Automation',[628,55,84,25],632,74,16,'left');
  }
  if (frame==='route'||frame==='routeOther') {
    replaceCabLabel(ctx,'Select the working rows for AFS',[568,193,200,24],668,212,16,'center','#777');
    replaceCabLabel(ctx,'Cancel',[505,551,44,24],525,571,16);
    replaceCabLabel(ctx,'Confirm',[705,551,44,24],726.8,571,16,'center','#fff');
  }
  if (frame==='paused') {
    replaceCabLabel(ctx,'Operation paused',[557,348,130,35],624,372,25,'center','#808080');
  }
  if (frame==='stop') {
    replaceCabLabel(ctx,'End this AFS operation?',[496,394,260,31],625,418,20);
    replaceCabLabel(ctx,'Cancel',[504,495,44,25],526,516,17);
    replaceCabLabel(ctx,'Confirm',[705,495,44,25],726,516,17,'center','#fff');
  }
}

function drawEnglishAfsReport(ctx, frame, data) {
  const interrupted=frame==='interrupted';
  const report=interrupted?data.vehicle.interrupted:data.state.history.find(job=>job.vehicle===data.vehicle.id);
  const day=number=>number==null?'—':`Day ${String(number).padStart(2,'0')}`;
  const duration = seconds => {
    const rounded=Math.round(seconds);
    return rounded>=60 ? `${Math.floor(rounded/60)} min ${rounded%60} sec` : `${rounded} sec`;
  };
  const fields=[
    [262,'Zone',hmiZones[report?.field]],
    [306,'Work Type',jobs[report?.kind]?.name],
    [349,'Start Time',day(report?.startedDay??report?.day)],
    [393,'Finish Time',day(report?.day)],
    [436,'Duration',report?.workSeconds==null?'—':duration(report.workSeconds)],
    [481,'Status',interrupted?'Interrupted':'Completed'],
  ];
  for(const [y,label,value] of fields) {
    replaceCabLabel(ctx,label,[477,y-18,111,23],485,y,13,'left','#747474');
    replaceCabLabel(ctx,value??'—',[597,y-18,123,23],601,y,13,'left');
  }
  replaceCabLabel(ctx,interrupted?'Exit':'Done',[569,534,56,31],597,557,17,'center','#fff');
}

function drawTurnSignals(ctx,frame,signals,phase) {
  if (frame==='lights') {
    // The source lights artboard already paints both arrows green.
    paint(ctx,17/S,392/S,40/S,41/S,'#fff');
    paint(ctx,228/S,392/S,43/S,41/S,'#fff');
  }
  const color = direction => phase&&signals?.[direction]?'#10b04c':'#c6c6c6';
  drawNativePath(ctx,'turnLeft',color('left'));
  ctx.save();
  if (frame==='alerts') ctx.translate(-alertSignalInset/S,0);
  drawNativePath(ctx,'turnRight',color('right'));
  ctx.restore();
}

function drawStatus(ctx,frame,data,cfg) {
  const top = '#f5f5f5';
  const battery = Math.max(0,Math.min(100,Math.round(data.vehicle.battery)));
  const batteryInk = battery<=20 ? '#c8151b' : implementInk;
  const gear = data.gear??'N';
  paint(ctx,59,47,108,77,'#fff');
  text(ctx,Math.round((data.drivingSpeed??0)*10)/10,115,116,78,'center');
  paint(ctx,275,73,50,46,top);
  if (gear!=='N'&&parkedStatusFrames.has(frame)) paint(ctx,280,43,39,27,top);
  text(ctx,gear,298,116,51,'center',gear==='F'?'#10894c':gear==='R'?'#c8151b':implementInk,700);

  // Source header has a flat backing. Swap only the speed pictogram's slot;
  // nearby vehicle status, separators and button artwork stay untouched.
  const slow = gear==='R'||cfg.range==='low';
  if (slow!==slowStatusFrames.has(frame)) {
    paint(ctx,360,69,53,50,top);
    drawNativePath(ctx,slow?'tortoise':'hare',implementInk,slow?implementInk:null,.05);
  }
  paint(ctx,953,7,68,16,top);
  drawNativePath(ctx,'batteryOutline',null,batteryInk,.949);
  drawNativePath(ctx,'batteryCap',batteryInk);
  paint(ctx,956.13,10.4,21.28*battery/100,8,batteryInk);
  text(ctx,battery+'%',1018,20,14,'right',batteryInk);

  paint(ctx,96,180,39,25,'#fff');
  text(ctx,topSpeed(data.settings),115,201,17,'center','#c8151b',700);
}

function implementThumb(ctx, x, y, color, strokeWidth) {
  ctx.beginPath();
  ctx.arc(x, y, 12, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.lineWidth = strokeWidth;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function drawLimitValues(ctx, frame, cfg) {
  const isPto = frame === 'pto';
  const value = isPto ? cfg.pto.rpm : topSpeed(cfg);
  const ratio = isPto ? (value - 50) / 1150 : value / (frame === 'speedHigh' ? 40 : 13);
  const left = isPto ? 340 : 311.2;
  const y = isPto ? 399.2 : 393.4;
  const x = left + 6.4 + 561.6 * ratio;
  if (ratio > 0) pill(ctx, left, y - 6.4, x - left + 4.4, 12.8, implementInk);
  implementThumb(ctx, x, y, implementInk, 3.8712);
  text(ctx, value, isPto ? 662.08 : 600.56, isPto ? 317.2 : 330.1, 38, 'right', implementInk);
}

function drawHydraulicValues(ctx, cfg, image) {
  for (const [index, channel] of ['a', 'b'].entries()) {
    const {mode, flow, time} = cfg[channel];
    const locked = mode === 'lock';
    const offset = index * 384;
    const sourceOffset = locked ? 384 : 0;
    if (offset !== sourceOffset) {
      // The two native columns have identical positions relative to their
      // origins. Copy the controls and lock art without the A/B heading.
      sourceCrop(ctx, image, 292 + sourceOffset, 304, 288, 236, 292 + offset, 304);
      sourceCrop(ctx, image, 512 + sourceOffset, 252, 72, 56, 512 + offset, 252);
    }
    const color = locked ? '#b3b3b3' : implementInk;
    for (const [x, value, max, unit, labelX] of [
      [351.2, flow, 100, '%', 334],
      [512.8, time, 60, 's', 496.3],
    ]) {
      const y = 522 - (522 - 323.2) * value / max;
      if (value > 0) pill(ctx, x + offset - 6.4, y, 12.8, 532.8 - y, color);
      implementThumb(ctx, x + offset, y, color, 3.664);
      text(ctx, value, labelX + offset - 14, 356.4, 19, 'right', implementInk);
      text(ctx, unit, labelX + offset, 356.4, unit === '%' ? 12 : 15, 'right', implementInk);
    }
  }
}

function drawLifterValues(ctx, {ceiling, floor, position, damping, speed}) {
  const sourceInk = '#3d3d3d';
  const limitInk = '#c9c9c9';
  const railY = (value, top, bottom) => bottom - (bottom-top)*value/100;
  const limitY = value => railY(value, 275, 532);
  const upper = limitY(ceiling), lower = limitY(floor);
  const ring = (x,y,color) => {
    ctx.beginPath();
    ctx.arc(x,y,12,0,Math.PI*2);
    ctx.fillStyle='#fff';ctx.fill();
    ctx.lineWidth=3.8712;ctx.strokeStyle=color;ctx.stroke();
  };
  const valueLabel = (value,x,y) => {
    text(ctx,value,x-14,y,19,'right',sourceInk);
    text(ctx,'%',x,y,12,'right',sourceInk);
  };

  // The source has fixed rails. Only paint the range, knobs and values here;
  // no background patches can cover an icon or cut through a rail.
  if (lower > upper) pill(ctx,416.8,upper,12.8,lower-upper,limitInk);
  ring(423.2,upper,limitInk);
  ring(423.2,lower,limitInk);
  ring(663.0632,railY(damping,274,529),sourceInk);
  ring(889.6,railY(speed,274,529),sourceInk);

  valueLabel(ceiling,339,324.4);
  valueLabel(floor,339,540.6);
  valueLabel(position,496,400.6);
  valueLabel(damping,646,326);
  valueLabel(speed,873,326);
}
function sourceCrop(ctx,image,sx,sy,w,h,x,y) {
  ctx.drawImage(image,sx*S,sy*S,w*S,h*S,x,y,w,h);
}

// Exact track edges from the original 75:7558 route-map artboard.
const routeTrackEdges = [
  [690.975,396.76],[624.129,473.309],[581.002,522.904],[512,607],
  [491.35,620.298],[482.047,651.953],[455.52,678.48],[426.953,698.885],
  [399.404,719.291],[379,750.919],[361,769],[352,775],[347,769],
  [344,777.608],[352.262,781.739],[347,777],[357.396,770.604],
  [371.127,762.874],[363.059,761.763],[360,764.822],[365.1,742.387],
  [368.168,755.833],[365,751.611],[370.279,723.108],[377,723],
  [384,720],[392.387,709.614],[397.178,700.822],[401,628],
  [402.08,583.92],[420.158,420.841],
];
function drawRoutePreview(ctx,data) {
  erase(ctx,272,200,641,399);
  erase(ctx,960,184,63,47);
  const selected=new Set(data.selectedRows);
  const trackCount=data.selectedRows.some(row=>row>20)?40:20;
  for(let row=0;row<trackCount;row++) {
    const position=row/(trackCount-1)*(routeTrackEdges.length-1);
    const index=Math.floor(position),ratio=position-index;
    const [x,width]=routeTrackEdges[index];
    const [nextX,nextWidth]=routeTrackEdges[index+1]??routeTrackEdges[index];
    const y=258+position*16.1;
    paint(ctx,(x+(nextX-x)*ratio)/S,y/S,(width+(nextWidth-width)*ratio)/S,5/S,'#fff');
    if(selected.has(row+1))
      paint(ctx,(x+(nextX-x)*ratio)/S,y/S,(width+(nextWidth-width)*ratio)/S,5/S,'rgba(16,176,76,.5)');
  }
  const zone=hmiZones[data.task?.field??data.selectedField]??'—';
  text(ctx,zone,980,217,34,'right','#999');
  text(ctx,'Zone',1010,216,11,'right','#999');
}

const workTracks = [274.8,274.8,276.8,276,276.8,276.8,276,276.8,276.8,274.8];
function drawWorkValues(ctx,data,workMarker) {
  const rows = data.task.rows?.length ? data.task.rows : defaultRows;
  const done = Math.min(100,Math.max(0,data.task.progress??0))/100*rows.length;
  const active = Math.min(rows.length-1,Math.floor(done));
  const page = Math.floor(Math.max(0,active)/workTracks.length);
  for (const [i,left] of workTracks.entries()) {
    const row = page*workTracks.length+i;
    if (row>=rows.length) break;
    const fraction = Math.min(1,Math.max(0,done-row));
    if (fraction===0) continue;
    const width = 632.8*fraction;
    paint(ctx,row%2 ? left+632.8-width : left,206.4+i*42.45,width,8,'rgba(16,176,76,.5)');
  }
  if (active>=0) {
    const i = active%workTracks.length;
    const fraction = Math.min(1,Math.max(0,done-active));
    if (workMarker?.naturalWidth) {
      const x = workTracks[i]+632.8*(active%2 ? 1-fraction : fraction);
      const markerX = Math.max(303,Math.min(880,x));
      ctx.save();ctx.translate(markerX,210.4+i*42.45);
      if (active%2===0) ctx.scale(-1,1);
      ctx.drawImage(workMarker,-30.54,-18.23,61.08,36.46);
      ctx.restore();
    }
  }
}

function drawWorkZone(ctx,frame,field) {
  const zone=hmiZones[field];
  if (!zone) return;
  erase(ctx,960,184,63,47);
  const color=frame==='work'?'#999':'#d3d3d3';
  text(ctx,zone,980,217,34,'right',color);
  text(ctx,'Zone',1010,216,11,'right',color);
}

function drawWorkReadouts(ctx,frame,{lifter,pto,hydraulic},readouts) {
  const dimmed=frame==='paused'||frame==='stop';
  const railInk=dimmed?'#c6c6c6':implementInk;
  if(frame!=='work') {
    // Keep the source rail icons and remove only their sample numbers.
    erase(ctx,956,302.4,68,24);
    erase(ctx,956,379.2,68,25);
    for(const offset of [0,68.8]) {
      erase(ctx,982,420+offset,42,21);
      erase(ctx,982,455+offset,42,18);
    }
  }
  text(ctx,(readouts?.lifterPosition??lifter.position)+'%',1007,322.4,18,'right',railInk);
  text(ctx,readouts?.ptoRpm??pto.rpm,1004,400,18,'right',railInk);
  for (const [index,channel] of ['a','b'].entries()) {
    const target=hydraulic[channel],actual=readouts?.hydraulic[channel];
    const flow=actual?.flow??target.flow,time=actual?.time??target.time,mode=actual?.mode??target.mode;
    const color = dimmed?railInk:mode==='lock'?'#999':implementInk;
    const offset = index*68.8;
    text(ctx,flow,1005,437.8+offset,18,'right',color);
    text(ctx,'%',1016,437.8+offset,12,'right',color);
    text(ctx,time,1005,468.8+offset,18,'right',color);
    text(ctx,'s',1015,468.8+offset,12,'right',color);
  }
}

function drawInstruments(ctx,data,image,instrumentStates,readouts) {
  const cfg=data.settings;
  const lift=cfg.lifter;
  const sourceInk='#3d3d3d', mutedInk='#c9c9c9';
  const liftValue=(value,x,y)=>{
    text(ctx,value,x,y,38.4,'left',sourceInk);
    const end=x+ctx.measureText(String(value)).width;
    text(ctx,'%',end,y,19.2,'left',sourceInk);
  };
  liftValue(lift.ceiling,332.8,324.8);
  liftValue(lift.floor,332.8,395);
  liftValue(readouts?.lifterPosition??lift.position,495.2,324.8);
  if(lift.mode==='damping'&&instrumentStates?.naturalWidth) {
    // Exchange the two original icon inks without changing their paths.
    ctx.drawImage(instrumentStates,0,0,162,68,553/S,449/S,162/S,68/S);
  }
  const rpm=readouts?.ptoRpm??(data.task?.status==='running'?cfg.pto.rpm:0);
  text(ctx,rpm,461.6,584,38.4,'right',sourceInk);
  ctx.fillStyle=sourceInk;
  ctx.font=font(19.2);
  ctx.textAlign='left';
  ctx.fillText('/'+cfg.pto.rpm,465.6,583.2,45);
  for(const [index,ch] of ['a','b'].entries()) {
    const row=index*233/S;
    const value=cfg.hydraulic[ch];
    const actual=readouts?.hydraulic[ch];
    const locked=(actual?.mode??value.mode)==='lock';
    const color=locked?mutedInk:sourceInk;
    // Native 1280x800 numeric slots. Leave adjacent icons and labels intact.
    paint(ctx,865/S,428/S+row,106/S,77/S,'#fff');
    paint(ctx,1080/S,428/S+row,72/S,77/S,'#fff');
    if(locked!==(ch==='b')) {
      // The two source rows share the same glyph slots and differ in the
      // lock/cylinder state and the ink used for Flow and Time.
      const sourceRow=locked?233/S:0;
      for(const [x,y,w,h] of [[1038,341,87,51],[800,427,61,76],[1022,427,55,76]]) {
        sourceCrop(ctx,image,x/S,y/S+sourceRow,w/S,h/S,x/S,y/S+row);
      }
    }
    text(ctx,actual?.flow??value.flow,695.2,375.6+row,38.4,'left',color);
    text(ctx,value.flow,696.8,397.6+row,19.2,'left',color);
    const end=696.8+ctx.measureText(String(value.flow)).width+3;
    text(ctx,'%',end,397.6+row,19.2,'left',mutedInk);
    text(ctx,actual?.time??value.time,865.6,375.6+row,38.4,'left',color);
    text(ctx,value.time+'s',873.6,397.6+row,19.2,'left',color);
  }
}

export function drawCabValues(ctx,frame,data,image,instrumentStates,workMarker,signalPhase,eoLightRear,readouts) {
  if(!data.settings) return;
  const cfg=data.draft??data.settings;
  ctx.save();
  ctx.scale(S,S);
  try {
    if(frame!=='alerts') drawStatus(ctx,frame,data,cfg);
    drawTurnSignals(ctx,frame,data.signals??data.settings.signals,signalPhase);
    if(frame==='home'||frame==='lights') drawInstruments(ctx,data,image,instrumentStates,readouts);
    if(frame==='lights'&&instrumentStates?.naturalWidth) {
      // Atlas tiles use the original button shapes, shadows and white glyphs
      // from the source's selected-lamp styling.
      for(const [name,sx,x,y,w,h] of [
        ['front',0,118,549,50,34], ['rear',52,117,665,50,34],
        ['left',104,56,596,34,51], ['right',140,197,591,33,51],
      ]) {
        if(cfg.lights[name]) ctx.drawImage(instrumentStates,sx,72,w,h,x/S,y/S,w/S,h/S);
      }
    }
    if((frame==='camera'||frame==='reverse')&&eoLightRear?.naturalWidth) {
      // Replace only the original sidebar illustration slot with the supplied EO Light render.
      const width=237.275,height=247.735;
      const x=frame==='camera'?25.75:25;
      const scale=Math.min(width/eoLightRear.naturalWidth,height/eoLightRear.naturalHeight);
      const renderWidth=eoLightRear.naturalWidth*scale,renderHeight=eoLightRear.naturalHeight*scale;
      paint(ctx,x/S,423/S,width/S,height/S,'#fff');
      ctx.drawImage(eoLightRear,(x+(width-renderWidth)/2)/S,(423+(height-renderHeight)/2)/S,renderWidth/S,renderHeight/S);
    }
    if((frame==='camera'||frame==='reverse')&&data.cameraFeed?.width) {
      // Both source camera boards use the same unadorned rectangular photo.
      const {cameraFeed:feed}=data;
      const width=871.025,height=580.967;
      const sourceWidth=Math.min(feed.width,feed.height*width/height);
      const sourceHeight=Math.min(feed.height,feed.width*height/width);
      ctx.drawImage(feed,(feed.width-sourceWidth)/2,(feed.height-sourceHeight)/2,sourceWidth,sourceHeight,
        313/S,203/S,width/S,height/S);
    }
    if(frame==='alerts') {
      erase(ctx,457,347,119,21);
      const alert=data.vehicle.battery<=20?'Low battery. Charge the vehicle.':data.vehicle.interrupted?'The previous AFS operation was interrupted.':'No active vehicle alerts.';
      text(ctx,alert,512,366,16,'center');
    }
    drawEnglishAfsLabels(ctx,frame);
    if(frame==='speed'||frame==='speedHigh'||frame==='pto') drawLimitValues(ctx,frame,cfg);
    if(frame==='lifter') drawLifterValues(ctx,{...cfg.lifter,position:readouts?.lifterPosition??cfg.lifter.position});
    if(frame==='hydraulic') drawHydraulicValues(ctx,cfg.hydraulic,image);
    if(frame==='routeMap') drawRoutePreview(ctx,data);
    if(frame==='route'||frame==='routeOther') {
      const offset=frame==='routeOther'?20:0;
      for(const row of data.selectedRows) {
        const i=row-1-offset;
        if(i<0||i>=20) continue;
        const x=408.5+(i%5)*109,y=262+Math.floor(i/5)*56.5;
        pill(ctx,x-30,y-17,60,34,'#08ad45');
        text(ctx,row,x,y+7,19,'center','#fff',600);
      }
      if(data.selectedRows.length) {
        drawNativePath(ctx,'routeConfirm',implementInk);
        text(ctx,'Confirm',726.8,571,16,'center','#fff');
      }
    }
    if(['work','paused','stop','interrupted'].includes(frame)) {
      const progress=Math.min(100,Math.max(0,frame==='interrupted'?data.vehicle.interrupted?.progress??0:data.task?.progress??0));
      if (frame!=='work') {
        erase(ctx,720,85,46,16);
        pill(ctx,589.83,108,297.59,4,'#e3e3e3');
      }
      text(ctx,Math.floor(progress)+'%',743,99,16,'center',ink,700);
      if(progress>0) pill(ctx,589.83,108,297.59*progress/100,4,frame==='paused'?'#b3b3b3':frame==='interrupted'?implementInk:'#10b04c');
    }
    if(frame==='work'&&data.task) drawWorkValues(ctx,data,workMarker);
    if(['work','paused','stop'].includes(frame)) drawWorkZone(ctx,frame,data.task?.field);
    if(['work','paused','stop','interrupted','complete'].includes(frame)) drawWorkReadouts(ctx,frame,data.settings,readouts);
    if(frame==='complete'||frame==='interrupted') {
      drawEnglishAfsReport(ctx,frame,data);
    }
  } finally {
    ctx.restore();
  }
}
