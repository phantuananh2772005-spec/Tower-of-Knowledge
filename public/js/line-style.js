// Kiểu đường ngăn giữa các khối (css/line-styles.css). Xem thử: ?lines=tone | shadow | fade | pixel | theme (được nhớ lại).
(() => {
  const STYLES = ['tone', 'shadow', 'fade', 'pixel', 'theme'], KEY = 'tok-line-style';
  let pick = null;
  try {
    const asked = new URLSearchParams(location.search).get('lines');
    if (STYLES.includes(asked)) localStorage.setItem(KEY, asked);
    pick = localStorage.getItem(KEY);
  } catch {}
  document.documentElement.dataset.lines = STYLES.includes(pick) ? pick : 'tone';
})();
