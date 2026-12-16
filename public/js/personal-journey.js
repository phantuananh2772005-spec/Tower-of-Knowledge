(()=>{'use strict';
const host=document.getElementById('journey-content');let revision=0,data=null,filter='active',returnFocus=null;
const esc=value=>escapeHtml(String(value??''));
const dateKey=date=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
const nf=value=>Number(value||0).toLocaleString('vi-VN');
const lastDays=days=>Array.from({length:days},(_,i)=>dateKey(new Date(Date.now()-(days-1-i)*864e5)));
const activityMap=()=>new Map((data?.activity||[]).map(a=>[a.day,Number(a.sessions)]));
const shortDay=key=>Number(key.slice(8))+'/'+Number(key.slice(5,7));
const weekday=key=>['CN','T2','T3','T4','T5','T6','T7'][new Date(key+'T00:00:00Z').getUTCDay()];
// Nét vẽ phẳng, dùng currentColor để đổi theo tông và chế độ tối.
const svg=(path,size)=>`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
const ICON={
 pen:'<path d="M4 20h4L19 9l-4-4L4 16z"/>',
 flag:'<path d="M6 21V4"/><path d="M6 5h11l-2.5 3.5L17 12H6"/>',
 bolt:'<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>',
 shield:'<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
 peak:'<path d="M3 19 10 7l4 6 2-3 5 9z"/>',
 medal:'<circle cx="12" cy="9" r="6"/><path d="M8.5 14 7 21.5l5-3 5 3L15.5 14"/>'
};
// Mỗi cấp là một bậc thang; linh vật đang đồng hành đứng ở bậc hiện tại.
function stairs(level){
 const pet=typeof currentEquippedPet!=='undefined'&&currentEquippedPet?.image;
 return `<ol class="journey-stairs" aria-label="Các cấp học">${LevelRules.thresholds.map(step=>{
  const here=step.level===level.level,state=here?'is-here':step.level<level.level?'is-done':'';
  return `<li class="${state}" style="--step:${step.level}"${here?' aria-current="step"':''} title="Cấp ${step.level} · ${step.label} · từ ${nf(step.minExp)} EXP">${here&&pet?`<img class="journey-pet" src="${esc(pet)}" alt="" decoding="async">`:''}<span class="journey-step">${step.level}</span><small>${step.label}</small></li>`;
 }).join('')}</ol>`;
}
function render(){
 const user=currentUserAccount||{},level=LevelRules.progress(user.exp),courses=data?.courses||[],total=courses.reduce((n,c)=>n+Number(c.completed_milestones),0);
 const streak=Number(userStreak)||0,activity=activityMap(),month=lastDays(30).reduce((n,d)=>n+(activity.get(d)||0),0);
 const badges=[
  ['flag','Khởi đầu','Hoàn thành mốc đầu tiên',total,1,'mốc'],
  ['bolt','Thần tốc','Chuỗi học hiện tại đạt 3 ngày',streak,3,'ngày'],
  ['shield','Kiên cường','Tích lũy 100 EXP',level.totalExp,100,'EXP'],
  ['peak','Đột phá','Hoàn thành 4 mốc',total,4,'mốc']];
 const badge=([icon,name,condition,now,goal,unit])=>{
  const done=now>=goal;
  return `<article class="${data&&done?'earned':''}"><i class="journey-medal">${svg(ICON[icon],22)}</i><div><strong>${name}</strong><small>${condition}</small><span>${data?(done?'Đã đạt':`Chưa đạt · ${nf(now)}/${goal} ${unit}`):'Đang tải…'}</span></div></article>`;
 };
 const award=a=>{
  const position=Number(a.rank),group=position===1?1:position<=3?3:10;
  return `<article class="earned"><i class="journey-medal">${svg(ICON.medal,22)}</i><div><strong>Top ${group} mùa ${Number(a.season_no)}</strong><small>Hạng ${position} đấu hạng</small><span>+${nf(a.coins_awarded)} Xu</span></div></article>`;
 };
 host.innerHTML=`<section class="journey-hero">
  <div class="journey-identity">
   <button class="journey-avatar" aria-label="Đổi ảnh đại diện"><span class="user-avatar-slot"></span><b aria-hidden="true">${svg(ICON.pen,12)}</b></button>
   <div class="journey-who"><h1>${esc(user.displayName||'Học viên')}</h1><p>Cấp ${level.level} · ${esc(level.label)}</p></div>
   <div class="journey-progress">
    <div class="journey-level" role="progressbar" aria-label="Tiến độ cấp ${level.level}" aria-valuenow="${level.percent}" aria-valuemin="0" aria-valuemax="100"><i style="width:${level.percent}%"></i></div>
    <span class="journey-exp"><b>${nf(level.totalExp)}${level.nextExp?' / '+nf(level.nextExp):''} EXP</b><span>${level.nextExp?`Còn ${nf(level.remaining)} EXP lên cấp ${level.nextLevel}`:'Đã đạt cấp cao nhất'}</span></span>
   </div>
  </div>
  ${stairs(level)}
  <dl class="journey-stats">
   <div class="journey-streak"><dt>Chuỗi học</dt><dd><strong>${nf(streak)}</strong> ngày liên tiếp</dd></div>
   <div><dt>Đã hoàn thành</dt><dd id="journey-course-summary">${data?`<strong>${nf(total)}</strong> mốc`:'Đang tải…'}</dd></div>
   <div><dt>30 ngày qua</dt><dd id="journey-month-summary">${data?`<strong>${nf(month)}</strong> phiên học`:'Đang tải…'}</dd></div>
   <div><dt>Đấu hạng</dt><dd class="journey-rank">${arenaRankBadge(overallPts(),28)}</dd></div>
  </dl>
 </section>
 <div class="journey-columns">
  <section class="journey-panel journey-study">
   <div class="journey-heading"><h2>Môn học</h2><div class="journey-tabs"><button data-filter="active">Đang học <b>${courses.filter(c=>!finished(c)).length}</b></button><button data-filter="done">Hoàn thành <b>${courses.filter(finished).length}</b></button></div></div>
   <div id="journey-courses" aria-live="polite"></div>
  </section>
  <section class="journey-panel journey-recent">
   <div class="journey-heading"><h2>Phiên học gần đây</h2><div class="journey-tabs"><button data-days="7">7 ngày</button><button data-days="30">30 ngày</button></div></div>
   <div id="journey-chart" class="journey-chart"></div>
   <p class="journey-caption" id="journey-chart-detail" aria-live="polite"></p>
  </section>
  <section class="journey-panel journey-cal">
   <div class="journey-heading"><h2>Lịch học</h2><span id="journey-month"></span></div>
   <div class="journey-weekdays" aria-hidden="true">${['T2','T3','T4','T5','T6','T7','CN'].map(d=>'<span>'+d+'</span>').join('')}</div>
   <div id="journey-calendar"></div>
   <div class="journey-cal-foot"><p id="journey-day-detail" aria-live="polite" class="journey-caption"></p><span class="journey-legend" aria-hidden="true">Ít <i data-heat="1"></i><i data-heat="2"></i><i data-heat="3"></i> Nhiều</span></div>
  </section>
  <section class="journey-panel journey-marks"><h2>Dấu ấn</h2><div class="journey-badges">${badges.map(badge).join('')}${(data?.season_awards||[]).map(award).join('')}</div></section>
 </div>`;
 applyAvatarUI();host.querySelector('.journey-avatar').onclick=openAvatarPopover;
 const pet=host.querySelector('.journey-pet');if(pet)pet.onerror=()=>pet.remove();
 // Giữ chiều cao khối khi đổi tab để trang không nhảy.
 host.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{const el=document.getElementById('journey-courses');el.style.minHeight=el.offsetHeight+'px';filter=b.dataset.filter;renderCourses()});
 host.querySelectorAll('[data-days]').forEach(b=>b.onclick=()=>renderChart(Number(b.dataset.days)));
 renderCourses();renderCalendar();renderChart(7);
}
function finished(c){return Number(c.total_milestones)>0&&Number(c.completed_milestones)===Number(c.total_milestones)}
function renderCourses(){
 host.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(filter===b.dataset.filter)));
 const el=document.getElementById('journey-courses');
 if(!data){el.innerHTML='<div class="journey-loading" aria-label="Đang tải môn học"></div>';return}
 const done=filter==='done',courses=data.courses.filter(c=>finished(c)===done);
 el.innerHTML=courses.length?courses.map((c,i)=>{
  const percent=c.total_milestones?Math.round(c.completed_milestones/c.total_milestones*100):0;
  return `<article class="journey-course"><div><h3 title="${esc(c.name)}">${esc(c.name)}</h3><div class="journey-course-progress"><div role="progressbar" aria-label="Tiến độ ${esc(c.name)}" aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100"><i style="width:${percent}%"></i></div><span>${Number(c.completed_milestones)}/${Number(c.total_milestones)} mốc</span></div></div><button class="${!done&&i===0?'is-main':''}" data-slug="${esc(c.slug)}">${done?'Ôn lại':'Học tiếp'}</button></article>`;
 }).join(''):`<div class="journey-empty"><p>${done?'Chưa có môn hoàn thành.':'Chưa có môn đang học.'}</p>${done?'':'<button class="is-main" id="journey-catalog">Khám phá Kho môn</button>'}</div>`;
 el.querySelectorAll('[data-slug]').forEach(b=>b.onclick=()=>{closeProfileModal();openCourseRoadmap(b.dataset.slug)});
 const catalog=document.getElementById('journey-catalog');if(catalog)catalog.onclick=()=>{closeProfileModal();navTo('catalog')};
}
function renderCalendar(){
 const key=dateKey(new Date()),[year,month]=key.split('-').map(Number),count=new Date(year,month,0).getDate(),offset=(new Date(year,month-1,1).getDay()+6)%7,activity=activityMap(),prefix=key.slice(0,8);
 document.getElementById('journey-month').textContent='Tháng '+month+'/'+year;
 const el=document.getElementById('journey-calendar'),detail=document.getElementById('journey-day-detail');
 el.innerHTML='<span></span>'.repeat(offset)+Array.from({length:count},(_,i)=>{
  const day=prefix+String(i+1).padStart(2,'0'),n=activity.get(day)||0,heat=n>=4?3:n>=2?2:n?1:0;
  return `<button data-day="${day}" ${heat?`class="has-activity" data-heat="${heat}"`:''} ${day===key?'aria-current="date"':''} ${day>key?'disabled':''} aria-label="${i+1}/${month}: ${n} phiên học">${i+1}</button>`;
 }).join('');
 el.querySelectorAll('button').forEach(b=>b.onclick=()=>{el.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(b===x)));detail.textContent='Ngày '+shortDay(b.dataset.day)+' · '+(activity.get(b.dataset.day)||0)+' phiên học'});
 detail.textContent=data?data.activity.filter(a=>a.day.startsWith(prefix)).length+' ngày có học':'Đang tải lịch học…';
}
function renderChart(days){
 host.querySelectorAll('[data-days]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.days)===days)));
 const el=document.getElementById('journey-chart'),detail=document.getElementById('journey-chart-detail');
 if(!data){el.innerHTML='<span class="journey-caption">Đang tải…</span>';detail.textContent='';return}
 const activity=activityMap(),dates=lastDays(days),counts=dates.map(d=>activity.get(d)||0),max=Math.max(1,...counts),sum=counts.reduce((a,b)=>a+b,0);
 const total=sum?`${nf(sum)} phiên học trong ${days} ngày qua`:`Chưa có phiên học nào trong ${days} ngày qua`;
 el.innerHTML=dates.map((d,i)=>{
  const n=counts[i],label=days===7?weekday(d):(days-1-i)%7===0?shortDay(d):'';
  return `<button aria-label="${shortDay(d)}: ${n} phiên học" class="${n?'has-activity':''}"><span class="journey-bar"><span style="height:${n?Math.max(6,n/max*100):0}%"><em>${days===7&&n?n:''}</em></span></span><small>${label}</small></button>`;
 }).join('');
 detail.textContent=total;
 el.querySelectorAll('button').forEach((b,i)=>{
  b.onmouseenter=b.onfocus=b.onclick=()=>{detail.textContent=`${weekday(dates[i])} ${shortDay(dates[i])} · ${counts[i]} phiên học`};
  b.onmouseleave=b.onblur=()=>{detail.textContent=total};
 });
}
window.PersonalJourney={async open(){returnFocus=document.activeElement;const request=++revision,token=localStorage.getItem('tok_token');data=null;filter='active';render();requestAnimationFrame(()=>document.getElementById('btn_profile_close').focus());try{if(!token)throw new Error('Bạn cần đăng nhập để xem hành trình.');const response=await fetch('/api/profile/journey',{headers:{Authorization:'Bearer '+token},cache:'no-store'});const result=await response.json();if(request!==revision||token!==localStorage.getItem('tok_token'))return;if(!response.ok||!result.success)throw new Error(result.error?.message||'Không tải được hành trình.');data=result.data;render()}catch(error){if(request!==revision)return;document.getElementById('journey-courses').innerHTML='<p class="journey-empty">'+esc(error.message)+'</p><button id="journey-retry" class="is-main">Thử lại</button>';document.getElementById('journey-retry').onclick=()=>this.open();document.getElementById('journey-courses').classList.add('is-error');['journey-course-summary','journey-month-summary'].forEach(id=>{document.getElementById(id).textContent='Chưa tải được'});host.querySelectorAll('.journey-badges span').forEach(el=>{el.textContent='Chưa tải được'});document.getElementById('journey-day-detail').textContent='Chưa tải được lịch học';document.getElementById('journey-chart').textContent='Chưa tải được dữ liệu';}},close(){revision++;data=null;returnFocus?.focus()}};
document.getElementById('modal-profile').addEventListener('keydown',e=>{if(e.key!=='Tab')return;const items=[...document.getElementById('modal-profile').querySelectorAll('button:not(:disabled),[tabindex="0"]')].filter(el=>el.getClientRects().length);const first=items[0],last=items.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}});
})();
