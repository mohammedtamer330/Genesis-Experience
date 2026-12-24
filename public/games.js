/* Harbour mini games. Open in breaks only. Practise as often as you like; only the first round scores. */
const GAMES={dock:{name:'Dock the ship',how:'Drop the anchor when the boat is inside the berth. Three drops.',art:'anchor'},
 flags:{name:'Signal flags',how:'Turn two cards at a time and find the six pairs. Fewer turns, more points.',art:'wheel'},
 cargo:{name:'Load the cargo',how:'Send each container to the hold of its colour. You have 20 seconds.',art:'chest'}};
const HOLDS=[['#24479e','Blue'],['#c23a2c','Red'],['#eab02a','Yellow'],['#23806f','Green']];
const crate=c=>'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 62 36" preserveAspectRatio="none"><rect x="1" y="1" width="60" height="34" fill="${c}" stroke="#101a36" stroke-width="2"/><path d="M9 6V30M17 6V30M25 6V30M37 6V30M45 6V30M53 6V30" stroke="#000" stroke-opacity=".22" stroke-width="3"/><path d="M2 4H60M2 32H60" stroke="#101a36" stroke-width="1.5"/></svg>`).replace(/\(/g,'%28').replace(/\)/g,'%29');
let G=null;
function gameDone(id,p,line){const first=S.games[id]===undefined;if(first)S.games[id]=p;G={id,over:line,p};render();if(first)sendScore(id,p)}
function playList(){return `<p class="note">Open in breaks. Up to 10 points each, from your first round only. After that it is practice.</p>`+Object.entries(GAMES).map(([k,g])=>`<div class="box"><div class="in"><img class="prop" src="${ART[g.art]}" alt=""><div class="row lead"><span class="tag">${S.games[k]===undefined?'Up to 10 points':'You scored '+S.games[k]}</span></div><h2>${g.name}</h2><p class="note" style="margin:0">${g.how}</p></div><button class="cta" data-a="game" data-v="${k}">${S.games[k]===undefined?'Play':'Practise'}</button></div>`).join('')}
function gameView(){
  const g=GAMES[G.id], back='<button class="link" data-a="gameback">All games</button>';
  if(G.over)return `<div class="box gm"><div class="in"><h2>${g.name}</h2><p>${G.over}</p></div><button class="cta" data-a="game" data-v="${G.id}">Practise again</button></div>${back}`;
  if(G.id==='dock')return `<div class="box gm"><div class="in"><h2>${g.name}</h2><p id="ginfo" role="status">Drop 1 of 3</p></div><div class="water"><i class="dberth"></i><img id="gboat" src="${ART.boat}" alt=""></div><button class="cta rust" data-gm="drop">Drop anchor</button></div>${back}`;
  if(G.id==='flags')return `<div class="box gm"><div class="in"><h2>${g.name}</h2><p id="ginfo" role="status">Turns: ${G.turns}</p></div><div class="deck">${G.deck.map((f,i)=>`<button class="fc ${G.got.includes(f)||G.up.includes(i)?'up':''}" data-gm="flip" data-i="${i}" aria-label="Card ${i+1}"><img src="${ART['flag'+f]}" alt=""></button>`).join('')}</div></div>${back}`;
  return `<div class="box gm"><div class="in"><h2>${g.name}</h2><p id="ginfo" role="status">20 seconds. Loaded: 0</p></div><div class="crane"><img id="gcrate" src="${crate(HOLDS[G.cur][0])}" alt="${HOLDS[G.cur][1]} container"></div><div class="holds">${HOLDS.map(([k,n],i)=>`<button data-gm="load" data-i="${i}" style="background-image:url(${crate(k)})"><span>${n}</span></button>`).join('')}</div></div>${back}`}
function startGame(id){
  G={id,turns:0,up:[],got:[],drops:[],n:0,cur:Math.random()*4|0,end:Date.now()+20000,t0:performance.now()};
  if(id==='flags'){G.deck=[0,1,2,3,4,5,0,1,2,3,4,5];for(let i=11;i>0;i--){const j=Math.random()*(i+1)|0;[G.deck[i],G.deck[j]]=[G.deck[j],G.deck[i]]}}
  render();$('#view').scrollTop=0;const mine=G;
  if(id==='dock'){const run=t=>{const b=$('#gboat');if(!b||G!==mine||mine.over)return;const k=(t-mine.t0)/(1500-mine.drops.length*220);mine.x=50+44*Math.sin(k*3.1416);b.style.left=mine.x+'%';requestAnimationFrame(run)};requestAnimationFrame(run)}
  if(id==='cargo'){const tick=setInterval(()=>{if(G!==mine||!$('#gcrate'))return clearInterval(tick);const s=Math.ceil((mine.end-Date.now())/1000);
    if(s<=0){clearInterval(tick);const p=Math.max(0,Math.min(10,Math.floor(mine.n/2)));gameDone('cargo',p,`Time. ${mine.n} loaded${S.games.cargo===undefined?`, +${p} points`:''}.`)}else $('#ginfo').textContent=`${s} seconds. Loaded: ${mine.n}`},200)}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-gm]');if(!b||!G||G.over)return;const a=b.dataset.gm,i=+b.dataset.i;
  if(a==='drop'){const off=Math.abs((G.x??0)-50);G.drops.push(off<=8?1:off<=18?.6:0);G.t0=performance.now();const word=off<=8?'Clean docking.':off<=18?'A bit off, still in.':'Missed the berth.';
    if(G.drops.length<3){$('#ginfo').textContent=`${word} Drop ${G.drops.length+1} of 3`;return}
    const p=Math.round(G.drops.reduce((x,y)=>x+y,0)/3*10),first=S.games.dock===undefined;gameDone('dock',p,`${word} ${first?`+${p} points.`:`This round: ${p} of 10.`}`)}
  if(a==='flip'){if(G.up.length>1||G.up.includes(i)||G.got.includes(G.deck[i]))return;G.up.push(i);b.classList.add('up');if(G.up.length<2)return;G.turns++;$('#ginfo').textContent='Turns: '+G.turns;
    const [x,y]=G.up,mine=G;if(G.deck[x]===G.deck[y]){G.got.push(G.deck[x]);G.up=[];
      if(G.got.length===6){const p=G.turns<=10?10:G.turns<=14?8:5,first=S.games.flags===undefined;gameDone('flags',p,`All six in ${G.turns} turns. ${first?`+${p} points.`:''}`)}}
    else setTimeout(()=>{if(G!==mine)return;G.up=[];document.querySelectorAll('.fc').forEach((c,k)=>{if(!G.got.includes(G.deck[k]))c.classList.remove('up')})},650)}
  if(a==='load'){G.n=Math.max(0,G.n+(i===G.cur?1:-1));G.cur=Math.random()*4|0;const c=$('#gcrate');c.src=crate(HOLDS[G.cur][0]);c.alt=HOLDS[G.cur][1]+' container';c.classList.remove('in');void c.offsetWidth;c.classList.add('in')}});
