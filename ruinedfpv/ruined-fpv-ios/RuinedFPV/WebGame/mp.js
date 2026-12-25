// SESH NIGHT CITY MULTIPLAYER - lobby with a 5-character code (same PeerJS host-relay pattern as Ruined: Fight),
// free flight together, and laser tag. Everything here is an addition: single player SESH is untouched.
export function createMP(A){
const {THREE,scene,camera,fl,P,V,Q,S,input,LZ,say,OFF,SPOTS,faceYaw,H,spawn,droneMesh}=A;
const $=s=>document.querySelector(s);
const NET={active:false,isHost:false,peer:null,id:null,code:'',conns:{},hostConn:null,players:[],mode:'free',fill:false,diff:'normal',started:false,acc:0,gone:false};
const CODECH='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',MAXP=5,PREFIX='seshnc-';   // SESH-specific ids, never collide with Ruined: Fight's rfight-
const COLORS=[0x35e6ff,0xff3fd0,0xffb020,0x38ff9c,0xb57cff];
const lbEl=$('#lobby'),hud=$('#mpHud');
const lbMsg=t=>{$('#lbMsg').textContent=t};
const esc=s=>String(s).replace(/[&<>"]/g,'');
function netSend(c,msg){try{if(c&&c.open)c.send(msg)}catch(e){}}
function netCast(msg,except){for(const id in NET.conns)if(id!==except)netSend(NET.conns[id],msg)}
const clear=c=>c&&!(c.dataChannel&&c.dataChannel.bufferedAmount>32000);

/* ---------- lobby UI ---------- */
function renderLobby(){
 lbEl.classList.add('on');$('#start').style.display='none';
 $('#lbCode').textContent=NET.code||'-----';
 const nb=lobbyBotCount();
 $('#lbList').innerHTML=NET.players.map((p,i)=>'<div class="lp'+(p.id===NET.id?' me':'')+'"><i></i><b>'+esc(p.name)+(p.id===NET.id?' (YOU)':'')+'</b><u>'+(i===0?'HOST':'READY')+'</u></div>').join('')
  +Array.from({length:nb},(_,k)=>'<div class="lp bot"><i></i><b>BOT '+(k+1)+'</b><u>'+NET.diff.toUpperCase()+'</u></div>').join('');
 $('#lbFree').classList.toggle('sel',NET.mode==='free');$('#lbTag').classList.toggle('sel',NET.mode==='tag');
 for(const id of ['#lbFree','#lbTag','#lbStart'])$(id).style.display=NET.isHost?'':'none';
 $('#lbBots').classList.toggle('on',NET.mode==='tag');   // bots: Laser Tag only
 $('#lbFill').style.display=NET.isHost?'':'none';$('#lbFill').textContent='FILL WITH BOTS: '+(NET.fill?'ON':'OFF');$('#lbFill').classList.toggle('sel',NET.fill);
 for(const [id,d] of [['#lbDEasy','easy'],['#lbDNorm','normal'],['#lbDHard','hard']]){$(id).style.display=NET.isHost?'':'none';$(id).classList.toggle('sel',NET.diff===d)}
 lbMsg(NET.isHost?'PICK FREE FLIGHT OR LASER TAG, THEN PRESS START':'WAITING FOR THE HOST TO START');
}
function lobbyBotCount(){return NET.mode==='tag'&&NET.fill?Math.max(0,MAXP-NET.players.length):0}
function lobbyBroadcast(){netCast({t:'lobby',players:NET.players,mode:NET.mode,off:OFF,fill:NET.fill,diff:NET.diff});renderLobby()}
function toMenu(){lbEl.classList.remove('on');$('#start').style.display=''}
function netLeave(){
 try{for(const id in NET.conns)NET.conns[id].close();if(NET.hostConn)NET.hostConn.close();if(NET.peer)NET.peer.destroy()}catch(e){}
 Object.assign(NET,{active:false,isHost:false,peer:null,id:null,code:'',conns:{},hostConn:null,players:[],started:false,gone:false});
 if(MP.active)endMatch();
 lbEl.classList.remove('on');
}
function netCreate(){
 if(typeof Peer==='undefined'){say('MULTIPLAYER NEEDS INTERNET');return}
 if(NET.peer)netLeave();
 const code=Array.from({length:5},()=>CODECH[Math.floor(Math.random()*CODECH.length)]).join('');
 lbEl.classList.add('on');$('#start').style.display='none';$('#lbCode').textContent=code;lbMsg('CREATING...');
 const peer=new Peer(PREFIX+code,{debug:0});NET.peer=peer;
 peer.on('error',e=>{if(e.type==='unavailable-id'){peer.destroy();netCreate()}else lbMsg('ERROR: '+e.type)});
 peer.on('open',id=>{Object.assign(NET,{active:true,isHost:true,id,code,players:[{id,name:'PLAYER 1'}],conns:{},started:false,mode:'free',fill:false,diff:'normal'});renderLobby()});
 peer.on('connection',c=>{
  c.on('open',()=>{
   if(NET.players.length>=MAXP){netSend(c,{t:'full'});setTimeout(()=>c.close(),300);return}
   if(NET.started){netSend(c,{t:'full',why:'started'});setTimeout(()=>c.close(),300);return}
   NET.conns[c.peer]=c;NET.players.push({id:c.peer,name:'PLAYER '+(NET.players.length+1)});netSend(c,{t:'welcome',code,off:OFF});lobbyBroadcast();
  });
  c.on('data',d=>hostData(c,d));
  c.on('close',()=>{
   delete NET.conns[c.peer];const i=NET.players.findIndex(p=>p.id===c.peer);
   if(i>0){NET.players.splice(i,1);if(!NET.started)NET.players.forEach((p,k)=>p.name='PLAYER '+(k+1))}
   if(NET.started){const r=MP.rem.get(c.peer);if(r){say(r.name+' LEFT');removeRemote(c.peer)}netCast({t:'left',id:c.peer})}
   else lobbyBroadcast();
  });
 });
}
function netJoin(code){
 if(typeof Peer==='undefined'){say('MULTIPLAYER NEEDS INTERNET');return}
 code=String(code||'').toUpperCase().trim();if(code.length!==5){say('ENTER THE 5 CHARACTER CODE');return}
 if(NET.peer)netLeave();
 lbEl.classList.add('on');$('#start').style.display='none';$('#lbCode').textContent=code;lbMsg('JOINING '+code+'...');
 const peer=new Peer({debug:0});NET.peer=peer;let opened=false;
 peer.on('error',e=>{lbMsg(e.type==='peer-unavailable'?'NO LOBBY WITH THAT CODE':'ERROR: '+e.type);setTimeout(()=>{if(!opened){netLeave();toMenu()}},1800)});
 peer.on('open',id=>{
  const c=peer.connect(PREFIX+code,{reliable:true});NET.hostConn=c;
  c.on('open',()=>{opened=true;Object.assign(NET,{active:true,isHost:false,id,code,started:false});lbMsg('CONNECTED')});
  c.on('data',d=>clientData(d));
  c.on('close',()=>{if(NET.active){const was=MP.active;netLeave();if(was)showMenuAfter();else toMenu();say('HOST LEFT')}});
 });
}
// the city layout depends on the building offset in the URL (#off=N). If the host has a different offset, reload with the host's so everyone sees the same city.
function matchCity(off,code){
 off=Math.max(0,Math.min(14,+off||0));
 if(off===OFF)return true;
 try{sessionStorage.setItem('seshMpRejoin',code)}catch(e){}
 location.hash='off='+off;location.reload();return false;
}
function clientData(d){
 try{
  if(!d||typeof d!=='object')return;
  if(d.t==='welcome'){matchCity(d.off,NET.code)}
  else if(d.t==='full'){lbMsg(d.why==='started'?'THAT MATCH ALREADY STARTED':'LOBBY IS FULL');setTimeout(()=>{netLeave();toMenu()},1500)}
  else if(d.t==='lobby'){if(!matchCity(d.off,NET.code))return;NET.players=(Array.isArray(d.players)?d.players:[]).slice(0,MAXP).map(p=>({id:String(p&&p.id),name:String(p&&p.name||'PLAYER').slice(0,16)}));NET.mode=d.mode==='tag'?'tag':'free';NET.fill=!!d.fill;NET.diff=['easy','normal','hard'].includes(d.diff)?d.diff:'normal';renderLobby()}
  else if(d.t==='start'){if(!matchCity(d.off,NET.code))return;beginMatch(d)}
  else if(d.t==='sts'){for(const a of d.a||[])applyState(a)}
  else if(d.t==='shot')showShot(d)
  else if(d.t==='tag')onTag(d)
  else if(d.t==='left'){const r=MP.rem.get(d.id);if(r){say(r.name+' LEFT');removeRemote(d.id)}}
 }catch(e){console.warn('mp',e)}
}
function hostData(c,d){
 try{
  if(!d||typeof d!=='object')return;
  if(d.t==='st'){d.id=c.peer;applyState(d);netCast({t:'sts',a:[d]},c.peer)}
  else if(d.t==='shot'){d.id=c.peer;showShot(d);netCast(d,c.peer)}
  else if(d.t==='hit'){d.from=c.peer;resolveHit(d)}
  else if(d.t==='tag'){ /* clients never send tags */ }
 }catch(e){console.warn('mp',e)}
}

/* ---------- match ---------- */
const MP={active:false,mode:'free',rem:new Map(),bolts:[],score:new Map(),prot:0,lastTagBy:new Map(),acc:0,hudT:0,hits:new Map(),meHits:0,meDead:false,wasHidden:false,bots:[],diff:'normal'};
const MOD=A.MOD||{laserTrail:0,droneTrail:0};
const tagOn=()=>MP.active&&MP.mode==='tag';
function netStart(){
 if(!NET.isHost)return;
 const players=NET.players.map(p=>({id:p.id,name:p.name}));
 for(let k=0;k<lobbyBotCount();k++)players.push({id:'bot'+(k+1),name:'BOT '+(k+1),bot:1});
 const d={t:'start',mode:NET.mode,off:OFF,players,diff:NET.diff};
 NET.started=true;netCast(d);beginMatch(d);
}
function beginMatch(d){
 NET.started=true;
 MP.active=true;MP.mode=d.mode==='tag'?'tag':'free';MP.score=new Map();MP.prot=0;
 MP.diff=['easy','normal','hard'].includes(d.diff)?d.diff:'normal';MP.hits=new Map();MP.meHits=0;MP.meDead=false;MP.wasHidden=false;clearFlash();drawX();
 for(const id of [...MP.rem.keys()])removeRemote(id);
 const players=(d.players||[]).slice(0,MAXP);
 players.forEach((p,i)=>{MP.score.set(p.id,0);MP.hits.set(p.id,0);if(p.id!==NET.id)addRemote(p.id,p.name,i,!!p.bot)});
 if(NET.isHost)setupBots(players);
 MP.players=players;
 lbEl.classList.remove('on');
 if(LZ.on)stopLaser();
 A.begin();
 document.body.classList.add('mp');
 // everyone starts at the intersection, lined up side by side
 const s=SPOTS[0],slot=Math.max(0,players.findIndex(p=>p.id===NET.id)),k=slot-(players.length-1)/2;
 const rx=Math.cos(s.yaw),rz=-Math.sin(s.yaw);
 fl.armed=false;spawn(s.x+rx*k*3,s.z+rz*k*3,s.yaw);P.y=H(P.x,P.z)+.8;
 if(MP.mode==='tag'){lzXShow(true);if(TOUCHY)lzBtnShow(true);hud.style.display='block'}
 else hud.style.display='block';
 say(MP.mode==='tag'?'LASER TAG - HIT THE OTHER DRONES. R2, F OR FIRE TO SHOOT':'FREE FLIGHT WITH FRIENDS - ARM AND FLY',3600);
 updateHud();
}
function endMatch(){
 MP.active=false;for(const id of [...MP.rem.keys()])removeRemote(id);
 for(const b of MP.bolts)scene.remove(b.m);MP.bolts=[];for(const r of MP.rem.values())dropTrail(r.trail);
 hud.style.display='none';lzXShow(false);lzBtnShow(false);document.body.classList.remove('mp');MP.bots=[];clearFlash();drawX();tmEl.style.display='none';
}
function showMenuAfter(){endMatch();location.reload()}

/* laser run's crosshair and FIRE button are reused for laser tag */
const lzEls=[...document.body.children].filter(e=>e.tagName==='DIV'&&(e.textContent==='FIRE'||(e.style.width==='26px'&&e.style.borderRadius==='50%')));
const lzBtnEl=lzEls.find(e=>e.textContent==='FIRE'),lzXEl=lzEls.find(e=>e!==lzBtnEl);
const TOUCHY=('ontouchstart' in window)||navigator.maxTouchPoints>0;
function lzXShow(v){if(lzXEl)lzXEl.style.display=v?'block':'none'}
function lzBtnShow(v){if(lzBtnEl)lzBtnEl.style.display=v?'flex':'none'}
if(lzBtnEl)lzBtnEl.addEventListener('touchstart',()=>{if(tagOn())LZ.req=true},{passive:true});

/* ---------- remote drones (visible; the local first-person drone stays invisible) ---------- */
function label(text,color){
 const c=document.createElement('canvas');c.width=256;c.height=64;const g=c.getContext('2d');
 g.font='bold 40px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';g.lineWidth=8;g.strokeStyle='#000';g.strokeText(text,128,32);g.fillStyle='#'+color.toString(16).padStart(6,'0');g.fillText(text,128,32);
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,depthTest:false,transparent:true}));s.scale.set(2.4,.6,1);s.position.y=.75;s.renderOrder=20;return s;
}
function addRemote(id,name,i,bot){
 const col=COLORS[i%COLORS.length],g=new THREE.Group();
 const body=new THREE.MeshStandardMaterial({color:0x15151c,roughness:.5,metalness:.3});
 const neon=new THREE.MeshBasicMaterial({color:new THREE.Color(col).multiplyScalar(3)});
 g.add(new THREE.Mesh(new THREE.BoxGeometry(.16,.06,.26),body));
 for(const sx of[-1,1])for(const sz of[-1,1]){
  const arm=new THREE.Mesh(new THREE.BoxGeometry(.2,.018,.022),body);arm.position.set(sx*.1,0,sz*.1);arm.rotation.y=sx*sz*.78;g.add(arm);
  const pr=new THREE.Mesh(new THREE.CylinderGeometry(.085,.085,.006,14),new THREE.MeshBasicMaterial({color:0x9fe8ff,transparent:true,opacity:.45}));pr.position.set(sx*.15,.018,sz*.15);g.add(pr);
  const led=new THREE.Mesh(new THREE.SphereGeometry(.028,8,6),neon);led.position.set(sx*.15,-.02,sz*.15);g.add(led)}
 const nose=new THREE.Mesh(new THREE.BoxGeometry(.06,.02,.05),neon);nose.position.set(0,.035,-.12);g.add(nose);   // front marker
 g.add(label(name,col));
 g.visible=false;scene.add(g);
 MP.rem.set(id,{id,name,g,i,bot:!!bot,tp:new THREE.Vector3(),tq:new THREE.Quaternion(),has:false,vis:true,prot:0,trail:makeTrail(col)});
 g.userData.col=col;
}
function removeRemote(id){const r=MP.rem.get(id);if(!r)return;scene.remove(r.g);dropTrail(r.trail);MP.rem.delete(id);updateHud()}
function myName(){const p=(MP.players||NET.players).find(p=>p.id===NET.id);return p?p.name:'YOU'}
function applyState(a){
 if(!a||a.id===NET.id)return;
 let r=MP.rem.get(a.id);if(!r){if(!MP.active)return;const pi=(MP.players||[]).findIndex(p=>p.id===a.id);addRemote(a.id,String(a.n||'PLAYER'),pi>=0?pi:MP.rem.size+1,!!a.bot);r=MP.rem.get(a.id)}
 r.tp.set(+a.x||0,+a.y||0,+a.z||0);r.tq.set(+a.qx||0,+a.qy||0,+a.qz||0,a.qw==null?1:+a.qw).normalize();
 if(!r.has){r.g.position.copy(r.tp);r.g.quaternion.copy(r.tq);r.has=true}
 r.vis=a.v!==0;r.prot=a.p?1:0;
 if(typeof a.sc==='number')MP.score.set(a.id,a.sc);
}
function packMe(){
 const v=droneMesh.visible&&!(MP.prot>0)?1:(droneMesh.visible?1:0);
 return{t:'st',id:NET.id,n:myName(),x:+P.x.toFixed(2),y:+P.y.toFixed(2),z:+P.z.toFixed(2),qx:+Q.x.toFixed(3),qy:+Q.y.toFixed(3),qz:+Q.z.toFixed(3),qw:+Q.w.toFixed(3),v,p:MP.prot>0?1:0,sc:MP.score.get(NET.id)||0};
}

