import * as T from 'three';

const vec = (x=0,y=0,z=0) => new T.Vector3(x,y,z);
const {clamp,damp,smoothstep} = T.MathUtils;
const up=vec(0,1,0), across=vec(1,0,0), longitudinal=vec(0,0,1);
const deck = {
  // Center the standing area at the origin. The CAD files face -Z, Ride faces +Z.
  master:[0,1.066,-.09], coral:[0,1.066,-.09],
  pro:[0,.962,-.09], max:[-.0226,.967,-.04],
};
const models = name => new URL('../assets/waydoo/boards/'+name+'.glb',import.meta.url).href;

export async function loadBoard(loader,key) {
  const [{scene:board},{scene:remote},lcd,print]=await Promise.all([
    loader.loadAsync(models(key)),loader.loadAsync(models('remote')),
    new T.TextureLoader().loadAsync(new URL('../../display.png',import.meta.url).href),
    new T.TextureLoader().loadAsync(new URL('../../'+(key==='pro'?'pro-plan':key+'-deck')+'.webp',import.meta.url).href)
  ]);
  // Keep the original faceplate and redraw its telemetry only on value changes.
  const screen=document.createElement('canvas');
  screen.width=screen.height=240;
  const ctx=screen.getContext('2d');
  const display=new T.CanvasTexture(screen);
  display.colorSpace=T.SRGBColorSpace;
  display.anisotropy=4;
  let lastReading='';
  const telemetry=(speed,bank,charge)=>{
    const kmh=Math.round(speed*3.6),degrees=Math.round(Math.abs(bank)*180/Math.PI);
    const percent=Math.round(charge);
    const reading=[kmh,degrees,percent].join('/');
    if(reading===lastReading)return;
    lastReading=reading;
    ctx.drawImage(lcd.image,0,0,240,240);
    ctx.fillStyle='#f8f8f8';
    ctx.fillRect(10,62,85,87);
    ctx.fillRect(46,179,52,39);
    ctx.fillRect(136,176,96,44);
    ctx.fillStyle='#191b1d';
    ctx.font='600 78px Arial';ctx.textAlign='right';
    ctx.fillText(String(kmh),93,136,82);
    ctx.font='500 28px Arial';
    ctx.fillText(degrees+'°',91,209,45);
    ctx.font='500 23px Arial';
    ctx.fillText('RIDE',218,208);
    ctx.fillStyle='#13b055';ctx.fillRect(160,72,58,26);
    ctx.fillStyle='white';ctx.textAlign='center';ctx.font='600 26px Arial';
    ctx.fillText(String(percent),189,95,54);
    display.needsUpdate=true;
  };
  telemetry(0,0,100);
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
    return {s,hand,ankle:feet.position.clone().addScaledVector(up,.079),
      leg:suit(rider,suitMat,legs),arm:suit(rider,suitMat,arms)};
  });
  // The first person camera sees the forward glove, controller and board.
  for(const {hand} of limbs) hand.traverse(o=>o.layers.set(0));
  let lean=0,flex=0,load=0;
  function update({dt=0,speed=0,turnRate=0,bank=0,accel=0,time=0,pitch=0}={}){
    if(!dt)lean=flex=load=0;
    const flow=smoothstep(speed,0,9);
    // Lateral acceleration sets the balance angle. The deck already supplies
    // part of that angle. Offset the hips only by the residual, with lag.
    const carve=clamp(Math.atan2(speed*turnRate,9.81)+bank,-.26,.26);
    lean=damp(lean,carve,6.8,dt);
    load=damp(load,clamp(accel/5,-1,1),4.2,dt);
    flex=damp(flex,Math.abs(lean)*.43+Math.abs(load)*.032+Math.abs(pitch)*.22,7,dt);
    const hip=vec(-.094+lean*.67,.838-.038*flow-flex+.006*Math.sin(2.2*time),-.046+.026*flow-.037*load);
    torso.position.copy(hip);
    torso.rotation.set(.17+.12*flow+.24*flex,.96-.53*lean,-.65*lean,'ZXY');
    head.position.set(0,.666,.04).applyQuaternion(torso.quaternion).add(hip);
    head.rotation.set(.09+.1*flow,.1+lean*1.55,-.72*lean,'YXZ');
    eye.copy(head.position).add(vec(.003,.015,.092).applyQuaternion(head.quaternion));
    for(const {s,leg,arm,hand,ankle} of limbs){
      const joint=hip.clone().add(vec(-s*.016,0,s*.088));
      const knee=hinge(joint,ankle,vec(1,0,s*.47+lean*.3),.446,.423);
      leg(joint,knee,ankle,longitudinal);
      const shoulder=vec(-s*.187,.47,0).applyQuaternion(torso.quaternion).add(hip);
      const grip=s===1;
      const wrist=shoulder.clone().add(grip
        ? vec(.256+lean*.35,-.214+.109*flow+.105*lean,.36-.081*lean)
        : vec(.31-.58*lean,-.36+.19*flow-.26*lean,-.342-.126*flow));
      const reach=wrist.clone().sub(shoulder).clampLength(.24,.574);
      wrist.copy(shoulder).add(reach);
      const elbow=hinge(shoulder,wrist,vec(.64,-1,-s*.09),.304,.28);
      arm(shoulder,elbow,wrist,across);
      hand.position.copy(wrist).add(grip?vec(.015,.008,.029):vec(.009,-.027,-.015));
      hand.rotation.set(grip?-.58:.98,grip?.08+lean:.5,grip?-.15+lean:-.62+lean);
    }
  }
  update();
  return {rider,eye,update};
}
