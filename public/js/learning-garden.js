function gardenLessonTitle(milestone) {
  return (milestone.title || '').replace(/^Mốc\s+\d+(?:\.\d+)*\s*:\s*/i, '');
}

function gardenTopicNumber(chapter, milestone) {
  return `${chapter.sort_order}.${milestone.sort_order}`;
}

function gardenTopicForLesson(course, milestoneId) {
  for (const chapter of course?.chapters ?? []) {
    const milestone = chapter.milestones?.find(item => item.id === milestoneId);
    if (milestone) return gardenTopicNumber(chapter, milestone);
  }
  return null;
}

function gardenCourseCode(slug) {
  // Nhận cả slug cũ (co-so-du-lieu) lẫn slug ngắn của cấu trúc dữ liệu mới (csdl).
  return {'chuyen-doi-so':'CĐS',cds:'CĐS','co-so-du-lieu':'CSDL',csdl:'CSDL'}[slug] || String(slug||'Môn').split('-').map(w=>w[0]||'').join('').toUpperCase().slice(0,4) || 'Môn';
}

function renderLearningGarden(courseData) {
  const host=document.getElementById('saga-roadmap-track');
  if(!host||!courseData?.chapters)return;
  window.gardenChapterObserver?.disconnect();
  window.gardenArtObserver?.disconnect();
  window.gardenThemeObserver?.disconnect();
  window.gardenArtCleanup?.();
  window.gardenSceneResizeObserver?.disconnect();
  const chapters=courseData.chapters||[], done=m=>m?.status==='COMPLETED';
  const entries=chapters.flatMap((chapter,index)=>(chapter.milestones||[]).map(m=>({
    m,chapter,index,available:done(m)||m.status==='OPEN'
  })));
  const active=entries.find(e=>e.m.status==='OPEN')||entries.filter(e=>e.available).at(-1)||entries[0];
  if(!active){host.innerHTML='<p class="garden-empty">Môn học này chưa có mốc học.</p>';return;}
  currentSagaChapterId=active.chapter.id;
  setSagaFocusMoc(active.m);
  const complete=entries.filter(e=>done(e.m)).length;
  const name=courseData.name||'Lộ trình học tập';
  const courseCode=gardenCourseCode(courseData.slug);
  const esc=escapeHtml;
  const PX=window.PixelPedestal;
  // Một nguồn số liệu cho cả thanh tiến độ, chip chương và nhãn chương: đếm theo chặng (bài luyện tập),
  // vì sao cũng được tính theo chặng. Đếm theo mốc làm "0/11 mốc" nằm cạnh "★ 3/63" và dấu tích đã qua.
  const stepsDone=m=>done(m)?(m.step_count||0):Math.min(m.completed_steps||0,m.step_count||0);
  const starsOf=m=>Array.from({length:m.step_count||0},(_,i)=>m.record?.steps?.[i+1]?.stars??0).reduce((a,b)=>a+b,0);
  const tally=list=>list.reduce((t,{m})=>({done:t.done+stepsDone(m),total:t.total+(m.step_count||0),stars:t.stars+starsOf(m)}),{done:0,total:0,stars:0});
  const course=tally(entries);
  const chapterInfo=chapters.map((ch,index)=>{
    const list=entries.filter(e=>e.index===index), t=tally(list);
    const unlocked=index===0||list.some(e=>e.available);
    const finished=list.length>0&&list.every(e=>done(e.m));
    return {ch,index,...t,unlocked,finished,current:ch===active.chapter};
  });
  function updateChapter(ch){
    currentSagaChapterId=ch.id;
    host.querySelectorAll('.garden-chip').forEach(chip=>chip.classList.toggle('is-viewing',chip.dataset.chapterJump===ch.id));
    if(currentAppView!=='saga')return;
    document.getElementById('sidebar-saga-course-tag').textContent=courseCode+' · C'+(ch.sort_order||chapters.indexOf(ch)+1);
  }
  const [, mainName=name, subName=''] = name.match(/^(.*?)\s*\(([^()]+)\)\s*$/) || [];
  const pct=(a,b)=>b?Math.round(a/b*100):0;
  const chips=chapterInfo.map(({ch,index,done:d,total,unlocked,finished,current})=>{
    const no=ch.sort_order||index+1, state=finished?'is-done':current?'is-current':unlocked?'is-open':'is-locked';
    return `<button type="button" class="garden-chip ${state}" data-chapter-jump="${esc(ch.id)}" title="${esc((ch.title||'Chương '+no)+' · '+d+'/'+total+' chặng'+(unlocked?'':' · Chưa mở'))}" aria-label="${esc((ch.title||'Chương '+no)+', '+d+' trên '+total+' chặng'+(unlocked?'':', chưa mở'))}"><span>${finished?'✓':no}</span><i style="--p:${pct(d,total)}%"></i></button>`;
  }).join('');
  host.innerHTML=`<div class="garden-map is-pixel"><header class="garden-intro"><div class="garden-course"><span class="garden-code">${esc(courseCode)}</span><div class="garden-name"><h2 title="${esc(name)}">${esc(mainName)}</h2>${subName?`<span>${esc(subName)}</span>`:''}</div></div><nav class="garden-chips" aria-label="Chuyển nhanh tới chương">${chips}</nav><div class="garden-summary" title="${complete}/${entries.length} mốc đã hoàn thành"><div class="garden-figures"><span class="garden-progress"><b>${course.done}</b>/${course.total} chặng</span><span class="garden-course-stars" aria-label="${course.stars} trên ${course.total*3} sao">★ ${course.stars}/${course.total*3}</span></div><div class="garden-course-progress" role="progressbar" aria-label="Chặng đã qua trong môn" aria-valuenow="${course.done}" aria-valuemin="0" aria-valuemax="${course.total}"><span style="width:${pct(course.done,course.total)}%"></span></div></div><button id="btn_garden_change_course" type="button" title="Đổi môn học"><span aria-hidden="true">⇄</span><span class="garden-change-text">Đổi môn</span></button></header><div class="garden-chapters"></div><div class="garden-finish"><span aria-hidden="true">🏁</span><strong>Đích đến của hành trình</strong><span>Qua hết ${course.total} chặng để chinh phục môn học.</span></div></div><div class="garden-jump-wrap"><button id="btn_garden_current" type="button"><span class="garden-jump-arrow" aria-hidden="true">↓</span> Về chặng đang học</button></div>`;
  updateChapter(active.chapter);
  const container=host.querySelector('.garden-chapters');
  chapters.forEach((ch,index)=>{
    const chapterTopics = entries.filter(entry => entry.index === index);
    const items = chapterTopics.flatMap(entry => {
      const {m} = entry;
      const steps = Array.from({length: m.step_count}, (_, i) => i + 1);
      if (m.has_theory || m.kind === 'THEORY') steps.unshift(null);
      return steps.map(step => ({...entry, step}));
    });
    const info = chapterInfo[index];
    const unlocked = info.unlocked;
    const section=document.createElement('section');section.className='garden-chapter';section.dataset.chapter=ch.id;section.dataset.season=['spring','summer','autumn','winter'][index%4];section.id='garden-chapter-'+ch.id;
    const offsets=[50,66,56,34,44,63,50],height=Math.max(220,items.length*170+150), points=items.map((e,i)=>({x:offsets[i%offsets.length]*6,y:136+i*170}));
    let d='';points.forEach((p,i)=>{if(!i){d=`M ${p.x} ${p.y}`;return;}const last=points[i-1],mid=(last.y+p.y)/2;d+=` C ${last.x} ${mid}, ${p.x} ${mid}, ${p.x} ${p.y}`;});
    section.innerHTML=`<header class="garden-chapter-heading"><span class="garden-chapter-number">${String(ch.sort_order||index+1).padStart(2,'0')}</span><div><h3>${esc(ch.title||'Chương '+(index+1))}</h3><p>${unlocked?'Khám phá từng mốc trên đường đi':'Hoàn thành chương trước để mở khóa'}</p></div><span class="garden-chapter-state">${unlocked?'🌿':'🔒'}</span><span class="garden-chapter-steps">${info.done}/${info.total} chặng</span><span class="garden-chapter-score" aria-label="Sao của chương">★ ${info.stars}/${info.total*3}</span></header><div class="garden-landscape"><div class="garden-lane" style="height:${height}px"><svg class="garden-trail" aria-hidden="true" viewBox="0 0 600 ${height}" preserveAspectRatio="none"><path class="garden-trail-shadow" d="${d}"/><path class="garden-trail-line" d="${d}"/></svg></div></div>`;
    const lane=section.querySelector('.garden-lane');
    items.forEach((entry,i)=>{
      const {m, step} = entry;
      const theory = step === null;
      const isDone = done(m) || (!theory && entry.available && step <= m.completed_steps);
      const locked = !entry.available || (!theory && !isDone && step !== m.current_step);
      const isActive = m === active.m && (m.kind === 'THEORY' ? theory : step === (done(m) ? m.step_count : m.current_step));
      const isBoss = m.kind === 'BOSS' && step === m.step_count;
      const wrapper=document.createElement('div');wrapper.className='garden-stop '+(isDone?'is-done':locked?'is-locked':'is-open');wrapper.style.left=offsets[i%offsets.length]+'%';wrapper.style.top=(100+i*170)+'px';
      if(isActive)wrapper.id='active-learning-node';
      const stars = m.record?.steps?.[step]?.stars ?? 0;
      const buttonId = 'garden-stop-' + m.id + '-' + (step ?? 'theory');
      const number = gardenTopicNumber(ch, m);
      const label = theory ? 'Mục ' + number : 'Chặng ' + step;
      const detail = theory ? gardenLessonTitle(m) : (!m.has_theory && step === 1 ? 'Mục ' + number + ' · ' + gardenLessonTitle(m) : '');
      const title = 'Mục ' + number + ' · ' + gardenLessonTitle(m) + ' · ' + (theory ? 'Lý thuyết' : label);
      wrapper.innerHTML=`<button type="button" id="${esc(buttonId)}" class="garden-node${isBoss?' is-boss':''}" aria-label="${esc(title+(locked?' — Chưa mở':isDone?' — Ôn tập':' — Bắt đầu học'))}" ${locked?'aria-disabled="true"':''} ${isActive?'aria-current="step"':''}>${PX.pedestal(isBoss)}${isActive?'<span class="garden-pet"><span id="roadmap-pet-avatar" aria-hidden="true"></span></span><span id="roadmap-pet-speech-text" class="garden-current-speech" aria-hidden="true">Tiếp tục nhé!</span>':(isBoss?PX.trophy():PX.book())}${locked?'<span class="garden-node-badge lock" aria-hidden="true">'+PX.lock()+'</span>':isDone?'<span class="garden-node-badge complete" aria-hidden="true">'+PX.check()+'</span>':''}</button><div class="garden-stop-label">${theory ? '<strong>' + esc(label) + '</strong>' : '<span class="garden-stars" aria-label="' + esc(label) + ', ' + stars + ' trên 3 sao"><small>' + (isBoss ? 'Thử thách' : esc(label)) + '</small>' + '★'.repeat(stars) + '☆'.repeat(3 - stars) + '</span>'}${detail?'<span>'+esc(detail)+'</span>':''}</div>`;
      wrapper.querySelector('button').onclick=()=>{
        if(locked){onSagaLockedClick(wrapper.querySelector('button'), !theory && entry.available);return;}
        currentSagaChapterId=ch.id;setSagaFocusMoc(m);updateChapter(ch);
        if (theory) openTheoryModal(m.id);
        else openCheckpointModal(m.id, step);
      };
      lane.appendChild(wrapper);
    });
    container.appendChild(section);
  });
  const artQuery=matchMedia('(max-width:767px)'),loaded=new Set();
  const loadArt=scene=>{
    if(!scene)return;
    loaded.add(scene);
    const base='/assets/garden-v3/'+scene.dataset.scene+'-'+(artQuery.matches?480:1024);
    scene.style.setProperty('--garden-scene-art',`url('${base}.webp')`);
  };
  const refreshIcons=()=>host.querySelectorAll('[data-garden-kind]').forEach(img=>{
    const src=img.dataset.gardenKind==='boss'?'/assets/garden-v2/nodes/sky-boss.webp':'/assets/navigation/enrolled.webp';
    if(img.getAttribute('src')!==src)img.src=src;
  });
  const refresh=()=>{if(currentAppView!=='saga')return;loaded.forEach(loadArt);refreshIcons()};
  window.refreshLearningGardenArt=refresh;
  refreshIcons();
  window.gardenArtObserver=new IntersectionObserver(records=>{
    records.forEach(record=>{if(record.isIntersecting){loadArt(record.target);window.gardenArtObserver.unobserve(record.target);}});
  },{root:document.getElementById('app-main-scroll'),rootMargin:'600px 0px'});
  // One scenery layer spans every chapter. The transparent connector zones in
  // the art meet directly over the same ground, without masks or overlapping tiles.
  let sceneWidth=0;
  const layoutScenes=()=>{
    const width=container.clientWidth;
    if(!width || Math.abs(width-sceneWidth)<1)return;
    sceneWidth=width;
    window.gardenArtObserver.disconnect();loaded.clear();
    // Nền pixel vẽ bằng code (js/pixel-map.js) thay cho tranh màu nước.
    if(window.PixelMap){container.querySelector('.garden-scenery')?.remove();window.PixelMap.paint(container,courseData.slug);return;}
    const sceneHeight=width*1.5;
    container.querySelector('.garden-scenery')?.remove();
    const scenery=document.createElement('div');
    scenery.className='garden-scenery';scenery.setAttribute('aria-hidden','true');
    // Start inside the empty top connector so the first decorations are visible
    // near the chapter heading rather than after a large blank first screen.
    const firstTop=-sceneHeight*.25;
    const count=Math.max(1,Math.ceil((container.offsetHeight-firstTop)/sceneHeight));
    const variants=['canopy','bench','branch','ferns','fallen-log','planter','trunk'];
    for(let i=0;i<count;i++){
      const scene=document.createElement('div');scene.className='garden-scene';
      scene.dataset.scene=variants[i%variants.length];
      if(['canopy','branch'].includes(scene.dataset.scene))scene.classList.add('is-overhang');
      scene.style.top=(firstTop+i*sceneHeight)+'px';scene.style.height=sceneHeight+'px';
      scenery.appendChild(scene);window.gardenArtObserver.observe(scene);
    }
    container.prepend(scenery);
    const bounds=document.getElementById('app-main-scroll')?.getBoundingClientRect()||{top:0,bottom:innerHeight};
    host.querySelectorAll('.garden-scene').forEach(scene=>{
      const r=scene.getBoundingClientRect();
      if(r.bottom>=bounds.top-600 && r.top<=bounds.bottom+600)loadArt(scene);
    });
  };
  window.gardenSceneResizeObserver=new ResizeObserver(layoutScenes);
  window.gardenSceneResizeObserver.observe(container);
  layoutScenes();
  window.gardenThemeObserver=new MutationObserver(refresh);
  window.gardenThemeObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-scenic-theme']});
  const mediaChanged=()=>{sceneWidth=0;layoutScenes();refresh()};
  artQuery.addEventListener('change',mediaChanged);
  window.gardenArtCleanup=()=>artQuery.removeEventListener('change',mediaChanged);
  host.querySelector('#btn_garden_current').onclick=()=>scrollToActiveNode(true);
  host.querySelectorAll('[data-chapter-jump]').forEach(chip=>chip.onclick=()=>changeSagaChapter(chip.dataset.chapterJump));
  // Nút "Về chặng đang học" chỉ hiện khi chặng đang học ra khỏi màn hình, mũi tên chỉ đúng hướng.
  window.gardenJumpObserver?.disconnect();
  const jumpWrap=host.querySelector('.garden-jump-wrap'), activeNode=document.getElementById('active-learning-node');
  if(activeNode){
    window.gardenJumpObserver=new IntersectionObserver(([record])=>{
      const away=!record.isIntersecting&&record.boundingClientRect.height>0;
      jumpWrap.classList.toggle('is-away',away);
      if(away)jumpWrap.querySelector('.garden-jump-arrow').textContent=record.boundingClientRect.top<(record.rootBounds?.top??0)?'↑':'↓';
    },{root:document.getElementById('app-main-scroll'),threshold:0});
    window.gardenJumpObserver.observe(activeNode);
  }else jumpWrap.hidden=true;
  host.querySelector('#btn_garden_change_course').onclick=()=>navTo('enrolled');
  syncAllPetDisplays();
  const root=document.getElementById('app-main-scroll');
  // Chương đang xem = chương nằm ngay dưới thanh đầu dính. Trước đây lấy chương có mép trên cao nhất
  // trong một dải 5%–30% màn hình, nên lúc vừa chuyển chương vẫn báo chương cũ.
  const intro=host.querySelector('.garden-intro');
  let viewing=null,frame=0;
  const pickChapter=()=>{
    frame=0;
    if(currentAppView!=='saga'||!root)return;
    const probe=Math.max(root.getBoundingClientRect().top,intro.getBoundingClientRect().bottom)+24;
    const sections=[...host.querySelectorAll('.garden-chapter')];
    const el=sections.find(s=>s.getBoundingClientRect().bottom>probe)||sections.at(-1);
    const ch=el&&chapters.find(c=>c.id===el.dataset.chapter);
    if(ch&&ch!==viewing){viewing=ch;updateChapter(ch);}
  };
  const onScroll=()=>{if(!frame)frame=requestAnimationFrame(pickChapter);};
  root?.addEventListener('scroll',onScroll,{passive:true});
  window.gardenChapterObserver={disconnect(){root?.removeEventListener('scroll',onScroll);cancelAnimationFrame(frame);}};
  onScroll();
}
