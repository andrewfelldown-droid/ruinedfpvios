// INPUT MODULE - keyboard, gamepad / radio, touch sticks, axis + button remap. No renderer. Reusable by any scene.
const lerp=(a,b,t)=>a+(b-a)*t;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const $=s=>document.querySelector(s);
export function createInput(S,api){
const keys={};let kv={yaw:0,roll:0,pitch:0};
const MAP={thr:1,yaw:0,roll:2,pitch:3,arm:-1},INV={thr:true,yaw:false,roll:false,pitch:true};
let learn=null,learnBase=null,learnBtn=null;const BIND={arm:5,reset:3,menu:9,camUp:12,camDown:13};const BNAME=['A','B','X','Y','L1','R1','L2','R2','Back','Start','L3','R3','D-pad Up','D-pad Down','D-pad Left','D-pad Right','Home'];
const touch={L:null,R:null};
let padPrevBtn=[];
function curPad(){const ps=navigator.getGamepads?navigator.getGamepads():[];for(const p of ps)if(p&&p.connected)return p;return null}
function padIsRadio(p){if(S.thrMode==='radio')return true;if(S.thrMode==='latched')return false;return !/xbox|playstation|dualshock|dualsense|wireless controller|pro controller|nintendo|steam|gamesir|8bitdo|backbone|razer|logitech|extended gamepad/i.test(p.id)}
const tcv=(d,tr)=>{let a=clamp(Math.abs(d)/tr,0,1);const z=S.tDead||0;a=a<z?0:(a-z)/(1-z);const e=S.tExpo||0;return Math.sign(d)*(a*(1-e)+a*a*a*e)};
function dz(v){const a=Math.abs(v);if(a<S.dead)return 0;return Math.sign(v)*(a-S.dead)/(1-S.dead)}
const inp={roll:0,pitch:0,yaw:0,thr:0};const st={thr:0};
function update(dt){
 let roll=0,pitch=0,yaw=0,padOn=false;
 // keyboard
 const kt=(a,b)=>(keys[a]?1:0)-(keys[b]?1:0);
 const tgt={yaw:kt('d','a'),roll:kt('arrowright','arrowleft')+kt('l','j'),pitch:kt('arrowup','arrowdown')+kt('i','k')};
 for(const k of['yaw','roll','pitch']){const t=clamp(tgt[k],-1,1);const rate=t===0?10:5;kv[k]+=clamp(t-kv[k],-rate*dt,rate*dt)}
 roll+=kv.roll;pitch+=kv.pitch;yaw+=kv.yaw;
 const kthr=(keys['w']?1:0)-(keys['s']?1:0);if(kthr)st.thr=clamp(st.thr+kthr*.6*dt,0,1);
 if(keys['shift']&&keys['w'])st.thr=clamp(st.thr+.6*dt,0,1);
 // gamepad
 const p=curPad();
 if(p){const ax=i=>i>=0&&i<p.axes.length?p.axes[i]:0;
  const sg=n=>INV[n]?-1:1;
  const gy=ax(MAP.yaw)*sg('yaw'),gr=ax(MAP.roll)*sg('roll'),gp=ax(MAP.pitch)*sg('pitch'),gt=ax(MAP.thr)*sg('thr');
  yaw+=dz(gy);roll+=dz(gr);pitch+=dz(gp)*(S.invPitch?-1:1);padOn=true;
  if(padIsRadio(p)){const t=clamp((gt+1)/2,0,1);st.thr=t}else{st.thr=clamp(st.thr+dz(gt)*.7*dt,0,1)}
  if(MAP.arm>=0){const a=ax(MAP.arm);if(a>.4&&!api.armed())api.tryArm();if(a<=.4&&api.armed())api.disarm()}
  const b=i=>p.buttons[i]&&p.buttons[i].pressed;const edge=i=>b(i)&&!padPrevBtn[i];
  if(learnBtn){for(let i=0;i<p.buttons.length;i++)if(edge(i)){BIND[learnBtn]=i;learnBtn=null;api.rebuildPanel();break}}
  else{if(edge(BIND.arm)&&MAP.arm<0)api.tryArm();if(edge(BIND.reset))api.resetUpright();if(edge(BIND.menu))api.togglePanel();
   const cd=(b(BIND.camUp)?1:0)-(b(BIND.camDown)?1:0);if(cd){const o=Math.round(S.tilt);S.tilt=clamp(S.tilt+cd*18*dt,0,60);if(Math.round(S.tilt)!==o){api.say('CAMERA TILT '+Math.round(S.tilt)+' DEG',900);const sl=document.querySelector('input[data-k=tilt]');if(sl){sl.value=S.tilt;$('#v_tilt').textContent=Math.round(S.tilt)}}}}
  padPrevBtn=p.buttons.map(x=>x.pressed);
  if(learn){if(!learnBase)learnBase=[...p.axes];let bi=-1,bd=.5;for(let i=0;i<p.axes.length;i++){const d=Math.abs(p.axes[i]-learnBase[i]);if(d>bd){bd=d;bi=i}}
   if(bi>=0){MAP[learn]=bi;if(learn!=='arm')INV[learn]=(p.axes[bi]-learnBase[bi])<0?(learn==='thr'||learn==='pitch'?false:true):(learn==='thr'||learn==='pitch'?true:false);learn=null;learnBase=null;api.rebuildPanel()}}
 }
 // touch
 for(const side of['L','R']){const t=touch[side];if(!t)continue}
 const hov=clamp(Math.pow(S.gravity/(S.twr*9.81),1/S.thrCurve),.02,.9),armed=api.armed&&api.armed();
 if(S.thrSpring&&(touch.L||!padOn)){ // spring: stick centre = hover once armed, stick down = zero, release snaps back
  const base=armed?hov:0;
  if(touch.L){yaw+=tcv(touch.L.dx,S.tTravel||70);const v=tcv(-touch.L.dy,S.tThr||110);const tg=v>=0?lerp(base,1,v):lerp(0,base,1+v);st.thr=clamp(tg,0,1)}
  else if(!keys['w']&&!keys['s']&&!padOn)st.thr+=(base-st.thr)*Math.min(1,dt*9)
 }else if(touch.L){yaw+=tcv(touch.L.dx,S.tTravel||70);st.thr=clamp(touch.L.thr0-touch.L.dy/(S.tThr?S.tThr*1.55:170),0,1)}
 if(touch.R){roll+=tcv(touch.R.dx,S.tTravel||70);pitch+=tcv(-touch.R.dy,S.tTravel||70)}
 inp.roll=clamp(roll,-1,1);inp.pitch=clamp(pitch,-1,1);inp.yaw=clamp(yaw,-1,1);inp.thr=st.thr;inp.gain=padOn?S.padSens:1}
addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(e.target.tagName==='SELECT'||e.target.tagName==='INPUT')return;keys[k]=true;
 if(k===' '){e.preventDefault();if(!e.repeat)api.tryArm()}if(k==='r'&&!e.repeat)api.resetUpright();if(k==='n'&&!e.repeat)api.nextSpot();if((k==='escape'||k==='tab')&&!e.repeat){e.preventDefault();api.togglePanel()}if(k==='m')api.setMute()
 if(['arrowup','arrowdown','arrowleft','arrowright'].includes(k))e.preventDefault()});
addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=false});
addEventListener('blur',()=>{for(const k in keys)keys[k]=false});
const stEl={L:$('#stL'),R:$('#stR')};
function stickShow(side,t){const el=stEl[side];if(!t){el.style.display='none';return}el.style.display='block';el.style.left=t.ox+'px';el.style.top=t.oy+'px';
 const m=Math.hypot(t.dx,t.dy),k=m>70?70/m:1;el.firstElementChild.style.transform=`translate(${t.dx*k}px,${t.dy*k}px)`}
function tstart(e){for(const t of e.changedTouches){if(t.target.closest('.ui'))continue;const side=t.clientX<innerWidth/2?'L':'R';if(touch[side])continue;touch[side]={id:t.identifier,t0:performance.now(),ox:t.clientX,oy:t.clientY,dx:0,dy:0,thr0:st.thr};stickShow(side,touch[side]);e.preventDefault()}}
function tmove(e){for(const t of e.changedTouches)for(const side of['L','R']){const s=touch[side];if(s&&s.id===t.identifier){s.dx=t.clientX-s.ox;s.dy=t.clientY-s.oy;stickShow(side,s);e.preventDefault()}}}
let rTap=0;
function tend(e){for(const t of e.changedTouches)for(const side of['L','R']){const s=touch[side];if(s&&s.id===t.identifier){
 if(Math.hypot(s.dx,s.dy)<18&&performance.now()-s.t0<280&&api.tapFire&&api.tapFire()){}else if(side==='R'&&Math.hypot(s.dx,s.dy)<18&&performance.now()-s.t0<280){const n=performance.now();
  if(n-rTap<450){rTap=0;if(api.armed()){api.tryArm()}else if(touch.L&&st.thr<.15){api.tryArm()}else api.say('HOLD LEFT STICK DOWN, DOUBLE TAP RIGHT SIDE',1400)}else{rTap=n}}
 touch[side]=null;stickShow(side,null)}}}
document.addEventListener('touchstart',tstart,{passive:false});document.addEventListener('touchmove',tmove,{passive:false});document.addEventListener('touchend',tend);document.addEventListener('touchcancel',tend);


const ctl={inp,st,MAP,INV,BIND,BNAME,keys,update,curPad,padIsRadio};
Object.defineProperty(ctl,'learn',{get:()=>learn,set:v=>{learn=v;learnBase=null}});
Object.defineProperty(ctl,'learnBtn',{get:()=>learnBtn,set:v=>{learnBtn=v}});
return ctl}
