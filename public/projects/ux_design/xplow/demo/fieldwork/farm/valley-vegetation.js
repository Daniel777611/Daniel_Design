import * as T from 'three';
import {texture,sunDirection,valleyHaze} from './dusk-sky.js';

function seedStream(seed) {
  return ()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
}

export function addWoodland(parent,bounds,profile) {
  const random=seedStream(437152), transform=new T.Object3D(), c=new T.Color();
  const species=[[],[],[],[]];
  const rocks=[];
  for(let i=0;i<40500;i++){
    const x=bounds.minX-373+random()*(bounds.maxX-bounds.minX+733);
    const z=bounds.minZ-243+random()*(bounds.maxZ-bounds.minZ+477);
    if(x>=bounds.minX-3 && x<=bounds.maxX+3 && z>=bounds.minZ-2 && z<=bounds.maxZ+3) continue;
    if(x>=bounds.minX && Math.abs(z-profile.roadCenter(x))<11)continue;
    if(Math.abs(x-72)<21 && Math.abs(z-24)<17)continue;
    const bank=Math.abs(x-profile.riverX(z))-profile.riverWidth(z);
    if(bank<6)continue;
    const y=profile.heightAt(x,z);
    const slope=Math.hypot(profile.heightAt(x+1,z)-profile.heightAt(x-1,z),
      profile.heightAt(x,z+1)-profile.heightAt(x,z-1))*.5;
    if(slope>.88||bank<10){
      if(random()<.23)rocks.push({x,z,y,scale:bank<10?.22+random()*.64:1+random()*3.7});
      continue;
    }
    if(x>-175&&x<-131&&z>-151&&z<-63)continue;
    const shelter=.54+.22*Math.sin(.032*x+.02*z)+.26*Math.cos(.041*z-.013*x)+.23*Math.sin(x*.074+z*.064);
    if(y>125 || random()>.77*shelter+.06)continue;
    const kind=random()<(y>35?.88:.63)?Math.floor(random()*3):3;
    species[kind].push({x,z,y:y-.4-slope*.4,h:(5.1+random()**.81*12)*(kind===3?.68:1)});
  }
  // The taller windbreak follows the terrace, leaving a view along the water.
  for(const [x,z,h,kind] of [[-141,-124,16,0],[-143,-135,12,3],[-136,-110,10,3],
      [-161.7,-133,14,1],[-158,-144,13,2],[-154,-139,9,3],[-164,-155,8,3],[-135,-136,20,0]]){
    species[kind].push({x,y:profile.heightAt(x,z)-.15,z,h});
  }
  for(let i=0;i<350;i++){
    const z=-147-random()*238, x=profile.riverX(z)+profile.riverWidth(z)+11+random()*29;
    if(x<bounds.minX-2 && random()>.25)species[Math.floor(random()*4)].push({x,z,y:profile.heightAt(x,z)-.3,h:5.5+random()*11});
  }

  // Secondary growth at the water's edge, in irregular pockets beneath the high canopy.
  for(let i=0;i<1850;i++){
    const z=-370+random()*406, side=random()>.36?-1:1;
    const x=profile.riverX(z)+side*(profile.riverWidth(z)+8.8+random()*11.5);
    if(side>0 && z>-145 && z<-58)continue;
    if(Math.sin(x*.82+z*.15)+random()*.72<-.32)continue;
    const height=profile.heightAt(x,z);
    if(height>9)continue;
    species[random()>.64?2:3].push({x,y:height-.38,z,h:1.5+random()*3.9});
  }
  for(let i=0;i<155;i++) {
    const x=-145+random()*21,z=-117-random()*44;
    const kind=random()>.43?3:Math.floor(random()*3);
    species[kind].push({x,y:profile.heightAt(x,z)-.3,z,h:1.7+random()**2*10});
  }

  // A scattered shelterbelt at the service road, clear of the field polygons.
  for(let i=0;i<210;i++){
    const x=-112+random()*224, z=38+random()*13;
    if(Math.abs(x-72)<22 && z<40)continue;
    if(Math.sin(x*.121)+random()*.91<.12)continue;
    species[random()>.25?3:1].push({x,y:profile.heightAt(x,z)-.18,z,h:2.4+random()**1.35*7.5});
  }

  // Three intersecting crowns per trunk. The cutouts are Cycles renders of full
  // resolution fir and broadleaf geometry, clipped by alpha for correct depth.
  const treeNames=['fir-a','fir-b','fir-c','broadleaf'];
  species.forEach((trees,kind)=>{
    const material=new T.MeshBasicMaterial({map:texture(treeNames[kind]),alphaTest:.37,side:T.DoubleSide});
    material.onBeforeCompile=shader=>{
      shader.uniforms.rimDirection={value:sunDirection};
      shader.vertexShader='varying vec3 treetop;\n'+shader.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\n treetop=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;');
      shader.fragmentShader='uniform vec3 rimDirection; varying vec3 treetop;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 v=treetop-cameraPosition;
        float solar=pow(max(dot(normalize(v),rimDirection),0.),13.);
        float haze=1.-exp(-length(v)*.0041);
        float deep=1.-smoothstep(.000,.27,outgoingLight.g);
        outgoingLight=mix(outgoingLight*vec3(1.04,.82,.72),vec3(.018,.015,.021),.59*deep);
        outgoingLight+=solar*haze*vec3(.37,.136,.031);
        #include <opaque_fragment>
      `);
      shader.fragmentShader=valleyHaze(shader.fragmentShader,'treetop.y');
    };
    const batch=new T.InstancedMesh(new T.PlaneGeometry(1,1).translate(0,.48,0),material,trees.length*3);
    batch.name='Shelterbelt • '+treeNames[kind];
    batch.castShadow=true;
    let i=0;
    for(const {x,y,z,h} of trees){
      const yaw=random()*Math.PI;
      const width=h*(kind===3?.90:.51)*(.79+random()*.4);
      const red=random();
      c.setRGB(.85+red*.38,.84+random()*.17,.72+red*.25).multiplyScalar(kind===3?.29+random()*.45:.71+random()*.63);
      for(let j=0;j<3;j++){
        transform.position.set(x,y,z);
        transform.rotation.set(0,yaw+j*Math.PI/3,0);
        transform.scale.set(width,h*(.98+.02*random()),1);
        transform.updateMatrix();
        batch.setMatrixAt(i,transform.matrix);
        batch.setColorAt(i++,c);
      }
    }
    parent.add(batch);
    // Feathered contact under trees where the camera's shadow map cannot reach.
    const contact=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),
      new T.ShaderMaterial({
        transparent:true,depthWrite:false,
        vertexShader:'varying vec2 mask; void main(){mask=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
        fragmentShader:'varying vec2 mask; void main(){float d=dot(mask,mask);gl_FragColor=vec4(.16,.102,.082,.185*max(0.,1.-d)*(1.-smoothstep(.5,1.,d)));}'
      }),trees.length);
    let count=0;
    for(const {x,z,h,y} of trees){
      if(y>0 || h<4 || profile.heightAt(x,z)<-.1)continue;
      transform.position.set(x+h*.067,.061,z+h*.28);
      transform.scale.set(h*.59,1,h*1.31);
      transform.rotation.set(0,.24,0);
      transform.updateMatrix();
      contact.setMatrixAt(count++,transform.matrix);
    }
    contact.count=count;
    parent.add(contact);
  });
  const rockMat=new T.MeshStandardMaterial({map:texture('rock_face_03'),roughness:.95});
  rockMat.onBeforeCompile=shader=>{
    shader.vertexShader='varying float elevation;\n'+shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n elevation=(modelMatrix*instanceMatrix*vec4(transformed,1.)).y;');
    shader.fragmentShader='varying float elevation;\n'+valleyHaze(shader.fragmentShader,'elevation');
  };
  const rockMesh=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),rockMat,rocks.length);
  rocks.forEach(({x,z,y,scale},i)=>{
    transform.position.set(x,y-.10*scale,z);
    transform.scale.set(scale,.48*scale,.71*scale);
    transform.rotation.set(random()*.75,random()*6,random()*.33);
    transform.updateMatrix();
    rockMesh.setMatrixAt(i,transform.matrix);
    rockMesh.setColorAt(i,c.setScalar(.48+random()*.57));
  });
  rockMesh.receiveShadow=true;
  parent.add(rockMesh);
}

// Bent tapered blades are real geometry. Move the tips with wind; roots never
// slide. Triangles, density and travel are bounded independently of valley size.
function tuftGeometry(seed) {
  const random=seedStream(seed),vertices=[],indices=[],colors=[];
  for(let k=0;k<12;k++){
    const r=random()*.19, a=random()*Math.PI*2;
    const x=Math.cos(a)*r,z=Math.sin(a)*r;
    const h=.42+random()*.65;
    const bend=(.07+random()*.42)*h,thick=.006+random()*.011;
    const axis=a+random()*1.34;
    const blade=.5+random()*.69;
    const base=vertices.length/3;
    for(let j=0;j<4;j++){
      const t=j/3, w=thick*(1-t*t*.98);
      const dev=bend*t*t;
      const y=t*h-.38*dev;
      for(const side of [-1,1]){
        vertices.push(x+Math.cos(a)*dev+side*Math.sin(axis)*w,y,z+Math.sin(a)*dev-side*Math.cos(axis)*w);
        const tint=(.165+Math.pow(t,.8)*.94)*blade;
        colors.push(tint,tint*(.78+.15*t),tint*(.52+.45*t));
      }
      const v=base+j*2;
      if(j>0)indices.push(v-2,v-1,v,v,v-1,v+1);
    }
    if(k%4===0){
      const tip=vertices.length/3;
      for(let i=0;i<3;i++){
        const t=i*.083;
        const w=i===2?.001:.008;
        for(const side of [-1,1]){
          vertices.push(x+Math.cos(a)*(bend+t*bend*1.6)+side*w,h-.38*bend+t,z+Math.sin(a)*(bend+t*bend*1.6)+side*w*.45);
          colors.push(1.43,1.24,1.15);
        }
      }
      indices.push(tip,tip+1,tip+2,tip+2,tip+1,tip+3,tip+2,tip+3,tip+4,tip+4,tip+3,tip+5);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
export function plantMeadow(scene,profile,fieldAt) {
  const clock={value:0};
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  material.onBeforeCompile=shader=>{
    shader.uniforms.breeze=clock;
    shader.uniforms.valleySun={value:sunDirection};
    shader.vertexShader='uniform float breeze; varying float bladeTip;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 root=instanceMatrix[3].xyz;
      float gust=.047*sin(root.x*.87+root.z*.55+breeze*1.94)+.029*sin(root.x*1.84-breeze*2.12);
      bladeTip=position.y;
      vec2 sway=vec2(.085+gust, .43*gust)*position.y*position.y;
      transformed+=vec3(dot(normalize(instanceMatrix[0].xz),sway),0.,dot(normalize(instanceMatrix[2].xz),sway));
    `);
    // Reuse the sun visibility sampled for the Lambert pass for transmission.
    const lights=T.ShaderChunk.lights_fragment_begin.replace(
      /directLight\.color \*= (.*getShadow\( directionalShadowMap.*);/,
      'dapple = $1; directLight.color *= dapple;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_begin>', 'float dapple=1.;\n'+lights);
    shader.fragmentShader='varying float bladeTip; uniform vec3 valleySun;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float scatter=pow(max(dot(normalize(vViewPosition),-mat3(viewMatrix)*valleySun),0.),4.);
      float transmit=clamp(.83-abs(dot(normalize(normal),mat3(viewMatrix)*valleySun)),.0,1.);
      outgoingLight*=mix(vec3(.48,.56,.87),vec3(.91,.85,.82),dapple);
      outgoingLight+=diffuseColor.rgb*vec3(1.23,.86,.48)*(.21+1.57*transmit)*(.15+scatter)*min(bladeTip*1.73,1.)*dapple;
      #include <opaque_fragment>
    `);
  };
  const geo=tuftGeometry(799),o=new T.Object3D(),color=new T.Color(),sage=new T.Color(0x748043);
  const sward=new T.PlaneGeometry(1,1,1,2).translate(0,.398,0);
  const fescue=new T.MeshBasicMaterial({map:texture('sedges'),side:T.DoubleSide,alphaTest:.32});
  fescue.onBeforeCompile=shader=>{
    shader.uniforms.breeze=clock;
    shader.vertexShader='uniform float breeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec2 root=instanceMatrix[3].xz;
      transformed.x+=position.y*position.y*.045*sin(dot(root,vec2(.87,.55))+breeze*1.94);
    `);
  };
  const edgeGeo=new T.PlaneGeometry(1,1).translate(0,.406,0);
  const shore=new T.InstancedMesh(edgeGeo,fescue,7600);
  let used=0;
  const rand=seedStream(1573);
  for(let k=0;k<7600;k++){
    const z=-256+rand()*222, side=rand()<.56?1:-1;
    const x=profile.riverX(z)+side*(profile.riverWidth(z)+7.4+rand()*15.4);
    const y=profile.heightAt(x,z);
    if(y<-.80||y>1 || (side===1 && z>-124 && z<-111 && x>-162))continue;
    const scale=.7+rand()**2*1.38;
    o.position.set(x,y-.067,z);o.scale.set(scale*1.9,scale,1);
    o.rotation.set(0,rand()*3.142,0);o.updateMatrix();
    shore.setMatrixAt(used,o.matrix);
    color.setRGB(1.98+rand()*1.6,1.35+rand()*.92,.82);
    shore.setColorAt(used++,color);
  }
  shore.count=used;
  shore.name='Rushes along the river';
  scene.add(shore);
  // Carry the meadow through to the treeline past the individual blades.
  const margin=new T.InstancedMesh(edgeGeo,fescue,6200);
  let clumps=0;
  for(let k=0;k<6200;k++) {
    const x=-144+rand()*72,z=-176+rand()*93;
    if(Math.hypot((x+144)/72,(z+129)/48)>.59+.43*rand()+.07*Math.cos(z*.33))continue;
    if(x>-125&&fieldAt(x,z))continue;
    if(x<-139&&z>-125&&z<-108)continue;
    const y=profile.heightAt(x,z),scale=.47+rand()*.74;
    o.position.set(x,y-.04,z);
    o.scale.set(2.4*scale,.92*scale,1);
    o.rotation.set(0,rand()*Math.PI,0);
    o.updateMatrix();
    margin.setMatrixAt(clumps,o.matrix);
    margin.setColorAt(clumps++,color.setRGB(2.6+rand()*1.4,1.68+rand()*.87,.87));
  }
  margin.count=clumps;
  scene.add(margin);
  const tiles=new Map();
  const span=11;
  function tile(i,j) {
    const random=seedStream((i*1231^j*1423)+501);
    const count=1110;
    const underbrush=new T.InstancedMesh(sward,fescue,count);
    let m=0;
    const grass=new T.InstancedMesh(geo,material,count);
    grass.name='Wind • sunlit meadow';
    grass.receiveShadow=true;
    let n=0;
    for(let k=0;k<count;k++){
      const x=(i+random())*span,z=(j+random())*span;
      if(Math.abs(x+152)<4.7&&Math.abs(z+118)<5) continue;
      if(x>-159&&x<-156&&Math.abs(z+118)<5.25)continue;
      if(x>-129&&Math.abs(z-profile.roadCenter(x))<4.6)continue;
      if(Math.abs(x-72)<18.3 && Math.abs(z-23.84)<14)continue;
      if(x>-160&&x<-143&&z>-119&&z<1&&Math.abs(x+147.5+5*Math.sin(z*.036))<1.33)continue;
      const y=profile.heightAt(x,z);
      if(y<-.63 || y>21)continue;
      const field= x>-127 && x<127 && z<0 && fieldAt(x,z);
      if(field && random()<.6)continue;
      const wet=.5+.5*Math.sin(.401*x-.203*z+Math.sin(x*.74))*Math.cos(z*.33);
      const size=field ? .105 : .4+.54*wet+.28*random();
      o.position.set(x,y+(field?.035:-.036),z);
      o.scale.set(.83+random()*.51,size*(.63+.58*random()),.88+random()*.38);
      o.rotation.set(0,random()*6.28,0);
      o.updateMatrix();
      color.setHex(field?0x9d9a4b:0xc49354).lerp(sage,wet*.69).multiplyScalar(.63+.57*random());
      grass.setMatrixAt(n,o.matrix);grass.setColorAt(n++,color);
      if(!field && k%2===0) {
        o.scale.set(.89+size,size*.8+.09,1);
        o.position.y=y-.023;
        o.updateMatrix();
        underbrush.setMatrixAt(m,o.matrix);
        color.setRGB(3.81+1.07*wet,1.96+1.0*wet,.79+.42*wet);
        underbrush.setColorAt(m++,color);
      }
    }
    grass.userData.bladeCount=n;
    grass.count=n;
    grass.computeBoundingSphere();
    underbrush.count=m;
    underbrush.computeBoundingSphere();
    grass.add(underbrush);
    return grass;
  }
  let old=''
  return (eye,time)=>{
    clock.value=time*.001;
    const x=Math.floor(eye.x/span),z=Math.floor(eye.z/span);
    const close=eye.y<20;
    margin.visible=eye.y<58;
    const cell=close?x+','+z:'far';
    if(cell===old)return;
    old=cell;
    for(const [key,item] of tiles){
      if(close&&Math.abs(x-item.i)<=2&&Math.abs(z-item.j)<=2)continue;
      scene.remove(item.grass);
      item.grass.children[0].dispose();
      item.grass.dispose();
      tiles.delete(key);
    }
    if(close)for(let i=x-2;i<=x+2;i++)for(let j=z-2;j<=z+2;j++){
      const key=i+','+j;
      if(!tiles.has(key)) {
        const grass=tile(i,j);
        tiles.set(key,{i,j,grass});
        scene.add(grass);
      }
      // Random placement makes each prefix a uniform sample. Keep every blade
      // around the lens and let the baked understory take over farther away.
      const {grass}=tiles.get(key);
      const ring=Math.max(Math.abs(x-i),Math.abs(z-j));
      grass.count=Math.ceil(grass.userData.bladeCount*[1,.57,.1][ring]);
    }
  };
}