/* ---------- trails (Mod menu sliders: MOD.laserTrail, MOD.droneTrail, 0..1) ---------- */
const trailGeo=new THREE.CylinderGeometry(.05,.012,1,6,1,true).rotateX(Math.PI/2).translate(0,0,-.5);   // unit length, starts at the bolt and runs back along -z (behind it)
function makeShotTrail(col){const m=new THREE.Mesh(trailGeo,new THREE.MeshBasicMaterial({color:new THREE.Color(col).multiplyScalar(2.2),transparent:true,opacity:.55,depthWrite:false,blending:THREE.AdditiveBlending}));m.visible=false;return m}
const DTN=28;
function makeTrail(col){
 const g=new THREE.BufferGeometry(),pos=new Float32Array(DTN*3),cl=new Float32Array(DTN*3),c=new THREE.Color(col);
 for(let i=0;i<DTN;i++){const f=1-i/(DTN-1);cl[i*3]=c.r*f;cl[i*3+1]=c.g*f;cl[i*3+2]=c.b*f}
 g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('color',new THREE.BufferAttribute(cl,3));
 const l=new THREE.Line(g,new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.85,depthWrite:false,blending:THREE.AdditiveBlending}));
 l.frustumCulled=false;l.visible=false;scene.add(l);return{l,pts:[],n:0};
}
function pushTrail(t,p,vis){
 const k=MOD.droneTrail||0,want=k<=0?0:Math.round(3+k*(DTN-3));
 if(!vis||want<2){t.pts.length=0;t.l.visible=false;return}
 const last=t.pts[0];if(!last||last.distanceTo(p)>.12)t.pts.unshift(p.clone());
 while(t.pts.length>want)t.pts.pop();
 const a=t.l.geometry.attributes.position,n=t.pts.length;
 for(let i=0;i<DTN;i++){const q=t.pts[Math.min(i,n-1)]||p;a.setXYZ(i,q.x,q.y,q.z)}
 a.needsUpdate=true;t.l.visible=n>1;
}
function dropTrail(t){if(t){scene.remove(t.l);t.l.geometry.dispose();t.l.material.dispose()}}

