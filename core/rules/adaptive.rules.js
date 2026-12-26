// Quy tắc ôn tập thích ứng: tính câu nào cần gặp lại và chọn câu theo mức cần ôn.
// Chỉ gồm hàm thuần (nhận dữ liệu, trả kết quả, không gọi cơ sở dữ liệu) nên kiểm thử dễ.

// Trọng số ôn lại sau một câu trả lời: 1 là bình thường, cao hơn thì sớm gặp lại, thấp hơn thì tạm nghỉ (0,1 đến 5).
// streak là số lần đúng liên tiếp kể cả lần này; lookups là số lần mở lý thuyết khi làm câu này.
function nextReviewWeight(weight, streak, { is_correct, seconds, lookups = 0 }) {
  const time = Math.max(0.5, Number(seconds) || 5);
  const scaled = factor => Math.round(weight * factor * 100) / 100;
  if (!is_correct) {
    // Đã xem lý thuyết mà vẫn sai là hổng nặng hơn sai thường, nên tăng nhiều hơn.
    return lookups > 0 ? Math.min(5, Math.max(2.5, scaled(2.2))) : Math.min(4, Math.max(2, scaled(1.8)));
  }
  // Đúng nhưng chậm hoặc phải tra cứu thì vẫn giữ trong vòng ôn.
  if (time > 20 || lookups > 0) return Math.max(1, Math.min(1.8, scaled(1.1)));
  if (time > 8) return Math.max(0.4, scaled(0.7));
  if (streak >= 3) return Math.max(0.1, scaled(0.4));
  if (streak === 2) return Math.max(0.2, scaled(0.6));
  return Math.max(0.4, scaled(0.75));
}

// Tổng hợp một phiên: tổng thời gian, tỉ lệ đúng, tốc độ trung bình, số lần tra cứu.
function aggregateSessionTelemetry(details = []) {
  if (!details || details.length === 0) {
    return {
      thoi_gian_tong_giay: 0,
      ti_le_dung: 0,
      toc_do_trung_binh_giay: 0,
      tong_so_lan_tra_cuu: 0
    };
  }

  let totalTime = 0;
  let correctCount = 0;
  let totalLookups = 0;

  details.forEach(d => {
    totalTime += (Number(d.thoi_gian_giay) || 0);
    if (d.la_dung) correctCount++;
    totalLookups += (parseInt(d.so_lan_tra_cuu, 10) || 0);
  });

  const count = details.length;
  const pct = Math.round((correctCount / count) * 100);
  const avgSpeed = Math.round((totalTime / count) * 10) / 10;

  return {
    thoi_gian_tong_giay: Math.round(totalTime * 10) / 10,
    ti_le_dung: pct,
    toc_do_trung_binh_giay: avgSpeed,
    tong_so_lan_tra_cuu: totalLookups
  };
}

// Chọn targetCount câu theo trọng số: khoảng 40% câu cần ôn (hay sai, chậm), 40% câu mới hoặc trung bình,
// 20% câu đã thuộc để kiểm tra lại. reviewState không có mục của câu nào thì câu đó chưa từng gặp.
function selectAdaptiveQuestions(allQuestions = [], reviewState = {}, targetCount = 10) {
  if (!allQuestions || allQuestions.length === 0) return [];
  if (allQuestions.length <= targetCount) {
    return [...allQuestions].sort(() => Math.random() - 0.5);
  }

  const highWeightBucket = [];
  const unseenMediumBucket = [];
  const lowWeightBucket = [];

  allQuestions.forEach(q => {
    const mem = reviewState[q.ma_cau_hoi];
    if (!mem) {
      unseenMediumBucket.push(q);
    } else if (mem.weight >= 1.5 || mem.streak === 0) {
      highWeightBucket.push({ q, weight: mem.weight });
    } else if (mem.weight < 0.7 && mem.streak >= 2) {
      lowWeightBucket.push({ q, weight: mem.weight });
    } else {
      unseenMediumBucket.push(q);
    }
  });

  // Câu cần ôn nhất đứng trước.
  highWeightBucket.sort((a, b) => b.weight - a.weight);

  const highTarget = Math.max(1, Math.round(targetCount * 0.4));
  const medTarget = Math.max(1, Math.round(targetCount * 0.4));
  const lowTarget = Math.max(1, targetCount - highTarget - medTarget);

  const selected = [];
  const selectedIds = new Set();

  function addCandidate(q) {
    if (q && !selectedIds.has(q.ma_cau_hoi)) {
      selected.push(q);
      selectedIds.add(q.ma_cau_hoi);
    }
  }

  // Bước 1: nhóm cần ôn.
  for (let i = 0; i < highWeightBucket.length && selected.length < highTarget; i++) {
    addCandidate(highWeightBucket[i].q);
  }

  // Bước 2: nhóm câu mới và trung bình.
  const shuffledMed = [...unseenMediumBucket].sort(() => Math.random() - 0.5);
  for (let i = 0; i < shuffledMed.length && (selected.length < highTarget + medTarget); i++) {
    addCandidate(shuffledMed[i]);
  }

  // Bước 3: nhóm đã thuộc.
  const shuffledLow = lowWeightBucket.map(item => item.q).sort(() => Math.random() - 0.5);
  for (let i = 0; i < shuffledLow.length && selected.length < targetCount; i++) {
    addCandidate(shuffledLow[i]);
  }

  // Bước 4: còn thiếu thì lấy bất kỳ câu nào chưa chọn.
  if (selected.length < targetCount) {
    const remaining = allQuestions.filter(q => !selectedIds.has(q.ma_cau_hoi)).sort(() => Math.random() - 0.5);
    for (const q of remaining) {
      if (selected.length >= targetCount) break;
      addCandidate(q);
    }
  }

  // Xáo lại để thứ tự không lộ câu thuộc nhóm nào.
  return selected.sort(() => Math.random() - 0.5);
}

module.exports = {
  nextReviewWeight,
  aggregateSessionTelemetry,
  selectAdaptiveQuestions
};
