const { createHash, randomInt } = require('node:crypto');
const { selectAdaptiveQuestions } = require('../core/rules/adaptive.rules');

const BLOOM_LEVELS = ['REMEMBER', 'UNDERSTAND', 'APPLY'];
const BLOOM_PRESETS = {
  3: [
    ['Khởi động & Ghi nhớ', 80, 20, 0],
    ['Thấu hiểu bản chất', 30, 50, 20],
    ['Vận dụng thực tiễn', 10, 30, 60]
  ],
  4: [
    ['Khởi động & Nhận biết', 70, 30, 0],
    ['Tăng tốc & Thấu hiểu', 40, 40, 20],
    ['Bứt phá & Vận dụng', 20, 30, 50],
    ['Làm chủ & Sắp xếp', 10, 60, 30]
  ],
  5: [
    ['Khởi động & Nhận diện', 70, 30, 0],
    ['Thấm sâu khái niệm', 30, 50, 20],
    ['Tăng tốc & Thử thách', 10, 40, 50],
    ['Bứt phá kỹ năng', 0, 30, 70],
    ['Đỉnh tháp & Làm chủ', 0, 10, 90]
  ]
};

function getStepConfig(milestone, stepNo) {
  const preset = BLOOM_PRESETS[milestone.step_count >= 5 ? 5 : milestone.step_count] || BLOOM_PRESETS[4];
  const [title, remember, understand, apply] = preset[stepNo - 1] ?? ['Chặng ' + stepNo, 33, 33, 34];
  const override = milestone.bloom_config?.[stepNo];
  return {
    step_no: stepNo,
    title,
    remember_pct: override?.remember_pct ?? remember,
    understand_pct: override?.understand_pct ?? understand,
    apply_pct: override?.apply_pct ?? apply
  };
}

function shuffle(items) {
  const values = [...items];
  for (let index = values.length - 1; index > 0; index--) {
    const other = randomInt(index + 1);
    [values[index], values[other]] = [values[other], values[index]];
  }
  return values;
}

function chooseAdaptive(candidates, memory, count) {
  if (!count) return [];
  // Reuse the existing memory selector with its internal question identifier.
  const choices = candidates.map(question => ({ ma_cau_hoi: question.id, question }));
  return selectAdaptiveQuestions(choices, memory, count).slice(0, count).map(choice => choice.question);
}

function pickStudyQuestions(questions, count, config, memory = {}) {
  if (questions.length <= count) return shuffle(questions);

  const remember = Math.round(count * config.remember_pct / 100);
  const understand = Math.min(count - remember, Math.round(count * config.understand_pct / 100));
  const needs = [remember, understand, count - remember - understand];
  const picked = new Set(BLOOM_LEVELS.flatMap((level, index) => chooseAdaptive(
    questions.filter(question => question.bloom_level === level),
    memory,
    needs[index]
  )));
  const remaining = questions.filter(question => !picked.has(question));
  return shuffle([...picked, ...chooseAdaptive(remaining, memory, count - picked.size)]);
}

function shuffledPresentation(items, sessionId, questionId, field) {
  // Reopening an issued question must show the same presentation order.
  return items
    .map((item, index) => ({
      item,
      order: createHash('sha256').update([sessionId, questionId, field, index].join(':')).digest()
    }))
    .sort((left, right) => Buffer.compare(left.order, right.order))
    .map(entry => entry.item);
}

const isText = value => typeof value === 'string' && value.trim().length > 0;
const trimmed = text => text.trim();

function fitsBank(values, available) {
  const counts = new Map();
  for (const text of available) counts.set(trimmed(text), (counts.get(trimmed(text)) || 0) + 1);
  for (const text of values) {
    const key = trimmed(text);
    const count = counts.get(key);
    if (!count) return false;
    counts.set(key, count - 1);
  }
  return true;
}

// Stable order for quick-choice texts, so a reopened question shows the same options.
function hashedOrder(texts, sessionId, questionId) {
  return [...new Set(texts)]
    .map(text => ({
      text,
      order: createHash('sha256').update(JSON.stringify([sessionId, questionId, text])).digest('hex')
    }))
    .sort((a, b) => a.order.localeCompare(b.order))
    .map(({ text }) => ({ text }));
}