/* ---------- laser tag X marks + tagged edge flash ---------- */
const tagXEl=$('#tagX'),flashEl=$('#tagFlash');let flashT=0;
function drawX(){if(!tagXEl)return;tagXEl.classList.toggle('on',tagOn());[...tagXEl.children].forEach((x,i)=>x.classList.toggle('hit',i<MP.meHits))}
function colorOf(id){const i=(MP.players||[]).findIndex(p=>p.id===id);return COLORS[(i<0?0:i)%COLORS.length]}
const css=c=>'#'+c.toString(16).padStart(6,'0');
function tagFlash(col){if(!flashEl)return;const c=css(col);
 flashEl.style.boxShadow='inset 90px 0 70px -30px '+c+', inset -90px 0 70px -30px '+c+', inset 0 -110px 80px -30px '+c;
 flashEl.style.transition='none';flashEl.style.opacity=1;flashT=.9}
function clearFlash(){if(flashEl)flashEl.style.opacity=0;flashT=0}

/* ---------- laser tag ---------- */
const fw=new THREE.Vector3(),Z=new THREE.Vector3(0,0,1),bA=new THREE.Vector3(),bB=new THREE.Vector3();
let cool=0;
function fire(){
 if(cool>0||!A.started||!droneMesh.visible)return;
 cool=.3;fw.set(0,0,-1).applyQuaternion(camera.quaternion);
 const st=new THREE.Vector3().copy(camera.position).addScaledVector(fw,1.2);
 const vel=new THREE.Vector3().copy(fw).multiplyScalar(120).add(V);
 spawnBolt(st,fw,vel,NET.id);A.lzZap();
 const m={t:'shot',id:NET.id,o:st.toArray().map(v=>+v.toFixed(2)),d:fw.toArray().map(v=>+v.toFixed(3)),v:vel.toArray().map(v=>+v.toFixed(1))};
 if(NET.isHost)netCast(m);else netSend(NET.hostConn,m);
}
function spawnBolt(o,d,v,owner){
 const m=new THREE.Mesh(A.lzBoltGeo,A.lzBoltMat);m.quaternion.setFromUnitVectors(Z,d);m.position.copy(o);scene.add(m);
 const tr=makeShotTrail(colorOf(owner));m.add(tr);
 MP.bolts.push({m,tr,v:v.clone(),l:2.6,owner});
}
function showShot(d){if(!MP.active||d.id===NET.id)return;const o=new THREE.Vector3().fromArray(d.o),f=new THREE.Vector3().fromArray(d.d).normalize(),v=new THREE.Vector3().fromArray(d.v);spawnBolt(o,f,v,d.id)}
function updBolts(dt){
 cool-=dt;
 for(let i=MP.bolts.length-1;i>=0;i--){const b=MP.bolts[i];bA.copy(b.m.position);b.m.position.addScaledVector(b.v,dt);bB.copy(b.m.position);b.l-=dt;
  let used=false;
  if(tagOn()&&b.owner===NET.id){ // the shooter checks its own bolts against the drones it sees
   for(const r of MP.rem.values()){if(!r.has||!r.vis||r.prot)continue;
    const ab=bB.clone().sub(bA),ac=r.g.position.clone().sub(bA),L2=ab.lengthSq()||1e-6,k=Math.max(0,Math.min(1,ac.dot(ab)/L2)),cp=bA.clone().addScaledVector(ab,k);
    if(cp.distanceTo(r.g.position)<1.1){used=true;claimHit(r.id);break}}
  }
  if(A.solid&&b.owner&&String(b.owner).startsWith('bot')&&A.solid(b.m.position.x,b.m.position.y,b.m.position.z,.1))used=true;   // bot shots stop on buildings
  if(b.tr){const k=MOD.laserTrail||0;b.tr.visible=k>0;if(k>0){const len=.5+k*14;b.tr.scale.set(1,1,len);b.tr.position.z=-1.2}}
  if(used||b.l<=0||b.m.position.y<-5){scene.remove(b.m);if(b.tr)b.tr.material.dispose();MP.bolts.splice(i,1)}}
 if(NET.isHost&&tagOn())hostBotBoltHits();
}
function claimHit(to){const m={t:'hit',from:NET.id,to};if(NET.isHost)resolveHit(m);else netSend(NET.hostConn,m)}
const now=()=>performance.now()/1000;
const isBot=id=>String(id).startsWith('bot');
function resolveHit(d){ // host only: score it and tell everyone. Laser Tag always takes 3 tags to blow up
 if(!NET.isHost||!tagOn()||d.from===d.to)return;
 const t=now(),last=MP.lastTagBy.get(d.to)||-99;if(t-last<2.2)return;MP.lastTagBy.set(d.to,t);
 MP.score.set(d.from,(MP.score.get(d.from)||0)+1);
 const n=(MP.hits.get(d.to)||0)+1,boom=n>=3?1:0;MP.hits.set(d.to,boom?0:n);
 const m={t:'tag',from:d.from,to:d.to,n,boom,scores:[...MP.score.entries()]};
 netCast(m);onTag(m);
}
const TAGBS=2;   // Laser Tag boom: bigger plasma blast (2x radius). Crash explosions in single player stay the old size
function onTag(d){
 if(!MP.active)return;
 if(Array.isArray(d.scores))for(const [id,s] of d.scores)MP.score.set(id,s);
 const n=Math.max(1,Math.min(3,+d.n||1)),boom=!!d.boom;
 MP.hits.set(d.to,boom?0:n);
 const fromN=d.from===NET.id?'YOU':(MP.rem.get(d.from)||{}).name||'SOMEONE';
 if(d.to===NET.id){
  // the tagged drone: 3 tags blow it up, no matter the TUNE Damage strength. The edge flash replaces the old "TAGGED BY" text
  MP.prot=2.4;MP.meHits=boom?3:n;drawX();
  tagFlash(colorOf(d.from));
  if(boom&&droneMesh.visible){MP.meDead=true;A.explode(P.x,P.y,P.z,TAGBS)}
  else A.boom(Math.hypot(V.length(),6));
 }else{
  const r=MP.rem.get(d.to);
  if(r&&boom){A.showBoom(r.g.position.x,r.g.position.y,r.g.position.z,TAGBS)}
  if(r&&r.bot&&boom){const bb=MP.bots.find(x=>x.id===d.to);if(bb)bb.dead=now()+1.7}
  say(fromN+' TAGGED '+(r?r.name:'A DRONE')+(boom?' - BOOM':'  ('+n+'/3)'),1600);
  if(d.from===NET.id)A.lzPing();
 }
 updateHud();
}
function updateHud(){
 if(!MP.active)return;
 const rows=[...(MP.players||[])].map(p=>({id:p.id,name:p.id===NET.id?p.name+' (YOU)':p.name,s:MP.score.get(p.id)||0}));
 if(MP.mode==='tag'){rows.sort((a,b)=>b.s-a.s);hud.textContent='LASER TAG   LOBBY '+NET.code+'\n'+rows.map(r=>r.name+'  '+r.s).join('    ')}
 else hud.textContent='FREE FLIGHT   LOBBY '+NET.code+'   '+(MP.rem.size+1)+' PILOTS';
}

