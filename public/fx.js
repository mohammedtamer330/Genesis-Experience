/* motion layer: wraps the page's own render so the features stay untouched */
(()=>{
const $=s=>document.querySelector(s),el=(tag,cls,html)=>{const n=document.createElement(tag);n.className=cls;if(html)n.innerHTML=html;return n};
const WAVE=c=>`<svg viewBox="0 0 800 1000" preserveAspectRatio="none"><path fill="${c}" d="M0 30Q50 0 100 30T200 30T300 30T400 30T500 30T600 30T700 30T800 30V970Q750 1000 700 970T600 970T500 970T400 970T300 970T200 970T100 970T0 970Z"/></svg>`;
const wave=el('div','wave',WAVE('#cfdcf0')+WAVE('#1e6480')+WAVE('#101a36')+(ART.hero?`<div class="art" style="background-image:url(${ART.hero})"></div>`:'')+(ART.hull?`<img src="${ART.hull}" alt="">`:'')+`<div class="name">${ART.wheel?`<img src="${ART.wheel}" alt="">`:''}<strong></strong><svg viewBox="0 0 170 16"><path d="M4 8Q24 -2 44 8T84 8T124 8T166 8"/></svg></div>`);
wave.setAttribute('aria-hidden','true');document.body.append(wave);
let swap,end;
function sweep(label,change){
  clearTimeout(swap);clearTimeout(end);wave.getAnimations().forEach(a=>a.cancel());
  const t=wave.querySelector('strong');t.textContent='';t.style.fontSize=label.length>9?'clamp(30px,9vw,46px)':'';[...label].forEach((c,i)=>{const l=el('span','');l.textContent=c;l.style.animationDelay=.22+i*.028+'s';t.append(l)});wave.classList.add('on');
  wave.animate([{transform:'translateY(102vh)'},{transform:'translateY(-22vh)',offset:.3},{transform:'translateY(-27vh)',offset:.72},{transform:'translateY(-160vh)'}],{duration:1150,easing:'linear'});
  swap=setTimeout(change,480);end=setTimeout(()=>wave.classList.remove('on'),1150)}
document.addEventListener('pointerdown',e=>{if(!e.target.closest('button,a,label'))return;const r=el('i','ripple');r.style.left=e.clientX+'px';r.style.top=e.clientY+'px';document.body.append(r);setTimeout(()=>r.remove(),600)});
/* opening: the painted port wakes from night to sunrise */
function intro(sub){
  const o=el('div','intro',`<div class="halo" style="background-image:url(${ART.hero})"></div><div class="post"><img class="art" src="${ART.hero}" alt=""><i class="night"></i><i class="sun"></i><i class="glints"></i><i class="shade"></i><h2>${[...'Genesis’27'].map((c,i)=>`<i><span style="animation-delay:${.55+i*.06}s">${c}</span></i>`).join('')}</h2><p>${sub}</p><div class="by">Built by<b>Mohammed Tamer</b>LCVP F&L 26.27 & OCP Genesis’27</div></div>`);
  o.setAttribute('aria-hidden','true');const gone=()=>o.remove();o.onclick=gone;document.body.append(o);setTimeout(gone,4650)}
window.FX={sweep,el,intro};
})();
