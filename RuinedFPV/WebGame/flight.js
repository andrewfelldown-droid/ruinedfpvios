// FLIGHT MODULE - acro quad physics. No renderer, no DOM. Any scene (Sesh, RUINED, ...) can import this.
import * as THREE from './vendor/three.module.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const DEFAULTS={dropExtra:.4,gravity:9.81,twr:9,thrCurve:1,drag:.012,motorTau:.004,angTau:.03,rcRate:1.0,superRate:.7,expo:.2,yawScale:.8,tilt:30,fov:90,dead:.04,shake:.5,volume:.5,music:.6,ladder:1,invPitch:0,thrMode:'radio',thrSpring:0,padSens:1,tTravel:70,tThr:110,tExpo:0,tDead:.03,dmgStrength:1};
export const PRESETS={
 Freestyle:{gravity:9.81,twr:9,thrCurve:1,drag:.012,motorTau:.004,angTau:.03,rcRate:1.0,superRate:.7,expo:.2,yawScale:.8,tilt:30,fov:90},
 Race:{gravity:9.81,twr:12,thrCurve:1,drag:.011,motorTau:.003,angTau:.022,rcRate:1.3,superRate:.75,expo:.05,yawScale:.9,tilt:40,fov:95},
 Cinewhoop:{gravity:9.81,twr:4,thrCurve:1,drag:.03,motorTau:.06,angTau:.07,rcRate:.7,superRate:.45,expo:.3,yawScale:.7,tilt:12,fov:85},
 Floaty:{gravity:3.5,twr:5,thrCurve:1,drag:.006,motorTau:.04,angTau:.04,rcRate:1.0,superRate:.6,expo:.2,yawScale:.8,tilt:30,fov:90},
 Heavy:{gravity:14,twr:5,thrCurve:1,drag:.016,motorTau:.05,angTau:.05,rcRate:.9,superRate:.6,expo:.25,yawScale:.7,tilt:25,fov:90}
};
export const SLIDERS=[
 ['Physics',[['gravity','Gravity',0,20,.1],['dropExtra','Zero-throttle drop',0,2,.05],['twr','Thrust power',2,16,.1],['thrCurve','Throttle curve',1,2.5,.05],['drag','Air drag',0,.04,.001],['motorTau','Motor lag',.003,.15,.001],['angTau','Rotation snap',.005,.15,.005]]],
 ['Rates',[['rcRate','Rate',.3,2,.05],['superRate','Super rate',0,.95,.01],['expo','Expo',0,1,.01],['yawScale','Yaw rate',.3,1.5,.05]]],
 ['Camera',[['tilt','Tilt angle',0,60,1],['fov','Field of view',60,120,1],['shake','Prop vibration',0,1,.05]]],
 ['Touch',[['tTravel','Touch stick travel (px, lower = more sensitive)',30,150,1],['tThr','Touch throttle travel (px)',60,220,1],['tExpo','Touch expo (softer near center)',0,.8,.05],['tDead','Touch deadzone',0,.2,.01]]],
 ['Input',[['padSens','Controller sensitivity',.3,2,.05],['dead','Deadzone',0,.25,.01],['dmgStrength','Damage strength (0 = off, 2 = blows up)',0,2,.05],['volume','Flight sound',0,1,.05],['music','Music',0,1,.05]]]
];

