# Demo tự chạy

Một lệnh dựng cơ sở dữ liệu riêng, bật máy chủ thật của dự án, cho sáu học viên mẫu học qua API rồi mở trình duyệt tự bấm qua 14 cảnh: hạng tuần, đánh Boss khi học, thế mạnh linh thú, lên hạng, bị vượt và chốt tuần.

## Chạy

Cần Node.js 22.12 trở lên và Chrome hoặc Edge. Không cần cài PostgreSQL.

- Windows: bấm đúp `demo/chay-demo.cmd`. Lần đầu có mạng để tải thư viện.
- Dòng lệnh: `npm ci` ở thư mục gốc, `npm ci` trong `demo/`, rồi `node demo/run.js`.

Khi hết kịch bản, trình duyệt vẫn mở để bấm thử tiếp. Đóng trình duyệt là máy chủ và cơ sở dữ liệu demo tắt theo.

| Tuỳ chọn | Tác dụng |
|---|---|
| `--fast` | Chạy nhanh gấp đôi |
| `--headless` | Không mở cửa sổ |
| `--video tep.mp4` | Quay lại màn hình, cần có `ffmpeg` |

Biến `CHROME_PATH` chỉ đường dẫn trình duyệt, `DEMO_PG_URL` dùng một PostgreSQL 16 local có sẵn.

## Phần chạy thật

EXP, hạng, chuỗi đúng, sát thương Boss, thưởng của linh thú, Xu và việc chốt tuần đều do máy chủ và PostgreSQL tính trong lúc demo chạy. Kịch bản chỉ bấm chuột và gọi đúng các API của ứng dụng.

## Phần giả lập

- Bảo An và sáu học viên khác là tài khoản mẫu. Bảo An được tặng sẵn 300 Xu, sáu người kia được gán sẵn linh thú.
- Kịch bản dùng đáp án mà API gửi kèm câu hỏi để biết câu nào bấm đúng, câu nào bấm sai.
- Boss được các bạn học đánh gần gục trước cảnh Boss gục.
- Cảnh sang tuần mới lùi ngày của dữ liệu demo 7 ngày thay vì chờ tới thứ Hai.
- Phần hướng dẫn lần đầu được bỏ qua, hộp xác nhận mua hàng được tự bấm đồng ý.
- Email và đăng nhập Google không được dùng tới.

Demo chỉ ghi vào `demo/.data`, không mở cơ sở dữ liệu của dự án hay của trang đang chạy.
