// Menu trái: nhóm con của Kho môn và Cửa hàng, mục đang chọn, và cuộn tới đúng phần trong Cửa hàng.

(() => {
  'use strict';
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const groupIds={courses:'sidebar-courses-group',shop:'sidebar-shop-group'};
  // Trang đang mở, bộ lọc môn học, phần cửa hàng đang xem và nhóm menu đang bung.
  let activeView='hub',courseFilter='all',shopSection='shop-pets',openGroup=null;
  let requestedFilter=null,requestedAnchor=null;
  let spy=null,spyResize=null,readyObserver=null,readyTimer=0,jumpRevision=0;
  let locked=false,lockTimer=0,scrollEnd=null;
  const root=()=>document.getElementById('app-main-scroll');
  const shop=()=>document.getElementById('view-shop');
  // Bung một nhóm con, đóng nhóm còn lại.
  function setGroup(group){
    if(document.getElementById('app-sidebar').classList.contains('collapsed'))return;
    openGroup=group;
    const sidebar=document.getElementById('app-sidebar');
    if(group)sidebar.dataset.sidebarGroup=group;else delete sidebar.dataset.sidebarGroup;
    for(const [name,id] of Object.entries(groupIds)){
      const el=document.getElementById(id),opened=name===group;
      el.classList.toggle('is-open',opened);el.setAttribute('aria-hidden',String(!opened));
      el.firstElementChild.inert=!opened;
      document.getElementById(name==='courses'?'nav-catalog':'nav-shop').setAttribute('aria-expanded',String(opened));
    }
  }
  const rail=()=>document.getElementById('app-sidebar').classList.contains('collapsed');
  // Mục menu ứng với trang hiện tại.
  function pillTarget(){
    // Menu thu nhỏ thì mục con bị ẩn, nên đánh dấu ở biểu tượng cha.
    const group=rail()?null:openGroup;
    if(activeView==='enrolled'||activeView==='catalog'){
      if(group==='courses')return document.getElementById(activeView==='catalog'?'nav-all-courses':courseFilter==='completed'?'nav-completed-courses':'nav-enrolled');
      return document.getElementById('nav-catalog');
    }
    if(activeView==='shop')return document.getElementById(group==='shop'?({'shop-accessories':'nav-shop-items','shop-themes':'nav-shop-themes'}[shopSection]||'nav-shop-pets'):'nav-shop');
    return document.getElementById('nav-'+(['battle','extreme'].includes(activeView)?'minigame':activeView));
  }
  // Tô sáng mục đang chọn.
  function syncMenu(){
    const target=pillTarget();
    document.querySelectorAll('#app-sidebar nav button').forEach(button=>{
      const active=button===target;button.classList.toggle('tt-sidebar-active',active);
      if(active)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
    });
  }
  // Bấm vào nhóm: bung hoặc đóng.
  function toggle(group){
    // Menu thu nhỏ không bung được nên đi thẳng tới trang chính của nhóm.
    if(rail()){navTo(group==='courses'?'enrolled':'shop');return;}
    if(openGroup===group){setGroup(null);syncMenu();window.AppMotion?.movePill(true);return;}
    setGroup(group);
    if(group==='courses')openCourses('all');else openShop('shop-pets');
  }
  // Mở trang môn học theo bộ lọc.
  function openCourses(filter){
    requestedFilter=filter==='completed'?'completed':'all';
    setGroup('courses');
    navTo(filter==='catalog'?'catalog':'enrolled');
  }
  function selectShop(id){
    shopSection=id;syncMenu();window.AppMotion?.movePill(true);
  }
  // Hủy việc chờ sản phẩm hiện ra.
  function clearReady(){clearTimeout(readyTimer);readyObserver?.disconnect();readyObserver=null;}
  // Kết thúc khoảng khóa trong lúc trang tự cuộn.
  function releaseLock(){
    locked=false;clearTimeout(lockTimer);
    if(scrollEnd)root().removeEventListener('scrollend',scrollEnd);scrollEnd=null;
  }
  // Rời Cửa hàng thì gỡ mọi bộ theo dõi cuộn.
  function teardownShop(){
    jumpRevision++;clearReady();releaseLock();
    spy?.disconnect();spy=null;spyResize?.disconnect();spyResize=null;
    root()?.classList.remove('tt-shop-anchors');
  }
  function updateTail(){
    const section=document.getElementById('shop-themes')||document.getElementById('shop-accessories');
    shop().style.setProperty('--shop-anchor-tail',Math.max(0,root().clientHeight*.6-section.offsetHeight*.5)+'px');
  }
  // Theo dõi cuộn trong Cửa hàng để menu luôn chỉ đúng phần đang xem.
  function attachSpy(){
    teardownShop();root().classList.add('tt-shop-anchors');updateTail();
    const rebuild=()=>{
      if(activeView!=='shop')return;
      updateTail();spy?.disconnect();
      // rootMargin tính phần trăm theo chiều rộng, nên đổi vùng đọc 35%/55% theo chiều cao ra pixel.
      const height=root().clientHeight;
      const intersecting=new Set();
      spy=new IntersectionObserver(entries=>{
        entries.forEach(entry=>{if(entry.isIntersecting)intersecting.add(entry.target);else intersecting.delete(entry.target)});
        if(locked||activeView!=='shop')return;
        // Phần thú cưng dài có thể luôn nằm trong vùng nhìn, nên giữ kết quả trước đó để so khoảng cách.
        const line=root().getBoundingClientRect().top+height*.4;
        const distance=el=>{const r=el.getBoundingClientRect();return r.top>line?r.top-line:line>r.bottom?line-r.bottom:0};
        const section=[...intersecting].sort((a,b)=>distance(a)-distance(b))[0];
        if(section)selectShop(section.id);
      },{root:root(),rootMargin:`-${height*.35}px 0px -${height*.55}px 0px`,threshold:0});
      shop().querySelectorAll('[data-section]').forEach(section=>spy.observe(section));
    };
    rebuild();
    let width=root().clientWidth,height=root().clientHeight;
    spyResize=new ResizeObserver(()=>{
      if(activeView!=='shop')return;
      updateTail();
      if(width!==root().clientWidth||height!==root().clientHeight){width=root().clientWidth;height=root().clientHeight;rebuild();}
    });
    spyResize.observe(root());shop().querySelectorAll('[data-section]').forEach(section=>spyResize.observe(section));
  }
  // Cuộn tới một phần của Cửa hàng; trong lúc cuộn thì khóa việc tự đổi mục menu.
  function jumpTo(id){
    clearReady();const revision=++jumpRevision;let waiting=false,scheduled=false;
    releaseLock();locked=true;
    selectShop(id);
    const run=()=>{
      if(revision!==jumpRevision||activeView!=='shop')return;
      if(waiting||scheduled)return;
      const el=document.getElementById(id),grid=el?.querySelector('#shop-pets-grid,#shop-items-grid,#shop-themes-grid');
      if(!el||!grid?.childElementCount)return;
      const entering=shop().getAnimations().filter(animation=>animation.animationName==='tt-motion-view-in'&&animation.playState==='running');
      if(entering.length){waiting=true;Promise.allSettled(entering.map(animation=>animation.finished)).then(()=>{waiting=false;run()});return;}
      clearReady();updateTail();scheduled=true;
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        if(revision!==jumpRevision||activeView!=='shop')return;
        releaseLock();locked=true;
        selectShop(id);
        scrollEnd=()=>releaseLock();root().addEventListener('scrollend',scrollEnd,{once:true});
        const box=root().getBoundingClientRect(),rect=el.getBoundingClientRect();
        const tall=id==='shop-pets'||rect.height>root().clientHeight*.9;
        const inset=tall?parseFloat(getComputedStyle(el).scrollMarginTop)||18:(root().clientHeight-rect.height)/2;
        const top=Math.max(0,Math.min(root().scrollHeight-root().clientHeight,root().scrollTop+rect.top-box.top-inset));
        const started=performance.now();
        const fallback=()=>{
          if(Math.abs(root().scrollTop-top)>2&&performance.now()-started<1800)lockTimer=setTimeout(fallback,100);
          else releaseLock();
        };
        lockTimer=setTimeout(fallback,700);
        root().scrollTo({top,behavior:reduced.matches?'auto':'smooth'});
      }));
    };
    readyObserver=new MutationObserver(run);
    readyObserver.observe(shop(),{subtree:true,childList:true});
    // Mạng chậm thì vẫn chờ sản phẩm hiện ra rồi mới cuộn; chuyển trang thì hủy.
    readyTimer=setTimeout(releaseLock,700);
    run();
  }
  // Mở Cửa hàng tại một phần.
  function openShop(id){
    requestedAnchor=id;setGroup('shop');
    if(activeView!=='shop')navTo('shop');
    else{requestedAnchor=null;jumpTo(id);}
  }
  // Gọi mỗi khi đổi trang để cập nhật menu.
  function view(viewName){
    const previous=activeView;activeView=viewName;
    if(viewName!=='shop'){requestedAnchor=null;teardownShop();}
    if(viewName!=='enrolled')requestedFilter=null;
    if(viewName==='enrolled'){
      const next=requestedFilter||'all';
      courseFilter=next;requestedFilter=null;
      document.getElementById('view-enrolled').dataset.courseFilter=courseFilter;
      renderEnrolledCourses();
      document.querySelector('#view-enrolled h2').textContent=courseFilter==='completed'?'Đã hoàn thành':'Môn học đang tham gia';
      if(courseFilter==='completed')setPageHeader('Đã hoàn thành');
      setGroup('courses');
    }else if(viewName==='catalog'){requestedFilter=null;setGroup('courses');}
    else if(viewName==='shop'){
      setGroup('shop');
      if(previous!=='shop'){shopSection='shop-pets';attachSpy();}
    }else setGroup(null);
    syncMenu();
  }
  // Gọi sau khi trang mới đã hiện.
  function afterView(viewName){
    if(viewName==='enrolled')window.AppMotion?.enterTab('course-menu',courseFilter,document.getElementById('view-enrolled'));
    if(viewName==='shop'&&requestedAnchor){const id=requestedAnchor;requestedAnchor=null;jumpTo(id);}
  }
  function init(){setGroup(null);syncMenu();}
  window.SidebarNavigation={toggle,openCourses,openShop,pillTarget,view,afterView};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
