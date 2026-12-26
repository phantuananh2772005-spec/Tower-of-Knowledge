// Luật tính điểm của Thi đấu Cực Hạn. Hàm thuần: cùng các câu trả lời thì luôn ra cùng một kết quả.

// Bắt đầu với 5 mạng, mỗi câu sai mất một mạng.
const MAX_LIVES = 5;

// Diễn lại cả lượt chơi từ danh sách câu trả lời để ra điểm, chuỗi đúng, mạng và vòng.
function replayExtreme(attempts, poolSize) {
  const stats = { answer_count: 0, correct_count: 0, best_combo: 0, combo: 0, score: 0, round: 1, lives: MAX_LIVES };
  for (const attempt of attempts) {
    stats.round = Math.floor(stats.answer_count / poolSize) + 1;
    stats.answer_count++;
    if (!attempt.is_correct) {
      stats.combo = 0;
      stats.lives--;
      continue;
    }
    stats.correct_count++;
    stats.combo++;
    stats.best_combo = Math.max(stats.best_combo, stats.combo);
    // Đúng liên tiếp 3, 6, 10 câu thì điểm nhân 1,5; 2; 3. Mỗi vòng sau cộng thêm 50% điểm.
    const multiplier = stats.combo >= 10 ? 3 : stats.combo >= 6 ? 2 : stats.combo >= 3 ? 1.5 : 1;
    stats.score += Math.round(10 * multiplier * (1 + (stats.round - 1) * 0.5));
    // Cứ 10 câu đúng liên tiếp được hồi một mạng.
    if (stats.combo % 10 === 0) stats.lives = Math.min(MAX_LIVES, stats.lives + 1);
  }
  return stats;
}

// Bảng tổng kết cuối lượt.
function extremeSummary(stats, elapsedMilliseconds) {
  return {
    answer_count: stats.answer_count,
    correct_count: stats.correct_count,
    best_combo: stats.best_combo,
    score: stats.score,
    round: stats.round,
    duration_seconds: Math.max(0, Math.round(elapsedMilliseconds / 1000))
  };
}

// Phần thưởng, tối đa 250 Xu và 600 EXP một lượt.
function extremeRewards({ correct_count: correct, best_combo: combo, score, round }) {
  return {
    coins: Math.min(250, Math.floor(score / 40) + correct * 2 + combo * 3),
    xp: Math.min(600, correct * 6 + combo * 10 + (round - 1) * 60)
  };
}

// Danh hiệu theo số câu đúng.
function extremeBadge(correct) {
  if (correct >= 50) return 'Huyền Thoại Bất Tử';
  if (correct >= 30) return 'Bậc Thầy Bền Bỉ';
  if (correct >= 15) return 'Dũng Giả Bất Khuất';
  if (correct >= 5) return 'Chiến Binh Sinh Tồn';
  return 'Tập Sự Cực Hạn';
}

// Đề bài dạng bấm một lần, dùng khi quản trị viên xem lại lượt chơi.
function extremePrompt(question) {
  const { QUESTION_TYPES } = require('../../services/study-questions');
  return QUESTION_TYPES[question.type]?.quickPrompt?.(question) ?? question.stem;
}

module.exports = { MAX_LIVES, replayExtreme, extremeSummary, extremeRewards, extremeBadge, extremePrompt };
