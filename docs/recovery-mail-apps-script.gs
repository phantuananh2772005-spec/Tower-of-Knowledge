/**
 * Gửi mã khôi phục mật khẩu của Tháp Tri Thức từ Gmail của web.
 * Dán toàn bộ tệp này vào một dự án mới tại https://script.google.com, đăng nhập bằng Gmail của web.
 * Hướng dẫn từng bước: docs/recovery-mail-setup.md
 */

// Chạy hàm này một lần: tạo mã bí mật và gửi thư thử về chính Gmail của web.
function caiDat() {
  const kho = PropertiesService.getScriptProperties();
  let maBiMat = kho.getProperty('SECRET');
  if (!maBiMat) {
    maBiMat = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
    kho.setProperty('SECRET', maBiMat);
  }
  guiMa_('thaptrithuc.app@gmail.com', '123456');
  console.log('Đã gửi thư thử tới thaptrithuc.app@gmail.com.');
  console.log('Mã bí mật để dán vào Render: ' + maBiMat);
}

function doPost(e) {
  try {
    const yeuCau = JSON.parse(e.postData.contents);
    const maBiMat = PropertiesService.getScriptProperties().getProperty('SECRET');
    if (!maBiMat || yeuCau.secret !== maBiMat) return traLoi_({ ok: false, error: 'FORBIDDEN' });
    // Chỉ nhận địa chỉ và mã 6 số, nên không ai dùng được đường này để gửi nội dung khác.
    if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(yeuCau.email) || !/^\d{6}$/.test(yeuCau.code)) {
      return traLoi_({ ok: false, error: 'BAD_REQUEST' });
    }
    if (MailApp.getRemainingDailyQuota() < 1) return traLoi_({ ok: false, error: 'QUOTA' });
    guiMa_(yeuCau.email, yeuCau.code);
    return traLoi_({ ok: true });
  } catch (loi) {
    console.error(loi);
    return traLoi_({ ok: false, error: 'SEND_FAILED' });
  }
}

function guiMa_(email, ma) {
  MailApp.sendEmail({
    to: email,
    name: 'Tháp Tri Thức',
    subject: 'Mã khôi phục mật khẩu Tháp Tri Thức',
    body: 'Mã khôi phục mật khẩu của bạn: ' + ma + '\n\n'
      + 'Mã có hiệu lực 10 phút và chỉ dùng một lần. Không chia sẻ mã này với ai.\n'
      + 'Nếu bạn không yêu cầu, hãy bỏ qua thư này. Mật khẩu của bạn vẫn giữ nguyên.',
    htmlBody: '<div style="font-family:Arial,sans-serif;max-width:440px;margin:auto;padding:24px;color:#1f2937">'
      + '<h2 style="margin:0 0 16px;color:#059669">Tháp Tri Thức</h2>'
      + '<p>Mã khôi phục mật khẩu của bạn:</p>'
      + '<p style="font-size:32px;font-weight:bold;letter-spacing:8px;text-align:center;'
      + 'background:#ecfdf5;border-radius:12px;padding:16px;margin:16px 0">' + ma + '</p>'
      + '<p>Mã có hiệu lực 10 phút và chỉ dùng một lần. Không chia sẻ mã này với ai.</p>'
      + '<p style="color:#6b7280;font-size:13px">Nếu bạn không yêu cầu, hãy bỏ qua thư này. '
      + 'Mật khẩu của bạn vẫn giữ nguyên.</p></div>'
  });
}

function traLoi_(ketQua) {
  return ContentService.createTextOutput(JSON.stringify(ketQua)).setMimeType(ContentService.MimeType.JSON);
}
