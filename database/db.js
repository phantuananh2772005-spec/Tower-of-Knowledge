// Lớp truy cập cơ sở dữ liệu dùng chung cho cả ứng dụng: query, queryOne, execute và transaction.
// Mọi câu lệnh đều truyền giá trị qua tham số $1, $2... nên không bị chèn mã SQL (SQL injection).

const { Pool, types } = require('pg');
const { databaseUrl, ssl } = require('../config/local-env');

// Kiểu DATE là một ngày trên lịch: giữ nguyên chuỗi 'YYYY-MM-DD' để múi giờ của máy chủ không làm lệch ngày.
types.setTypeParser(1082, value => value);

// Giữ sẵn một nhóm kết nối và dùng lại, vì mở kết nối mới cho từng yêu cầu rất chậm.
const pool = new Pool({
  connectionString: databaseUrl.href,
  ssl,
  application_name: 'tower-of-knowledge-local-v1',
  connectionTimeoutMillis: 5000,
  keepAlive: true,
  // Trên bản thật, mở một kết nối mất hơn một giây và mặc định kết nối rảnh 10 giây là bị đóng, nên lần bấm đầu sau
  // một lúc nghỉ sẽ chậm. Giữ sẵn vài kết nối ở đó; các script chạy trên máy vẫn tự thoát bình thường.
  ...(process.env.NODE_ENV === 'production' ? { min: 3, idleTimeoutMillis: 5 * 60_000 } : {}),
  options: '-c search_path=app_v1,pg_catalog'
});
pool.on('error', error => {
  console.error('[POSTGRES] Idle connection error:', error.code || error.message);
});

// Bọc thư viện pg thành ba hàm ngắn: query trả nhiều dòng, queryOne trả một dòng (hoặc null), execute trả số dòng đổi.
function adapter(client) {
  return {
    async query(sql, params = []) {
      return (await client.query(sql, params)).rows;
    },
    async queryOne(sql, params = []) {
      return (await client.query(sql, params)).rows[0] ?? null;
    },
    async execute(sql, params = []) {
      const { rowCount } = await client.query(sql, params);
      return { rowCount };
    }
  };
}

const db = adapter(pool);

// Kiểm tra lúc khởi động: phải dùng đúng tài khoản riêng của ứng dụng, không có quyền tạo bảng hay quyền quản trị.
async function verifyRuntime() {
  const runtime = await db.queryOne(
    'SELECT current_user AS login, session_user AS session_login, current_database() AS database,'
      + ' current_schemas(false)::text[] AS schemas,'
      + " pg_has_role(current_user, 'thaptrithuc_v1_runtime', 'USAGE') AS has_runtime_role,"
      + " has_schema_privilege(current_user, 'app_v1', 'CREATE') AS can_create,"
      + ' r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolbypassrls OR r.rolreplication AS privileged'
      + ' FROM pg_roles r WHERE r.rolname = current_user'
  );
  if (runtime?.login !== decodeURIComponent(databaseUrl.username)
      || runtime.login !== runtime.session_login || runtime.database !== decodeURIComponent(databaseUrl.pathname.slice(1))
      || runtime.schemas.join(',') !== 'app_v1,pg_catalog'
      || !runtime.has_runtime_role || runtime.can_create || runtime.privileged) {
    throw new Error('Expected a dedicated V1 runtime login with search_path app_v1, pg_catalog.');
  }
  return runtime;
}

// Các con số luật chơi (độ dài mùa, giới hạn EXP tuần, sát thương...) khai báo một chỗ trong cơ sở dữ liệu;
// máy chủ đọc lên từ đây thay vì chép lại trong mã.
async function loadRuleConstants() {
  return db.queryOne(
    'SELECT v1_season_length_days() AS season_days, v1_first_season_start() AS first_season_start,'
      + ' v1_weekly_xp_limit() AS weekly_xp_limit, v1_arena_initial_hp() AS initial_hp,'
      + ' v1_arena_base_damage() AS base_damage, v1_arena_fast_bonus() AS fast_bonus,'
      + ' v1_arena_fast_answer_seconds() AS fast_answer_seconds'
  );
}

// Chạy nhiều câu lệnh như một khối: tất cả thành công thì COMMIT, có lỗi thì ROLLBACK và dữ liệu trở về như cũ.
// Nhờ vậy không có chuyện đã trừ Xu mà chưa nhận được vật phẩm.
async function transaction(work) {
  const client = await pool.connect();
  let releaseError;
  try {
    await client.query('BEGIN');
    const result = await work(adapter(client));
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      releaseError = rollbackError;
    }
    throw error;
  } finally {
    client.release(releaseError);
  }
}

module.exports = {
  ...db,
  transaction,
  verifyRuntime,
  loadRuleConstants,
  close: () => pool.end(),
  isPostgres: true
};
