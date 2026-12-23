# Gửi mã khôi phục mật khẩu từ Gmail của web

Render gói miễn phí chặn cổng SMTP, nên web gọi HTTPS tới một Google Apps Script chạy trong Gmail của web. Script đó gửi thư.

## Phần 1: tạo script trong Gmail của web

1. Mở <https://script.google.com> bằng đúng tài khoản Gmail của web, bấm **Dự án mới** (New project).
2. Xóa hết mã có sẵn, dán toàn bộ [recovery-mail-apps-script.gs](recovery-mail-apps-script.gs), bấm biểu tượng lưu.
3. Chọn hàm `caiDat` ở thanh trên, bấm **Chạy** (Run) và cấp quyền. Google cảnh báo ứng dụng chưa được xác minh vì đây là script tự viết: bấm **Nâng cao** (Advanced), rồi bấm dòng **Đi tới …** (Go to …), rồi **Cho phép** (Allow).
4. Nhật ký thực thi hiện mã bí mật, và Gmail của web nhận một thư thử.
5. Bấm **Triển khai** (Deploy) → **Bản triển khai mới** (New deployment), chọn loại **Ứng dụng web** (Web app). Mục thực thi chọn **Tôi** (Me), mục người có quyền truy cập chọn **Bất kỳ ai** (Anyone). Bấm **Triển khai**, chép URL kết thúc bằng `/exec`.

## Phần 2: khai báo trên Render

Trong **Environment** của dịch vụ web, thêm hai biến rồi chọn **Save and deploy**:

| Biến | Giá trị |
|---|---|
| `RECOVERY_MAIL_SCRIPT_URL` | URL kết thúc bằng `/exec` |
| `RECOVERY_MAIL_SCRIPT_SECRET` | Mã bí mật trong nhật ký ở bước 4 |

Không đưa mã bí mật vào Git hoặc tin nhắn. Thiếu một biến hoặc URL sai dạng thì nút **Gửi mã về email** tự ẩn, web chỉ còn cách xác minh bằng Google.

## Khi gặp lỗi

Log của web trên Render có dòng `[recovery-mail] Apps Script: …`:

| Lý do | Cách xử lý |
|---|---|
| `FORBIDDEN` | Mã bí mật trên Render khác mã trong script. Chạy lại `caiDat` để xem mã. |
| `QUOTA` | Hết lượt gửi trong ngày. Gmail thường gửi được tới 100 người nhận mỗi ngày qua Apps Script. |
| `non-JSON answer` | Quyền truy cập chưa phải **Bất kỳ ai**, hoặc script chưa được cấp quyền. |
| `SEND_FAILED` | Xem mục **Lượt thực thi** (Executions) trong Apps Script. |

Sửa mã script xong phải vào **Triển khai** → **Quản lý bản triển khai** (Manage deployments) → **Chỉnh sửa**, chọn phiên bản mới. Cách này giữ nguyên URL.
