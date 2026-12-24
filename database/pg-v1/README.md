# PostgreSQL V1 local · Tháp Tri Thức

Bộ SQL dành cho PostgreSQL **16**, cơ sở dữ liệu **thaptrithuc_v1**, schema **app_v1**. Chạy bằng role quản trị local để tạo schema và role quyền **thaptrithuc_v1_runtime**. Role này không có quyền đăng nhập. Ứng dụng dùng login riêng **thaptrithuc_v1_app** với quyền thừa hưởng từ role runtime.

## Chạy bằng Docker trên Windows

Chạy các lệnh dưới đây trong PowerShell ở thư mục gốc của worktree **local-pg-v1**. Với container đã tạo theo hướng dẫn, dùng **docker start thaptrithuc-pg-v1** nếu nó đang dừng rồi tiếp tục từ bước kiểm kết nối.

```powershell
docker desktop start --detach
docker info --format '{{.ServerVersion}}'
docker pull postgres:16

$pgV1SqlPath = (Resolve-Path -LiteralPath 'database/pg-v1').Path
$pgV1Password = Read-Host 'Mat khau quan tri PostgreSQL local' -AsSecureString
$env:POSTGRES_PASSWORD = [System.Net.NetworkCredential]::new('', $pgV1Password).Password
try {
    docker run -d --name thaptrithuc-pg-v1 --label 'com.thaptrithuc.environment=local-pg-v1' --publish 127.0.0.1:55432:5432 --env POSTGRES_DB=thaptrithuc_v1 --env POSTGRES_PASSWORD --mount 'type=volume,source=thaptrithuc-pg-v1-data,target=/var/lib/postgresql/data' --mount "type=bind,source=$pgV1SqlPath,target=/pg-v1,readonly" postgres:16
} finally {
    Remove-Item Env:POSTGRES_PASSWORD
}
```

Đợi Docker Engine sẵn sàng trước khi pull. Kiểm tra kết nối đến khi báo **accepting connections**, sau đó chạy theo thứ tự dưới đây. `npm run migrate` chạy lần lượt `001_schema.sql`, `seed_reference.sql` và các tệp `migrations/003` đến `013` trên cơ sở dữ liệu trống. Các script dừng ở lỗi đầu tiên. Kết nối bằng **docker exec** để psql dùng socket trong container. Cổng **127.0.0.1:55432** dành cho kết nối ứng dụng local sau này.

```powershell
docker exec thaptrithuc-pg-v1 pg_isready -U postgres -d thaptrithuc_v1
npm run migrate
npm run test:db
```

Mở psql trong container để xem sơ đồ vật lý qua danh mục hoặc chạy truy vấn.

```powershell
docker exec -it thaptrithuc-pg-v1 psql -X -U postgres -d thaptrithuc_v1
```

Trong psql, nhập `\dt app_v1.*` để liệt kê bảng và `\dv app_v1.*` để liệt kê view. Để xem định nghĩa một bảng, dùng `\d app_v1.questions`.

## Login ứng dụng local

Sau khi áp DDL, dùng psql với quyền quản trị **local** và chạy một lần. Lệnh `\password` hỏi mật khẩu riêng của login ứng dụng.

```sql
CREATE ROLE thaptrithuc_v1_app LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT thaptrithuc_v1_runtime TO thaptrithuc_v1_app;
ALTER ROLE thaptrithuc_v1_app IN DATABASE thaptrithuc_v1 SET search_path TO app_v1, pg_catalog;
\password thaptrithuc_v1_app
```

Tạo `.env.local` ở thư mục gốc từ `.env.local.example`. Điền mật khẩu của login ứng dụng đã mã hóa theo cú pháp URL và một `JWT_SECRET` riêng cho local. Chạy các lệnh sau sau khi tạo login ứng dụng. Server nghe loopback tại cổng `PORT` trong tệp.

```powershell
npm ci
npm run seed
npm test
npm start
```

`npm run migrate` áp DDL và dữ liệu tham chiếu qua container Docker local đã cấu hình ở trên. `npm run test:db` chạy bộ kiểm SQL trên cùng container. Với bản PostgreSQL cài trực tiếp, dùng các lệnh psql ở phần dưới.

`npm run seed` kết nối bằng login runtime từ `.env.local` và nạp dữ liệu mẫu học tập, ba bot luyện tập cùng Pet của bot trong một transaction. Chạy được nhiều lần. Tài khoản bot chỉ phục vụ Đấu trường. Phiên học, tiến độ và tài khoản học viên được tạo qua giao diện hoặc bộ kiểm thử có rollback.

### Tài khoản Admin local

Đăng ký một tài khoản qua trang học viên. Mở psql local bằng tài khoản quản trị cơ sở dữ liệu, rồi nâng quyền tài khoản đã chọn bằng các lệnh sau. Đăng nhập lại tại `/admin/` vì thay đổi quyền thu hồi phiên cũ.

