// Achievements are worked out from data the app already records. `stat` names a value that
// services/collection.service.js computes; rewards are accessories whose unlock_ref is the id.
module.exports = [
  { id: 'first_step', icon: '👣', name: 'Bước chân đầu tiên', stat: 'milestones', target: 1, how: 'Hoàn thành 1 mốc học bất kỳ.' },
  { id: 'climber', icon: '🧗', name: 'Người leo tháp', stat: 'milestones', target: 10, how: 'Hoàn thành 10 mốc học.' },
  { id: 'tower_master', icon: '🏯', name: 'Chủ nhân tầng tháp', stat: 'milestones', target: 30, how: 'Hoàn thành 30 mốc học.' },
  { id: 'level_3', icon: '💡', name: 'Ngôi sao đang lên', stat: 'level', target: 3, how: 'Đạt Cấp 3 (Thông thái I).' },
  { id: 'level_6', icon: '👑', name: 'Đại sư', stat: 'level', target: 6, how: 'Đạt Cấp 6 (Đại sư), cấp cao nhất.' },
  { id: 'streak_7', icon: '🔥', name: 'Lửa bền bỉ', stat: 'streak', target: 7, how: 'Giữ chuỗi học tập 7 ngày liên tiếp.' },
  { id: 'streak_30', icon: '☄️', name: 'Ngọn lửa bất diệt', stat: 'streak', target: 30, how: 'Giữ chuỗi học tập 30 ngày liên tiếp.' },
  { id: 'first_win', icon: '⚔️', name: 'Chiến thắng đầu tiên', stat: 'ranked_wins', target: 1, how: 'Thắng 1 trận Đấu hạng.' },
  { id: 'champion', icon: '🏆', name: 'Nhà vô địch', stat: 'ranked_wins', target: 10, how: 'Thắng 10 trận Đấu hạng.' },
  { id: 'extreme', icon: '💥', name: 'Vượt giới hạn', stat: 'extreme_runs', target: 1, how: 'Nhận thưởng từ một lượt Thi Đấu Cực Hạn.' },
  { id: 'quests_5', icon: '📜', name: 'Chăm chỉ mỗi ngày', stat: 'quests', target: 5, how: 'Nhận thưởng 5 nhiệm vụ hằng ngày.' },
  { id: 'pets_3', icon: '🐾', name: 'Người sưu tầm', stat: 'pets', target: 3, how: 'Sở hữu 3 linh vật.' },
  { id: 'pets_8', icon: '🦄', name: 'Vườn thú tri thức', stat: 'pets', target: 8, how: 'Sở hữu 8 linh vật.' },
  { id: 'care_10', icon: '🍎', name: 'Người nuôi tận tâm', stat: 'feeds', target: 10, how: 'Cho linh vật ăn 10 lần.' },
  { id: 'items_2', icon: '🎩', name: 'Nhà tạo mẫu', stat: 'items', target: 2, how: 'Sở hữu 2 món ngoại trang.' },
  { id: 'items_5', icon: '💎', name: 'Tủ đồ đầy ắp', stat: 'items', target: 5, how: 'Sở hữu 5 món ngoại trang.' },
  { id: 'saver', icon: '💰', name: 'Hũ Xu đầy', stat: 'coins', target: 500, how: 'Có 500 Xu cùng một lúc.' }
];
