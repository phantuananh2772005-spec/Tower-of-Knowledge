// Tháp mini trên trang Tổng quan: mỗi chương là một tầng, tầng 1 ở dưới cùng.
// Dữ liệu lấy từ liveCourseData (cùng nguồn với Bản đồ leo tháp), không gọi API riêng.
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const shortTitle = t => String(t || '').replace(/^\s*Chương\s*\d+\s*[:.\-–]\s*/i, '');

  function courseCode(course) {
    if (!course) return '';
    if (course.slug === 'co-so-du-lieu') return 'CSDL';
    if (course.slug === 'ngon-ngu-mo-hinh-hoa-uml') return 'UML';
    if (course.slug === 'chuyen-doi-so') return 'CĐS';
    return course.name || 'Môn học';
  }

  function setOpenButton(label, onClick) {
    const btn = document.getElementById('btn_hub_tieptuc_csdl');
    if (!btn) return;
    btn.innerHTML = label;
    btn.onclick = onClick;
  }

  function renderEmpty() {
    const list = document.getElementById('hub-tower-floors');
    if (!list) return;
    document.getElementById('hub-tower-mini')?.classList.add('is-empty');
    document.getElementById('hub-tower-course').textContent = 'Chưa có tháp';
    document.getElementById('hub-tower-pct').textContent = '';
    list.innerHTML = [4, 3, 2, 1].map(n => `<li class="hd-floor is-ghost"><span class="hd-floor-no">T${n}</span><span class="hd-floor-name"></span><span class="hd-floor-dots"></span></li>`).join('');
  }

  function renderHubTower(courseData) {
    const list = document.getElementById('hub-tower-floors');
    if (!list) return;
    const enrolled = typeof myEnrolledCourses !== 'undefined' ? myEnrolledCourses : [];
    if (!courseData?.chapters?.length || !enrolled.length) { renderEmpty(); return; }
    document.getElementById('hub-tower-mini')?.classList.remove('is-empty');

    const chapters = courseData.chapters;
    const all = chapters.flatMap(c => c.milestones || []);
    const current = all.find(m => m.status === 'OPEN') || null;
    const done = all.filter(m => m.status === 'COMPLETED').length;
    const pct = all.length ? Math.round(done / all.length * 100) : 0;

    document.getElementById('hub-tower-course').textContent = courseCode(courseData);
    document.getElementById('hub-tower-course').title = courseData.name || '';
    document.getElementById('hub-tower-pct').textContent = `${done}/${all.length} mốc · ${pct}%`;

    const floors = chapters.map((ch, i) => {
      const ms = ch.milestones || [];
      const fin = ms.filter(m => m.status === 'COMPLETED').length;
      const here = current && ms.includes(current);
      const state = here ? 'is-here' : fin === ms.length && ms.length ? 'is-done' : fin > 0 || ms.some(m => m.status === 'OPEN') ? 'is-open' : 'is-locked';
      const dots = ms.map(m => {
        const s = m === current ? 'here' : m.status === 'COMPLETED' ? 'done' : m.status === 'OPEN' ? 'open' : 'locked';
        const boss = m.kind === 'BOSS' ? ' boss' : '';
        return `<i class="hd-dot ${s}${boss}" title="${esc(m.title)}"></i>`;
      }).join('');
      const label = here ? '<span class="hd-floor-flag">Bạn ở đây</span>' : `<span class="hd-floor-count">${fin}/${ms.length}</span>`;
      return `<li class="hd-floor ${state}"><button type="button" data-chapter="${esc(ch.id)}" title="${esc(ch.title)}"><span class="hd-floor-no">T${i + 1}</span><span class="hd-floor-name">${esc(shortTitle(ch.title))}</span><span class="hd-floor-dots">${dots}</span>${label}</button></li>`;
    });
    // Tầng cao nhất ở trên cùng, giống một tòa tháp.
    list.innerHTML = floors.reverse().join('');
    list.querySelectorAll('button[data-chapter]').forEach(btn => {
      btn.onclick = async () => {
        const id = btn.dataset.chapter;
        await openCourseRoadmap(courseData.slug);
        if (typeof changeSagaChapter === 'function') changeSagaChapter(id);
      };
    });

    setOpenButton('<span>🗺️</span><span>Mở bản đồ leo tháp</span><span>→</span>', () => openCourseRoadmap(courseData.slug));
  }

  // Thanh chặng trong thẻ "Mốc tiếp theo": mỗi chặng một vạch.
  function renderFocusSteps(moc) {
    const host = document.getElementById('hub-focus-steps');
    if (!host) return;
    const total = Number(moc?.step_count) || 0;
    if (!total) { host.innerHTML = ''; return; }
    const finished = moc.status === 'COMPLETED' ? total : Math.min(total, Number(moc.completed_steps) || 0);
    host.innerHTML = Array.from({ length: total }, (_, i) =>
      `<i class="${i < finished ? 'done' : i === finished ? 'here' : ''}"></i>`).join('');
  }
  if (typeof window.setSagaFocusMoc === 'function') {
    const original = window.setSagaFocusMoc;
    window.setSagaFocusMoc = function (moc) { original(moc); renderFocusSteps(moc); };
  }

  window.renderHubTower = renderHubTower;
  window.renderHubTowerEmpty = renderEmpty;
})();