```sql
\prompt 'Tên đăng nhập local: ' bootstrap_admin_username
UPDATE app_v1.users
SET role = 'ADMIN', session_version = session_version + 1
WHERE username = :'bootstrap_admin_username' AND role = 'LEARNER' AND disabled_at IS NULL
RETURNING username, role;
```

## Chạy với PostgreSQL cài local

Dùng PostgreSQL 16 có **psql** và **createdb**, mặc định máy chủ nghe địa chỉ loopback và cổng 5432. Dùng các lệnh sau trong worktree.

```powershell
createdb -h 127.0.0.1 -U postgres --encoding=UTF8 --template=template0 thaptrithuc_v1
psql -X -h 127.0.0.1 -U postgres -d thaptrithuc_v1 -f database/pg-v1/001_schema.sql
psql -X -h 127.0.0.1 -U postgres -d thaptrithuc_v1 -f database/pg-v1/seed_reference.sql
Get-ChildItem database/pg-v1/migrations/0*.sql | Where-Object { $_.Name -notmatch 'rollback|^002' } | Sort-Object Name | ForEach-Object {
    psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -U postgres -d thaptrithuc_v1 -f $_.FullName
}
psql -X -q -h 127.0.0.1 -U postgres -d thaptrithuc_v1 -f database/pg-v1/verify_v1.sql
```

## Tệp và hành vi

`npm test` chọn các bộ kiểm ứng dụng đã chuyển sang V1. Các bài kiểm riêng lẻ còn tham chiếu cấu trúc cũ được giữ để đối chiếu lịch sử. Hai tệp `database/seed_postgres*.sql` chỉ cung cấp nội dung gốc cho script chuyển seed V1.

- [001_schema.sql](001_schema.sql) là điểm chạy DDL. Các tệp trong **schema/** được nạp theo thứ tự bằng psql. Tệp này tạo 30 bảng ban đầu. Các bản cập nhật 003 đến 013 đưa cơ sở dữ liệu lên 42 bảng, 278 cột. Bản 002 đã có sẵn trong 001 nên không cần chạy.
- [seed_reference.sql](seed_reference.sql) nạp danh mục Pet, phụ kiện, hai môn mẫu, nhiệm vụ ngày và mùa đầu từ nguồn trong repo. Dữ liệu đã có được giữ khi chạy lại.
- [verify_v1.sql](verify_v1.sql) in kết quả theo ca. Fixture chạy trong transaction rồi rollback. Kiểm thử đối soát mọi ví sau khi thưởng, mua và rollback, với ví không có giao dịch được tính là 0 Xu, và đối soát EXP với `xp_ledger`. Chạy sau khi đã áp đủ các bản cập nhật.
- [rollback_001.sql](rollback_001.sql) gỡ schema **app_v1** của V1 và toàn bộ dữ liệu trong schema đó, kể cả seed. Chỉ dùng để đặt lại DB local này. Role dùng chung ở cấp PostgreSQL được giữ để có thể áp lại schema.

Muốn đặt lại V1 trên Docker, chạy lệnh sau rồi chạy lại `npm run migrate`.

```powershell
docker exec thaptrithuc-pg-v1 psql -X -U postgres -d thaptrithuc_v1 -f /pg-v1/rollback_001.sql
```

Tài liệu tham chiếu môi trường [Docker PostgreSQL](https://docs.docker.com/guides/postgresql/) và [psql PostgreSQL 16](https://www.postgresql.org/docs/16/app-psql.html).

## Đợt cải cách 012 và 013

- **012** chỉ thêm và nới, nên bản ứng dụng cũ vẫn chạy được trên CSDL mới. **013** xóa các cột cũ, chỉ chạy sau khi bản mới đã lên.
- `xp_ledger` ghi từng lần nhận EXP. `users.xp` luôn bằng tổng `xp_ledger.amount` của người đó. `events` giữ ngày của sự kiện một lần, thay vì lặp ở từng phụ kiện.
- `coin_ledger` có cột riêng cho linh thú, phiên Cực Hạn và quản trị viên. `note` chỉ để hiển thị, mã nguồn không được đọc lại.
- `user_question_stats.review_weight` thay cho `milestone_progress.memory`.
- Nâng cấp bản thật: `node scripts/migrate-render.js upgrade`, deploy, rồi `node scripts/migrate-render.js cleanup`. Mỗi bước tự sao lưu trước.

Trước khi thêm bảng hoặc cột: tính ra được thì dùng truy vấn hoặc view; cùng khóa chính với bảng có sẵn thì thêm cột; chỉ thêm bảng cho một loại dữ liệu mới có khóa riêng; mã của đối tượng khác phải là khóa ngoại; mỗi cột phải có nơi đọc.