/* ---------- closest target marker (Laser Tag): small red triangle on the HUD ---------- */
const tmEl=document.createElement('div');tmEl.id='tgtTri';
tmEl.style.cssText='position:fixed;left:0;top:0;width:0;height:0;z-index:15;pointer-events:none;display:none;border-left:9px solid transparent;border-right:9px solid transparent;border-top:15px solid #ff2a2a;filter:drop-shadow(0 0 4px #ff2020) drop-shadow(0 0 1px #000)';
document.body.appendChild(tmEl);
const tmP=new THREE.Vector3(),tmC=new THREE.Vector3(),tmInv=new THREE.Matrix4();
function updTargetMark(){
 let best=null,bd=1e9;
 if(tagOn())for(const r of MP.rem.values()){if(!r.has||!r.vis)continue;const d=r.g.position.distanceTo(P);if(d<bd){bd=d;best=r}}
 if(!best){tmEl.style.display='none';return}
 camera.updateMatrixWorld();tmInv.copy(camera.matrixWorld).invert();
 tmC.copy(best.g.position).applyMatrix4(tmInv);          // camera space: looks down -z
 tmP.copy(best.g.position).project(camera);
 const W=innerWidth,Hh=innerHeight,behind=tmC.z>=-camera.near;
 const sx=(tmP.x*.5+.5)*W,sy=(-tmP.y*.5+.5)*Hh,m=18;
 tmEl.style.display='block';
 if(!behind&&sx>=m&&sx<=W-m&&sy>=m&&sy<=Hh-m){          // on screen: just above the target, pointing down at it
  tmEl.style.left=(sx-9)+'px';tmEl.style.top=(sy-30)+'px';tmEl.style.transform='none';return}
 let dx=tmC.x,dy=-tmC.y;                                  // off screen or behind: edge of the screen, pointing toward it
 if(Math.hypot(dx,dy)<1e-4){dx=0;dy=1}
 const cx=W/2,cy=Hh/2,hw=Math.max(10,cx-m-10),hh=Math.max(10,cy-m-10),k=1/Math.max(Math.abs(dx)/hw,Math.abs(dy)/hh);
 const ex=cx+dx*k,ey=cy+dy*k;
 tmEl.style.left=(ex-9)+'px';tmEl.style.top=(ey-7.5)+'px';
 tmEl.style.transform='rotate('+(Math.atan2(-dx,dy)*180/Math.PI)+'deg)';   // the triangle points down by default
}

