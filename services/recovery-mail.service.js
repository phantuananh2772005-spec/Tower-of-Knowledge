// Transactional email uses HTTPS, including hosts where outbound SMTP is blocked.
// Google Apps Script (docs/recovery-mail-apps-script.gs) sends from the site's own Gmail; Resend needs a verified domain.
const scriptUrlPattern = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;

function scriptSettings() {
  const url = process.env.RECOVERY_MAIL_SCRIPT_URL?.trim();
  const secret = process.env.RECOVERY_MAIL_SCRIPT_SECRET?.trim();
  return url && secret && scriptUrlPattern.test(url) ? { url, secret } : null;
}

function resendConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.RECOVERY_MAIL_FROM);
}

function configured() {
  return Boolean(scriptSettings()) || resendConfigured();
}

function deliveryFailed(reason) {
  // Only the reason is logged: never the address, the code or the shared secret.
  console.error('[recovery-mail] ' + reason);
  return new Error('MAIL_DELIVERY_FAILED');
}

async function sendWithScript({ url, secret }, email, code) {
  let response;
  let result;
  try {
    // doPost finishes before Google redirects to the one-time URL holding its answer, and fetch follows that redirect.
    response = await fetch(url, {
      method: 'POST', signal: AbortSignal.timeout(25000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret, email, code })
    });
    result = JSON.parse(await response.text());
  } catch (error) {
    // Google answers script crashes and access problems with an HTML page, often with status 200.
    throw deliveryFailed('Apps Script: ' + (response && error instanceof SyntaxError
      ? 'non-JSON answer, HTTP ' + response.status : error.name));
  }
  if (!response.ok || result?.ok !== true) {
    const reason = /^[A-Z_]{1,40}$/.test(result?.error) ? result.error : 'HTTP ' + response.status;
    throw deliveryFailed('Apps Script: ' + reason);
  }
}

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

async function sendCode(email, code) {
  const script = scriptSettings();
  if (script) return sendWithScript(script, email, code);
  if (resendConfigured()) return sendWithResend(email, code);
  throw new Error('MAIL_UNAVAILABLE');
}

module.exports = { configured, sendCode };
