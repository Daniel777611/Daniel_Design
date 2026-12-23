import * as T from 'three';

const vec = (x=0,y=0,z=0) => new T.Vector3(x,y,z);
const {clamp,damp,smoothstep} = T.MathUtils;
const up=vec(0,1,0), down=vec(0,-1,0), across=vec(1,0,0);
export const boardSpeedLimit=11.5, boardPeakThrust=3.95;
const deck = {
  // Center the standing area at the origin. The CAD files face -Z, Ride faces +Z.
  master:[0,1.066,-.09], coral:[0,1.066,-.09],
  pro:[0,.962,-.09], max:[-.0226,.967,-.04],
};
const models = name => new URL('../assets/waydoo/boards/'+name+'.glb',import.meta.url).href;

export async function loadBoard(loader,key,instrument) {
  const [{scene:board},{scene:remote},lcd,print]=await Promise.all([
    loader.loadAsync(models(key)),loader.loadAsync(models('remote')),
    new T.TextureLoader().loadAsync(new URL('../../display.png',import.meta.url).href),
    new T.TextureLoader().loadAsync(new URL('../../'+(key==='pro'?'pro-plan':key+'-deck')+'.webp',import.meta.url).href)
  ]);
  // A single LCD drives both the rider's physical remote and the enlarged HUD.
  const screen=document.createElement('canvas');
  screen.width=screen.height=480;
  screen.setAttribute('role','img');
  instrument.append(screen);
  const ctx=screen.getContext('2d');
  ctx.scale(2,2);
  const display=new T.CanvasTexture(screen);
  display.colorSpace=T.SRGBColorSpace;
  display.anisotropy=4;
  let lastReading='';
  const telemetry=(speed,bank,charge,drive)=>{
    const kmh=Math.round(speed*3.6);
    const tilt=Math.round(bank*180/Math.PI);
    const percent=Math.round(charge);
    // Estimate propulsive power (F·v) for a simulated 100 kg rider + board.
    // Map the same load to the remote's 24-step gauge, including zero on coast.
    const watts=Math.round(100*drive*speed/10)*10;
    const level=clamp(Math.round(24*watts/(100*boardPeakThrust*boardSpeedLimit)),0,24);
    const reading=[kmh,tilt,percent,level,watts].join('/');
    if(reading===lastReading)return;
    lastReading=reading;
    screen.setAttribute('aria-label',
      'Waydoo remote · '+kmh+' km/h, battery '+percent+'%, level '+level+' of 24, tilt '+Math.abs(tilt)+'°, simulated power '+watts+' W');

    // Reuse the original status strip, separators and faceplate. The red
    // notification count and factory sample digits are not ride data.
    ctx.drawImage(lcd.image,0,0,240,240);
    ctx.fillStyle='#f8f8f8';
    ctx.fillRect(202,4,36,32);
    ctx.fillRect(2,51,140,108);
    ctx.fillRect(2,164,236,70);
    ctx.fillStyle='#f1f1f1';
    ctx.fillRect(148,65,81,85);
    ctx.fillStyle='#191b1d';
    ctx.textAlign='right';
    ctx.font='600 80px Arial';
    ctx.fillText(String(kmh),93,136,83);
    ctx.font='600 20px Arial';
    ctx.fillText('km/h',142,136,46);

    ctx.fillStyle=percent>15?'#12ac50':'#cc441b';
    ctx.beginPath();
    ctx.roundRect(147,68,82,34,17);
    ctx.fill();
    ctx.fillStyle='white';
    ctx.textAlign='center';
    ctx.font='600 27px Arial';
    ctx.fillText(percent+'%',188,94,70);
    ctx.fillStyle='#222427';
    ctx.textAlign='right';
    ctx.font='600 30px Arial';
    ctx.fillText(String(level),189,138,38);
    ctx.font='600 20px Arial';
    ctx.fillText('/24',221,138,32);

    // A moving line shows the direction of the bank about the neutral deck.
    ctx.strokeStyle='#63666a';
    ctx.beginPath();ctx.moveTo(12,199);ctx.lineTo(51,199);ctx.lineWidth=1.6;ctx.stroke();
    ctx.save();ctx.translate(31.5,199);ctx.rotate(-bank);
    ctx.strokeStyle='#222427';
    ctx.beginPath();ctx.moveTo(-19,0);ctx.lineTo(19,0);ctx.lineWidth=4;ctx.stroke();ctx.restore();
    ctx.font='600 29px Arial';
    ctx.textAlign='left';
    ctx.fillText(Math.abs(tilt)+'°',56,209,47);
    ctx.textAlign='right';
    ctx.fillText(String(watts),201,209,78);
    ctx.font='600 21px Arial';
    ctx.fillText('W',225,209);
    display.needsUpdate=true;
  };
  telemetry(0,0,100,0);
  print.colorSpace=T.SRGBColorSpace;
  print.anisotropy=4;
  const model=new T.Group();
  model.name='Flyer EVO';
  const [x,y,z]=deck[key];
  board.position.set(x,-y,z);
  board.rotation.y=Math.PI;
  model.userData.waterlineY=-.088;
  model.add(board);
  let triangleCount=0, surfaceAssignmentCount=0;
  board.traverse(o=>{
    if(!o.isMesh)return;
    triangleCount+=o.geometry.index.count/3;
    surfaceAssignmentCount++;
    const id=Number(o.material.name.split('_')[1]);
    if ((key==='coral'||key==='master') && [11,13,14,15,16,17,18,88,89,90,91].includes(id)){
      o.material.polygonOffset=true;o.material.polygonOffsetUnits=-4;o.material.polygonOffsetFactor=-1;
    }
    const pads={master:[2,3,10],coral:[2,3,10],pro:[25,26,19],max:[1585,1603,1743]};
    if(pads[key].includes(id)){
      // The deck print carries the EVA texture and the original capacity plate.
      const g=o.geometry,p=g.attributes.position,uv=new Float32Array(p.count*2);
      const span=key==='max'?1.771:1.44,beam=key==='max'?.747:.616;
      const point=vec();
      o.updateWorldMatrix(true,false);
      for(let i=0;i<p.count;i++){
        point.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);
        uv[i*2]=.5+point.z/span;
        uv[i*2+1]=.5+point.x/beam;
      }
      g.setAttribute('uv',new T.BufferAttribute(uv,2));
      o.material.map=print;o.material.color.setScalar(.74);
    }
    o.material.roughness=Math.max(.32,o.material.roughness);
    o.material.metalness=Math.min(.45,o.material.metalness);
  });
  remote.traverse(o=>{
    if(!o.isMesh)return;
    const id=Number(o.material.name.split('_')[1]);
    if(id===480){
      const g=o.geometry,p=g.attributes.position,uv=new Float32Array(p.count*2);
      g.computeBoundingBox();
      const b=g.boundingBox,s=b.getSize(vec());
      for(let i=0;i<p.count;i++){
        uv[i*2]=(p.getX(i)-b.min.x)/s.x;uv[i*2+1]=1-(p.getZ(i)-b.min.z)/s.z;
      }
      g.setAttribute('uv',new T.BufferAttribute(uv,2));
      o.material=new T.MeshBasicMaterial({map:display,toneMapped:false,side:T.DoubleSide});
      o.material.color.setScalar(1.38);
    }else if([21,891,284].includes(id)){
      o.material.transparent=true;o.material.opacity=id===891?.24:.36;
      o.material.depthWrite=false;o.material.roughness=.26;
    }else if(id===174){
      o.material.color.setHex(0xb7bec8);
    }
  });
  return {scene:model,remote,telemetry,geometry:{triangleCount,surfaceAssignmentCount}};
}

