// Chỉ chấp nhận đúng dạng địa chỉ của Apps Script.
const scriptUrlPattern = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;

// Đọc cấu hình Apps Script, thiếu hoặc sai thì coi như chưa cấu hình.
function scriptSettings() {
  const url = process.env.RECOVERY_MAIL_SCRIPT_URL?.trim();
  const secret = process.env.RECOVERY_MAIL_SCRIPT_SECRET?.trim();
  return url && secret && scriptUrlPattern.test(url) ? { url, secret } : null;
}

// Đã cấu hình Resend chưa.
function resendConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.RECOVERY_MAIL_FROM);
}

// Có ít nhất một cách gửi thư.
function configured() {
  return Boolean(scriptSettings()) || resendConfigured();
}

// Chỉ ghi lý do lỗi, không ghi địa chỉ email, mã hay khóa bí mật.
function deliveryFailed(reason) {
  // Dòng nhật ký này không chứa thông tin người dùng.
  console.error('[recovery-mail] ' + reason);
  return new Error('MAIL_DELIVERY_FAILED');
}

// Gọi Apps Script kèm khóa bí mật chung.
async function sendWithScript({ url, secret }, email, code) {
  let response;
  let result;
  try {
    // Google chuyển hướng sang địa chỉ chứa câu trả lời, fetch tự đi theo.
    response = await fetch(url, {
      method: 'POST', signal: AbortSignal.timeout(25000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret, email, code })
    });
    result = JSON.parse(await response.text());
  } catch (error) {
    // Script lỗi thì Google trả về trang HTML, thường vẫn với mã 200, nên phải kiểm nội dung.
    throw deliveryFailed('Apps Script: ' + (response && error instanceof SyntaxError
      ? 'non-JSON answer, HTTP ' + response.status : error.name));
  }
  if (!response.ok || result?.ok !== true) {
    const reason = /^[A-Z_]{1,40}$/.test(result?.error) ? result.error : 'HTTP ' + response.status;
    throw deliveryFailed('Apps Script: ' + reason);
  }
}

// Gửi bằng dịch vụ Resend (cần tên miền riêng đã xác minh).
async function sendWithResend(email, code) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST', signal: AbortSignal.timeout(15000),
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.RECOVERY_MAIL_FROM, to: [email],
      subject: 'Mã khôi phục mật khẩu Tháp Tri Thức',
      text: `Mã khôi phục mật khẩu của bạn: ${code}\nMã có hiệu lực 10 phút, chỉ dùng một lần. Không chia sẻ mã này. Nếu bạn không yêu cầu, hãy bỏ qua thư.` })
  });
  if (!response.ok) throw deliveryFailed('Resend: HTTP ' + response.status);
}

// Chọn cách gửi đang có cấu hình.
async function sendCode(email, code) {
  const script = scriptSettings();
  if (script) return sendWithScript(script, email, code);
  if (resendConfigured()) return sendWithResend(email, code);
  throw new Error('MAIL_UNAVAILABLE');
}

module.exports = { configured, sendCode };