/*
 * One entry per question type. Adding a type means adding one entry here (plus its DB payload check
 * in valid_question_payload and its screen on the client):
 *   present(question, reorder) -> fields shown to the learner (never the answer)
 *   answer(question)           -> the answer key
 *   grade(question, submission, expected) -> { normalized fields, is_correct }
 *   quickPrompt / quickChoices / quickAnswer -> the same question as one tap (used by Extreme)
 */
const QUESTION_TYPES = {
  MULTIPLE_CHOICE: {
    present(question, reorder) {
      if (question.options.length !== 4) throw new Error('Câu trắc nghiệm thiếu phương án hợp lệ.');
      return { options: reorder(question.options.map(option => ({ position: option.position, text: option.text })), 'options') };
    },
    answer: question => question.options.find(option => option.is_correct)?.position,
    grade(question, { selected_option_position: position }, expected) {
      if (!Number.isInteger(position) || !question.options.some(option => option.position === position)) {
        throw new Error('Phương án trắc nghiệm không hợp lệ.');
      }
      return { selected_option_position: position, is_correct: position === expected };
    }
  },
  MATCHING: {
    present: ({ payload }, reorder) => ({
      left_items: reorder(payload.pairs.map(pair => pair.left), 'left'),
      right_items: reorder(payload.pairs.map(pair => pair.right), 'right')
    }),
    answer: question => question.payload.pairs,
    grade(question, { response }, expected) {
      const pairs = response?.pairs;
      if (response?.kind !== 'MATCHING' || Object.keys(response).length !== 2 || !Array.isArray(pairs)
          || !pairs.length || pairs.some(pair => !pair || !isText(pair.left) || !isText(pair.right)
            || Object.keys(pair).length !== 2)
          || !fitsBank(pairs.map(pair => pair.left), expected.map(pair => pair.left))
          || !fitsBank(pairs.map(pair => pair.right), expected.map(pair => pair.right))) {
        throw new Error('Cặp ghép không thuộc câu hỏi này.');
      }
      const encode = pair => JSON.stringify([trimmed(pair.left), trimmed(pair.right)]);
      return {
        response: { kind: 'MATCHING', pairs: pairs.map(({ left, right }) => ({ left, right })) },
        is_correct: pairs.length === expected.length && fitsBank(pairs.map(encode), expected.map(encode))
      };
    },
    quickPrompt: ({ payload }) => 'Nội dung nào tương ứng với “' + payload.pairs[0].left + '”?',
    quickChoices: ({ payload }) => payload.pairs.map(pair => pair.right),
    quickAnswer: question => question.payload.pairs[0].right
  },
  FILL_BLANK: {
    present: ({ payload }, reorder) => ({
      sentence_template: payload.sentence_template,
      options: reorder(payload.options, 'fill')
    }),
    answer: question => question.payload.blank_answer,
    grade(question, { submitted_text: text }, expected) {
      const option = isText(text) && question.payload.options.find(item => trimmed(item) === trimmed(text));
      if (!option) throw new Error('Từ đã chọn không thuộc ngân hàng của câu.');
      return { submitted_text: option, is_correct: trimmed(option).toLowerCase() === trimmed(expected).toLowerCase() };
    },
    quickPrompt: ({ payload }) => payload.sentence_template.replace('{blank}', '______'),
    quickChoices: ({ payload }) => payload.options,
    quickAnswer: question => question.payload.blank_answer
  },
  ORDERING: {
    present: ({ payload }, reorder) => ({
      prompt: payload.prompt,
      tokens: reorder([...payload.correct_order, ...payload.distractors], 'tokens'),
      token_count: payload.correct_order.length
    }),
    answer: question => question.payload.correct_order,
    grade(question, { response }, expected) {
      const tokens = response?.tokens;
      if (response?.kind !== 'ORDERING' || Object.keys(response).length !== 2 || !Array.isArray(tokens)
          || !tokens.length || tokens.length > expected.length || tokens.some(token => !isText(token))
          || !fitsBank(tokens, [...expected, ...question.payload.distractors])) {
        throw new Error('Thẻ xếp từ không thuộc câu hỏi này.');
      }
      return {
        response: { kind: 'ORDERING', tokens },
        is_correct: tokens.length === expected.length
          && tokens.every((token, index) => trimmed(token) === trimmed(expected[index]))
      };
    },
    quickPrompt: ({ stem }) => stem + ' (Đâu là trình tự đúng?)',
    quickChoices({ payload }) {
      const tokens = payload.correct_order;
      const rotated = [...tokens.slice(1), tokens[0]];
      const swapped = tokens.length > 1 ? [tokens[1], tokens[0], ...tokens.slice(2)] : tokens;
      const variants = [tokens, [...tokens].reverse(), rotated, swapped];
      variants.push(...payload.distractors.map(token => [token, ...tokens.slice(1)]));
      return variants.map(variant => variant.join(' → '));
    },
    quickAnswer: question => question.payload.correct_order.join(' → ')
  }
};

