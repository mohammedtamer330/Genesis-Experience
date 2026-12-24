
const ART={stage:'/assets/stage.jpg',fleet:[0,1,2,3,4,5].map(i=>`/assets/fleet${i}.webp`)};
const load=src=>new Promise(ok=>{const i=new Image();i.onload=()=>ok(i);i.src=src});
const c=document.getElementById('c'),x=c.getContext('2d'),still=false;
// The picture is framed so open water fills the lower part of the screen. Boats live only there.
const SCALE=1.32,SHIFT=-346,SHORE=SCALE*1080*.62+SHIFT;
const W=[1,1.08,1.08,.95,.92,.82];              // relative width per boat type
const CUT=[.93,.83,.82,.88,.79,.93];            // share of each drawing above its waterline
// far rows are small, hazy and slow; near rows are big, clear and faster
const ROWS=[{y:SHORE+34,w:58,n:11},{y:SHORE+72,w:76,n:10},{y:SHORE+124,w:100,n:8},{y:SHORE+192,w:130,n:7},{y:SHORE+282,w:164,n:5},{y:SHORE+400,w:206,n:4}];
const ORDER=[2,3,1,4,0,5];                       // fill the middle distance first
let mode='sail',boats=[],bg,imgs=[],spr={},note=null,modeAt=0,sweepAt=-9e9,next=null,born=0,pinned=null,hits=[],parts=[];
let NAMES=[];
const rnd=i=>{const v=Math.sin(i*91.7)*43758.5;return v-Math.floor(v)};
const slots=[];for(let k=0;slots.length<52&&k<20;k++)for(const r of ORDER)if(k<ROWS[r].n+2)slots.push([r,k]);
const TRACK=2300;
function place(r,k){const n=ROWS[r].n+2;return (k*TRACK/n+r*137+(rnd(r*31+k)-.5)*TRACK/n*.62)%TRACK}
function addBoat(fresh){const i=boats.length,[r,k]=slots[i%slots.length];
  boats.push({n:NAMES[i],k:(k*5+r*2+(k>>1))%6,r,x:place(r,k),dy:(rnd(i)-.5)*(10+r*9),ph:i*1.7});
  if(fresh)note={t:NAMES[i]+' came aboard',i,at:performance.now()}}
// sprite per type, row and light: cut at the waterline, tinted to sit in the same air as the picture
function sprite(k,r,dusk){const key=k+'_'+r+'_'+dusk;if(spr[key])return spr[key];
  const im=imgs[k],w=Math.round(ROWS[r].w*W[k]),h=Math.round(w*im.height*CUT[k]/im.width),c=document.createElement('canvas');c.width=w;c.height=h;
  const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(im,0,0,im.width,im.height*CUT[k],0,0,w,h);
  g.globalCompositeOperation='source-atop';
  g.fillStyle=dusk?'rgba(20,30,78,.46)':`rgba(214,190,160,${[.42,.32,.22,.14,.07,0][r]})`;g.fillRect(0,0,w,h);
  if(!dusk){g.fillStyle='rgba(255,196,110,.09)';g.fillRect(0,0,w,h)}
  return spr[key]=c}
function boat(b,px,py,dusk,t){const s=sprite(b.k,b.r,dusk),w=s.width,h=s.height,bob=still?0:Math.sin(t/700+b.ph)*(1+b.r*.35),y=py+bob;
  // broken reflection
  for(let d=0;d<h*.55;d+=3){const sy=h-3-d/.62;if(sy<0)break;x.globalAlpha=.34*(1-d/(h*.55));
    x.drawImage(s,0,sy,w,3,px-w/2+(still?0:Math.sin(t/420+d*.35+b.ph)*(1+d*.05)),y+d,w,3)}
  x.globalAlpha=1;
  x.fillStyle='rgba(12,30,52,.30)';x.beginPath();x.ellipse(px,y,w*.45,Math.max(2,w*.028),0,0,7);x.fill();
  x.drawImage(s,px-w/2,y-h);
  if(!dusk){x.strokeStyle='rgba(252,251,248,.65)';x.lineWidth=1+b.r*.45;x.lineCap='round';
  x.beginPath();x.moveTo(px-w*.62,y+2);x.lineTo(px-w*.22,y+2.5);x.moveTo(px+w*.24,y+2.5);x.lineTo(px+w*.48,y+1.5);x.stroke()}
  if(dusk){x.fillStyle='#ffd27a';x.shadowColor='#ffb938';x.shadowBlur=14;x.beginPath();x.arc(px+w*.2,y-h*.3,1.5+b.r*.5,0,7);x.fill();x.shadowBlur=0}}
