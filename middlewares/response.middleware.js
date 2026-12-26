// Thống nhất dạng dữ liệu trả về của mọi API, để giao diện chỉ cần xử lý một kiểu:
//   Thành công: { success: true, data, timestamp }
//   Có lỗi:     { success: false, error: { code, message }, timestamp }

const { publicMessage } = require('../core/public-message');

// Gắn thêm hai hàm res.apiSuccess và res.apiError cho mọi route dùng.
// Khi đưa vào một đối tượng Error, câu báo lỗi đi qua publicMessage để không lộ lỗi nội bộ.
function responseFormatter(req, res, next) {
  res.apiSuccess = function (data, statusCode = 200) {
    return res.status(statusCode).json({
      success: true,
      data,
      timestamp: new Date().toISOString()
    });
  };

  res.apiError = function (message, code = 'BAD_REQUEST', statusCode = 400) {
    return res.status(statusCode).json({
      success: false,
      error: {
        code,
        message: typeof message === 'string' ? message : publicMessage(message)
      },
      timestamp: new Date().toISOString()
    });
  };

  next();
}

module.exports = {
  responseFormatter
};
