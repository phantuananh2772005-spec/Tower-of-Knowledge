// Bảng chọn môn khi thi đấu: môn của mình lên đầu và có sao, tìm được theo tên không dấu và chữ viết tắt.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const all = [
  { id: 'csdl', name: 'Cơ sở Dữ liệu' },
  { id: 'mang', name: 'Mạng máy tính' },
  { id: 'uml', name: 'Ngôn ngữ mô hình hóa UML' },
  { id: 'toan', name: 'Đại số tuyến tính' }
];
const mine = [
  { ...all[1], total_milestones: 5, completed_milestones: 5 },
  { ...all[2], total_milestones: 38, completed_milestones: 2 }
];

function load() {
  const context = {
    allSystemCourses: all, myEnrolledCourses: mine,
    Option: function Option(text, value) { this.text = text; this.value = value; },
    document: {
      readyState: 'complete', head: { append() {} },
      createElement: () => ({}), getElementById: () => null
    }
  };
  context.window = context;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/js/subject-picker.js'), 'utf8'), context);
  return context.SubjectPicker;
}

function fakeSelect(value, picked) {
  return {
    value, dataset: picked ? { picked } : {},
    replaceChildren(...nodes) { this.options = nodes; this.value = nodes[0].value; }
  };
}

test('own subjects come first with a star, unfinished before finished', () => {
  const texts = load().options().map(option => option.text);
  assert.deepEqual([...texts], ['★ Ngôn ngữ mô hình hóa UML', '★ Mạng máy tính', 'Cơ sở Dữ liệu', 'Đại số tuyến tính']);
});

test('search ignores accents and accepts initials', () => {
  const { matches } = load();
  const found = query => all.filter(course => matches(course, query)).map(course => course.id);
  assert.deepEqual(found('csdl'), ['csdl']);
  assert.deepEqual(found('dai so'), ['toan']);
  assert.deepEqual(found('uml'), ['uml']);
  assert.deepEqual(found('zzz'), []);
});

test('a subject the learner picked is kept, otherwise their first subject is used', () => {
  const picker = load();
  const picked = fakeSelect('csdl', 'csdl');
  picker.fill(picked, picker.options());
  assert.equal(picked.value, 'csdl');
  const untouched = fakeSelect('csdl');
  picker.fill(untouched, picker.options());
  assert.equal(untouched.value, 'uml');
});