/* ---------- per frame ---------- */
const send={};
function frame(dt){
 if(!MP.active)return;
 MP.prot=Math.max(0,MP.prot-dt);
 const k=1-Math.exp(-14*dt);
 for(const r of MP.rem.values()){if(!r.has)continue;
  if(r.g.position.distanceTo(r.tp)>25)r.g.position.copy(r.tp);else r.g.position.lerp(r.tp,k);
  r.g.quaternion.slerp(r.tq,k);
  r.g.visible=r.vis;
  pushTrail(r.trail,r.g.position,r.vis);
  const lab=r.g.children.find(c=>c.isSprite);if(lab)lab.material.opacity=r.prot?.45:1;}
 if(tagOn()){
  let pad=false;try{const p=input.curPad();if(p&&p.buttons[7]&&(p.buttons[7].pressed||p.buttons[7].value>.5))pad=true}catch(e){}
  if(pad&&!MP.padPrev)LZ.req=true;MP.padPrev=pad;
  if(LZ.req&&!LZ.on){LZ.req=false;fire()}
 }
 updBolts(dt);
 MP.acc+=dt;if(MP.acc>=.05){MP.acc=0;
  const me=packMe();
  if(NET.isHost&&MP.bots.length)for(const st of botStates())applyState(st);   // host shows its own bots
  if(NET.isHost){const all=[me];for(const r of MP.rem.values())if(r.last&&!isBot(r.id))all.push(r.last);if(tagOn())all.push(...botStates());for(const id in NET.conns)if(clear(NET.conns[id]))netSend(NET.conns[id],{t:'sts',a:all})}
  else if(clear(NET.hostConn))netSend(NET.hostConn,me);
 }
 MP.hudT+=dt;if(MP.hudT>.5){MP.hudT=0;updateHud()}
 if(NET.isHost&&tagOn())updBots(dt);
 // X marks: after blowing up on the 3rd tag they clear once the drone is back
 if(MP.meDead){if(!droneMesh.visible)MP.wasHidden=true;else if(MP.wasHidden){MP.meDead=false;MP.wasHidden=false;MP.meHits=0}}
 drawX();
 updTargetMark();
 if(flashT>0){flashT-=dt;if(flashT<=.55&&flashEl){flashEl.style.transition='opacity .5s';flashEl.style.opacity=0}if(flashT<=0)flashT=0}
}
// host keeps the latest state from each client so it can relay everyone together
const _apply=applyState;
applyState=function(a){_apply(a);const r=a&&MP.rem.get(a.id);if(r)r.last=a};