function questionType(type) {
  const entry = QUESTION_TYPES[type];
  if (!entry) throw new Error('Dạng câu hỏi không hợp lệ.');
  return entry;
}

function presentQuestion(question, sessionId) {
  const { position, id, type, stem, bloom_level, difficulty } = question;
  const reorder = (items, field) => shuffledPresentation(items, sessionId, id, field);
  return { position, id, type, stem, bloom_level, difficulty, ...questionType(type).present(question, reorder) };
}

function correctAnswer(question) {
  return questionType(question.type).answer(question);
}

// Quick (single-tap) form of a question. Multiple choice keeps its own options.
function quickQuestion(question, sessionId) {
  const entry = questionType(question.type);
  if (!entry.quickChoices) return null;
  return { prompt: entry.quickPrompt(question), options: hashedOrder(entry.quickChoices(question), sessionId, question.id) };
}

function quickAnswer(question) {
  return questionType(question.type).quickAnswer?.(question) ?? null;
}

// What a learner sees after answering: the key in a form each question board can show.
function answerFeedback(question) {
  const key = correctAnswer(question);
  let text = key;
  if (question.type === 'MULTIPLE_CHOICE') text = question.options.find(option => option.position === key).text;
  if (question.type === 'MATCHING') text = key.map(pair => pair.left + ' → ' + pair.right).join('; ');
  if (question.type === 'ORDERING') text = key.join(' → ');
  return {
    correct_option_position: question.type === 'MULTIPLE_CHOICE' ? key : null,
    correct_pairs: question.type === 'MATCHING' ? key.map(({ left, right }) => ({ left, right })) : null,
    correct_order: question.type === 'ORDERING' ? [...key] : null,
    correct_answer: text,
    explanation: question.explanation ?? null
  };
}

function pairMatches(question, left, right) {
  if (question.type !== 'MATCHING' || !isText(left) || !isText(right)
      || !question.payload.pairs.some(pair => trimmed(pair.left) === trimmed(left))
      || !question.payload.pairs.some(pair => trimmed(pair.right) === trimmed(right))) {
    throw new Error('Cặp ghép không thuộc câu hỏi này.');
  }
  return question.payload.pairs.some(pair => trimmed(pair.left) === trimmed(left)
    && trimmed(pair.right) === trimmed(right));
}

function gradeQuestion(question, submission) {
  const { selected_option_position: position, submitted_text: text, response } = submission;
  const provided = [position, text, response].filter(value => value !== undefined && value !== null);
  if (provided.length !== 1) throw new Error('Mỗi lượt cần đúng một dạng câu trả lời.');

  const normalized = { selected_option_position: null, submitted_text: null, response: null };
  const entry = questionType(question.type);
  const expected = entry.answer(question);

  if (response?.kind === 'TIMEOUT' && Object.keys(response).length === 1) {
    normalized.response = { kind: 'TIMEOUT' };
    return { ...normalized, is_correct: false };
  }
  return { ...normalized, ...entry.grade(question, submission, expected) };
}

// The question together with its answer key, so the learner's own browser can grade a tap instantly
// (no waiting on the server for right/wrong). The server still grades and records every answer.
// Trade-off chosen for the demo: someone who opens the browser's dev tools can read the key.
function presentQuestionWithKey(question, sessionId) {
  return { ...presentQuestion(question, sessionId), key: answerFeedback(question) };
}

module.exports = {
  QUESTION_TYPES, answerFeedback, presentQuestionWithKey, correctAnswer, getStepConfig, gradeQuestion, pairMatches, pickStudyQuestions,
  presentQuestion, quickAnswer, quickQuestion
};
