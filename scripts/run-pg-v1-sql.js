// Chạy các tệp SQL tạo cơ sở dữ liệu bên trong container Docker trên máy.
// Dùng: npm run migrate.

const { execFileSync } = require('node:child_process');

const container = 'thaptrithuc-pg-v1';
// Thứ tự chạy quan trọng: tạo bảng, nạp dữ liệu gốc, rồi các bản nâng cấp theo số.
const filesByOperation = {
  migrate: ['001_schema.sql', 'seed_reference.sql', 'migrations/003_pet_accessories.sql', 'migrations/004_cosmetics_progression.sql', 'migrations/005_ui_themes.sql', 'migrations/006_question_bank_and_stats.sql', 'migrations/007_daily_challenge.sql', 'migrations/008_memory_cards.sql', 'migrations/009_world_boss.sql', 'migrations/010_match_pet_skills.sql', 'migrations/011_weekly_rank.sql', 'migrations/012_schema_reform.sql', 'migrations/013_schema_reform_cleanup.sql']
};

// Gọi lệnh docker và lấy kết quả.
function dockerOutput(...args) {
  return execFileSync('docker', args, { encoding: 'utf8' }).trim();
}

// Chỉ chạy với Docker trên chính máy này và đúng container của dự án, để không lỡ tay sửa cơ sở dữ liệu ở nơi khác.
function run(operation) {
  const files = filesByOperation[operation];
  if (!Array.isArray(files)) throw new Error('Chỉ hỗ trợ migrate.');
  const endpoints = JSON.parse(dockerOutput('context', 'inspect', '--format', '{{json .Endpoints}}'));
  const localSocket = /^(?:npipe|unix):\/\//;
  if (!localSocket.test(endpoints.docker?.Host || '') ||
      (process.env.DOCKER_HOST && !localSocket.test(process.env.DOCKER_HOST))) {
    throw new Error('Dùng Docker Engine local hoặc chạy psql theo database/pg-v1/README.md.');
  }
  const info = JSON.parse(dockerOutput('inspect', '--type', 'container', container))[0];
  if (!info.State.Running || info.Config.Labels?.['com.thaptrithuc.environment'] !== 'local-pg-v1' ||
      !info.Mounts.some(mount => mount.Destination === '/pg-v1' && !mount.RW)) {
    throw new Error('Khởi động container PostgreSQL V1 local theo database/pg-v1/README.md.');
  }
  for (const file of files) {
    execFileSync('docker', [
      'exec', container, 'psql', '-X', '-q', '-v', 'ON_ERROR_STOP=1',
      '-U', 'postgres', '-d', 'thaptrithuc_v1', '-f', '/pg-v1/' + file
    ], { stdio: 'inherit' });
  }
}

try {
  run(process.argv[2]);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
