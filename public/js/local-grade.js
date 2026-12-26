// Chấm câu trả lời ngay trên trình duyệt bằng đáp án gửi kèm câu hỏi, để bấm là thấy đúng/sai liền.
// Máy chủ vẫn chấm lại và lưu theo đúng luật này (services/study-questions.js), kết quả của máy chủ mới là kết quả thật.
(() => {
  const trim = value => String(value ?? '').trim();
  // So hai danh sách không kể thứ tự.
  const sameBank = (a, b) => a.length === b.length && [...a].sort().join('\u0000') === [...b].sort().join('\u0000');
  const encodePair = pair => JSON.stringify([trim(pair.left), trim(pair.right)]);

  // expected là đáp án đúng, dạng giống hàm answer() của từng loại câu trên máy chủ.
  function isCorrect(type, expected, submission = {}) {
    if (submission.response?.kind === 'TIMEOUT') return false;
    switch (type) {
      case 'MULTIPLE_CHOICE':
        return submission.selected_option_position === expected;
      case 'FILL_BLANK':
        return trim(submission.submitted_text).toLowerCase() === trim(expected).toLowerCase();
      case 'ORDERING': {
        const tokens = submission.response?.tokens || [];
        return Array.isArray(expected) && tokens.length === expected.length
          && tokens.every((token, index) => trim(token) === trim(expected[index]));
      }
      case 'MATCHING': {
        const pairs = submission.response?.pairs || [];
        return Array.isArray(expected) && pairs.length === expected.length
          && sameBank(pairs.map(encodePair), expected.map(encodePair));
      }
      default:
        return false;
    }
  }

  // Một cặp nối có đúng không.
  function pairMatches(expected, left, right) {
    return Array.isArray(expected) && expected.some(pair => trim(pair.left) === trim(left) && trim(pair.right) === trim(right));
  }

  // Câu hỏi đấu trường gửi đáp án ở dạng để hiển thị, đổi lại về dạng để chấm.
  function arenaExpected(question) {
    const key = question?.key;
    if (!key) return undefined;
    switch (question.type) {
      case 'MULTIPLE_CHOICE': return key.correct_option_position;
      case 'MATCHING': return key.correct_pairs;
      case 'ORDERING': return key.correct_order;
      default: return key.correct_answer;
    }
  }

  window.LocalGrade = { isCorrect, pairMatches, arenaExpected };
})();