// Two fixed lengths and a bend plane. Knees point along the toes even on
// heel-side turns. Elbows are solved from the shoulder and controller position.
function hinge(a,b,pole,upper,lower) {
  const axis=b.clone().sub(a);
  const length=Math.max(.001,axis.length());
  axis.divideScalar(length);
  const along=clamp((length*length+upper*upper-lower*lower)/(2*length),0,upper);
  pole.addScaledVector(axis,-pole.dot(axis)).normalize();
  return a.clone().addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(upper*upper-along*along));
}

function group(parent,name) {
  const group=new T.Group();group.name=name;parent.add(group);return group;
}

function surface(parent,geo,mat) {
  const mesh=new T.Mesh(geo,mat);
  mesh.layers.set(1);
  parent.add(mesh);return mesh;
}
function oval(parent,mat,x,y,z,rx,ry,rz) {
  const mesh=surface(parent,new T.SphereGeometry(1,24,16),mat);
  mesh.position.set(x,y,z);mesh.scale.set(rx,ry,rz);return mesh;
}

// Continuous suit surface, with anatomical sections around the joint rather
// than separate cylinders. Parallel-transport the ring axis down each limb.
function suit(parent,material,profile,sides=20) {
  const g=new T.BufferGeometry(),indices=[];
  const pos=new T.BufferAttribute(new Float32Array(profile.length*sides*3),3).setUsage(T.DynamicDrawUsage);
  g.setAttribute('position',pos);
  for(let i=0;i<profile.length-1;i++) for(let j=0;j<sides;j++){
    const a=i*sides+j,b=i*sides+(j+1)%sides;
    indices.push(a,a+sides,b,b,a+sides,b+sides);
  }
  g.setIndex(indices);
  const mesh=surface(parent,g,material);mesh.frustumCulled=false;
  const rings=profile.map(()=>vec()),dir=vec(),u=vec(),v=vec(),point=vec();
  if(profile===arms)mesh.layers.set(0);
  return (a,b,c,ref)=>{
    const last=rings.length-1;
    profile.forEach(([t],i)=>rings[i].lerpVectors(t<=1?a:b,t<=1?b:c,t<=1?t:t-1));
    u.copy(ref);
    for(let i=0;i<=last;i++){
      dir.subVectors(rings[Math.min(last,i+1)],rings[Math.max(0,i-1)]).normalize();
      u.addScaledVector(dir,-u.dot(dir)).normalize();
      v.crossVectors(u,dir);
      const [,width,depth=width]=profile[i];
      for(let j=0;j<sides;j++){
        const theta=j*2*Math.PI/sides;
        point.copy(rings[i]).addScaledVector(u,Math.cos(theta)*width).addScaledVector(v,Math.sin(theta)*depth);
        pos.setXYZ(i*sides+j,point.x,point.y,point.z);
      }
    }
    pos.needsUpdate=true;g.computeVertexNormals();
  };
}