/* ---------- bots (Laser Tag only, host simulates them, fills up to the 5 player cap) ---------- */
const BOTD={easy:{speed:11,turn:1.4,aim:.16,cool:1.6,range:45},normal:{speed:17,turn:2.4,aim:.07,cool:1.0,range:70},hard:{speed:24,turn:3.8,aim:.022,cool:.55,range:100}};
const bq=new THREE.Quaternion(),bv=new THREE.Vector3(),bw=new THREE.Vector3();
function setupBots(players){
 MP.bots=[];
 const s=SPOTS[0],rx=Math.cos(s.yaw),rz=-Math.sin(s.yaw);
 players.forEach((p,i)=>{if(!p.bot)return;const k=i-(players.length-1)/2;
  MP.bots.push({id:p.id,name:p.name,pos:new THREE.Vector3(s.x+rx*k*3,H(s.x+rx*k*3,s.z+rz*k*3)+1.2,s.z+rz*k*3),yaw:s.yaw,pitch:0,vel:new THREE.Vector3(),cool:1+Math.random(),dead:0,wander:Math.random()*6,side:Math.random()<.5?-1:1,tgt:null,ph:'pursue',phT:0,tgtId:null,tgtUntil:0,lane:(()=>{const q=MP.bots.length;return q?[-1.5,-.5,.5,1.5][q%4]:0})(),ex:0,ey:0,ez:-1,retA:0});
  MP.score.set(p.id,0)});
}
function botTargets(b){
 const out=[];
 const hostUp=droneMesh.visible&&!(MP.prot>0);
 if(NET.id!==b.id&&hostUp)out.push({id:NET.id,p:P,v:V});
 for(const r of MP.rem.values())if(r.id!==b.id&&r.has&&r.vis&&!r.prot&&!(r.deadUntil&&now()<r.deadUntil))out.push({id:r.id,p:r.g.position});
 return out;
}
const blocked=(x,y,z,r)=>A.solid?A.solid(x,y,z,r):false;
// dogfight phases: pursue -> attack (line up a shot) -> extend (fly through and past) -> break (peel away) -> return (come back from a new direction)
const BOTP={easy:{atk:32,ext:1.0,brk:1.8,away:34},normal:{atk:42,ext:1.1,brk:1.5,away:40},hard:{atk:52,ext:1.2,brk:1.2,away:46}};
function pickBotTarget(b,list,t){
 const humanUp=list.some(q=>!isBot(q.id));
 if(b.tgtId&&t<b.tgtUntil&&!(humanUp&&isBot(b.tgtId))){const o=list.find(o=>o.id===b.tgtId);if(o)return o}   // drop a bot target as soon as a human is back up
 let best=null,bs=-1e9;
 for(const o of list){
  let s=-o.p.distanceTo(b.pos)*.6;
  if(humanUp){if(isBot(o.id))continue}   // as long as a human pilot is up, go after the humans, not each other
  else if(MP.bots.length>2){const nb=MP.bots.find(x=>x.id!==b.id&&!(x.dead&&t<x.dead));if(nb&&o.id!==nb.id&&list.some(q=>q.id===nb.id))continue}   // bots only: each takes the next bot, so they do not pair off
  let busy=0;for(const ob of MP.bots)if(ob!==b&&!(ob.dead&&t<ob.dead)&&ob.tgtId===o.id)busy++;
  s-=busy*28;                                             // spread out: go after targets other bots are not already on
  if(s>bs){bs=s;best=o}
 }
 if(best){b.tgtId=best.id;b.tgtUntil=t+5+Math.random()*3}
 return best;
}
function updBots(dt){
 const D=BOTD[MP.diff]||BOTD.normal,PH=BOTP[MP.diff]||BOTP.normal,t=now();
 for(const b of MP.bots){
  if(b.dead){if(t<b.dead){continue}b.dead=0;b.pos.y=Math.max(b.pos.y,3);b.vel.set(0,0,0);b.ph='pursue';b.phT=0;b.tgtId=null}
  const best=pickBotTarget(b,botTargets(b),t);
  b.wander-=dt;if(b.wander<=0){b.wander=2+Math.random()*3;b.side=-b.side}
  b.phT-=dt;
  let dx,dy,dz,dist=99;
  if(best){
   bv.copy(best.p).sub(b.pos);dist=bv.length();
   const hl=Math.hypot(bv.x,bv.z)||1,px=-bv.z/hl,pz=bv.x/hl;   // sideways perpendicular to the target direction
   if(b.ph==='pursue'&&dist<PH.atk){b.ph='attack';b.phT=3.5}
   else if(b.ph==='attack'){
    const f=b.vel.lengthSq()>1?bv.dot(b.vel)/((dist||1)*b.vel.length()):1;
    if(dist<9||f<-.2||b.phT<=0){ // close, or it went past: keep going straight through instead of turning back
     if(b.vel.lengthSq()>1)bw.copy(b.vel).normalize();else bw.copy(bv).normalize();
     b.ex=bw.x;b.ey=bw.y;b.ez=bw.z;b.ph='extend';b.phT=PH.ext}
   }
   else if(b.ph==='extend'&&b.phT<=0){b.ph='break';b.phT=PH.brk;b.side=Math.random()<.5?-1:1}
   else if(b.ph==='break'&&(b.phT<=0||dist>PH.away+25)){b.ph='return';b.phT=4.5;b.side=Math.random()<.5?-1:1;b.retA=(Math.random()-.5)*16}
   else if(b.ph==='return'&&(b.phT<=0||dist<PH.atk*.8)){b.ph=dist<PH.atk?'attack':'pursue';b.phT=3.5}
   if((b.ph==='attack'||b.ph==='pursue')&&dist<6){b.ph='extend';b.phT=PH.ext;if(b.vel.lengthSq()>1)bw.copy(b.vel).normalize();else bw.copy(bv).normalize();b.ex=bw.x;b.ey=bw.y;b.ez=bw.z}
   if(b.ph==='pursue'){ // chase, but each bot from its own side so they do not bunch up in one line
    const lo=b.lane*Math.min(26,Math.max(0,dist-PH.atk)*.6);dx=bv.x+px*lo;dy=bv.y;dz=bv.z+pz*lo}
   else if(b.ph==='attack'){ // line up: fly straight at the target (lead it a little)
    const lead=Math.min(.6,dist/120);dx=bv.x;dy=bv.y;dz=bv.z;
    if(best.v){dx+=best.v.x*lead;dy+=best.v.y*lead;dz+=best.v.z*lead}
   }
   else if(b.ph==='extend'){dx=b.ex*30;dy=b.ey*30;dz=b.ez*30}
   else if(b.ph==='break'){ // peel away from the target, turning off to one side and changing height
    bw.copy(b.pos).sub(best.p);const bl=Math.hypot(bw.x,bw.z)||1;
    dx=bw.x/bl*20+px*b.side*14;dz=bw.z/bl*20+pz*b.side*14;dy=b.side>0?7:-5;
   }
   else{ // return: swing back around on a wide arc so it comes in from a different direction
    const R=PH.away;
    if(dist>R*.7){dx=bv.x+px*b.side*dist*.55;dz=bv.z+pz*b.side*dist*.55;dy=bv.y+b.retA}
    else{dx=px*b.side*20+bv.x/hl*4;dz=pz*b.side*20+bv.z/hl*4;dy=bv.y+b.retA*.5}
   }
  }else{b.ph='pursue';dx=Math.sin(b.wander*2);dz=Math.cos(b.wander*2);dy=(6-b.pos.y)*.3}
  // spread out: keep some space from other bots
  for(const ob of MP.bots){if(ob===b||(ob.dead&&t<ob.dead))continue;
   const sx=b.pos.x-ob.pos.x,sy=b.pos.y-ob.pos.y,sz=b.pos.z-ob.pos.z,sd=Math.hypot(sx,sy,sz);
   if(sd>0.01&&sd<16){const w=(16-sd)/16*22;dx+=sx/sd*w;dy+=sy/sd*w*.5;dz+=sz/sd*w}}
  // avoid buildings and ground: look ahead, climb or turn away if blocked
  const fl=Math.hypot(dx,dz)||1,ax=b.pos.x+dx/fl*6,az=b.pos.z+dz/fl*6;
  if(blocked(ax,b.pos.y,az,1.6)||blocked(ax,b.pos.y+2,az,1.2)){dy+=14;const sx=-dz/fl*b.side*6;dz+=dx/fl*b.side*6;dx+=sx}
  if(b.pos.y<2.5)dy+=8;if(b.pos.y>70)dy-=8;
  if(blocked(b.pos.x,b.pos.y,b.pos.z,1.0)){b.pos.y+=6*dt}   // pushed out if stuck inside something
  const dl=Math.hypot(dx,dy,dz)||1,sp=D.speed;
  bw.set(dx/dl*sp,dy/dl*sp,dz/dl*sp);
  b.vel.lerp(bw,1-Math.exp(-D.turn*dt));
  const nx=b.pos.x+b.vel.x*dt,ny=b.pos.y+b.vel.y*dt,nz=b.pos.z+b.vel.z*dt;
  if(!blocked(nx,ny,nz,.8))b.pos.set(nx,ny,nz);else{b.pos.y+=4*dt;b.vel.multiplyScalar(.5)}
  if(b.pos.y<.8)b.pos.y=.8;
  // face the way it flies
  const hs=Math.hypot(b.vel.x,b.vel.z);if(hs>.5){b.yaw=Math.atan2(-b.vel.x,-b.vel.z);b.pitch=Math.atan2(b.vel.y,hs)}
  // shoot
  b.cool-=dt;
  if(best&&b.cool<=0&&dist<D.range){
   bv.copy(best.p).sub(b.pos).normalize();
   const f=new THREE.Vector3(0,0,-1).applyEuler(new THREE.Euler(b.pitch,b.yaw,0,'YXZ'));
   if(f.dot(bv)>.8){
    b.cool=D.cool*(.8+Math.random()*.4);
    bv.x+=(Math.random()-.5)*2*D.aim;bv.y+=(Math.random()-.5)*2*D.aim;bv.z+=(Math.random()-.5)*2*D.aim;bv.normalize();
    const st=b.pos.clone().addScaledVector(bv,1.0),vel=bv.clone().multiplyScalar(120).add(b.vel);
    spawnBolt(st,bv,vel,b.id);
    netCast({t:'shot',id:b.id,o:st.toArray().map(v=>+v.toFixed(2)),d:bv.toArray().map(v=>+v.toFixed(3)),v:vel.toArray().map(v=>+v.toFixed(1))});
   }
  }
 }
}
function hostBotBoltHits(){ // host checks bot bolts against every drone, including the host's own
 for(let i=MP.bolts.length-1;i>=0;i--){const b=MP.bolts[i];if(!isBot(b.owner))continue;
  const tg=[];
  if(b.owner!==NET.id&&droneMesh.visible&&!(MP.prot>0))tg.push({id:NET.id,p:P});
  for(const r of MP.rem.values())if(r.id!==b.owner&&r.has&&r.vis&&!r.prot&&!(r.deadUntil&&now()<r.deadUntil))tg.push({id:r.id,p:r.g.position});
  for(const o of tg)if(o.p.distanceTo(b.m.position)<1.3){resolveHit({from:b.owner,to:o.id});scene.remove(b.m);if(b.tr)b.tr.material.dispose();MP.bolts.splice(i,1);break}
 }
}
function botStates(){const t=now();return MP.bots.map(b=>{bq.setFromEuler(new THREE.Euler(b.pitch,b.yaw,0,'YXZ'));  return{t:'st',id:b.id,n:b.name,bot:1,x:+b.pos.x.toFixed(2),y:+b.pos.y.toFixed(2),z:+b.pos.z.toFixed(2),qx:+bq.x.toFixed(3),qy:+bq.y.toFixed(3),qz:+bq.z.toFixed(3),qw:+bq.w.toFixed(3),v:(b.dead&&t<b.dead)?0:1,p:0,sc:MP.score.get(b.id)||0}})}

