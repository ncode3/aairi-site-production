/* AARI Warehouse Lab. Queueing model for classroom experiments.
   All times in seconds. No network access or dependencies. */
const Lab=(()=>{
const H=3600, end=4*H, cols=6, stages=18, lift=5;
const def={seed:27,leg:18,pick:60,lift:30,closed:-1};
const policies=['Two-way · Nearest idle','Two-way · Longest idle','One-way · Nearest idle','One-way · Longest idle'];
const labels=['Fleet','Loading','Aisle','Junction','Bin','Lift','Unloading','Packing','Charging'];
const rnd=s=>()=>{s=(s+0x6D2B79F5)|0;let v=s;v=Math.imul(v^v>>>15,1|v);v^=v+Math.imul(v^v>>>7,61|v);return ((v^v>>>14)>>>0)/4294967296};
function manifest(seed){
 const r=rnd(seed),jobs=[];
 for(let h=-1;h<4;h++){
  let times=Array.from({length:60},()=>h*H+r()*H).sort((a,b)=>a-b);
  times.forEach(time=>{
   const a=Math.floor(r()*6),b=(a+1+Math.floor(r()*5))%6;
   jobs.push({id:jobs.length-59,t:time,f:+(r()<.25),a,b,from:Math.floor(a/2),to:Math.floor(b/2),load:18+10*r(),p1:.78+.44*r(),p2:.78+.44*r(),unload:16+10*r(),pack:42+27*r()});
  });
 }
 return jobs;
}
// Nodes 0..5 front, 6..11 pick bays, 12..17 back, 18..20 ground docks.
function network(cfg,loop){
 const n=21,d=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i==j?0:Infinity)),next=d.map(a=>a.map(()=>-1)),edges=[];
 function arc(a,b,s,both=true){d[a][b]=s;next[a][b]=b;if(both){d[b][a]=s;next[b][a]=a}edges.push({a,b,both,s})}
 for(let i=0;i<cols;i++){
  if(i<5)for(let off of [0,12])arc(i+off,i+off+1,.55*cfg.leg);
  if(i!==cfg.closed)for(let off of [0,6]){
   let a=i+off,b=a+6;if(loop&&i%2===1)[a,b]=[b,a];arc(a,b,cfg.leg,!loop);
  }
 }
 for(let i=0;i<3;i++)arc(18+i,i*2,.42*cfg.leg);
 for(let k=0;k<n;k++)for(let i=0;i<n;i++)for(let j=0;j<n;j++){
  if(d[i][j]>d[i][k]+d[k][j]+1e-8){d[i][j]=d[i][k]+d[k][j];next[i][j]=next[i][k]}
 }
 return {d,next,edges};
}
function build(cfg,loop,jobs){
 const net=network(cfg,loop), {d,next}=net;
 // Named resources store parallel server counts. FCFS service at each queue.
 const names=[],cap=[],idx=new Map();
 function res(k,n=1){if(!idx.has(k)){idx.set(k,cap.length);cap.push(n);names.push(k)}return idx.get(k)}
 const chargers=res('Charger',2),packers=res('Packing',2),el=res('Lift');
 function walk(path,a,b,f){
  while(a!==b){
   let z=next[a][b];if(z<0)throw Error('No route');
   let key=f+' / '+Math.min(a,z)+'-'+Math.max(a,z);
   path.push([res('Lane '+key),d[a][z],2,a,z,f]);
   if(z<6||z>=12&&z<18)path.push([res('Turn '+f+' / '+z),2,3,z,z,f]);
   a=z;
  }
 }
 const approach=Array.from({length:3},(_,i)=>Array.from({length:3},(_,j)=>{let p=[];walk(p,18+i,18+j,0);return p}));
 const alt=a=>a===cfg.closed?(a+1)%6:a;
 const routes=jobs.map(j=>{
  let p=[],f=j.f,from=18+j.from,to=18+j.to,a=alt(j.a)+6,b=alt(j.b)+6;
  p.push([res('Load '+j.from),j.load,1,from,from,0]);
  if(f){walk(p,from,lift,0);p.push([el,cfg.lift,5,lift,lift,0])}
  walk(p,f?lift:from,a,f);
  p.push([res('Pick '+f+' / '+a),cfg.pick*j.p1,4,a,a,f]);
  walk(p,a,b,f);
  p.push([res('Pick '+f+' / '+b),cfg.pick*j.p2,4,b,b,f]);
  walk(p,b,f?lift:to,f);
  if(f){p.push([el,cfg.lift,5,lift,lift,1]);walk(p,lift,to,0)}
  p.push([res('Unload '+j.to),j.unload,6,to,to,0]);
  return p;
 });
 return {cfg,net,loop,jobs,routes,approach,names,cap,chargers,packers};
}
function run(plan,n,rule,detail=false){
 const {cfg,net,jobs,routes,approach,cap,chargers,packers}=plan;
 if(n<1)throw Error('One active robot required');
 const idle=Array.from({length:n},(_,id)=>({id,loc:id%3,since:-H,trips:0,idx:0,path:null,trace:[]}));
 const bots=idle.slice(),available=cap.map(k=>Array(k).fill(-H));
 const heap=[],done=[],waits=Array(9).fill(0),log=[],packTimes=[],busy=[];
 let seq=0,head=0,released=0,packed=0,ok=0,turnaround=0;
 function push(t,kind,bot,job){
  let i=heap.length,ev={t,kind,bot,job,seq:seq++};
  while(i>0){const p=(i-1)>>1;if(heap[p].t<=t)break;heap[i]=heap[p];i=p}
  heap[i]=ev;
 }
 function pop(){
  const root=heap[0],last=heap.pop();
  if(heap.length){
   let i=0;
   while(2*i+1<heap.length){
    let m=2*i+1,l=heap[m],r=heap[m+1];
    if(r&&(r.t<l.t||r.t===l.t&&r.seq<l.seq))m++;
    let a=heap[m];if(a.t>last.t||a.t===last.t&&a.seq>last.seq)break;
    heap[i]=a;i=m;
   }heap[i]=last;
  }return root;
 }
 function reserve(k,t,s){
  const a=available[k];let at=0;for(let z=1;z<a.length;z++)if(a[z]<a[at])at=z;
  const start=Math.max(t,a[at]);a[at]=start+s;
  return start;
 }
 function record(t,start,finish,cat,a,b,f,bot,j,k){
  if(!detail)return;
  let step={request:t,start,end:finish,cat,a,b,f,bot:bot.id,id:j.id,resource:plan.names[k]};
  log.push(step);if(cat!==7)bot.trace.push(step);
 }
 function process(t,bot){
  const j=bot.j;
  if(bot.idx<bot.path.length){
   const [k,s,cat,a,b,f]=bot.path[bot.idx++],start=reserve(k,t,s);
   if(j.id>0)waits[cat]+=start-t;
   record(t,start,start+s,cat,a,b,f,bot,j,k);
   push(start+s,1,bot);return;
  }
  bot.loc=j.to;bot.trips++;
  let start=reserve(packers,t,j.pack),finish=start+j.pack;
  record(t,start,finish,7,bot.loc+18,bot.loc+18,0,bot,j,packers);
  if(finish>=0&&finish<end)packed++;
  const cycle=t-j.t;
  if(j.id>0){turnaround+=cycle;waits[7]+=start-t;if(cycle<=600)ok++;done.push(cycle)}
  if(detail)packTimes.push({...j,bot:bot.id,assigned:bot.begin,arrive:t,packed:finish,cycle});
  // Each fifth trip requires a shared charge before the robot is idle.
  if(bot.trips%5===0){
   let c=reserve(chargers,t,105);
   if(j.id>0)waits[8]+=c-t;
   record(t,c,c+105,8,bot.loc+18,bot.loc+18,0,bot,j,chargers);push(c+105,2,bot)
  }else{bot.since=t;idle.push(bot)}
 }
 function dispatch(t){
  while(idle.length&&head<released){
   const j=jobs[head];let best=0,dist=Infinity,since=Infinity;
   for(let i=0;i<idle.length;i++){
    let b=idle[i],v=rule?0:net.d[b.loc+18][j.from+18];
    if(v<dist-1e-8||Math.abs(v-dist)<1e-8&&b.since<since){dist=v;since=b.since;best=i}
   }
   const bot=idle.splice(best,1)[0];bot.j=j;bot.begin=t;bot.idx=0;
   bot.path=approach[bot.loc][j.from].concat(routes[head++]);
   if(j.id>0)waits[0]+=t-j.t;
   process(t,bot);
  }
 }
 for(let j of jobs)push(j.t,0,null,j);
 while(heap.length){
  const {t,kind,bot}=pop();
  if(kind===0)released++;
  else if(kind===1)process(t,bot);
  else{bot.since=t;idle.push(bot)}
  dispatch(t);
 }
 done.sort((a,b)=>a-b);
 const out={n,rule,loop:plan.loop,ok,total:done.length,share:100*ok/done.length,pass:ok>=.95*done.length,
  p95:done[Math.ceil(.95*done.length)-1],mean:turnaround/done.length,rate:packed/4,wait:waits.map(v=>v/done.length)};
 if(detail)Object.assign(out,{bots,log,orders:packTimes.sort((a,b)=>a.t-b.t),cfg,net});
 return out;
}
function sweep(cfg,limit=16,ns=null){
 const jobs=manifest(cfg.seed),plans=[build(cfg,0,jobs),build(cfg,1,jobs)];
 const grid=[];for(let i of ns||Array.from({length:limit},(_,i)=>i+1))grid[i]=[0,1,2,3].map(p=>run(plans[p>>1],i,p%2));
 return {grid,plans,detail:(n,p)=>run(plans[p>>1],n,p%2,true)};
}
return {def,manifest,build,run,sweep,labels,policies,rnd,end}
})();
if(typeof module!='undefined')module.exports=Lab;
