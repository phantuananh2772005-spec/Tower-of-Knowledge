// The story. Sample names, starting coins and pets are made up here; every EXP, rank, Boss hit and
// reward on screen is worked out by the server while the demo runs.
const assert = require('node:assert/strict');
const path = require('node:path');
const { Learner, weakenBoss } = require('./learners');
const { Player } = require('./player');

const PASSWORD = 'nebulasky';
const HERO = { username: 'baoan', name: 'Bảo An', coins: 300 };
// name, pet, steps studied this week (10 EXP each)
const CAST = [
  ['Thu Thảo', 'pet_kylin_qilin', 5], ['Minh Quân', 'pet_byte_robot', 4], ['Khánh Vy', 'pet_maneki_neko', 3],
  ['Anh Đức', 'pet_golem', 3], ['Ngọc Lan', 'pet_bambo_panda', 2], ['Quốc Hùng', 'pet_kitsune', 1]
];

async function prepare({ app, admin }) {
  const auth = require('../services/auth.service');
  const db = require('../database/db');
  const { mutateCoinsInTransaction } = require('../services/wallet.service');
  const create = async (username, name) => {
    const account = await auth.register({ username, password: PASSWORD, display_name: name, theme: 'LIGHT' });
    const learner = new Learner(app, name, account.token);
    learner.id = account.user.id;
    await learner.enroll();
    return learner;
  };

  const hero = await create(HERO.username, HERO.name);
  await db.transaction(tx => mutateCoinsInTransaction(tx, hero.id, HERO.coins, 'ADMIN_ADJUSTMENT', { note: 'Xu mẫu cho demo' }));
  // Skip the first-visit tour, which would cover the screen.
  await auth.updateSettings(hero.id, { tutorial_progress: {
    step: 'contextual-guide-v3', layout: 'desktop', completed: true, context: { experience: 'experienced' }
  } });

  const friends = {};
  for (const [index, [name, pet, steps]] of CAST.entries()) {
    const friend = await create('hocvien' + (index + 1), name);
    // They study with the free pet, so the sample EXP stays 10 a step; the pet below is what others see.
    for (let step = 0; step < steps; step++) await friend.study();
    await admin.query('INSERT INTO user_pets (user_id, pet_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [friend.id, pet]);
    await admin.query('UPDATE users SET equipped_pet_id = $2 WHERE id = $1', [friend.id, pet]);
    friends[name] = friend;
  }
  return { hero, friends };
}

// Moves the finished week seven days back, as if next Monday had come. Only dates change.
async function turnWeek(admin) {
  await admin.query("UPDATE weekly_xp_usage SET week_start = week_start - 7, reached_at = reached_at - interval '7 days',"
    + " seen_at = seen_at - interval '7 days'");
}

async function play({ page, frame, app, admin, cast, speed }) {
  const player = new Player(page, frame, { speed, total: 14 });
  const { hero, friends } = cast;
  const shot = async name => {
    if (process.env.DEMO_SHOTS) await page.screenshot({ path: path.join(process.env.DEMO_SHOTS, name + '.png') });
  };
  const rankNow = async () => (await hero.call('GET', '/weekly-rank')).me;
  const waitClimb = () => player.box('#weekly-rank-dialog[open]');

  await player.open(app + '/?auth=login');
  await player.say('Đăng nhập', 'Bảo An là học viên mẫu, tuần này chưa học bài nào. Sáu học viên mẫu khác đã học qua máy chủ thật.');
  await player.click('#auth-username', 100);
  await page.keyboard.type(HERO.username, { delay: 60 / speed });
  await player.click('#auth-password', 100);
  await page.keyboard.type(PASSWORD, { delay: 40 / speed });
  await player.click('#auth-submit-btn', 1200);
  await player.box('#hub-weekly-rank');
  await player.say('Trang chủ có dòng hạng tuần', 'Chưa có EXP trong tuần thì dòng này mời học một chặng để vào bảng.', 3200);
  await shot('01-trang-chu');

  await player.click('#btn_hub_start_focus_moc', 1200);
  await player.click('#btn-cp-primary-action', 900);
  await player.box('#lesson-boss');
  await player.say('Học bài và đánh Boss cùng lúc', 'Thanh máu Boss nằm trên câu hỏi. Đúng 3, 5, 8 câu liên tiếp thì đòn mạnh gấp 1,25, 1,5 rồi 2 lần. Sai thì chuỗi về 0.', 3600);
  await player.playStep({ wrongAt: [5], onAnswer: async index => { if (index === 4) await shot('02-boss-chuoi'); } });
  await player.say('Có EXP nhưng chưa lên hạng', 'Màn hình kết quả báo EXP, Xu, sát thương Boss và số EXP còn thiếu để vượt người phía trên.', 4200);
  await shot('03-ket-qua');
  assert.equal((await rankNow()).rank, 7);

  await player.click('#step-review-action', 900);
  await player.say('Học tiếp chặng 2', 'Phần này chạy nhanh hơn.', 800);
  await player.playStep({ pace: 100, look: 450 });
  await waitClimb();
  await player.pause(300);
  await shot('04-len-hang-dang-truot');
  await player.say('Lên hạng', 'Bảng nhỏ hiện sau màn hình kết quả, tên Bảo An trượt lên trên người vừa bị vượt.', 4600);
  await shot('05-len-hang');
  await player.click('#weekly-rank-dialog [data-wr="board"]', 1500);
  await player.box('#rank-list .wr-row');
  await player.say('Thẻ "Tuần này" trong bảng xếp hạng', 'EXP học bài và chơi đều tính chung một bảng, thứ Hai hằng tuần tính lại từ đầu.', 3600);
  await shot('06-bang-tuan');

  await player.click('#nav-shop', 1200);
  await player.say('Mỗi linh thú một thế mạnh khi học', 'Hươu Astra thêm 20% EXP. Không linh thú nào gợi ý đáp án, nên kết quả học tập vẫn đúng.', 2600);
  const stag = await frame.evaluate(() => window.eval("allPets.find(pet => pet.serverId === 'pet_astra_stag').id"));
  await shot('07-shop');
  await player.click(`#shop-pets-grid [data-pet-id="${stag}"] button`, 1600);
  await shot('08-astra');
  await player.click('#shop-pet-action', 900);
  await player.click('.ask-box [data-yes]', 1500); // the page asks before spending coins
  await player.click('#shop-pet-action', 1200);
  await player.click(`#owned-pets-list [data-pet-id="${stag}"]`, 2200);
  await shot('09-trang-linh-thu');

  // The other learners bring the Boss close to zero while Bảo An is shopping.
  await weakenBoss(Object.values(friends), 45);
  await player.click('#nav-hub', 1000);
  await player.say('Boss sắp gục', 'Các học viên khác vừa đánh thêm. Máu Boss là chung cho mọi người.', 1800);
  await player.click('#btn_hub_start_focus_moc', 1000);
  await player.click('#btn-cp-primary-action', 900);
  let fell = false;
  await player.playStep({ pace: 200, look: 700, onAnswer: async () => {
    if (fell) return;
    fell = await frame.evaluate(() => /đã gục/.test(document.getElementById('boss-hit-chip')?.textContent || ''));
    if (fell) {
      await player.say('Boss gục', 'Mọi người góp sức đều nhận Xu và EXP, rồi Boss mạnh hơn xuất hiện.', 3000);
      await shot('10-boss-guc');
    }
  } });
  assert.ok(fell, 'Boss phải gục trong chặng này');
  await waitClimb();
  await player.say('Vào top 3', 'Bảng lên hạng có thêm huy chương. Tổng tuần này gồm cả 40 EXP thưởng hạ Boss.', 4600);
  await shot('11-top');
  await player.click('#weekly-rank-dialog h2', 1200);
  await player.note('Màn hình kết quả', 'Dòng "Đã gồm +2 EXP" cho biết linh thú đã giúp gì.', 3000);
  await shot('12-ket-qua-astra');
  await player.click('#step-review-dialog form button', 900);

  // Someone behind studies until they are ahead of Bảo An again.
  const before = await rankNow();
  await friends['Anh Đức'].study();
  assert.equal((await rankNow()).rank, before.rank + 1);
  await player.open(app + '/');
  await player.box('#hub-weekly-rank.is-passed');
  await player.say('Bị vượt khi vắng mặt', 'Lúc đang học thì không báo. Lần sau vào trang chủ mới có một dòng, kèm số EXP cần để lấy lại hạng.', 4600);
  await shot('13-bi-vuot');

  await player.click('#btn_hub_start_focus_moc', 900);
  await player.click('#btn-cp-primary-action', 700);
  await player.note('Học thêm một chặng để lấy lại hạng', 'Phần này chạy nhanh hơn.', 200);
  await player.playStep({ pace: 60, look: 300 });
  await waitClimb();
  await player.say('Lấy lại hạng', 'Một chặng là đủ để vượt lại người vừa vượt mình.', 4200);
  await shot('14-lay-lai-hang');
  await player.click('#weekly-rank-dialog h2', 500);
  await player.click('#step-review-dialog form button', 700);

  await turnWeek(admin);
  await player.open(app + '/');
  await waitClimb();
  await player.say('Sang tuần mới', 'Demo lùi ngày của dữ liệu 7 ngày để giả làm thứ Hai. Việc chốt hạng và cộng Xu vẫn do máy chủ làm.', 5000);
  await shot('15-tuan-moi');
  await player.click('#weekly-rank-dialog [data-wr="close"]', 2500);
}

module.exports = { prepare, play };