export class Flight{
 constructor(S){this.S=S;this.P=new THREE.Vector3();this.V=new THREE.Vector3();this.Q=new THREE.Quaternion();this.W=new THREE.Vector3();
  this.armed=false;this.motor=0;this.flightT=0;this.battV=16.8;this.crashT=0;
  this.dmg=[0,0,0,0];// FL, FR, BL, BR : 0 fine .. 1 dead
  this._qd=new THREE.Quaternion();this._ax=new THREE.Vector3();this._up=new THREE.Vector3()}
 rateCurve(x,scale=1){const S=this.S;const e=Math.abs(x);const xe=x*(e*e*e*S.expo+(1-S.expo));const sf=1/clamp(1-Math.abs(xe)*S.superRate,.02,1);return 200*S.rcRate*xe*sf*scale*Math.PI/180}
 thrustAccel(t){return this.S.twr*9.81*Math.pow(t,this.S.thrCurve)}
 spawn(x,y,z,yaw){this.P.set(x,y,z);this.V.set(0,0,0);this.W.set(0,0,0);this.Q.setFromAxisAngle(new THREE.Vector3(0,1,0),yaw);this.armed=false;this.motor=0;this.flightT=0;this.repair()}
 upright(minY){const e=new THREE.Euler().setFromQuaternion(this.Q,'YXZ');this.Q.setFromEuler(new THREE.Euler(0,e.y,0,'YXZ'));this.P.y=Math.max(this.P.y,minY)+.2;this.V.set(0,0,0);this.W.set(0,0,0);this.armed=false}
 repair(){this.dmg=[0,0,0,0]}
 // n = contact normal (world, pointing away from surface), speed = impact speed m/s. Damages the corner nearest the contact.
 hit(n,speed){const k=this.S.dmgStrength;if(!k||speed<4)return;const l=n.clone().multiplyScalar(-1).applyQuaternion(this.Q.clone().invert());
  const side=l.x>=0?1:0,fr=l.z<0?0:2;const base=Math.min(1,(speed-4)/24)*k;
  for(let i=0;i<4;i++){const ix=i%2,iz=i<2?0:2;let w=(ix===side?1:.25)*(iz===fr?1:.25);if(i===(fr+side))w=1.2;this.dmg[i]=Math.min(1,this.dmg[i]+base*w*.7)}}
 // simulated damage: no separate motor model, thrust loss + a pull that the pilot has to fight with the sticks
 damageEffects(){const d=this.dmg;const e=d.map(x=>1-x);const mean=(e[0]+e[1]+e[2]+e[3])/4;
  // motors: FL(-x,-z) FR(+x,-z) BL(-x,+z) BR(+x,+z); spin dirs alternate
  const pitch=-(-(e[0]-mean)-(e[1]-mean)+(e[2]-mean)+(e[3]-mean));
  const roll=(-(e[0]-mean)+(e[1]-mean)-(e[2]-mean)+(e[3]-mean));
  const yaw=(e[0]-mean)-(e[1]-mean)-(e[2]-mean)+(e[3]-mean);
  return {scale:mean,pitch,roll,yaw}}
 tryArm(thr){if(this.armed){this.armed=false;return 'disarmed'}if(thr>.05)return 'high';this.armed=true;this.flightT=0;return 'armed'}
 // I = {roll,pitch,yaw,thr} each -1..1 (thr 0..1). collide(dt) is the host scene's hook.
 step(dt,I,collide){const S=this.S,W=this.W,Q=this.Q,V=this.V,P=this.P,qd=this._qd,ax=this._ax,up=this._up;
  const g=I.gain||1;const de=this.damageEffects(),mo=this.motor;
  const tx=-this.rateCurve(I.pitch)*g+de.pitch*3.5*mo,tz=-this.rateCurve(I.roll)*g+de.roll*3.5*mo,ty=-this.rateCurve(I.yaw,S.yawScale)*g+de.yaw*2*mo;
  const live=this.armed;const tau=live?S.angTau:.25;const al=1-Math.exp(-dt/tau);
  W.x+=((live?tx:0)-W.x)*al;W.y+=((live?ty:0)-W.y)*al;W.z+=((live?tz:0)-W.z)*al;
  const ang=W.length()*dt;if(ang>1e-8){ax.copy(W).normalize();qd.setFromAxisAngle(ax,ang);Q.multiply(qd).normalize()}
  const cmd=this.armed?I.thr:0;this.motor+=(cmd-this.motor)*(1-Math.exp(-dt/S.motorTau));
  const acc=this.armed?this.thrustAccel(this.motor)*de.scale:0;
  up.set(0,1,0).applyQuaternion(Q);
  const sp=V.length();
  V.x+=up.x*acc*dt;V.y+=(up.y*acc-S.gravity-S.dropExtra*S.gravity*Math.pow(1-clamp(this.motor,0,1),3))*dt;V.z+=up.z*acc*dt;
  const dr=.1+S.drag*sp;V.multiplyScalar(Math.exp(-dr*dt));
  P.addScaledVector(V,dt);
  if(this.crashT>0)this.crashT-=dt;
  if(collide)collide(dt);
  if(this.armed){this.flightT+=dt;this.battV=Math.max(13.2,this.battV-dt*(.0004+.0012*this.motor))}
 }
}
