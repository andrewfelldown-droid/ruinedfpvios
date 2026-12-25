// TRICKS MODULE - trick detection from drone attitude, proximity scoring with a speeding beep, point stack, and a ghost-drone tutorial.
// No dependency on the renderer beyond a scene and a THREE namespace. Reusable by any flight scene.
const TAU=Math.PI*2,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t;
const wrapA=a=>{while(a>Math.PI)a-=TAU;while(a<-Math.PI)a+=TAU;return a};

// scripted body rates for the ghost: d seconds, rx pitch back (+), ry yaw (+ = left), rz roll (+ = left), v speed, thr 0..1 for the stick diagram
const lead=(v=13)=>({d:.7,v,thr:.5}),tail=(v=13)=>({d:.8,v,thr:.5});
export const TRICKS=[
 {key:'ROLL',name:'ROLL',pts:100,how:'From level flight push the right stick all the way RIGHT. Hold it until you have gone all the way round, then centre it.',segs:[lead(),{d:.9,rz:-TAU/.9,v:13,thr:.55},tail()]},
 {key:'BACKFLIP',name:'BACKFLIP',pts:120,how:'Add a little throttle, snap the right stick DOWN and let go when you come back around to level.',segs:[lead(9),{d:.55,rx:TAU/.55,v:3.5,thr:.7},tail(5)]},
 {key:'FRONTFLIP',name:'FRONTFLIP',pts:140,how:'Same as the backflip but snap the right stick UP. Keep a bit of throttle so you do not drop.',segs:[lead(9),{d:.55,rx:-TAU/.55,v:3.5,thr:.6},tail(5)]},
 {key:'POWER LOOP',name:'POWER LOOP',pts:300,how:'Fly forward, pull the right stick DOWN and hold it with throttle up the whole way round. You climb, go over the top and come out facing the same way.',segs:[lead(12),{d:3.2,rx:TAU/3.2,v:12,thr:.8},tail(12)]},
 {key:'REVERSE POWER LOOP',name:'REVERSE POWER LOOP',pts:350,how:'Fly forward, push the right stick UP and hold it with throttle low over the top. It is an outside loop. Let go when you are level again.',segs:[lead(12),{d:3.2,rx:-TAU/3.2,v:12,thr:.35},tail(12)]},
 {key:'SPLIT-S',name:'SPLIT-S',pts:450,how:'Roll half way over (right stick RIGHT, stop upside down), then pull the right stick DOWN and hold. You come out the way you came, lower down.',segs:[lead(),{d:.6,rz:-Math.PI/.6,v:13,thr:.5},{d:1.7,rx:Math.PI/1.7,v:13,thr:.7},tail()]},
 {key:'IMMELMANN',name:'IMMELMANN',pts:450,how:'Pull the right stick DOWN into a half loop with throttle up. At the top roll half way to level out. You leave going the other way, higher up.',segs:[lead(),{d:1.7,rx:Math.PI/1.7,v:13,thr:.8},{d:.6,rz:-Math.PI/.6,v:13,thr:.5},tail()]},
 {key:'DIVE BOMB',name:'DIVE BOMB',pts:350,how:'Push the right stick UP to point the nose steeply down. Drop at least 25 m with throttle on, then pull DOWN and level out within a few metres of the ground.',segs:[lead(14),{d:.5,rx:-2.4,v:20,thr:.6},{d:1.6,v:28,thr:.7},{d:.9,rx:1.33,v:22,thr:.8},tail(14)]},
 {key:'INVERTED',name:'INVERTED',pts:40,how:'Roll upside down and keep flying that way for at least 1.5 seconds, then roll back.',segs:[lead(),{d:.6,rz:-Math.PI/.6,v:14,thr:.5},{d:2.4,v:14,thr:.35},{d:.6,rz:-Math.PI/.6,v:14,thr:.5},tail()]},
 {key:'KNIFE EDGE',name:'KNIFE EDGE',pts:60,how:'Bank the drone on its side, about 90 degrees, and hold it there while you keep flying fast. Then roll back level.',segs:[lead(16),{d:.4,rz:-Math.PI/2/.4,v:16,thr:.6},{d:2.2,v:16,thr:.6},{d:.4,rz:Math.PI/2/.4,v:16,thr:.55},tail(16)]},
 {key:'360 SPIN',name:'360 SPIN',pts:120,how:'Push the left stick all the way LEFT or RIGHT for one full turn, then centre it.',segs:[lead(6),{d:.8,ry:-TAU/.8,v:6,thr:.5},tail(6)]}
];
const UNIT=['','','DOUBLE ','TRIPLE ','QUAD '];

