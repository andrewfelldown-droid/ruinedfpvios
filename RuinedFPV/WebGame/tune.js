// TUNE MODULE - slider menu, presets, controller mapping UI. Build it from a settings object + slider list.
export function createTune(panel,{S,D,PRESETS,SLIDERS,ctl,applyCam,extra}){
const $=s=>document.querySelector(s);
const {MAP,INV,BIND,BNAME}=ctl;
function toggle(){panel.classList.toggle('open')}
function buildPanel(){
 let h='<h2>Tune</h2><div class="small">The sim keeps running while this is open, so you can feel each change. Esc, Start or TUNE closes it.</div><h3>Presets</h3><div class="chips">'+Object.keys(PRESETS).map(k=>`<button class="chip" data-pre="${k}">${k}</button>`).join('')+'</div>';
 for(const [g,list] of SLIDERS){h+=`<h3>${g}</h3>`;for(const [k,l,mn,mx,st] of list){if(k==='volume'||k==='music')continue;h+=`<div class="row"><label>${l}</label><input type="range" data-k="${k}" min="${mn}" max="${mx}" step="${st}" value="${S[k]}"><span class="val" id="v_${k}">${fmt(S[k],st)}</span></div>`}}
 h+=`<div class="tog"><input type="checkbox" id="cLad" ${S.ladder?'checked':''}><label for="cLad">Horizon ladder on OSD</label></div>`;
 h+=`<div class="tog"><input type="checkbox" id="cDmg" ${S.dmgStrength>0?'checked':''}><label for="cDmg">Damage on (off = crashes never hurt the drone)</label></div>`;
 h+=`<div class="tog"><input type="checkbox" id="cInv" ${S.invPitch?'checked':''}><label for="cInv">Invert pitch</label></div>`;
 h+=`<h3>Throttle type</h3><div class="row"><select id="sThr"><option value="radio">Direct - throttle = stick position</option><option value="auto">Auto detect</option><option value="latched">Gamepad (stays where you leave it)</option></select></div>`;
 h+=`<h3>Button mapping</h3>${[['arm','Arm / disarm'],['camUp','Camera tilt up'],['camDown','Camera tilt down'],['reset','Reset upright'],['menu','Tune menu']].map(([k,l])=>`<div class="row"><label>${l}</label><span class="val" style="flex:1;text-align:left">${ctl.learnBtn===k?'press a button':(BNAME[BIND[k]]||('Button '+BIND[k]))}</span><button class="chip mini" data-bind="${k}">${ctl.learnBtn===k?'...':'Remap'}</button></div>`).join('')}<h3>Pad readout</h3><div class="small" id="padInfo" style="font-family:Menlo,monospace">no pad detected</div><h3>Stick mapping</h3><div class="small">Move a stick after pressing Learn. Standard pad is already set up. Use this for a radio over USB.</div>`;
 for(const [k,l] of [['thr','Throttle'],['yaw','Yaw'],['roll','Roll'],['pitch','Pitch'],['arm','Arm switch']]){
  h+=`<div class="row"><label>${l}</label><select data-ax="${k}">${k==='arm'?'<option value="-1">none</option>':''}${[0,1,2,3,4,5,6,7].map(i=>`<option value="${i}">axis ${i}</option>`).join('')}</select>${k==='arm'?'':`<label style="flex:0 0 auto"><input type="checkbox" data-inv="${k}" ${INV[k]?'checked':''}> inv</label>`}<button class="chip mini" data-learn="${k}">${ctl.learn===k?'move it':'Learn'}</button></div>`}
 if(extra)h+=extra.html();
 h+=`<h3>Other</h3><div class="chips"><button class="chip" id="cReset">Reset all</button><button class="chip" id="cClose">Close</button></div><div class="small">M mutes. R resets upright. N jumps to a new spot.</div>`;
 panel.innerHTML=h;if(extra)extra.bind(panel);
 panel.querySelectorAll('input[type=range]').forEach(el=>el.oninput=()=>{S[el.dataset.k]=+el.value;$('#v_'+el.dataset.k).textContent=fmt(+el.value,+el.step);applyCam();panel.querySelectorAll('.chip[data-pre]').forEach(c=>c.classList.remove('on'))});
 panel.querySelectorAll('[data-pre]').forEach(el=>el.onclick=()=>{Object.assign(S,PRESETS[el.dataset.pre]);buildPanel();applyCam();panel.querySelector(`[data-pre="${el.dataset.pre}"]`).classList.add('on')});
 $('#cLad').onchange=e=>S.ladder=e.target.checked?1:0;$('#cDmg').onchange=e=>{if(e.target.checked){S.dmgStrength=S._dmgPrev||1}else{S._dmgPrev=S.dmgStrength||1;S.dmgStrength=0}buildPanel()};
 $('#cInv').onchange=e=>S.invPitch=e.target.checked?1:0;
 $('#sThr').value=S.thrMode;$('#sThr').onchange=e=>S.thrMode=e.target.value;
 panel.querySelectorAll('[data-ax]').forEach(el=>{el.value=MAP[el.dataset.ax];el.onchange=()=>MAP[el.dataset.ax]=+el.value});
 panel.querySelectorAll('[data-inv]').forEach(el=>el.onchange=()=>INV[el.dataset.inv]=el.checked);
 panel.querySelectorAll('[data-bind]').forEach(el=>el.onclick=()=>{ctl.learnBtn=el.dataset.bind;buildPanel()});
 panel.querySelectorAll('[data-learn]').forEach(el=>el.onclick=()=>{ctl.learn=el.dataset.learn;buildPanel()});
 $('#cReset').onclick=()=>{Object.assign(S,D);buildPanel();applyCam()};$('#cClose').onclick=toggle}
function fmt(v,st){return st<.01?v.toFixed(3):st<.1?v.toFixed(2):st<1?v.toFixed(1):String(Math.round(v))}
return {build:buildPanel,toggle,fmt}}