function tag(text,px,py,gold,a){x.globalAlpha=a;x.font='800 21px Manrope';x.textAlign='center';const w=x.measureText(text).width+20;
  px=Math.max(w/2+8,Math.min(1912-w/2,px));py=Math.min(950,py);
  x.fillStyle=gold?'#f0b928':'rgba(16,26,54,.88)';x.fillRect(px-w/2,py,w,32);x.fillStyle=gold?'#101a36':'#fcfbf8';x.fillText(text,px,py+23);x.globalAlpha=1}
// closing: each row lines up, evenly spaced
function berth(b){const mine=boats.filter(o=>o.r===b.r),i=mine.indexOf(b),span=1760/mine.length,pad=Math.max(0,(span-ROWS[b.r].w*2.2)*mine.length/2);
  return {x:80+pad+(1760-2*pad)/mine.length*(i+.5),y:ROWS[b.r].y}}
function setMode(m,now){if(!now&&m!==mode){sweepAt=performance.now();next=m;return}mode=m;modeAt=performance.now();document.querySelectorAll('[data-m]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m===m))}
function scene(dusk){x.drawImage(bg,(1920-1920*SCALE)/2,SHIFT,1920*SCALE,1080*SCALE);
  if(dusk){x.globalCompositeOperation='multiply';const g=x.createLinearGradient(0,0,0,1080);g.addColorStop(0,'#3a4a98');g.addColorStop(.38,'#d8857a');g.addColorStop(.5,'#8a78a8');g.addColorStop(1,'#35447c');x.fillStyle=g;x.fillRect(0,0,1920,1080);x.globalCompositeOperation='source-over';
    for(let i=0;i<46;i++){const px=rnd(i+3)*1920,py=SHORE-8-rnd(i+80)*46;x.fillStyle=`rgba(255,200,110,${.5+rnd(i+9)*.5})`;x.fillRect(px,py,4,4)}}}
function title(t1,t2){x.textAlign='left';x.fillStyle='#fcfbf8';x.shadowColor='rgba(16,26,54,.75)';x.shadowBlur=22;
  x.font="900 140px 'Big Shoulders'";x.fillText(t1,76,160,1200);x.font='800 36px Manrope';x.fillText(t2,82,218,1200);x.shadowBlur=0}
// the picture itself moves: clouds, funnel smoke, gulls, sun glints, fireworks at closing
const sx=v=>(1920-1920*SCALE)/2+v*SCALE, sy=v=>SHIFT+v*SCALE;
const FUNNELS=[[554,319]];
let puff=0,boom=0;
function life(t,dt,dusk){
  for(let i=0;i<6;i++){const px=((t*.008*(1+i%3*.5)+i*390)%2500)-290,py=40+(i*67)%170;x.fillStyle=dusk?'rgba(210,150,170,.13)':'rgba(255,255,255,.17)';
    for(const [dx,dy,r] of [[0,0,46],[52,-14,58],[112,2,44]]){x.beginPath();x.ellipse(px+dx,py+dy,r*1.7,r*.55,0,0,7);x.fill()}}
  if((puff+=dt)>.45){puff=0;for(const [a,b] of FUNNELS)parts.push({k:'smoke',x:a,y:b,vx:16,vy:-26,t:0,life:4.5})}
  if(dusk&&(boom+=dt)>.75){boom=0;const a=300+Math.random()*1320,b=130+Math.random()*260,c=['#f0b928','#ff7a5c','#8fd8ff','#fcfbf8'][Math.random()*4|0];
    for(let i=0;i<46;i++){const g=i/46*6.283,v=90+Math.random()*130;parts.push({k:'fire',x:a,y:b,vx:Math.cos(g)*v,vy:Math.sin(g)*v,c,t:0,life:1.7})}}
  parts=parts.filter(p=>(p.t+=dt)<p.life);
  for(const p of parts){p.x+=p.vx*dt;p.y+=p.vy*dt;const f=1-p.t/p.life;
    if(p.k==='smoke'){x.fillStyle=`rgba(238,232,224,${f*.42})`;x.beginPath();x.arc(p.x,p.y,7+p.t*9,0,7);x.fill()}
    else{p.vy+=70*dt;p.vx*=.985;x.globalAlpha=f;x.strokeStyle=p.c;x.lineWidth=4;x.lineCap='round';x.beginPath();x.moveTo(p.x,p.y);x.lineTo(p.x-p.vx*.07,p.y-p.vy*.07);x.stroke();x.globalAlpha=1}}
  for(let i=0;i<70;i++){const a=Math.max(0,Math.sin(t/520+i*2.3));if(a<.55)continue;x.fillStyle=`rgba(255,244,214,${(a-.55)*(dusk?.7:1.7)})`;
    const px=rnd(i+200)*1920,py=SHORE+14+rnd(i+400)*440,w=6+rnd(i)*22;x.fillRect(px,py,w,2.5)}
  x.strokeStyle='#fcfbf8';x.lineCap='round';
  for(let i=0;i<7;i++){const px=((t*(.05+i%3*.018)+i*433)%2200)-140,py=250+(i*83)%230+Math.sin(t/900+i)*22,w=15+(i%3)*5,f=Math.sin(t/170+i*1.7)*w*.55;
    x.lineWidth=3.5;x.beginPath();x.moveTo(px-w,py-f);x.quadraticCurveTo(px-w*.5,py-Math.abs(f)*.4-5,px,py);x.quadraticCurveTo(px+w*.5,py-Math.abs(f)*.4-5,px+w,py-f);x.stroke()}}
// a wave rolls across the screen between the three moments
function surge(t){const k=(t-sweepAt)/1300;if(k<0||k>1)return;const top=1150-k*2500;
  for(const [c,o] of [['#cfdcf0',-60],['#1e6480',-28],['#101a36',0]]){x.fillStyle=c;x.beginPath();x.moveTo(0,1400+top);
    for(let px=0;px<=1920;px+=30)x.lineTo(px,top+o+Math.sin(px/150+t/160+o)*34);
    for(let px=1920;px>=0;px-=30)x.lineTo(px,top+1250-o+Math.sin(px/150-t/190)*34);x.fill()}}
function sign(){x.textAlign='right';x.font='700 19px Manrope';x.fillStyle='rgba(252,251,248,.78)';x.shadowColor='rgba(16,26,54,.9)';x.shadowBlur=6;x.fillText('Built by Mohammed Tamer, LCVP F&L 26.27 & OCP Genesis’27',1896,1060);x.shadowBlur=0}
let last=performance.now();
function frame(t){const dt=Math.min(.05,(t-last)/1000);last=t;if(!born)born=t;
  if(next&&t-sweepAt>600){setMode(next,true);next=null}
  const dusk=mode==='dock';
  scene(dusk);life(t,dt,dusk);
  if(mode!=='wait'){const k=still?1:Math.min(1,(t-modeAt)/5000),e=1-(1-k)**3,shown=[];
    boats.map((b,i)=>[b,i]).sort((a,z)=>a[0].r-z[0].r).forEach(([b,i])=>{
      if(mode==='sail'&&!still)b.x=(b.x+(5+b.r*3.2)*dt)%TRACK;
      let px=b.x-180,py=ROWS[b.r].y+b.dy;
      if(dusk){const g=berth(b);px+=(g.x-px)*e;py+=(g.y-py)*e}
      const inn=Math.max(0,1-(t-born-i*35)/2200);if(inn>0)px+=(i%2?1:-1)*inn**3*1500;
      boat(b,px,py,dusk,t);shown[i]=[px,py]});hits=shown;
    // names take turns, so the sea stays clear and every delegate still gets a moment
    const turn=Math.floor(t/3500),part=(t%3500)/3500,a=still?1:Math.min(1,part*6,(1-part)*6),used=[];
    for(let j=0,got=0;j<boats.length&&got<5;j++){if(!boats.length)break;const i=(turn*5+j*7)%boats.length,[px,py]=shown[i];
      if(px<90||px>1830||used.some(([ux,uy])=>Math.abs(ux-px)<210&&Math.abs(uy-py)<60))continue;
      used.push([px,py]);got++;tag(boats[i].n,px,py+12,false,a)}
    if(pinned&&t-pinned.at<5000&&shown[pinned.i]){const [px,py]=shown[pinned.i];tag(boats[pinned.i].n,px,py+12,true,1)}
    if(note&&t-note.at<6000){const [px,py]=shown[note.i];tag(note.t,px,py+12,true,1)}}
  if(mode==='wait')title('Genesis’27','We sail on Thursday 28 January at 09:00');
  else if(mode==='sail')title('Welcome aboard','Genesis’27, Suez');
  else title('Home port','Go to your final destination');
  sign();
  x.textAlign='right';x.fillStyle='#fcfbf8';x.shadowColor='rgba(16,26,54,.8)';x.shadowBlur=10;x.font='800 30px Manrope';x.fillText('29.97° N, 32.55° E',1850,74);x.shadowBlur=0;
  surge(t);
  requestAnimationFrame(frame)}
// touch or click any boat to see whose it is
c.addEventListener('click',e=>{const r=c.getBoundingClientRect(),px=(e.clientX-r.left)*1920/r.width,py=(e.clientY-r.top)*1080/r.height;
  let best=-1,d=120;hits.forEach(([a,b],i)=>{const v=Math.hypot(a-px,b-30-py);if(v<d){d=v;best=i}});if(best>=0)pinned={i:best,at:performance.now()}});
document.getElementById('full').onclick=()=>document.documentElement.requestFullscreen?.().catch(()=>{});
// controls fade away while the screen is on the wall
let idle;const wake=()=>{const b=document.getElementById('bar');b.classList.remove('hide');clearTimeout(idle);idle=setTimeout(()=>{if(!b.contains(document.activeElement))b.classList.add('hide')},4000)};
['pointermove','pointerdown','keydown'].forEach(e=>addEventListener(e,wake));
// live data: mode, names and the latest announcement
const key=new URLSearchParams(location.search).get('k')||'';
let banner=null,seen=0,first=true;
async function refresh(){
  const msg=document.getElementById('msg');
  try{const res=await fetch('/api?r=stage&token='+encodeURIComponent(key));const d=await res.json();
    if(!res.ok)throw new Error(d.error);
    msg.hidden=true;NAMES=d.names;
    if(boats.length>NAMES.length)boats=[];
    boats.forEach((b,i)=>b.n=NAMES[i]);
    while(boats.length<Math.min(NAMES.length,slots.length))addBoat(!first);
    if(d.mode!==mode)setMode(d.mode,first);
    if(d.news&&d.news.id!==seen){seen=d.news.id;banner=d.news.msg;setTimeout(()=>{if(seen===d.news.id)banner=null},20000)}
    if(banner){msg.hidden=false;msg.textContent=banner}
    first=false}
  catch(e){if(first){msg.hidden=false;msg.textContent=e.message||'No connection'}}}
(async()=>{[bg,...imgs]=await Promise.all([ART.stage,...ART.fleet].map(load));
  await document.fonts.load("900 100px 'Big Shoulders'");await document.fonts.load('800 20px Manrope');
  await refresh();setInterval(refresh,8000);requestAnimationFrame(frame)})();
