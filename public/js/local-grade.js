// Grades an answer in the browser from the key the server sends with each question, so a tap shows
// right/wrong at once instead of waiting for the server. The server still grades and records every
// answer the same way (services/study-questions.js); this file mirrors those rules.
(() => {
  const trim = value => String(value ?? '').trim();
  const sameBank = (a, b) => a.length === b.length && [...a].sort().join('\u0000') === [...b].sort().join('\u0000');
  const encodePair = pair => JSON.stringify([trim(pair.left), trim(pair.right)]);

  // expected: what correctAnswer() returns on the server for this type.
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

  function pairMatches(expected, left, right) {
    return Array.isArray(expected) && expected.some(pair => trim(pair.left) === trim(left) && trim(pair.right) === trim(right));
  }

  // Arena questions carry the key as answerFeedback(): turn it back into correctAnswer() form.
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