export function createTricks(o){
 const {THREE,scene,fl,say,ground,dist,beep,started,spawnAt,hoverThr,setThr,onExit}=o;
 const P=fl.P,V=fl.V,Q=fl.Q;
 const T={enabled:true,total:0,stack:0,chain:0,lastTrick:-99,lastAct:-99,now:0,prox:{t:0,gap:9,beepT:0,d:99},tut:{active:false,i:0,phase:'demo',done:false,paused:false,count:0,unlocked:0,next:null}};
 /* ---------------- HUD ---------------- */
 const css=document.createElement('style');css.textContent=`#trkHud{position:fixed;top:56px;right:14px;z-index:15;text-align:right;font:700 13px/1.35 system-ui,sans-serif;letter-spacing:.1em;color:#cfe;text-shadow:0 0 8px #19e6ff,0 1px 2px #000;pointer-events:none}
#trkHud b{font-size:20px;color:#fff}#trkHud .st{color:#ffd84a;font-size:15px}#trkBar{height:5px;width:150px;margin:4px 0 0 auto;background:#ffffff22;border-radius:3px;overflow:hidden}#trkBar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#2ff0ff,#ff3fd0)}
#trkPop{position:fixed;left:31vw;top:max(8px,3.5vh);transform:translateX(-50%);z-index:16;pointer-events:none;text-align:center;max-width:36vw}
#trkPop div{font:900 clamp(11px,1.7vw,17px)/1.15 system-ui,sans-serif;letter-spacing:.1em;color:#fff;text-shadow:0 0 8px #ff3fd0,0 0 3px #19e6ff,0 2px 0 #000;animation:trkUp 2.1s ease-out forwards;white-space:nowrap}
#trkPop div small{display:block;font-size:.62em;letter-spacing:.2em;color:#ffd84a}#trkPop div.bad{color:#ff6b6b;text-shadow:0 0 14px #f00,0 2px 0 #000}#trkPop div.bank{color:#7dff9a;text-shadow:0 0 14px #1f6,0 2px 0 #000}
@keyframes trkUp{0%{opacity:0;transform:translateY(8px) scale(.85)}10%{opacity:1;transform:translateY(0) scale(1.08)}22%{transform:scale(1)}80%{opacity:1}100%{opacity:0;transform:translateY(-10px)}}
#tutP{position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:17;width:min(92vw,560px);background:rgba(6,10,22,.82);border:1px solid #19e6ff88;border-radius:12px;padding:10px 14px;color:#e8f6ff;font:600 13px/1.4 system-ui,sans-serif;display:none;box-shadow:0 0 22px #19e6ff33}
#tutP h4{margin:0 0 3px;font:800 15px system-ui;letter-spacing:.14em;color:#7ff6ff}#tutP .ph{font-weight:800;letter-spacing:.14em;margin:4px 0}#tutP .bt{display:flex;gap:8px;margin-top:8px;flex-wrap:wrap}
#tutP button{font:700 12px system-ui;letter-spacing:.1em;color:#fff;background:#ffffff18;border:1px solid #ffffff66;border-radius:8px;padding:8px 13px;cursor:pointer}#tutP button.go{background:#19e6ff44;border-color:#19e6ff}#tutP .row2{display:flex;gap:12px;align-items:center}#tutP canvas{flex:0 0 auto;width:150px;height:70px}`;
 document.head.appendChild(css);
 const hud=document.createElement('div');hud.id='trkHud';hud.innerHTML='<div>SCORE <b id="trkS">0</b></div><div class="st" id="trkK"></div><div id="trkC" style="font-size:11px;opacity:.85"></div><div id="trkBar"><i></i></div>';document.body.appendChild(hud);
 const pop=document.createElement('div');pop.id='trkPop';document.body.appendChild(pop);
 const hS=hud.querySelector('#trkS'),hK=hud.querySelector('#trkK'),hC=hud.querySelector('#trkC'),hB=hud.querySelector('#trkBar i');
 function popup(a,b,cls){const d=document.createElement('div');if(cls)d.className=cls;d.innerHTML=a+(b?'<small>'+b+'</small>':'');pop.appendChild(d);while(pop.children.length>3)pop.removeChild(pop.firstChild);setTimeout(()=>d.remove(),2200)}
 const fmt=n=>Math.round(n).toLocaleString('en-US');
 /* ---------------- scoring ---------------- */
 function act(){T.lastAct=T.now}
 function award(name,key,base,n=1,detail=''){
  const chain=(T.now-T.lastTrick<7)?T.chain+1:1;T.chain=chain;T.lastTrick=T.now;
  const mult=1+.25*(chain-1),proxK=T.prox.t>0?1.5:1;
  const pts=Math.round(base*(n>1?n*1.2:1)*mult*proxK);
  T.stack+=pts;act();
  popup((n>1&&n<5?UNIT[n]:(n>=5?n+'x ':''))+name+(detail?' '+detail:''),'+'+pts+(chain>1?'  CHAIN x'+mult.toFixed(2):'')+(proxK>1?'  CLOSE x1.5':''));
  if(T.onTrick)T.onTrick(key,name,n);
 }
 function bank(){if(T.stack<=0)return;const s=T.stack;T.total+=s;T.stack=0;T.chain=0;popup('BANKED','+'+fmt(s),'bank')}
 function lose(why){if(T.stack>0){popup(why||'STACK LOST','-'+fmt(T.stack),'bad')}T.stack=0;T.chain=0;T.prox.t=0;clearAll()}
 /* ---------------- detection ---------------- */
 const qp=new THREE.Quaternion(),dq=new THREE.Quaternion(),tv=new THREE.Vector3(),tu=new THREE.Vector3();let have=false;
 const mk=()=>({run:false,acc:0,idle:0,t0:0,ymin:0,ymax:0});
 const A={p:mk(),r:mk(),y:mk()};
 const hist=[];let inv=null,invT=0,knT=0,dive=null,wasGround=true,crashPrev=0,invT2=0;
 function clearAll(){A.p=mk();A.r=mk();A.y=mk();inv=null;invT=0;knT=0;dive=null;hist.length=0}
 function fin(a,kind){
  const n=Math.floor(Math.abs(a.acc)/TAU+.12),dur=T.now-a.t0-a.idle;a.run=false;
  if(n<1)return;
  const sgn=a.acc>0?1:-1;
  if(kind==='p'){ if(dur>9)return;const vr=a.ymax-a.ymin;
   if(vr<7){ if(sgn>0)award('BACKFLIP','BACKFLIP',120,n);else award('FRONTFLIP','FRONTFLIP',140,n) }
   else{ if(sgn>0)award('POWER LOOP','POWER LOOP',300,n);else award('REVERSE POWER LOOP','REVERSE POWER LOOP',350,n) } }
  else if(kind==='r'){ if(dur>6)return;award('ROLL','ROLL',100,n,sgn>0?'RIGHT':'LEFT') }
  else if(kind==='y'){ if(dur>3)return;award('360 SPIN','360 SPIN',120,n) }
 }
 function feed(a,kind,r,dt,thr){
  const rate=Math.abs(r)/dt;
  if(rate>thr){if(!a.run){a.run=true;a.acc=0;a.idle=0;a.t0=T.now;a.ymin=a.ymax=P.y}a.acc+=r;a.idle=0}
  else if(a.run){a.acc+=r;a.idle+=dt;if(a.idle>.28)fin(a,kind)}
  if(a.run){if(P.y<a.ymin)a.ymin=P.y;if(P.y>a.ymax)a.ymax=P.y}
 }
 function detect(dt){
  const up=tu.set(0,1,0).applyQuaternion(Q).y;
  const fw=tv.set(0,0,-1).applyQuaternion(Q).y;
  const rt=tv.set(1,0,0).applyQuaternion(Q).y;
  const sp=V.length(),sh=Math.hypot(V.x,V.z);
  // body-frame rotation since last frame
  if(!have){qp.copy(Q);have=true;return}
  dq.copy(qp).invert().multiply(Q);qp.copy(Q);
  if(dq.w<0){dq.x=-dq.x;dq.y=-dq.y;dq.z=-dq.z;dq.w=-dq.w}
  const vl=Math.hypot(dq.x,dq.y,dq.z),ang=2*Math.atan2(vl,dq.w),k=vl>1e-7?ang/vl:0;
  const rx=dq.x*k,ry=dq.y*k,rz=dq.z*k;
  feed(A.p,'p',rx,dt,1.5);feed(A.r,'r',-rz,dt,1.5);feed(A.y,'y',-ry,dt,3);
  // history for heading and altitude reference
  const hd=sh>2.5?Math.atan2(V.x,V.z):(hist.length?hist[hist.length-1].h:0);
  hist.push({t:T.now,y:P.y,h:hd,hv:sh>2.5});while(hist.length&&T.now-hist[0].t>6)hist.shift();
  // inverted excursion: split-S and Immelmann
  if(!inv&&up<-.25)inv={t:T.now};
  if(inv){
   if(up>.45){
    const d=T.now-inv.t;
    if(d<5&&sh>2.5){let ref=null;for(const h of hist){if(h.t>=inv.t-1.4&&h.hv){ref=h;break}}if(!ref){for(const h of hist){if(h.hv){ref=h;break}}}
     if(ref){const dh=Math.abs(wrapA(Math.atan2(V.x,V.z)-ref.h)),dy=P.y-ref.y;
      if(dh>2.3){if(dy<-3)award('SPLIT-S','SPLIT-S',450);else if(dy>3)award('IMMELMANN','IMMELMANN',450)}}}
    if(!inv.noInv&&T.now-inv.t>=1.5&&inv.mid)award('INVERTED','INVERTED',Math.round(40*(T.now-inv.t)),1,(T.now-inv.t).toFixed(1)+'s');
    inv=null}
   else if(up<-.5&&sp>3)inv.mid=true;
  }
  // knife edge
  if(Math.abs(rt)>.85&&Math.abs(up)<.5&&sp>8)knT+=dt;else{if(knT>=.9)award('KNIFE EDGE','KNIFE EDGE',Math.round(60*knT),1,knT.toFixed(1)+'s');knT=0}
  // dive bomb
  if(!dive&&fw<-.5&&V.y<-8)dive={y0:P.y};
  if(dive){if(P.y>dive.y0)dive=null;else if(V.y>-2||fw>.1){const drop=dive.y0-P.y,h=P.y-ground();dive=null;if(drop>=25&&h<14&&h>.8)award('DIVE BOMB','DIVE BOMB',350,1,Math.round(drop)+'m')}}
 }
 /* ---------------- proximity ---------------- */
 function proximity(dt){
  const p=T.prox,sp=V.length(),d=dist();p.d=d;
  const close=d<3&&sp>=7;
  if(close){p.t+=dt;p.gap=0;act();
   const k=d<1?3:(d<2?2:1);T.stack+=15*(1+p.t*.35)*k*dt;
   p.beepT-=dt;if(p.beepT<=0){p.beepT=lerp(.6,.08,clamp(p.t/7,0,1));beep(480+p.t*60+(3-d)*40,.045,.1)}}
  else{p.gap+=dt;if(p.gap>.4)p.t=0}
 }
 /* ---------------- frame update ---------------- */
 let crashSeen=false,grndT=0;
 T.update=function(dt){
  if(!(dt>0))return;T.now+=dt;
  if(T.tut.active)tutTick(dt);
  const alt=P.y-ground();
  const live=started()&&fl.armed&&(T.enabled||T.tut.active);
  hud.style.display=(T.enabled)?'block':'none';
  if(live&&fl.crashT>.1&&!crashSeen){crashSeen=true;lose('CRASH - STACK LOST')}
  if(fl.crashT<=0)crashSeen=false;
  if(!live||alt<1.2){if(alt<1.2||!fl.armed){clearAll();have=false}
   if(started()&&T.stack>0&&(!fl.armed)&&T.now-T.lastAct>.5)lose('DISARMED - STACK LOST');
   if(live&&alt<1.2&&T.stack>0&&T.now-T.lastAct>1)bank();
  }else{detect(dt);proximity(dt);if(T.stack>0&&T.prox.t===0&&T.now-T.lastAct>2.2)bank()}
  hS.textContent=fmt(T.total);
  hK.textContent=T.stack>0?'STACK '+fmt(T.stack)+(T.chain>1?'  x'+(1+.25*(T.chain-1)).toFixed(2):''):'';
  hC.textContent=T.prox.t>0?'CLOSE '+T.prox.t.toFixed(1)+'s':'';
  hB.style.width=(T.prox.t>0?clamp(T.prox.t/7,.04,1)*100:0)+'%';
  if(T.tut.active)tutGhost(dt);
 };
 T.lose=lose;T.clear=()=>{clearAll();have=false};
 /* ---------------- tutorial ---------------- */
 const tut=T.tut,G=new THREE.Group();scene.add(G);G.visible=false;
 const gm=new THREE.MeshBasicMaterial({color:new THREE.Color(0x3af0ff).multiplyScalar(2.2),transparent:true,opacity:.95});
 const ghost=new THREE.Group();{
  const body=new THREE.Mesh(new THREE.BoxGeometry(.5,.14,.8),gm);ghost.add(body);
  for(const sx of[-1,1])for(const sz of[-1,1]){const arm=new THREE.Mesh(new THREE.BoxGeometry(.9,.05,.06),gm);arm.position.set(sx*.3,0,sz*.3);arm.rotation.y=sx*sz*.78;ghost.add(arm);const pr=new THREE.Mesh(new THREE.TorusGeometry(.26,.03,6,18),gm);pr.rotation.x=Math.PI/2;pr.position.set(sx*.5,.06,sz*.5);ghost.add(pr)}
  const nose=new THREE.Mesh(new THREE.ConeGeometry(.16,.5,8),new THREE.MeshBasicMaterial({color:new THREE.Color(0xff3fd0).multiplyScalar(2.4)}));nose.rotation.x=-Math.PI/2;nose.position.z=-.7;ghost.add(nose);
  G.add(ghost)}
 let tube=null,path=null,ghostT=0,pauseT=0,respawnT=0;
 const panel=document.createElement('div');panel.id='tutP';panel.className='ui';
 panel.innerHTML='<h4 id="tT"></h4><div id="tH"></div><div class="ph" id="tP"></div><div class="row2"><canvas id="tS" width="300" height="140"></canvas><div class="bt"><button id="tR" class="go">REPLAY</button><button id="tPv">PREV</button><button id="tN">NEXT</button><button id="tX">EXIT</button></div></div>';
 document.body.appendChild(panel);
 const tT=panel.querySelector('#tT'),tH=panel.querySelector('#tH'),tP=panel.querySelector('#tP'),tS=panel.querySelector('#tS').getContext('2d');
 // simulate the script once into a path of positions and orientations
 function buildPath(tr,origin,yaw){
  const pts=[],qs=[],st=[],q=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),yaw),p=origin.clone(),dq2=new THREE.Quaternion(),fwv=new THREE.Vector3(),h=1/60;
  let t=0;
  for(const s of tr.segs){const n=Math.max(1,Math.round(s.d/h));for(let i=0;i<n;i++){
   dq2.set(0,0,0,1);const rx=(s.rx||0)*h,ry=(s.ry||0)*h,rz=(s.rz||0)*h,l=Math.hypot(rx,ry,rz);
   if(l>0){const sn=Math.sin(l/2)/l;dq2.set(rx*sn,ry*sn,rz*sn,Math.cos(l/2))}
   q.multiply(dq2).normalize();fwv.set(0,0,-1).applyQuaternion(q);p.addScaledVector(fwv,s.v*h);t+=h;
   pts.push(p.clone());qs.push(q.clone());st.push({lx:clamp(-(s.ry||0)/6,-1,1),ly:((s.thr??.5)-.5)*2,rx:clamp(-(s.rz||0)/5,-1,1),ry:clamp(-(s.rx||0)/6,-1,1)})}}
  return {pts,qs,st,n:pts.length,t}
 }
 function setPath(){
  if(tube){G.remove(tube);tube.geometry.dispose()}
  const tr=TRICKS[tut.i],fwd=tv.set(0,0,-1).applyQuaternion(Q);fwd.y=0;fwd.normalize();
  const yaw=Math.atan2(-fwd.x,-fwd.z);
  tut.org=new THREE.Vector3().copy(P).addScaledVector(fwd,.6);
  path=buildPath(tr,tut.org,yaw);
  const sub=[];for(let i=0;i<path.n;i+=4)sub.push(path.pts[i]);
  const curve=new THREE.CatmullRomCurve3(sub);tube=new THREE.Mesh(new THREE.TubeGeometry(curve,Math.min(400,sub.length*2),.16,6,false),new THREE.MeshBasicMaterial({color:new THREE.Color(0xff3fd0).multiplyScalar(2),transparent:true,opacity:.75}));G.add(tube);
  ghostT=0;pauseT=0;
 }
 function drawSticks(s){
  const c=tS;c.clearRect(0,0,300,140);
  const st=(cx,x,y,lab)=>{c.strokeStyle='#ffffff77';c.lineWidth=2;c.beginPath();c.arc(cx,64,50,0,7);c.stroke();c.strokeStyle='#ffffff33';c.beginPath();c.moveTo(cx-50,64);c.lineTo(cx+50,64);c.moveTo(cx,14);c.lineTo(cx,114);c.stroke();c.fillStyle='#7ff6ff';c.beginPath();c.arc(cx+x*40,64-y*40,10,0,7);c.fill();c.fillStyle='#fff';c.font='bold 11px system-ui';c.textAlign='center';c.fillText(lab,cx,134)};
  st(75,s?s.lx:0,s?s.ly:0,'LEFT: THROTTLE / YAW');st(225,s?s.rx:0,s?-s.ry:0,'RIGHT: ROLL / PITCH');
 }
 function ui(){
  const tr=TRICKS[tut.i];tT.textContent='TRICK TUTORIAL '+(tut.i+1)+'/'+TRICKS.length+'  -  '+tr.name+'   ('+tut.count+'/3)';tH.textContent=tr.how;
  if(tut.phase==='demo'){tP.textContent='PAUSED - WATCH THE INPUTS, THEN PRESS READY (ENTER OR A)';tP.style.color='#ffd84a'}
  else{tP.textContent=tut.done?'NAILED IT '+tut.count+'/3':'YOUR TURN - FOLLOW THE NEON LINE  '+tut.count+'/3';tP.style.color=tut.done?'#7dff9a':'#7ff6ff'}
  panel.querySelector('#tR').textContent=tut.phase==='demo'?'READY':'SHOW AGAIN';
 }
 function respawn(){
  const o=T.tutOrigin;spawnAt(o.x,o.y,o.z,o.yaw);fl.armed=true;fl.motor=hoverThr();setThr(hoverThr());T.clear();T.stack=0;T.chain=0;T.prox.t=0;
  fl.V.set(0,0,-1).applyQuaternion(fl.Q).multiplyScalar(TRICKS[tut.i].segs[0].v);
  setPath();
 }
 T.tutStart=function(i){
  if(i>tut.unlocked&&tut.active){popup('LOCKED','NAIL THE CURRENT TRICK 3 TIMES FIRST','bad');return}
  tut.i=clamp(i,0,TRICKS.length-1);tut.done=false;tut.phase='demo';tut.count=0;tut.paused=true;tut.next=null;tut.rep=0;
  if(!tut.active){tut.active=true;T.tutOrigin=T.tutOrigin||{x:325,y:95,z:0,yaw:-Math.PI/2};G.visible=true;panel.style.display='block'}
  tutMatch=TRICKS[tut.i].key;respawn();ui();
 };
 let tutMatch='';
 T.onTrick=(key,name,n)=>{if(tut.active&&tut.phase==='you'&&!tut.done&&key===tutMatch){tut.done=true;tut.count++;tube.material.color.set(0x7dff9a).multiplyScalar(2);popup('NAILED IT',tut.count+' / 3','bank');ui();
   if(tut.count>=3){tut.unlocked=Math.max(tut.unlocked,tut.i+1);tut.next={t:2.4,a:'adv'}}else tut.next={t:1.7,a:'again'}}};
 T.tutRespawn=()=>{if(tut.active){respawn();ui()}};
 T.tutExit=()=>{if(!tut.active)return;tut.active=false;tut.paused=false;G.visible=false;panel.style.display='none';fl.armed=false;onExit&&onExit()};
 function ready(){tut.phase='you';tut.paused=false;tut.done=false;respawn();ui()}
 addEventListener('keydown',e=>{if(tut.active&&tut.paused&&e.key==='Enter')ready()});
 let padPrev=false;
 function tutTick(dt){
  if(tut.paused){try{const ps=navigator.getGamepads?navigator.getGamepads():[];let a=false;for(const p of ps)if(p&&p.connected&&p.buttons[0]&&p.buttons[0].pressed)a=true;if(a&&!padPrev)ready();padPrev=a}catch(e){}}
  if(path&&ghostT>=path.n){pauseT+=dt;if(pauseT>(tut.paused?1.1:2.5)){ghostT=0;pauseT=0;if(tube&&!tut.done)tube.material.color.set(0xff3fd0).multiplyScalar(2)}}
  if(tut.next){tut.next.t-=dt;if(tut.next.t<=0){const a=tut.next.a;tut.next=null;
   if(a==='again'){tut.done=false;respawn();ui()}
   else if(a==='adv'){if(tut.i+1<TRICKS.length)T.tutStart(tut.i+1);else{popup('TUTORIAL COMPLETE','EVERY TRICK DONE 3 TIMES','bank');T.tutExit()}}}}
  if(tut.paused)return;
  const far=Math.hypot(P.x-T.tutOrigin.x,P.z-T.tutOrigin.z)>380||P.y<4||P.y>600;
  if(!tut.next&&(far||fl.crashT>.1)){respawnT+=dt;if(respawnT>1){respawnT=0;respawn();ui()}}else respawnT=0;
 }
 function tutGhost(dt){
  if(!path)return;
  if(ghostT<path.n){ghostT+=dt*60;const i=Math.min(path.n-1,Math.floor(ghostT));ghost.position.copy(path.pts[i]);ghost.quaternion.copy(path.qs[i]);const sc=1+Math.hypot(ghost.position.x-P.x,ghost.position.z-P.z)*.012;ghost.scale.setScalar(sc);drawSticks(path.st[i])}
  else{const i=path.n-1;ghost.position.copy(path.pts[i]);ghost.quaternion.copy(path.qs[i])}
  ghost.visible=true;
 }
 panel.querySelector('#tR').onclick=()=>{if(tut.phase==='demo')ready();else{tut.phase='demo';tut.paused=true;tut.done=false;tut.next=null;respawn();ui()}};
 panel.querySelector('#tPv').onclick=()=>T.tutStart(tut.i-1);
 panel.querySelector('#tN').onclick=()=>{if(tut.i+1>tut.unlocked)popup('LOCKED','NAIL THIS TRICK 3 TIMES FIRST','bad');else T.tutStart(tut.i+1)};
 panel.querySelector('#tX').onclick=()=>T.tutExit();
 T.TRICKS=TRICKS;
 return T;
}
