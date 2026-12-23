# Khôi phục mật khẩu của tài khoản đã liên kết Google

Luồng giao diện:
1. Nhập tên đăng nhập cần khôi phục và bấm Tìm tài khoản.
2. Nếu không tồn tại hoặc chưa liên kết Google: cùng thông báo “Tài khoản không tồn tại hoặc chưa liên kết Google.”
3. Nếu hợp lệ: chỉ hiển thị email che một phần, ví dụ ph***5@gmail.com, yêu cầu đăng nhập Google đó. Khi đã cấu hình gửi thư, có thêm nút Gửi mã về email.
4. Server xác minh chữ ký Google, nonce, CSRF và đối chiếu đúng tài khoản vừa tìm. Google khác bị từ chối, không tự tạo hoặc chuyển sang tài khoản khác.
5. Nhập và xác nhận mật khẩu mới; hoàn tất rồi đăng nhập lại.

Tra cứu có giới hạn theo IP, trả vé ký số có hạn 10 phút (không chứa email đầy đủ). Vé bị giả mạo/hết hạn hoặc tài khoản đã đổi phiên không được dùng. Email che chỉ là gợi ý, không phải bằng chứng sở hữu. Trả lời tra cứu không phân biệt tài khoản không tồn tại với tài khoản chưa liên kết.

Quyền đặt lại ngẫu nhiên 256 bit chỉ nằm trong bộ nhớ giao diện, PostgreSQL lưu HMAC; có hạn 10 phút và dùng một lần trong transaction khóa hàng. Đổi mật khẩu thông thường/hủy liên kết hủy quyền khôi phục cũ. Reset thành công tăng session_version, thu hồi JWT HTTP và Socket.IO cũ. Mật khẩu tối thiểu 8 ký tự, tối đa 72 byte UTF-8.

Nhánh mã email: trang gửi vé tra cứu thay cho địa chỉ, vì trang chỉ biết email che. Server gửi mã 6 số tới email Google đã liên kết, trả vé mới để vé không hết hạn trước mã. Mã có hạn 10 phút, dùng một lần, khóa sau 5 lần sai, mỗi lần gửi cách nhau 60 giây. Thư đi từ Gmail của web qua Google Apps Script, không cần tên miền hay gói trả phí. Cài đặt: [recovery-mail-setup.md](recovery-mail-setup.md). Chưa cấu hình thì nút gửi mã không hiện.

Backend khôi phục dùng PostgreSQL của Render. MSSQL adapter chưa hỗ trợ transaction qua nhiều lệnh nên không bật luồng khôi phục trên MSSQL.

Kiểm thử: test_recovery_email_code.js (script gửi thư, câu trả lời lỗi, vé tra cứu, chờ gửi lại, khóa mã); test_password_recovery.js (điều kiện tìm/liên kết, email che, vé giả, Google khác, nonce/CSRF/mode, hết hạn/single-use/thu hồi phiên); test_password_recovery_ui.js (375/768/1280/1920px, tìm không thấy/tìm đúng/email che, đổi mật khẩu qua HTTP/PG thật, mismatch, socket revocation, rate limit). Trong UI test chỉ thay Google popup bằng proof kiểm thử; xác minh Google thật được kiểm riêng trên production, không tự nhập mật khẩu thật của người dùng.
