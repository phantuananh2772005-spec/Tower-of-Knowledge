// Xếp từ: người học chọn cả thẻ gây nhiễu (nhiều thẻ hơn đáp án) thì câu bị chấm sai, không bị từ chối.
// Trước đây máy chủ từ chối lượt này nên nút "Tiếp tục" báo "Thẻ xếp từ không thuộc câu hỏi này" và kẹt.
const test = require('node:test');
const assert = require('node:assert');
const { gradeQuestion } = require('../services/study-questions');

const question = { type: 'ORDERING', payload: { prompt: 'p', correct_order: ['A', 'B', 'C'], distractors: ['X', 'Y'] } };
const grade = tokens => gradeQuestion(question, { response: { kind: 'ORDERING', tokens } });

test('chọn thêm thẻ gây nhiễu thì chấm sai', () => {
  assert.strictEqual(grade(['A', 'X', 'B', 'C', 'Y']).is_correct, false);
  assert.strictEqual(grade(['A', 'B', 'C', 'X']).is_correct, false);
});
test('đúng thứ tự vẫn đúng', () => assert.strictEqual(grade(['A', 'B', 'C']).is_correct, true));
test('thẻ ngoài ngân hàng hoặc dùng một thẻ hai lần vẫn bị từ chối', () => {
  assert.throws(() => grade(['A', 'Z']), /không thuộc/);
  assert.throws(() => grade(['A', 'X', 'X']), /không thuộc/);
});
