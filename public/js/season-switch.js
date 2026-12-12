// Day/night switch drawn as pixel art in one small inline SVG (no images to download).
// The art is a 47x18 pixel grid shown at 2x; the motion is CSS (stepped transitions) in css/season-switch.css.
// Light -> dark: the sun sets behind the hills, the sky goes through dusk to night,
// a crescent moon rises and waxes to a full moon, stars come out, the tower window lights up.
// Dark -> light plays it back: the moon wanes and sets, dawn, the sun rises, the clouds return.
(()=>{'use strict';
const W=47,H=18;
const SUN={x:9.5,y:8.5},MOON={x:38.5,y:8.5};

// Merge each row into runs of one colour so the SVG stays small.
function px(fn,x0=0,x1=W-1,y0=0,y1=H-1){let s='';for(let y=y0;y<=y1;y++){let cur=null,start=0;for(let x=x0;x<=x1+1;x++){const c=x<=x1?fn(x,y):null;if(c!==cur){if(cur)s+=`<rect x="${start}" y="${y}" width="${x-start}" height="1" fill="${cur}"/>`;cur=c;start=x}}}return s}
const dist=(x,y,c)=>Math.hypot(x+.5-c.x,y+.5-c.y);
const dot=(x,y,c,o)=>`<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"${o?` opacity="${o}"`:''}/>`;

// Sky: six bands of three rows, the last row of each band dithered into the next.
function sky(bands){return px((x,y)=>{const b=Math.floor(y/3);if(y%3===2&&b<bands.length-1&&(x+y)%2)return bands[b+1];return bands[Math.min(b,bands.length-1)]})}
const DAY=['#3f97e3','#58a9ec','#73bcf2','#93cff6','#b5e0f8','#d4eefa'];
const DUSK=['#2c2f78','#5a3e92','#9a4f9a','#d9637f','#f58c5c','#ffbb6a'];
const NIGHT=['#0b1030','#111a3f','#17234f','#1e2d5f','#26386d','#30447a'];

// Hills along the bottom, with the little tower of knowledge standing on them.
const top=[];for(let x=0;x<W;x++)top[x]=H-Math.max(2,Math.round(3+Math.sin(x*.42)*.9+Math.sin(x*.17+2)*.9));
const TX=[26,27,28],tBase=Math.min(...TX.map(x=>top[x]));
function hills(hi,lo,tower){return px((x,y)=>{if(TX.includes(x)&&y>=tBase-4&&y<top[x])return tower;if(x===27&&y===tBase-5)return tower;if(y>=top[x])return y===top[x]?hi:lo;return null})}
const WIN={x:27,y:tBase-3};

// Sun: round disk with a highlight, a happy face, a dithered glow and two ray frames that blink in turn.
function sunDisk(){return px((x,y)=>{const d=dist(x,y,SUN);if(d>4.6)return null;const dx=x+.5-SUN.x,dy=y+.5-SUN.y;if(d>3.8)return '#f39a1f';if(dx<-1&&dy<-1&&d<3.4)return '#fff4a8';return '#ffd23a'},3,16,2,15)}
const FACE=[[7,7,'#8a4a12'],[11,7,'#8a4a12'],[7,9,'#8a4a12'],[11,9,'#8a4a12'],[8,10,'#8a4a12'],[9,10,'#8a4a12'],[10,10,'#8a4a12'],[6,8,'#ff8f6b'],[12,8,'#ff8f6b']];
const sunGlow=px((x,y)=>{const d=dist(x,y,SUN);return d>4.6&&d<=5.8&&(x+y)%2===0?'#fff2a6':null},2,17,1,16);
const RAY='#ffc52e';
const raysA=[[9,1],[9,2],[9,15],[9,16],[2,8],[3,8],[15,8],[16,8],[4,3],[14,3],[4,13],[14,13]];
const raysB=[[9,0],[9,17],[1,8],[17,8],[3,2],[4,3],[15,2],[14,3],[3,14],[4,13],[15,14],[14,13]];

// Moon: lit pixels for four phases (crescent, half, gibbous, full). Each phase contains the one before,
// so they stack without hiding each other. Craters are drawn only where a phase is lit.
const R=5.4,CRATER=new Set(['36,6','37,6','36,7','40,10','39,4','37,11','38,11','41,7']);
function moonPhase(t){return px((x,y)=>{const d=dist(x,y,MOON);if(d>R)return null;const dx=x+.5-MOON.x,dy=y+.5-MOON.y;const edge=t*R*Math.sqrt(Math.max(0,1-(dy/R)**2));if(dx<=edge)return null;if(CRATER.has(x+','+y))return '#cdc196';return d>4.5?'#d8cea0':'#f4edca'},32,45,2,15)}
const moonDark=px((x,y)=>dist(x,y,MOON)<=R?'#34416f':null,32,45,2,15);
const moonGlow=px((x,y)=>{const d=dist(x,y,MOON);return d>R&&d<=6.6&&(x+y)%2===0?'#9fb3e6':null},31,46,1,16);

// Clouds (day) and stars (night). Stars 1, 4 and 6 twinkle.
function cloud(x0,y0,rows){return px((x,y)=>{const r=rows[y-y0],c=r&&r[x-x0];return c==='#'?'#ffffff':c==='s'?'#d6ecfb':null},x0,x0+rows[0].length-1,y0,y0+rows.length-1)}
const C1=['  ###    ',' ####### ','#########','sssssssss'],C2=[' ## ','####','ssss'];
const STARS=[[3,2],[14,1],[21,6],[26,2],[17,11],[7,12],[30,4],[23,10],[44,15]];
const plus=(x,y)=>dot(x,y,'#fffbe0')+dot(x-1,y,'#9fc4ff')+dot(x+1,y,'#9fc4ff')+dot(x,y-1,'#9fc4ff')+dot(x,y+1,'#9fc4ff');
const star=([x,y],i)=>{const art=i===1||i===4?plus(x,y):dot(x,y,i%2?'#cfe6ff':'#fff6c8');return `<g class="ps-star" style="--i:${i}">${i===1||i===4||i===6?`<g class="ps-tw" style="--i:${i}">${art}</g>`:art}</g>`};

const svg=`<svg class="ps-art" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
<g class="ps-sky-day">${sky(DAY)}</g><g class="ps-sky-dusk">${sky(DUSK)}</g><g class="ps-sky-night">${sky(NIGHT)}</g>
<g class="ps-stars">${STARS.map(star).join('')}<g class="ps-shoot">${dot(20,3,'#ffffff')}${dot(21,2,'#cfe6ff',.8)}${dot(22,1,'#9fc4ff',.55)}${dot(23,0,'#9fc4ff',.3)}</g></g>
<g class="ps-sun-rise"><g class="ps-bob"><g class="ps-sun-glow">${sunGlow}</g><g class="ps-rays-a">${raysA.map(([x,y])=>dot(x,y,RAY)).join('')}</g><g class="ps-rays-b">${raysB.map(([x,y])=>dot(x,y,RAY)).join('')}</g>${sunDisk()}${FACE.map(([x,y,c])=>dot(x,y,c)).join('')}</g></g>
<g class="ps-moon-slot"><g class="ps-moon-rise"><g class="ps-bob"><g class="ps-moon-glow">${moonGlow}</g>${moonDark}<g class="ps-ph1">${moonPhase(.55)}</g><g class="ps-ph2">${moonPhase(0)}</g><g class="ps-ph3">${moonPhase(-.55)}</g><g class="ps-ph4">${moonPhase(-1.01)}</g></g></g></g>
<g class="ps-clouds"><g class="ps-cloud1">${cloud(19,2,C1)}</g><g class="ps-cloud2">${cloud(13,11,C2)}</g><g class="ps-cloud3">${cloud(31,9,C2)}</g></g>
<g class="ps-hills-day">${hills('#86d872','#5bb65a','#7466c4')}</g><g class="ps-hills-night">${hills('#2a3d66','#1a2747','#251f4d')}</g>
<g class="ps-window-day">${dot(WIN.x,WIN.y,'#d7ecff')}</g><g class="ps-window">${dot(WIN.x,WIN.y,'#ffd96a')}</g>
</svg>`;

function sync(){const dark=document.documentElement.classList.contains('dark');for(const id of ['btn-theme-toggle','btn_m_more_theme']){const b=document.getElementById(id);if(!b)continue;b.setAttribute('role','switch');b.setAttribute('aria-checked',String(dark));b.setAttribute('aria-label',dark?'Đang tối, chuyển sang sáng':'Đang sáng, chuyển sang tối')}}
function render(){document.querySelectorAll('.season-switch').forEach(el=>{el.dataset.theme='pixel';el.innerHTML=svg;el.title='Ngày & đêm'});sync();
// Transitions are switched on only after the first paint, so loading a page never replays the sunset.
requestAnimationFrame(()=>requestAnimationFrame(()=>document.querySelectorAll('.season-switch').forEach(el=>el.classList.add('ps-ready'))))}
// Whole-page day/night change, paced with the switch. The page never slides: colours shift like the sky.
// Styles (picked for previews with localStorage 'tok-theme-sky'): sky = the page warms to golden hour and dusk
// and night deepens over everything at once (default); glow = night/day spreads softly from the switch like moonlight
// or sunlight; zenith = night darkens from the top of the sky down (day brightens from the horizon up) with a very soft edge;
// vignette = dusk closes in from the corners, dawn opens from the middle.
const DUSK_OLD=[{filter:'none'},{filter:'sepia(.32) saturate(1.3) brightness(.97)',offset:.4},{filter:'sepia(.4) saturate(1.15) brightness(.6) hue-rotate(-25deg)'}];
const DAWN_OLD=[{filter:'none'},{filter:'sepia(.28) saturate(1.25) brightness(1.18) hue-rotate(-15deg)'}];
window.playThemeSky=function(toDark,button,apply){
  const root=document.documentElement;
  if(!document.startViewTransition||matchMedia('(prefers-reduced-motion: reduce)').matches){apply();return Promise.resolve()}
  const style=localStorage.getItem('tok-theme-sky')||'sky',D=1500;
  const r=button?.getBoundingClientRect?.();const x=r?.width?r.left+r.width/2:innerWidth/2,y=r?.height?r.top+r.height/2:0;
  const far=Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y)),half=Math.hypot(innerWidth,innerHeight)/2;
  root.style.setProperty('--vt-x',x+'px');root.style.setProperty('--vt-y',y+'px');
  root.dataset.vt=style;root.dataset.vtDir=toDark?'dark':'light';root.classList.add('theme-vt');
  const t=document.startViewTransition(apply);
  t.ready.then(()=>{
    const opt=(extra)=>Object.assign({duration:D,easing:'ease-in-out',fill:'both'},extra);
    root.animate(toDark?DUSK_OLD:DAWN_OLD,opt({pseudoElement:'::view-transition-old(root)'}));
    const warm=toDark?'sepia(.3) saturate(1.2) brightness(.85) hue-rotate(-20deg)':'sepia(.35) saturate(1.3) brightness(1.06)';
    let nw;
    if(style==='glow')nw={'--vt-r':['0px',far*2.4+'px'],filter:[warm,'none']};
    else if(style==='zenith')nw={'--vt-p':['0%','160%'],filter:[warm,'none']};
    else if(style==='vignette')nw=toDark?{'--vt-r':[half*1.2+'px',(-half*.9)+'px'],filter:[warm,'none']}:{'--vt-r':['0px',half*2.2+'px'],filter:[warm,'none']};
    else nw={opacity:[0,0,1],filter:[warm,warm,'none'],offset:[0,.25,1]};
    root.animate(nw,opt({pseudoElement:'::view-transition-new(root)'}));
  }).catch(()=>{});
  return t.finished.catch(()=>{}).finally(()=>{root.classList.remove('theme-vt');delete root.dataset.vt;delete root.dataset.vtDir});
};
// TEMPORARY try-out panel (remove once a style is chosen): open the app with ?skydemo to pick A/B/C/D and play it.
if(/[?&]skydemo\b/.test(location.search))addEventListener('load',()=>{const names={sky:'A. Trời chuyển',glow:'B. Ánh sáng từ nút',zenith:'C. Đêm buông từ đỉnh trời',vignette:'D. Hoàng hôn khép vào'};
  const box=document.createElement('div');box.id='sky-demo';box.style.cssText='position:fixed;left:16px;bottom:16px;z-index:9999;display:flex;flex-direction:column;gap:6px;padding:12px;border-radius:14px;background:#1d2b4d;color:#fff;font:600 13px system-ui;box-shadow:0 8px 24px #0005';
  box.innerHTML='<div style="opacity:.8">Thử kiểu chuyển sáng/tối</div>'+Object.entries(names).map(([k,v])=>`<button data-k="${k}" style="text-align:left;padding:7px 10px;border-radius:9px;border:0;cursor:pointer;font:inherit">${v}</button>`).join('');
  const paint=()=>{const cur=localStorage.getItem('tok-theme-sky')||'sky';box.querySelectorAll('button').forEach(b=>{const on=b.dataset.k===cur;b.style.background=on?'#ffd23a':'#2f4078';b.style.color=on?'#1d2b4d':'#fff'})};
  box.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;localStorage.setItem('tok-theme-sky',b.dataset.k);paint();const t=document.getElementById('btn-theme-toggle');if(t)t.click()});
  document.body.appendChild(box);paint()});
new MutationObserver(sync).observe(document.documentElement,{attributes:true,attributeFilter:['class']});render();})();