function trunk(parent,mat,sections) {
  const shape=suit(parent,mat,sections.map(([y,w,d])=>[y*2,w,d]),32);
  shape(vec(),vec(0,.5,0),vec(0,1,0),across);
}

const legs=[
  [-.12,.025],[-.05,.084,.098],[.08,.094,.108],[.26,.093,.106],[.5,.079,.088],
  [.79,.059,.071],[.92,.054,.06],[1,.053,.059],[1.09,.05,.057],[1.29,.054,.071],
  [1.46,.049,.059],[1.72,.036,.042],[1.94,.032,.038],[2.09,.028,.034]
];
const arms=[
  [-.15,.02],[-.09,.049],[.04,.067],[.18,.069],[.33,.059],[.53,.052,.056],
  [.82,.043],[.94,.04],[1,.042],[1.13,.042],[1.32,.048],[1.54,.041],[1.78,.03],[2.03,.026]
];

export function createSurfer(remote,key){
  const mat=(color,roughness=.68,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
  const suitMat=mat(0x1b2127),rubber=mat(0x101418),panel=mat(0x333e46);
  const shell=mat(0xe6e9ea,.31,.17),orange=mat(0xff5721,.47);
  const lens=mat(0x193240,.13,.65);
  const rider=new T.Group();rider.name='Surf stance';
  const torso=group(rider,'Impact vest'),head=group(rider,'Helmet');
  const eye=vec();
  trunk(torso,suitMat,[[-.1,.05,.05],[-.065,.147,.099],[.02,.171,.118],[.135,.139,.099],[.27,.155,.109],[.43,.195,.108],[.495,.18,.09],[.548,.069,.063],[.64,.062,.056]]);
  trunk(torso,panel,[[.132,.142,.105],[.152,.153,.117],[.25,.16,.12],[.416,.199,.132],[.485,.193,.107],[.534,.1,.08],[.544,.075,.069]]);
  trunk(torso,rubber,[[.14,.155,.119],[.192,.159,.122]]);
  trunk(torso,orange,[[.192,.159,.122],[.203,.159,.122]]);
  for(const side of [-1,1]){
    // Split buoyancy panels and shoulder binding.
    oval(torso,suitMat,side*.083,.39,-.093,.085,.118,.034).rotation.z=-side*.24;
    oval(torso,orange,side*.122,.474,-.07,.04,.061,.029).rotation.z=side*.36;
    oval(torso,suitMat,side*.074,.386,.103,.091,.117,.031).rotation.z=-side*.18;
    for(let i=0;i<2;i++)oval(torso,suitMat,side*.069,.245+i*.056,-.104,.076,.031,.022);
  }
  oval(head,rubber,0,-.017,.002,.09,.127,.1);
  oval(head,shell,0,.035,-.009,.108,.111,.125);
  oval(head,rubber,0,.001,.061,.102,.072,.076);
  oval(head,lens,0,.008,.071,.101,.055,.073);
  oval(head,shell,0,.055,.067,.111,.021,.088).rotation.x=.07;
  for(const s of [-1,1]){
    oval(head,panel,.095*s,-.002,-.006,.017,.057,.045);
    oval(head,orange,.108*s,-.001,-.006,.006,.024,.023);
    oval(head,rubber,.049*s,.134,-.016,.01,.006,.037).rotation.z=-s*.47;
  }
  const limbs=[1,-1].map(s=>{
    const rear=s<0;
    const feet=group(rider,rear?'Back foot':'Lead foot');
    const stride=key==='max'?.338:.302;
    feet.position.set(rear?-.044:-.068,rear?.003:.007,s*stride-.017);
    feet.rotation.y=rear?1.69:.96;
    oval(feet,rubber,0,.019,.051,.053,.022,.131);
    oval(feet,suitMat,0,.045,.049,.05,.031,.128);
    oval(feet,suitMat,0,.068,-.006,.042,.056,.061);
    oval(feet,panel,0,.063,.061,.045,.015,.05).rotation.x=.25;
    const hand=group(rider,rear?'Balance hand':'Throttle hand');
    oval(hand,rubber,0,0,0,.036,.05,.03);
    if(!rear){
      remote.rotation.y=Math.PI;remote.position.set(-.023,-.047,.034);
      remote.name='Waydoo controller';hand.add(remote);
      oval(hand,panel,-.027,.03,-.009,.016,.035,.013).rotation.z=.6;
      for(let i=0;i<4;i++)oval(hand,suitMat,-.016,.032-i*.018,.036-i*.01,.033,.01,.013).rotation.y=.18;
    }else{
      for(let i=0;i<4;i++)oval(hand,rubber,(i-1.5)*.016,-.069,0,.009,.044-i*.003,.011).rotation.z=(i-1.5)*.1;
      oval(hand,rubber,.035,-.017,.011,.013,.037,.012).rotation.z=.51;
    }
    return {s,hand,feet,footprint:feet.position.clone().addScaledVector(up,.079),
      leg:suit(rider,suitMat,legs),arm:suit(rider,suitMat,arms)};
  });
  // The first person camera sees the forward glove, controller and board.
  for(const {hand} of limbs) hand.traverse(o=>o.layers.set(0));
  // Progress follows board speed, with separate thresholds on the way down.
  // A fast tap cannot skip the support, knee, lunge or squat contacts.
  const upAt=[1,1.65,2.65,3.28,3.8], downAt=[.45,1.12,1.82,2.43,2.94];
  let stage=0,phase=0,lean=0,flex=0,load=0,look=0,twist=0;
  const mix=T.MathUtils.lerp;
  const step=(start,end)=>smoothstep(phase,start,end);
  function update({dt=0,speed=0,turnRate=0,roll=0,accel=0,time=0,pitch=0,steer=0}={}){
    if(!dt)stage=phase=lean=flex=load=look=twist=0;
    while(stage<5 && speed>=upAt[stage])stage++;
    while(stage>0 && speed<downAt[stage-1])stage--;
    phase+=clamp(stage-phase,-dt*2.85,dt*2.04);
    const press=step(0,1.11), knees=step(.88,2.04), lunge=step(2,3.15);
    const plant=step(3.05,4.04), stand=step(3.85,5), feetDown=step(2.6,4.1);
    const flow=smoothstep(speed,4.2,9);
    const entry=steer*smoothstep(speed,.4,4.4);
    // Gaze leads the turn. Shoulders follow, while hip movement compensates
    // for the portion of lateral acceleration already supported by deck roll.
    look=damp(look,entry,11,dt);
    twist=damp(twist,look,5.1,dt);
    const balance=Math.atan2(speed*turnRate,9.81);
    lean=damp(lean,clamp(balance+roll,-.25,.25),5.6,dt);
    load=damp(load,clamp(accel/4,-1,1),4.6,dt);
    const compress=Math.abs(balance)*.167+Math.abs(load)*.036+Math.min(.055,Math.abs(pitch)*.39);
    flex=damp(flex,compress,6.4,dt);
    const breath=Math.sin(time*2.35)*.004;
    const yaw=.34*lunge+.83*plant+.13*twist*feetDown;
    const rearLoad=.03*smoothstep(Math.abs(balance),.14,.55);
    const hip=vec(
      -.08*feetDown+lean*(.15+.53*stand)-.017*Math.max(0,-twist)*stand,
      .106+.167*press+.235*knees-.026*lunge+.101*plant+stand*(.245-.028*flow-flex)+breath*.6,
      -.08-.026*knees+.031*lunge+.063*plant+stand*(.035*load-rearLoad-.015*flow)
    );
    torso.position.copy(hip);
    const forwardBend=1.492-.5*press-.54*knees+.196*lunge+.092*plant
      -stand*(.518-.6*flex+.33*pitch)-breath;
    const chestYaw=.32*lunge+.61*plant+twist*(.08+.28*feetDown);
    torso.rotation.set(forwardBend,chestYaw,-lean*(.33+.37*stand),'ZXY');
    head.position.set(0,.666,.031).applyQuaternion(torso.quaternion).add(hip);
    head.position.y+=.118*(1-press);
    head.rotation.set(.47-.28*press-.08*knees+.07*flow,
      .07*feetDown+look*(.16+.41*feetDown),-.48*roll-.42*lean,'YXZ');
    eye.copy(head.position).add(vec(0,.017,.097).applyQuaternion(head.quaternion));

    for(const {s,feet,footprint,leg,arm,hand} of limbs){
      const lead=s===1;
      const joint=hip.clone().add(vec(-s*.092*Math.cos(yaw),0,s*.092*Math.sin(yaw)));
      const swing=lead ? step(2,3.04) : step(3.04,4.02);
      const pivot=lead ? step(2.31,3.09) : step(3.12,4.08);
      const push=Math.sin(Math.PI*swing);
      const kneeRest=.074-.006*step(1.06,1.84);
      // Slide each knee under the hip. Preserve thigh length while the
      // shins trail over the tail, then arc the boot clear of the deck.
      const run=Math.sqrt(Math.max(0,.446**2-(Math.min(.445,joint.y-kneeRest))**2));
      const kneeTrack=joint.z-run-(lead?0:.023)*Math.sin(knees*Math.PI);
      const ankle=vec(-s*.108,.017+.035*knees,kneeTrack-.422).lerp(footprint,swing);
      ankle.y+=push*(lead?.184:.168);
      ankle.x-=s*push*(lead?.161:.077);
      feet.rotation.set(mix(2.24+.86*knees,0,swing),pivot*(lead?.96:1.69),.11*push*s,'YXZ');
      feet.position.copy(ankle).sub(vec(0,.079,0).applyQuaternion(feet.quaternion));
      const kneePole=vec(0,0,1).lerp(vec(1+.32*twist,0,s*.49+.16*twist),pivot);
      kneePole.x-=s*push*.52;
      const knee=hinge(joint,ankle,kneePole,.446,.423);
      leg(joint,knee,ankle,vec(Math.cos(yaw),0,-Math.sin(yaw)));

      const shoulder=vec(-s*.187,.47,0).applyQuaternion(torso.quaternion).add(hip);
      const release=lead ? step(1.1,1.92) : step(1.18,2);
      const wrist=vec(-s*.244,lead?.094:.056,(lead?.389:.397)+(lead?.132:.053)*press);
      const target=lead
        ? vec(.258*feetDown+.13*lean-.083*(1-feetDown),-.234+.107*stand+.06*twist,.375-.09*twist)
        : vec(.193+.078*plant-.086*twist,-.342+.145*stand-.052*twist,.19-.571*plant-.11*flow+.061*twist);
      target.applyAxisAngle(up,twist*(lead?.22:-.26)).add(shoulder);
      wrist.lerp(target,release);
      const reach=wrist.clone().sub(shoulder).clampLength(.09,.577);
      wrist.copy(shoulder).add(reach);
      const pole=vec(-s*.28,-.28,-1).lerp(
        lead ? vec(-.31,-1,-.12) : vec(.87,-.36,-.36),release);
      const elbow=hinge(shoulder,wrist,pole,.304,.28);
      arm(shoulder,elbow,wrist,across);
      if(lead){
        hand.position.copy(wrist).add(vec(.015,.008,.029));
        hand.rotation.set(-.29-.29*release,.08+lean,-.15+lean);
      }else{
        // Keep the free wrist aligned with the forearm after the palm lifts.
        const fingers=wrist.clone().sub(elbow).normalize().lerp(down,.24).normalize();
        const line=vec(0,-.08,1).lerp(fingers,release).normalize();
        hand.quaternion.setFromUnitVectors(down,line);
        hand.position.copy(wrist).addScaledVector(line,.033);
      }
    }
  }
  update();
  return {
    rider,eye,update,
    get rise(){return step(0,2)*.55+step(3,5)*.45},
    get ready(){return step(4.36,5)}
  };
}
