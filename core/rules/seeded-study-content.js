// Thông tin riêng của bộ câu hỏi mẫu: mã cố định, câu không thuộc phạm vi bài 1.1 và phần lý thuyết liên quan.

const { createHash } = require('node:crypto');

// Sinh mã UUID cố định từ mã cũ: nạp dữ liệu mẫu nhiều lần vẫn ra cùng một mã nên không bị trùng.
function seededContentId(table, legacyId) {
  if (!legacyId) throw new Error('Missing source ID for ' + table);
  const bytes = createHash('sha256').update('thaptrithuc-v1-content/' + table + '/' + legacyId).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x80;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20, 32)].join('-');
}

// Mốc 1.1 vốn chỉ có lý thuyết, được chuyển thành mốc có 4 chặng luyện tập, mỗi chặng 8 câu.
const foundationReview = Object.freeze({
  milestoneId: seededContentId('milestones', 'moc_csdl_01_01'),
  stepCount: 4,
  questionsPerStep: 8
});

// Các câu này nằm ngoài phần đọc của bài 1.1. Vẫn giữ trong kho câu hỏi và lịch sử, chỉ không phát ở mốc này.
const foundationExcluded = [
  'q_csdl_01_s1_05', 'q_csdl_01_01_05', 'q_csdl_01_s1_09', 'q_csdl_01_01_09',
  'q_csdl_01_s2_01', 'q_csdl_01_s2_04', 'q_csdl_01_s2_05', 'q_csdl_01_s2_06', 'q_csdl_01_s2_07',
  'q_csdl_01_s3_01', 'q_csdl_01_s3_02', 'q_csdl_01_s3_03', 'q_csdl_01_s3_06',
  'q_csdl_01_s4_03', 'q_csdl_01_s4_04', 'q_csdl_01_s4_05'
].map(id => seededContentId('questions', id));

// Danh sách câu không phát ở một mốc.
function getStudyQuestionExclusions(milestoneId) {
  return milestoneId === foundationReview.milestoneId ? foundationExcluded : [];
}

// Câu hỏi thuộc phần lý thuyết nào, để gợi ý người học xem lại đúng chỗ.
const theorySections = new Map([
  ['q_csdl_01_01_01', '1. Dữ liệu (Data) và Thông tin (Information)'],
  ['q_csdl_01_01_02', '1. Dữ liệu (Data) và Thông tin (Information)'],
  ['q_csdl_01_01_03', '2. Định nghĩa Hệ Cơ sở Dữ liệu (DBMS)'],
  ['q_csdl_01_01_04', '3. Kiến trúc 3 mức trừu tượng ANSI/SPARC'],
  ['q_csdl_01_01_06', '3. Kiến trúc 3 mức trừu tượng ANSI/SPARC'],
  ['q_csdl_01_01_08', '4. Tính Độc lập Dữ liệu (Data Independence)'],
  ['q_csdl_01_01_10', '2. Định nghĩa Hệ Cơ sở Dữ liệu (DBMS)'],
  ['q_csdl_01_01_11', '4. Tính Độc lập Dữ liệu (Data Independence)'],
  ['q_csdl_01_01_12', '4. Tính Độc lập Dữ liệu (Data Independence)']
].map(([id, heading]) => [seededContentId('questions', id), heading]));

// Tên phần lý thuyết của câu hỏi, hoặc null.
function getStudyTheorySection(questionId) {
  return theorySections.get(questionId) ?? null;
}

module.exports = { seededContentId, foundationReview, getStudyQuestionExclusions, getStudyTheorySection };
