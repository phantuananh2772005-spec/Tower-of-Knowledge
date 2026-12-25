// Ô "Ghi nhớ đăng nhập": bỏ tích thì đóng trình duyệt là phải đăng nhập lại.
// Cookie không có hạn tự mất khi đóng trình duyệt và dùng chung cho mọi thẻ, nên mở thẻ mới vẫn còn đăng nhập.
// Tệp này phải chạy trước mọi mã đọc tok_token.
(() => {
  const FLAG = 'tok_until_close';
  try {
    if (localStorage.getItem(FLAG) && !document.cookie.split('; ').includes(FLAG + '=1')) {
      for (const key of ['tok_token', 'tok_admin_token', FLAG]) localStorage.removeItem(key);
    }
  } catch (_) { /* Trình duyệt chặn bộ nhớ: không có gì để giữ. */ }

  window.keepLogin = keep => {
    if (keep) localStorage.removeItem(FLAG);
    else {
      document.cookie = FLAG + '=1; path=/; SameSite=Lax';
      localStorage.setItem(FLAG, '1');
    }
  };
})();