/* ---------- buttons ---------- */
$('#bCreate').onclick=netCreate;
$('#bJoin').onclick=()=>netJoin($('#mpCode').value);
$('#mpCode').addEventListener('keydown',e=>{if(e.key==='Enter')netJoin($('#mpCode').value);e.stopPropagation()});
$('#mpCode').addEventListener('keyup',e=>e.stopPropagation());
$('#lbLeave').onclick=()=>{netLeave();toMenu()};
$('#lbStart').onclick=netStart;
$('#lbFree').onclick=()=>{if(NET.isHost){NET.mode='free';lobbyBroadcast()}};
$('#lbTag').onclick=()=>{if(NET.isHost){NET.mode='tag';lobbyBroadcast()}};
$('#lbFill').onclick=()=>{if(NET.isHost){NET.fill=!NET.fill;lobbyBroadcast()}};
for(const [id,d] of [['#lbDEasy','easy'],['#lbDNorm','normal'],['#lbDHard','hard']])$(id).onclick=()=>{if(NET.isHost){NET.diff=d;lobbyBroadcast()}};
$('#bMpLeave').onclick=()=>{location.reload()};
try{const rj=sessionStorage.getItem('seshMpRejoin');if(rj){sessionStorage.removeItem('seshMpRejoin');setTimeout(()=>netJoin(rj),300)}}catch(e){}
return{frame,tagOn,NET,MP};
}
