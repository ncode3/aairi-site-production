(()=>{
'use strict';
const $=id=>document.getElementById(id),all=s=>Array.from(document.querySelectorAll(s)),
 str=(id,t)=>$(id).textContent=t,html=(id,x)=>$(id).innerHTML=x,
 press=(s,flag)=>all('[data-'+s+']').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset[s]===String(flag)))),
 fmt=x=>x.toFixed(1)+'%',pad=v=>String(v).padStart(2,'0'),clock=x=>[Math.floor(x/3600),Math.floor(x/60)%60,Math.floor(x%60)].map(pad).join(':'),
 elapsed=x=>{let t=Math.round(x*10);return Math.floor(t/600)+'m '+((t%600)/10).toFixed(1)+'s'},
 letter=a=>String.fromCharCode(65+a),
 policy=p=>Lab.policies[p], floorName=f=>f?'Upper':'Ground',choice=(val,t)=>'<option value="'+val+'">'+t+'</option>';
let cfg={...Lab.def},n=10,offline=0,p=0,f=0,tab='sim',study,result,sample,scenes=[],time=7320,playing=false,follow=-1,hits=[],resize=true,full=false,trace=false,until=null;
let stress=null,token=0,drawn=0,prev=0,dirty=true;
const canvas=$('scene'),ctx=canvas.getContext('2d'),active=()=>n-offline,policyLabel=()=>policy(p).toLowerCase().replace(' · ',' aisles and '),
 closedLabel=()=>cfg.closed<0?'All aisles open':'Aisle '+letter(cfg.closed)+' closed',
 minRow=()=>study.grid.findIndex(r=>r?.some(z=>z.pass)), minAt=k=>study.grid.findIndex(r=>r?.[k].pass);
function invalidate(){stress=null;token++;str('stressStart','Test 20 shifts');$('stressDown').hidden=true;html('stress','');$('stressStart').disabled=false}
function recalc(){
 invalidate();study=Lab.sweep(cfg);scenes=[];setResult()
}
function setResult(){
 pause();follow=-1;until=null;
 result=study.detail(active(),p);sample=result.orders.filter(o=>o.id>0);
 scenes=[];trace=false;$('orderPanel').hidden=true;str('trace','Trace slowest order ↗');
 $('offline').checked=!!offline;$('offline').disabled=n<=1;$('blocked').value=cfg.closed;
 $('smaller').disabled=n<=1+offline;$('larger').disabled=n>=16;
 str('size',n);press('rule',p%2);press('loop',p>>1);
 $('status').className='pill'+(result.pass?' good':'');str('status',result.pass?'Pass':'Miss');
 str('score',fmt(result.share));str('fraction',result.ok+' of 240 orders');
 str('p95',elapsed(result.p95));str('through',Number(result.rate.toFixed(2)).toString());
 str('seedlink','Simulated · Seed '+cfg.seed+' ↗');
 str('runLabel',active()+' active  ·  Seed '+cfg.seed+'  ·  '+cfg.leg+'s travel');
 str('notice',[cfg.closed>=0?closedLabel():'',offline?'1 offline':''].filter(Boolean).join(' · '));
 html('follow',choice(-1,'All robots')+result.bots.map(b=>choice(b.id,'Robot '+pad(b.id+1))).join(''));
 html('late',[0,1].map(fl=>{
  let a=sample.filter(q=>q.f===fl),b=a.filter(q=>q.cycle<=600).length;
  return band(floorName(fl)+' floor',b+' of '+a.length+' on time',100*b/Math.max(1,a.length),b/a.length>=.95)
 }).join(''));
 html('outage','<div class="duo">'+[n,n-1].map((size,i)=>{
  let s=study.grid[size]?.[p];
  return '<div><span>'+(i?'One offline':'Full fleet')+'</span><b class="'+(s?.pass?'hit':'miss')+'">'+(s?fmt(s.share):'0%')+'</b><span>'+size+' active · '+(s?.pass?'Pass':'Miss')+'</span></div>'
 }).join('')+'</div>');
 $('scrub').max=Math.max(Lab.end,Math.ceil(Math.max(...sample.map(o=>o.arrive))));
 time=Math.min(time,Lab.end);$('scrub').value=time;
 for(let key of ['leg','pick','lift','seed'])$(key).value=cfg[key];
 dirty=true;resize=true;learningChanged();
}
function band(left,right,num,passed){
 return '<div class="band"><div class="row"><b>'+left+'</b><span>'+right+'</span></div><div class="bar"><div class="'+(passed?'pass':'')+'" style="width:'+num+'%"></div></div></div>'
}
function changeTab(key){
 if(key!=='sim'){pause();enlarge(false)}
 tab=key;press('tab',key);for(let t of ['sim','tests','model','learning'])$(t).hidden=key!==t;
 if(key==='learning'){
  const fragment=offline?'#learning-outage':'#learning';
  if(location.hash!==fragment)history.replaceState(null,'',location.pathname+location.search+fragment);
  loadModel(false)
 }else if(location.hash.startsWith('#learning'))history.replaceState(null,'',location.pathname+location.search);
 if(key==='tests')tests();
 if(key==='sim'){resize=true;dirty=true}
 window.scrollTo(0,0)
}
for(let b of all('[data-tab],[data-go]'))b.onclick=()=>changeTab(b.dataset.tab||b.dataset.go);
function updatePick(next){
 if(next!==p)invalidate();
 p=next;setResult()
}
all('[data-rule]').forEach(b=>b.onclick=()=>updatePick((p&2)+Number(b.dataset.rule)));
all('[data-loop]').forEach(b=>b.onclick=()=>updatePick((p&1)+2*Number(b.dataset.loop)));
$('larger').onclick=()=>{if(n<16){n++;setResult()}};
$('smaller').onclick=()=>{if(n>1+offline){n--;setResult()}};
$('blocked').onchange=e=>{cfg.closed=+e.target.value;recalc()};
$('offline').onchange=e=>{offline=+e.target.checked;setResult()};
$('reset').onclick=()=>{clearTimeout(autoTimer);$('autoTrain').checked=false;lastSetup='';cfg={...Lab.def};p=0;n=10;f=0;offline=0;time=7320;full=false;$('speed').value=24;
 $('rulePrice').value=$('botPrice').value='';enlarge(false);recalc();changeTab('sim')};
