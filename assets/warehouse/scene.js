/* Orthographic warehouse drawing. Static geometry is cached by row.
   Robot locations are interpolated between timestamps in the event log. */
const Warehouse=(()=>{
const cos=.875,sin=Math.sqrt(1-cos*cos),slope=.603,up=Math.sqrt(1-slope*slope),sep=2.56;
const loc=a=>a>=18?[(a-18)*sep*2,-1.84]:[(a%6)*sep,Math.floor(a/6)*4.32];
const v=(x,y,z=0)=>[(x-6.65)*cos+(y-2.42)*sin,((x-6.65)*sin-(y-2.42)*cos)*slope-z*up];
const makeCanvas=(w,h)=>{let c=document.createElement('canvas');c.width=w;c.height=h;return c};
let c,scale;
const at=(x,y,z=0)=>v(x,y,z).map(n=>n*scale);
function face(points,fill,outline,line=.014){
 c.beginPath();c.moveTo(...at(...points[0]));
 for(let i=1;i<points.length;i++)c.lineTo(...at(...points[i]));
 if(points.length>2)c.closePath();
 if(fill){c.fillStyle=fill;c.fill()}
 if(outline){c.strokeStyle=outline;c.lineWidth=line*scale;c.stroke()}
}
function seg(a,b,color,width=.025){face([a,b],null,color,width)}
function mat(x,y,w,d,z,color,outline,l){face([[x,y,z],[x+w,y,z],[x+w,y+d,z],[x,y+d,z]],color,outline,l)}
function block(x,y,z,w,d,h,top,front,side,edge){
 let X=x+w,Y=y+d,H=z+h;
 face([[x,y,z],[X,y,z],[X,y,H],[x,y,H]],front,edge);
 face([[X,y,z],[X,Y,z],[X,Y,H],[X,y,H]],side,edge);
 mat(x,y,w,d,H,top,edge);
}
function shade(x,y,w,d,z=0,amt=.12,span=.16){
 for(let i=1;i<=4;i++){let t=span*i/4;mat(x-t*.65,y-t,w+2*t,d+t*1.6,z,'rgba(18,39,62,'+amt/(i+1)+')')}
}
function text3(txt,x,y,z,size,color,orientation=0,font='Space Grotesk',bold=true){
 let [u,vv]=at(x,y,z);c.save();c.translate(u,vv);
 if(orientation===0)c.transform(cos,sin*slope,-sin,cos*slope,0,0);
 if(orientation===1)c.transform(cos,sin*slope,0,up,0,0);
 if(orientation===2)c.transform(sin,-cos*slope,0,up,0,0);
 if(orientation===3)c.transform(sin,-cos*slope,cos,sin*slope,0,0);
 c.textAlign='center';c.textBaseline='middle';c.font=(bold?'bold ':'')+(size*scale)+'px "'+font+'",sans-serif';c.fillStyle=color;c.fillText(txt,0,0);c.restore();
}
const ink='#23384c',iron='#455c74',steel='#7890a2',amber='#f87c24',gold='#ffc749',white='#f7fafc';
function strip(x,y,w,d,z,warn=false){
 mat(x,y,w,d,z,warn?'#ff623d':'#ffc353');
 for(let i=.11;i<w-.20;i+=.245)face([[x+i-.08,y,z],[x+i+.055,y,z],[x+i+.15,y+d,z],[x+i+.015,y+d,z]],ink);
}
function badgeX(x,y,z,w,h,r){block(x,y,z,w,.025,h,r,r,r)}
function stud(x,y,h){
 block(x-.038,y-.038,0,.076,.076,h,steel,iron,ink);
 block(x-.063,y-.063,0,.126,.126,.16,gold,amber,'#a54c1c');
}
function crate(x,y,z,w,d,h,mode=0){
 const pal=[['#eec28b','#d09b65','#b4784b','#f7d9b2'],['#fae0b0','#e5b578','#c9955e','#fff0ca'],['#eab375','#cc8551','#b0683d','#ffe1b5'],['#bacee2','#7597b0','#567a96','#e0edf7'],['#ffac5b','#e2792c','#b55121','#ffce82']][mode];
 block(x,y,z,w,d,h,...pal.slice(0,3),'#51443845');
 mat(x+w*.4,y,w*.18,d,z+h+.003,pal[3]);
 face([[x+w*.4,y,z+h],[x+w*.58,y,z+h],[x+w*.58,y,z+h*.69],[x+w*.4,y,z+h*.69]],pal[3]);
 if(w>.33)badgeX(x+w*.09,y-.008,z+h*.2,w*.25,h*.27,'#fff9ec');
 if(d>.3){let X=x+w+.004;
  face([[X,y+.08*d,z+h*.3],[X,y+.42*d,z+h*.3],[X,y+.42*d,z+h*.68],[X,y+.08*d,z+h*.68]],'#fffbef');
  for(let q of [.12,.19,.24,.30,.32])seg([X,y+q*d,z+h*.35],[X,y+q*d,z+h*.63],iron,.009)
 }
}
function racks(i,part,f,zHi){
 let rnd=Lab.rnd(2790+i*331+part*29+f*751),x=i*sep-1.28,y=part?4.86:1.20;
 let w=1.02,d=2.64,levels=zHi?3:2;
 for(let s=0;s<levels;s++){
  let h=.08+s*.71;
  block(x-w/2,y,h,w,d,.087,'#ffbc6b','#f67a25','#d9651e');
  block(x-w/2+.05,y+.045,h+.09,w-.1,d-.09,.036,'#dfe9ec',iron,iron);
  for(let j=3;j>=0;j--){
   let m=rnd(),u=rnd(),a=rnd(),k=rnd();
   if(m<.085&&s===levels-1)continue;
   let yy=y+.08+j*.635,H=.39+u*.15;
   let type=a>.92?3:a>.83?4:Math.floor(k*3);
   if(a>.5)crate(x-.41,yy,h+.13,.82,.583,H,type);
   else{crate(x-.41,yy,h+.13,.38,.56,H,type);crate(x+.015,yy,h+.13,.388,.56,.41+u*.11,(type+1)%3)}
  }
 }
 let H=levels*.71+.14;block(x-w/2,y+d-.07,H-.085,w,.07,.065,steel,iron,ink);
 for(let u of [-w/2,w/2]){
  for(let yy of [y+d,y+d/2,y])stud(x+u,yy,H);
 }
 for(let s=0;s<levels;s++){
  const z=.15+.71*s;
  seg([x-w/2,y-.018,z],[x+w/2,y-.018,z+.62],iron,.036);
  seg([x+w/2,y-.018,z],[x-w/2,y-.018,z+.62],iron,.036);
 }
 block(x-w/2,y,H-.085,w,.077,.065,'#8ba1b2',iron,ink);
 badgeX(x-.33,y-.056,H-.43,.66,.37,ink);
 text3(String.fromCharCode(65+i)+(part?'2':'1'),x,y-.06,H-.238,.239,white,1);
}
function arrow(x,y,d,clr){
 let w=.165;face([[x,y+d*.2],[x+w,y-d*.04],[x+.09,y-d*.096],[x,y+d*.037],[x-.09,y-d*.096],[x-w,y-d*.04]],clr);
}
function base(data,f){
 let X=-2.36,Y=-3.12,W=17.72,D=13.12;
 // low composite concrete slab, expansion grid and floor routing paint
 for(let i=13;i>0;i--){let r=i*.053;mat(X-r*.52,Y-.17-r*.85,W+r*1.22,D+r*1.28,-.55-r*.44,'rgba(20,45,63,'+(.010+(13-i)*.002)+')')}
 block(X,Y,-.52,W,D,.3,steel,'#344a5e','#1e354c');
 block(X,Y,-.22,W,D,.22,'#c4d0d9','#a3b3bf','#8598a7');
 for(let x=0;x<14;x++){for(let j=0;j<10;j++){
  let a=X+.04+x*1.26,b=Y+.035+j*1.302;
  mat(a,b,1.247,1.29,.002,['#dce4e9','#d8e1e7','#dbe3e8','#d7e0e6','#dae4e8'][(x*17+j*2+x*j)%5]);
 }}
 for(let i=0;i<6;i++){
  let x=i*sep,closed=i===data.cfg.closed;
  mat(x-.615,-.55,1.23,9.72,.011,closed?'#ffd5c9':'#b2c5d0');
  for(let u of [-1,1])mat(x+u*.61,.66,.04,7.32,.022,white);
  if(closed)for(let j=0;j<13;j++)seg([x-.55,.93+j*.54],[x+.55,1.35+j*.54],'#ed8469',.072)
  else for(let j of [1.4,3.14,5.41,7.07]){
   if(data.loop)arrow(x,j,i%2?-1:1,white);
   else{arrow(x-.215,j,1,white);arrow(x+.215,j,-1,white)}
  }
 }
 for(let y of [0,8.64]){
  mat(-.61,y-.59,14.04,1.18,.02,'#b2c5d0');
  for(let i=0;i<24;i++)mat(-.4+i*.573,y-.026,.29,.052,.028,white);
  for(let s of [-1,1])mat(-.62,y+s*.592,14.065,.049,.031,white);
 }
 for(let i=0;i<7;i++){
  let x=i*sep-1.28;
  for(let y of [1.20,4.86]){
   mat(x-.661,y-.15,1.322,2.94,.02,'#e9b450');
   mat(x-.594,y-.085,1.188,2.81,.02,'#adbfc8');
   shade(x-.54,y,1.08,2.64,.03,.33,.4);
  }
 }
 for(let i=0;i<6;i++){
  let x=i*sep;mat(x-.39,.735,.78,.35,.03,ink);
  text3(String.fromCharCode(65+i),x,.91,.04,.3,white);
 }
 if(!f)for(let i=0;i<3;i++){
  mat(i*2*sep-.61,-2.5,1.22,1.9,.04,'#9db3bf');
  shade(i*2*sep+.65,-2.68,3.3,1.35);
  for(let k of [-.57,.57])mat(i*2*sep+k,-2.47,.052,1.79,.051,white);
  strip(i*2*sep-.57,-2.52,1.14,.16,.055)
 }
 mat(13.24,-.6,1.82,1.19,.02,iron);strip(13.28,-.76,1.65,.16,.04);
 // back service wall with numbered gate
 shade(X,9.48,W,.36,0,.2,.4);
 block(X,9.67,0,W,.29,1.34,'#f2f6fa','#e9eef1','#a7b9c5');
 mat(X,9.66,W,.31,1.347,'#a1b4c4');
 block(X,9.65,.10,W,.025,.11,ink,iron,ink);
 for(let i=0;i<7;i++)block(i*sep-1.28,9.57,0,.105,.14,1.405,steel,'#9db0be',iron);
 for(let i of [1,3,5]){
  let x=i*sep;
  badgeX(x-.82,9.61,.14,1.64,1.16,ink);
  for(let j=0;j<6;j++)badgeX(x-.73,9.59,.17+j*.153,1.46,.13,'#8ca0af');
  badgeX(x-.28,9.55,1.18,.56,.061,'#3cdabb');
 }
 text3('AARI',-.04,9.58,.79,.67,ink,1);
 text3('L0'+(f+1),5.13,9.58,.78,.61,iron,1);
 text3('STORAGE',10.22,9.58,.75,.315,iron,1);
 for(let i=0;i<16;i+=2)block(X+i+.13,Y-.025,-.396,.78,.03,.076,steel,steel,ink);
}
function dock(i){
 const x=i*2*sep+.76,y=-2.56;
 block(x,y,.0,3.05,1.14,.565,ink,'#405b71','#2f4559');
 block(x-.035,y-.035,.54,3.12,1.21,.126,steel,'#fbad45',amber);
 block(x+.08,y+.045,.68,2.89,1.04,.05,ink,iron,ink);
 for(let j=0;j<15;j++){let a=x+.116+.19*j;block(a,y+.095,.72,.121,.932,.056,'#cad5df','#8ea6b4',steel)}
 crate(x+.39+.35*i,y+.27,.79,.72,.64,.54,i);
 if(i!==2)crate(x+1.92,y+.18,.79,.59,.75,.42,1);
 badgeX(x+.137,y-.028,.072,1.52,.374,ink);
 text3('PACK  0'+(i+1),x+.895,y-.054,.256,.245,white,1);
 for(let a of [2.27,2.46,2.65])badgeX(x+a,y-.03,.185,.096,.10,a===2.65?'#75ffee':steel);
 block(x+2.55,y+.01,.72,.08,1.11,.81,ink,iron,ink);
 block(x+2.55,y-.014,.72,.1,.1,.81,iron,steel,ink);
 block(x+2.42,y-.05,1.478,.34,1.22,.133,'#fcfcf8','#c9d6e1','#8399ac');
 block(x+2.379,y+.013,1.48,.041,1.05,.04,'#42f8d8','#50dccd','#42f8d8');
}
function elevator(f){
 let x=13.71,y=-.8;
 shade(x,y,1.37,1.78,.01,.24,.23);
 block(x,y,0,1.42,1.8,2.2,steel,'#29475d','#476379');
 for(let i=0;i<2;i++)badgeX(x+.115+i*.615,y-.03,.085,.58,1.52,i?'#abbfcd':'#cbd7e0');
 block(x-.037,y-.03,2.18,1.5,1.862,.085,'#e4edf1','#7491a6','#8ca2b2');
 for(let i=0;i<3;i++)mat(x+.26+i*.24,y+.4,.098,.87,2.28,steel);
 text3('LIFT',x+.717,y-.04,1.91,.336,white,1);
 text3('0'+(f+1),x+1.427,y+.903,1.23,.714,white,2);
 strip(x+.02,y-.213,1.35,.168,.031);
}
function barrier(i,y){
 let x=i*sep;
 for(let a of [x-.46,x+.46])block(a,y,0,.08,.12,.61,white,ink,iron);
 block(x-.59,y-.045,.29,1.18,.12,.36,'#ffac86','#e04524','#aa341c');
 for(let a=-.5;a<.39;a+=.315)face([[x+a,y-.046,.32],[x+a+.121,y-.046,.32],[x+a+.266,y-.046,.62],[x+a+.145,y-.046,.62]],white);
}
function position(b,t){
 let tr=b.trace,lo=0,hi=tr.length;
 while(lo<hi){let mid=(lo+hi)>>1;if(tr[mid].end<=t)lo=mid+1;else hi=mid}
 const step=tr[lo],idle=!step||step.request>t;
 if(idle){let a=lo?tr[lo-1].b:18+b.id%3;return {f:0,idle:true,cat:-1,a,b:a,x:loc(a)[0],y:loc(a)[1],id:null,bot:b.id}}
 const {start,end,a,b:to,cat,f,id}=step,p=Math.max(0,(t-start)/(end-start)),u=loc(a),w=loc(to);
 return {f,cat,id,a,b:to,x:u[0]+(w[0]-u[0])*p,y:u[1]+(w[1]-u[1])*p,bot:b.id,wait:t<start,step,idx:lo};
}
function robot(p,focus){
 const {x,y,idle}=p,q=idle?'#e2e9ec':p.cat===8?'#54e8bc':'#ffb323';
 const side=idle?'#9dafbb':p.cat===8?'#1a9e8e':'#eb7400';
 shade(x-.43,y-.445,.86,.89,.01,.36,.16);
 if(focus){
  let pt=at(x,y,.01);c.beginPath();c.ellipse(...pt,scale*.76,scale*.76*slope,0,0,Math.PI*2);c.strokeStyle='#1264e8';c.lineWidth=scale*.067;c.stroke()
 }
 block(x-.36,y-.36,.033,.72,.72,.18,iron,'#142b3f','#0f2435');
 block(x-.444,y-.436,.134,.888,.872,.253,q,side,side,ink);
 block(x-.434,y-.428,.326,.868,.856,.092,q,q,'#fd9b17');
 block(x-.331,y-.335,.42,.662,.67,.064,'#223b51','#536573',ink);
 block(x-.279,y-.26,.47,.558,.51,.077,'#eaf3f4','#c1d6dd','#91a5b6');
 text3(String(p.bot+1).padStart(2,'0'),x,y,.554,.277,ink,0);
 badgeX(x-.326,y-.451,.207,.65,.076,ink);
 badgeX(x-.155,y-.457,.226,.31,.038,p.wait?'#ffc46c':'#70ffec');
 for(let i of [-.375,.313])block(x+i,y-.45,.32,.063,.024,.056,white,white,white);
}
function scene(data,f,resolution=72){
 // Reuse the pallet geometry across frames.
 scale=resolution;let s=scale,objects=[];
 const floor=makeCanvas(Math.ceil(s*24),Math.ceil(s*17));
 c=floor.getContext('2d');c.translate(floor.width/2,floor.height/2);c.lineJoin='round';
 base(data,f);
 const depth=(x,y)=>x*sin-y*cos;
 function cache(x,y,paint,w=4,h=5.6,offset=1.14){
  let p=at(x,y),im=makeCanvas(Math.ceil(s*w),Math.ceil(s*h));
  let left=p[0]-im.width/2,top=p[1]-im.height/2-s*offset;
  c=im.getContext('2d');c.translate(-left,-top);c.lineJoin='round';paint();
  objects.push({z:depth(x,y),im,left,top});
 }
 for(let i=0;i<7;i++)for(let j=0;j<2;j++)cache(i*sep-1.28,2.52+j*3.66,()=>racks(i,j,f,j===1||i===0));
 if(!f)for(let i=0;i<3;i++)cache(i*sep*2+2.28,-1.99,()=>dock(i),4.2);
 cache(14.4,.10,()=>elevator(f));
 if(data.cfg.closed>=0)for(let y of [1.3,7.28])cache(data.cfg.closed*sep,y,()=>barrier(data.cfg.closed,y));
 function draw(context,t,cx,cy,u,follow=-1,options={}){
  c=context;scale=s;
  c.save();c.translate(cx,cy);c.scale(u/s,u/s);c.translate(0,s*.92);c.lineJoin='round';
  c.drawImage(floor,-floor.width/2,-floor.height/2);
  let records=objects.slice(),stack={},hits=[],bots=data.bots.map(b=>position(b,t));
  for(let p of bots){
   if(p.f!==f)continue;
   if(p.a===p.b||p.wait){
    if(p.cat===5&&!p.wait)p.x+=.70;
    if(p.cat===4&&!p.wait)p.x+=.19;
    let k=p.a,rank=stack[k]||0;stack[k]=rank+1;
    if(rank){p.x-=.54*(rank%2);p.y+=.42*Math.ceil(rank/2)}
   }
   if(!p.idle){
    const prev=data.bots[p.bot].trace;
    let left=options.trail||24,line=false;
    for(let j=p.idx;j>=0&&left>0;j--){
     const st=prev[j];if(st.f!==p.f||st.cat===5||st.id!==p.id)break;
     let tail=t-left,ex=Math.min(t,st.end);if(ex<=tail)break;
     if(st.cat!==2||ex<=st.start)continue;
     let u=loc(st.a),w=loc(st.b),point=tt=>[u[0]+(w[0]-u[0])*(tt-st.start)/(st.end-st.start),u[1]+(w[1]-u[1])*(tt-st.start)/(st.end-st.start),.055];
     let from=point(Math.max(tail,st.start)),to=point(ex);
     seg(from,to,follow===p.bot?'#0b61f039':'#0b9ba63d',.20);
     seg(from,to,follow===p.bot?'#145fef':'#008b95',.07)
    }
   }
   records.push({z:depth(p.x,p.y),p});
  }
  for(let item of records.sort((a,b)=>a.z-b.z)){
   if(item.im)c.drawImage(item.im,item.left,item.top);
   else {let p=item.p;robot(p,follow===p.bot);let [x,y]=v(p.x,p.y,.32);hits.push({...p,px:cx+x*u,py:cy+(y+.92)*u})}
  }
  c.restore();
  if(follow>=0){
   let p=hits.find(h=>h.bot===follow);
   if(p){
    c.save();let x=p.px,y=p.py-u*.51;
    c.beginPath();c.moveTo(x,y);c.lineTo(x,y-u*.48);c.strokeStyle='#185aea';c.lineWidth=.043*u;c.stroke();
    let txt='R'+String(p.bot+1).padStart(2,'0'),w=u*1.34,h=.67*u;
    c.fillStyle='#114ad1';c.beginPath();c.roundRect(x-w/2,y-u*.47-h,w,h,.11*u);c.fill();
    c.font='bold '+.43*u+'px "Inter",sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillStyle=white;c.fillText(txt,x,y-u*.47-h/2);c.restore()
   }
  }
  return hits;
 }
 return draw;
}
return {scene,position,v,loc}
})();
