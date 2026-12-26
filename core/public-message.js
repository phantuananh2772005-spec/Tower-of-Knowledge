// Quyết định người dùng được đọc gì khi có lỗi. Câu báo lỗi nghiệp vụ (tự viết bằng tiếng Việt) thì cho qua;
// lỗi của PostgreSQL, mạng hay lập trình thì chỉ ghi vào log máy chủ và thay bằng câu chung,
// để không lộ câu lệnh SQL hay chi tiết máy chủ ra trang web.
const FALLBACK = 'Hệ thống chưa xử lý được yêu cầu này. Vui lòng thử lại sau.';

// Nhận ra lỗi nội bộ qua mã lỗi PostgreSQL, mã lỗi Node.js hoặc kiểu lỗi lập trình.
function isInternal(error) {
  return Boolean(error.severity) // lỗi do máy chủ PostgreSQL trả về
    || (typeof error.code === 'string' && /^(?:E[A-Z]{3,}|ERR_|[0-9A-Z]{5}$)/.test(error.code))
    || error instanceof TypeError || error instanceof RangeError || error instanceof ReferenceError
    || error instanceof SyntaxError || error instanceof AggregateError
    || /connection terminated|timeout exceeded|client has encountered/i.test(error.message);
}

function publicMessage(error) {
  if (!(error instanceof Error)) return FALLBACK;
  if (!isInternal(error) && error.message) return error.message;
  console.error('[INTERNAL]', error);
  return FALLBACK;
}

module.exports = { publicMessage };