$('apply').onsubmit=e=>{e.preventDefault();for(let k of ['leg','lift','pick','seed'])cfg[k]=+$(k).value;recalc();changeTab('tests')};
$('inc').onclick=()=>{$('leg').value=Math.min(90,Math.round((Number($('leg').value)+1)*10)/10);$('leg').focus()};
function enlarge(flag){$('scene').closest('.view').classList.toggle('enlarged',flag);let txt=flag?'Shrink replay':'Enlarge replay';$('expand').setAttribute('aria-label',txt);$('expand').title=txt;
 $('expand').querySelector('path').setAttribute('d',flag?'M9 4v5H4m16 0h-5V4M4 15h5v5m6 0v-5h5':'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5');dirty=true;resize=true}
$('expand').onclick=()=>enlarge(!document.querySelector('.enlarged'));
document.addEventListener('keydown',e=>{if(e.key==='Escape')enlarge(false)});
function transport(){
 $('play').setAttribute('aria-label',playing?'Pause replay':'Play replay');
 $('play').querySelector('path').setAttribute('d',playing?'M4 3H8V17H4ZM12 3H16V17H12Z':'M5 3 17 10 5 17Z')
}
function pause(){playing=false;transport()}
function play(){if(time>=+$('scrub').max)time=0;playing=true;prev=performance.now();transport();dirty=true}
$('play').onclick=()=>playing?pause():play();
$('scrub').oninput=e=>{time=+e.target.value;until=null;dirty=true};
function track(bot){
 follow=bot;$('follow').value=bot;until=null;dirty=true
}
$('follow').onchange=e=>track(+e.target.value);
for(let b of all('[data-floor]'))b.onclick=()=>{f=+b.dataset.floor;track(-1)};
canvas.onclick=e=>{
 const rect=canvas.getBoundingClientRect(),ratio=canvas.width/rect.width;
 let x=(e.clientX-rect.left)*ratio,y=(e.clientY-rect.top)*ratio,
  nearest=hits.map(a=>[Math.hypot(a.px-x,a.py-y),a.bot]).sort((a,b)=>a[0]-b[0])[0];
 track(nearest&&nearest[0]<Math.max(ratio*18,canvas.width*.04)&&nearest[1]!==follow?nearest[1]:-1)
};
function paint(){
 if(resize){
  let d=Math.min(2.4,devicePixelRatio||1),w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  let res=Math.min(d,2100/w);canvas.width=Math.round(w*res);canvas.height=Math.round(h*res);resize=false
 }
 const W=canvas.width,H=canvas.height,px=W/canvas.clientWidth,top=(canvas.clientWidth<550?43:31)*px,bt=20*px;
 let size=Math.min(W/23.4,(H-top-bt)/14.3);
 let pos=result.bots.map(b=>Warehouse.position(b,time)),a=pos.filter(q=>q.f===0).length;
 str('n0',a);str('n1',pos.length-a);
 if(follow>=0){
  let q=pos[follow];f=q.f;
  const verb=['','Loading','Driving','Turning','Picking','In lift','Unloading','Packing','Charging'][q.cat];
  let detail=q.idle?'Idle at dock '+(q.a-17):q.cat===8?(q.wait?'Waiting for charge':'Charging'):
   (q.id>0?'Order #'+q.id:'Warm-up')+' · '+(q.wait?'Waiting for '+Lab.labels[q.cat].toLowerCase():verb)+(q.cat===4?' '+letter(q.a-6):'');
  str('tracking',detail)
 }else str('tracking',time>Lab.end?'Finishing orders released before shift end.':'Select a robot to follow its route.');
 press('floor',f);
 if(!scenes[f])scenes[f]=Warehouse.scene(result,f,Math.min(92,Math.max(45,Math.ceil(size))));
 ctx.clearRect(0,0,W,H);hits=scenes[f](ctx,time,W/2,top+(H-top-bt)/2,size,follow);
 $('scrub').value=time;str('clock',clock(time));
 dirty=false
}
function frame(now){
 if(tab==='sim'&&!document.hidden){
  if(playing&&now-drawn>=32){
   time+=Math.max(0,Math.min((now-prev)/1000,.15))*Number($('speed').value);
   let last=until||+$('scrub').max;
   if(time>=last){time=last;pause();until=null}
   prev=now;drawn=now;dirty=true
  }
  if(dirty)paint()
 }
 requestAnimationFrame(frame)
}
function orderSummary(){
 let o=sample.find(x=>x.id==+$('order').value);if(!o)return;
 let steps=result.log.filter(z=>z.id===o.id&&z.cat<=6),drive=0,service=0,lift=0,other=0,liftq=0;
 for(let z of steps){
  let dur=z.end-z.start;
  if(z.cat===2||z.cat===3)drive+=dur;
  else if(z.cat===5)lift+=dur;
  else service+=dur;
  if(z.cat===5)liftq+=z.start-z.request;else other+=z.start-z.request
 }
 let parts=[['Waiting for a robot',o.assigned-o.t],['Driving and turns',drive],['Load, two picks and unload',service],['Lift rides',lift],['Lift queue',liftq],['Other queues',other]];
 let route=steps.filter(z=>z.cat===4).map(z=>letter(z.a-6)).join(' → ');
 html('orderStats','<p>'+floorName(o.f)+' floor · '+route+' · Robot '+pad(o.bot+1)+'</p>'+parts.map(([name,z])=>'<div class="detailrow"><span>'+name+'</span><b>'+z.toFixed(1)+' s</b></div>').join('')+
 '<div class="detailrow"><strong>Return to packing</strong><b class="'+(o.cycle<=600?'hit':'miss')+'">'+elapsed(o.cycle)+'</b></div>');
}
$('trace').onclick=()=>{
 trace=!trace;$('orderPanel').hidden=!trace;str('trace',trace?'Hide breakdown':'Trace slowest order ↗');
 if(trace){html('order',sample.slice().sort((a,b)=>b.cycle-a.cycle).map(x=>choice(x.id,'#'+x.id+' · '+elapsed(x.cycle)+(x.cycle>600?' · Late':''))).join(''));orderSummary()}
};
$('order').onchange=orderSummary;
$('ride').onclick=()=>{
 const o=sample.find(x=>x.id==+$('order').value);time=o.assigned;track(o.bot);until=o.arrive-.001;
 $('speed').value=60;play();document.querySelector('.view').scrollIntoView({block:'center'})
};
function tests(){
 let min=minRow(),best=min<1?null:study.grid[min].findIndex(z=>z.pass),r=best===null?null:study.grid[min][best];
 str('minFleet',r?min+(min===1?' active robot':' active robots'):'No fleet passed');
 str('minInfo',r?policy(best)+' · '+r.ok+' of 240 on time. '+(min>1?'The best result with '+(min-1)+' active was '+fmt(Math.max(...study.grid[min-1].map(z=>z.share)))+'.':''):'No combination of 1–16 robots and the four policies met the target on this shift.');
 $('trymin').hidden=!r;$('trymin').onclick=()=>replay(min,best);
 str('matrixNote','Seed '+cfg.seed+' · '+cfg.leg+'s per half-aisle · '+closedLabel()+'. The outline marks your current run. Green cells meet the target.');
 let marked=[8,10,12,14],shown=new Set(full?Array.from({length:16},(_,i)=>i+1):[...marked,active(),9,11,13,15,16,min,min-1,min+1].filter(v=>v>=1&&v<=16));
 html('cells',Array.from(shown).sort((a,b)=>a-b).map(i=>'<tr class="'+(marked.includes(i)?'main':'')+'"><th scope="row">'+i+'</th>'+study.grid[i].map((z,j)=>'<td><button class="'+(z.pass?'met ':'')+(i===active()&&p===j?'selected':'')+'" data-size="'+i+'" data-pol="'+j+'" aria-label="'+i+' robots, '+policy(j)+', '+fmt(z.share)+', '+(z.pass?'pass':'miss')+'">'+fmt(z.share)+'</button></td>').join('')+'</tr>').join(''));
 for(let b of all('[data-size]'))b.onclick=()=>replay(+b.dataset.size,+b.dataset.pol);
 str('allRows',full?'Show key sizes':'Show all 16 sizes');
 const v=active(),sw=study.grid[v][p^1],add=study.grid[v+1]?.[p];
 str('trade','With '+v+' active robots, '+fmt(result.share)+' arrive on time using '+policyLabel()+' dispatch. Switching to '+(p%2?'nearest':'longest')+' idle gives '+fmt(sw.share)+'. '+(add?'Adding one robot under the current rule gives '+fmt(add.share)+'.':'The current fleet is at the 16-robot test limit.'));
 str('stressIntro',policy(p)+' · '+closedLabel()+'. How often does each fleet pass with order seeds '+cfg.seed+'–'+(cfg.seed+19)+'?');prices();
 if(!stress&&$('stressStart').disabled===false)startStress();else if(stress)showStress(stress)
}
function replay(i,j){n=i;offline=0;f=0;updatePick(j);changeTab('sim')}
$('allRows').onclick=()=>{full=!full;tests()};
function prices(){
 let a=$('rulePrice'),b=$('botPrice');
 if(!a.value||!b.value||!a.checkValidity()||!b.checkValidity())return str('costSummary','Use the same time horizon for both estimates.');
 let diff=+b.value- +a.value;
 str('costSummary',active()===16?'Select 15 or fewer active robots for a paired comparison.':diff===0?'Both options cost the same. Check which passes.':
 'Changing the rule costs '+Math.abs(diff).toLocaleString('en-US',{style:'currency',currency:'USD'})+(diff>0?' less':' more')+' than adding one robot. Check which passes.')
}
$('rulePrice').oninput=$('botPrice').oninput=prices;
function showStress(rows){
  const counts=rows[0].map((z,j)=>rows.filter(shift=>shift[j].pass).length),first=counts.indexOf(20)+1;
  const ns=[...new Set([8,9,10,11,12,14,16,active(),first,first-1].filter(v=>v>0))].sort((a,b)=>a-b);
  html('stress',ns.map(k=>band(k+' active',counts[k-1]+' / 20 shifts',5*counts[k-1],counts[k-1]===20)).join('')+
   '<p class="help">'+(first?'The smallest fleet to pass all 20 shifts had '+first+' active.':'No size passed all 20 shifts.')+' Future shifts may differ.</p>');
}
function startStress(){
 const cur=++token,config={...cfg},chosen=p;let rows=[],i=0;
 $('stressStart').disabled=true;$('stressDown').hidden=true;
 const step=()=>{
  if(cur!==token)return;
  let seed=config.seed+i,plan=Lab.build(config,chosen>>1,Lab.manifest(seed));
  rows.push(Array.from({length:16},(_,k)=>Lab.run(plan,k+1,chosen%2)));
  i++;str('stressStart','Testing '+i+' of 20…');
  if(i<20){setTimeout(step,4);return}
  stress=rows;
  showStress(rows);
  $('stressStart').disabled=false;str('stressStart','Run again');$('stressDown').hidden=false;
 };
 setTimeout(step,25)
}
$('stressStart').onclick=startStress;
function download(kind){
 let fields=['seed','half_aisle_s','pick_mean_s','lift_s','closed_aisle','active_robots','one_way','dispatch'];
 const prefix=(z,seed=cfg.seed)=>[seed,cfg.leg,cfg.pick,cfg.lift,cfg.closed===-1?'none':letter(cfg.closed),z.n,z.loop,z.rule?'longest_idle':'nearest_idle'];
 const num=x=>Number(x.toFixed(5));let rows;
 if(kind==='orders'){
  fields.push('order','floor','requested_1','requested_2','actual_1','actual_2','robot','released_s','assigned_s','at_packing_s','packed_s','cycle_s','on_time','fleet_owned','offline');
  const bin=a=>letter(cfg.closed===a?(a+1)%6:a);
  rows=sample.map(o=>prefix(result).concat([o.id,o.f+1,letter(o.a),letter(o.b),bin(o.a),bin(o.b),o.bot+1,...[o.t,o.assigned,o.arrive,o.packed,o.cycle].map(num),Number(o.cycle<=600),n,offline]));
 }else if(kind==='events'){
  fields.push('order','warm_up','robot','activity','resource','floor','from_node','to_node','requested_s','start_s','end_s','queue_s','fleet_owned','offline');
  rows=result.log.map(z=>prefix(result).concat([z.id,Number(z.id<=0),z.bot+1,Lab.labels[z.cat],z.resource,z.f+1,z.a,z.b,...[z.request,z.start,z.end,z.start-z.request].map(num),n,offline]));
 }else{
  let sets=kind==='matrix'?[study.grid.slice(1).flat()]:stress;if(!sets)return;
  fields.push('orders','on_time_count','on_time_pct','pass','p95_s','mean_s','packed_per_hour',...Lab.labels.map(q=>'mean_queue_s_'+q.toLowerCase()));
  rows=sets.flatMap((set,i)=>set.map(z=>prefix(z,cfg.seed+i).concat([z.total,z.ok,num(z.share),Number(z.pass),num(z.p95),num(z.mean),z.rate,...z.wait.map(num)])));
 }
 const url=URL.createObjectURL(new Blob([[fields,...rows].map(row=>row.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8;'}));
 const a=document.createElement('a');a.href=url;a.download='AARI_'+kind+'_'+cfg.seed+'.csv';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000)
}
for(let b of all('[data-dl]'))b.onclick=()=>download(b.dataset.dl);
// Share the canonical, reproducible starting shift. Keep local cost entries private.
let hintTimer;
function message(t) {
 clearTimeout(hintTimer);
 str('notify', t);
 $('notify').hidden=false;
 hintTimer=setTimeout(()=>{$('notify').hidden=true},2600);
}
$('share').onclick=async ()=>{
 const url=document.querySelector('link[rel=canonical]').href;
 $('manual').hidden=true;
 if(navigator.share){
  try {await navigator.share({title:'AARI Warehouse Fleet Lab',url});return}
  catch(e){if(e.name==='AbortError')return}
 }
 try{await navigator.clipboard.writeText(url);message('Lab link copied')}
 catch{ $('manual').hidden=false;$('shareurl').focus();$('shareurl').select() }
};
const clip=$('clip'),movie=$('movie');
$('demo').onclick=()=>{
 pause();
 clip.showModal();
 if(!movie.hasAttribute('src')){
  movie.poster='assets/warehouse/walkthrough-poster.jpg';
  movie.src=movie.dataset.src;
 }
 movie.currentTime=0;
 movie.play().catch(()=>{ /* Native controls remain available. */ });
};
for(const link of all('.filmfoot a[target]'))link.addEventListener('click',()=>movie.pause());
$('closevideo').onclick=()=>clip.close();
clip.addEventListener('close',()=>{movie.pause();$('filmtext').hidden=true;$('readFilm').setAttribute('aria-expanded','false');str('readFilm','Read summary')});
clip.addEventListener('click',e=>{
 if(e.target!==clip)return;
 const r=clip.getBoundingClientRect();
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)clip.close();
});
$('readFilm').onclick=()=>{
 const info=$('filmtext');
 info.hidden=!info.hidden;
 $('readFilm').setAttribute('aria-expanded',String(!info.hidden));
 str('readFilm',info.hidden?'Read summary':'Hide summary');
 if(!info.hidden)info.scrollIntoView({block:'nearest'})
};

// Shared Q-learning is separate from the reproducible, local fleet comparisons.
const trainingURL='/api/warehouse-learning';
let requestID=0, lastSetup='', autoTimer, nextActive=null;
const standard=()=>[18,19].includes(cfg.leg)&&cfg.pick===60&&cfg.lift===30;
const scenario=()=>({n,offline,loop:p>>1,rule:p%2,closed:cfg.closed,leg:cfg.leg});
const profile=()=>Object.values(scenario()).join('.');
const autoOn=()=>$('autoTrain').checked;
function learningStatus(line,error=false){
 str('trainingStatus',line);
 $('trainingStatus').dataset.error=String(error);
 if(autoOn())str('learnLink',line+' →')
}
function learningChanged(){
 const setup=JSON.stringify([n,offline,p,cfg]);
 if(lastSetup===setup)return;
 lastSetup=setup;requestID++;clearTimeout(autoTimer);
 $('evidence').hidden=$('tryPlan').hidden=true;nextActive=null;
 $('train').disabled=!standard();$('refreshModel').disabled=!standard();
 $('toggleOutage').disabled=n<=1;
 str('toggleOutage',offline?'Restore robot':'Test an outage');
 str('trainingShift',active()+' active · '+result.ok+' of 240 on time');
 str('trainingConfig',policy(p)+' · '+closedLabel()+' · '+offline+' offline · '+cfg.leg+'s travel · Seed '+cfg.seed);
 str('nextPlan',standard()?'Checking for a plan…':'Local shift only');
 str('planDetail',standard()?'':'Shared training uses 18 or 19 seconds of travel, 60 seconds per pick and 30 seconds per lift. Set these under Model inputs or reset the lab.');
 if(autoOn()&&standard()){
  learningStatus('Automatic training queued');
  autoTimer=setTimeout(()=>loadModel(true),2500)
 }else{
  learningStatus(standard()?'':'Custom timings stay on this device.');
  if(!autoOn())str('learnLink','Train the fleet with this shift →')
 }
}
function showPlan(data,saved){
 const r=data.report;
 $('evidence').hidden=$('tryPlan').hidden=!r;
 if(!r){
  str('nextPlan','Start with '+active()+' active');
  str('planDetail','There is no saved plan for this setup yet. Train once to compare three fleet decisions with keeping the current size.');
  learningStatus('Ready for the first round.');
  return;
 }
 const words={promoted:'A new plan earned a higher reward.',retained:'The previous plan still leads.',baseline:'The fixed fleet stays in place.'};
 str('nextPlan',r.selected.plan.join(' → '));
 str('planDetail',words[r.decision]+' Each number is the active fleet for one shift.'+(offline?' The outage stays in effect. Extra active robots require spares.':''));
 nextActive=r.selected.plan[0];
 str('tryPlan','Replay with '+nextActive+' active →');
 str('trainingCount','Round '+data.round+' · '+data.samples+' training shifts');
 str('holdout','Both plans used the same '+r.shifts+' new shifts ('+r.orders.toLocaleString('en-US')+' orders). A shift passes at 95% on time.');
 for(const [prefix,row] of [['fixed',r.baseline],['plan',r.selected]]){
  str(prefix+'Pass',row.passes+' / '+r.shifts);
  str(prefix+'OnTime',fmt(100*row.onTime/r.orders));
  str(prefix+'Fleet',(row.plan.reduce((a,b)=>a+b,0)/row.plan.length).toFixed(1));
  str(prefix+'Points',row.points.toFixed(2))
 }
 const {shifts,passes,onTime}=r.shared;
 str('sharedCount','For this setup, Azure replayed '+shifts+' contributed order '+(shifts===1?'list':'lists')+' and generated '+(data.samples-shifts)+' additional training shifts. The contributed runs passed '+passes+' of '+shifts+' times, with '+onTime+' of '+(240*shifts)+' orders on time. Recent duplicate seeds count once. Test orders stay separate.');
 const diff=r.selected.onTime-r.baseline.onTime;
 str('candidateResult','Q-learning proposed '+r.candidate.plan.join(' → ')+'. '+(diff?'The selected plan delivered '+diff+' more orders on time.':'The selected and fixed fleets delivered the same number of orders on time.'));
 learningStatus((saved?'Saved to Azure':'Loaded from Azure')+' · Round '+data.round);
}
async function loadModel(write){
 if(!standard())return;
 const id=++requestID, wanted=profile();
 if(write)clearTimeout(autoTimer);
 $('train').disabled=$('refreshModel').disabled=$('tryPlan').disabled=true;
 learningStatus(write?'Training and testing on new orders…':'Reading shared results…');
 try{
  const options={credentials:'omit',cache:'no-store',referrerPolicy:'strict-origin',signal:AbortSignal.timeout(20000)};
  if(write)Object.assign(options,{method:'POST',headers:{'Content-Type':'application/json','X-AARI-Training':'fleet-v1'},body:JSON.stringify({...scenario(),seed:cfg.seed})});
  const res=await fetch(trainingURL+(write?'':'?profile='+wanted),options);
  if(!res.ok)throw Error(String(res.status));
  const data=await res.json();
  if(data.profile!==wanted||data.version!=='fleetV1'||!Number.isInteger(data.round)||(write&&!data.report))throw Error('version');
  if(id===requestID)showPlan(data,write)
 }catch(err){
  if(id!==requestID)return;
  $('evidence').hidden=$('tryPlan').hidden=true;nextActive=null;
  const busy=['409','429'].includes(err.message);
  str('nextPlan',busy?'Training in progress':'Shared results unavailable');
  str('planDetail',busy?'Wait a few seconds and reload the saved results.':'You can still run the simulator and compare fleets on this device.');
  learningStatus(write?'Save unconfirmed. Reload before trying again.':'Could not load the shared plan.',true)
 }finally{
  if(id===requestID)$('train').disabled=$('refreshModel').disabled=$('tryPlan').disabled=false
 }
}
$('train').onclick=()=>loadModel(true);
$('refreshModel').onclick=()=>loadModel(false);
$('toggleOutage').onclick=()=>{
 offline=1-offline;setResult();changeTab('learning')
};
$('autoTrain').checked=false;
$('autoTrain').onchange=()=>{
 clearTimeout(autoTimer);
 str('learnLink',autoOn()?'Automatic training on · See results →':'Train the fleet with this shift →');
 learningStatus(autoOn()?'Automatic training on for future standard shifts.':'Automatic training off.')
};
$('tryPlan').onclick=()=>{
 if(nextActive===null)return;
 n=nextActive+offline;setResult();changeTab('sim')
};

new ResizeObserver(()=>{resize=true;dirty=true}).observe(canvas);
if(location.hash==='#learning-outage')offline=1;
recalc();
if(['#learning','#learning-outage'].includes(location.hash))changeTab('learning');
requestAnimationFrame(frame);
document.fonts.ready.then(()=>{scenes=[];dirty=true});
})();
