// The chapter bosses after the slime (js/boss-battle.js holds the slime and the battle itself).
// Order = chapter order: chapter 2 meets the 2nd boss in the roster, chapter 3 the 3rd, ... The dragon is the
// final boss (final: true): it always guards the LAST chapter, however many chapters the course has.
// Each boss is one draw(d, P) function: d has px/rect/ellipse/rows/face helpers on a 40x32 grid (ground at
// y = 30, centre x = 20), P says which pose is being drawn (P.frame 0|1, P.windup, P.attack, P.hurt, P.laugh).
// Palette letters: o outline, k face lines, p pupils, w eye white, m mouth, t tongue, f hit flash; the rest are
// free per boss.
(() => {
  const B = window.BossBattle;
  if (!B) return;
  const O = B.OUTLINE;
  const FACE = { o: O, k: O, p: O, w: '#ffffff', m: '#7a2140', t: '#ff7a8a', f: '#ffffff' };

  // 2. Ghost: floats above the ground, wavy hem that ripples between the two idle frames.
  B.register({
    id: 'bong-ma-bo-bai',
    name: 'Bóng Ma Bỏ Bài',
    title: 'Hồn ma của những buổi trốn học',
    palette: { ...FACE, b: '#efeaff', d: '#bdb2ec', h: '#ffffff', s: '#8f7fd6' },
    frames: B.creature((d, P) => {
      const cy = 12;
      d.ellipse(20, cy, 11, 11, 'b', 'd', -Infinity, cy);
      for (let x = 9; x < 31; x++) {
        const wave = (x + (P.frame || 0) * 2) % 4 < 2 ? 0 : 1;
        for (let y = cy + 1; y <= cy + 11 - wave; y++) d.px(x, y, x >= 26 ? 'd' : 'b');
      }
      d.rows(12, 4, ['hh', 'h.', 'h.']);
      // Little arms; the left one lunges out to throw.
      if (P.attack) d.rect(4, cy + 1, 5, 2, 'b'); else d.rect(7, cy + 3, 2, 3, 'b');
      if (P.windup) d.rect(31, cy - 2, 2, 4, 'd'); else d.rect(31, cy + 3, 2, 3, 'd');
      d.face(20, cy - 4);
      if (!P.hurt) d.rows(10, cy + 3, ['s', 's']), d.rows(29, cy + 3, ['s', 's']); // blush
    }, { mouth: 'flat' }),
    shot: ['.ss.', 'sbbs', 'sbbs', '.ss.'],
    scene: { sky: '#d9d2f5', hill: '#b4a9e0', ground: '#8e86b8', grass: '#6f679c', nightSky: '#161433', nightHill: '#2b2758', nightGround: '#33305a', nightGrass: '#262347' },
    lines: {
      intro: 'Bài hôm qua ngươi còn nhớ không? Hù!',
      hurt: ['Ối, sáng quá!', 'Ơ kìa!', 'Đừng nhớ nữa!'],
      attack: ['Hù! Quên đi!', 'Biến mất nào!', 'Hí hí hí!'],
      dazed: 'Ta... mờ dần rồi...',
      lose: 'Ta tan vào mây khói...',
      win: 'Hí hí, mai lại trốn học nhé!'
    }
  });

  // 3. Stone golem: blocky, moss on the head, swings a fist.
  B.register({
    id: 'golem-hoc-vet',
    name: 'Golem Học Vẹt',
    title: 'Thuộc lòng mà chẳng hiểu gì',
    palette: { ...FACE, b: '#a7adbd', d: '#7a8093', h: '#d4d8e3', g: '#6cbf5a', n: '#565c6e', r: '#5fd0ff' },
    frames: B.creature((d, P) => {
      d.rect(12, 26, 6, 5, 'd'); d.rect(23, 26, 6, 5, 'd');
      d.rect(10, 14, 21, 13, 'b'); d.rect(26, 14, 5, 13, 'd');
      d.rows(13, 17, ['n..', '.n.', '.nn']); d.rows(27, 21, ['n', 'n']);
      d.rect(19, 18, 3, 3, 'r');
      d.rect(12, 3, 17, 12, 'b'); d.rect(25, 3, 4, 12, 'd');
      d.rows(12, 3, ['ggggg.gggg.gggggg', 'g.gg...g....g.g.g']);
      d.rows(14, 5, ['hh', 'h.']);
      if (P.attack) { d.rect(2, 9, 7, 7, 'b'); d.rect(2, 14, 7, 2, 'd'); }
      else if (P.windup) { d.rect(5, 7, 5, 9, 'b'); }
      else { d.rect(5, 15, 5, 10, 'b'); d.rect(5, 22, 5, 3, 'd'); }
      if (P.windup) d.rect(31, 7, 5, 9, 'd'); else d.rect(31, 15, 5, 10, 'd');
      d.face(20, 6);
    }, { mouth: 'flat' }),
    shot: ['.nn.', 'nbbn', 'nbdn', '.nn.'],
    scene: { sky: '#ffe0b8', hill: '#e9b27c', ground: '#c98b56', grass: '#a96c3d', nightSky: '#221a2e', nightHill: '#4a3244', nightGround: '#5a3d36', nightGrass: '#46302b' },
    lines: {
      intro: 'Học vẹt! Học vẹt! Không cần hiểu!',
      hurt: ['Rắc!', 'Nứt rồi!', 'Hiểu bài à?!'],
      attack: ['Đá đè!', 'Thuộc lòng đi!', 'Rầm!'],
      dazed: 'Đầu... toàn... sỏi đá...',
      lose: 'Ta vỡ vụn mất rồi...',
      win: 'Hô! Học vẹt vẫn thắng!'
    }
  });

  // 4. Haunted book: snaps its pages like teeth and throws loose pages.
  B.register({
    id: 'sach-ma-mot',
    name: 'Sách Ma Mọt',
    title: 'Cuốn sách chưa ai mở ra đọc',
    palette: { ...FACE, b: '#b5523b', d: '#8a3a2a', h: '#d9785d', c: '#fff4d6', l: '#d8c7a0', y: '#ffd23f', g: '#d49a1c', n: '#4a2b22', r: '#e8445a' },
    frames: B.creature((d, P) => {
      d.rect(13, 27, 2, 4, 'n'); d.rect(25, 27, 2, 4, 'n');
      d.rect(9, 5, 22, 23, 'b'); d.rect(9, 5, 3, 23, 'd');
      d.rect(31, 6, 2, 21, 'c');
      for (let y = 7; y < 27; y += 3) d.px(32, y, 'l');
      d.rect(14, 7, 13, 3, 'y'); d.rect(15, 8, 11, 1, 'g');
      d.rect(26, 28, 2, 2, 'r');
      d.rows(13, 11, ['h', 'h']);
      if (P.attack) d.rows(3, 12, ['nnnnnn', '.....n']); else d.rows(6, 17, ['nnn', 'n..', 'n..']);
      if (P.windup) d.rows(33, 9, ['n.', 'nn', '.n']); else d.rows(33, 17, ['nn', '.n']);
      d.face(21, 12, { mouthDy: 6, mouths: { open: ['kkkkkkk', 'kwkwkwk', 'kmmmmmk', 'kwkwkwk', '.kkkkk.'], grin: ['kkkkkkk', 'kwkwkwk', '.kkkkk.'] } });
    }),
    shot: ['cccc.', 'clllc', 'ccccc', 'clllc', 'cccc.'],
    scene: { sky: '#f3e6cf', hill: '#d9bf95', ground: '#a9845a', grass: '#8a6943', nightSky: '#1d1a2b', nightHill: '#3b3046', nightGround: '#4a3a33', nightGrass: '#3a2e29' },
    lines: {
      intro: 'Chưa đọc ta mà đòi qua màn à?',
      hurt: ['Rách trang!', 'Ối gáy sách!', 'Đọc kỹ thế!'],
      attack: ['Phạt chép bài!', 'Lật trang nè!', 'Rột roạt!'],
      dazed: 'Chữ... nhảy múa hết rồi...',
      lose: 'Ta... được đọc hết rồi sao...',
      win: 'Gấp sách lại, về đọc lại đi!'
    }
  });

  // 5. Sleepy mushroom: dozes in idle, wakes up angry to puff spores.
  B.register({
    id: 'nam-ngai-ngu',
    name: 'Nấm Ngái Ngủ',
    title: 'Ru ngủ cả lớp học',
    palette: { ...FACE, b: '#e2524b', d: '#b23a3a', h: '#ff8f84', s: '#fff1dc', e: '#e3cfae', y: '#ffe27a', g: '#b8d86b' },
    frames: B.creature((d, P) => {
      const lift = P.windup ? -1 : 0;
      d.ellipse(20, 14 + lift, 16, 12, 'b', 'd', -Infinity, 14 + lift);
      d.rect(5, 14 + lift, 31, 1, 'd');
      d.ellipse(13, 7 + lift, 2.2, 2.2, 's'); d.ellipse(22, 5 + lift, 2.6, 2, 's'); d.ellipse(29, 10 + lift, 1.8, 1.8, 's'); d.ellipse(8, 12 + lift, 1.5, 1.5, 's');
      d.rect(12, 15, 17, 15, 's'); d.rect(25, 15, 4, 15, 'e');
      if (P.attack) d.rect(7, 19, 5, 2, 's'); else d.rect(10, 20, 2, 3, 's');
      d.rect(29, 20, 2, 3, 'e');
      d.face(20, 17, { mouthDy: 6 });
      if (!P.attack && !P.windup && !P.hurt && !P.laugh) d.rows(31, 2 + (P.frame || 0), ['kkk', '.k.', 'kkk']); // z z z
    }, { eyes: 'sleepy', mouth: 'flat' }),
    shot: ['.g.g.', 'gyyyg', '.yyy.', 'gyyyg', '.g.g.'],
    scene: { sky: '#d6f0d0', hill: '#9cd28a', ground: '#6aa85b', grass: '#4f8a45', nightSky: '#14241f', nightHill: '#21402f', nightGround: '#2b4a35', nightGrass: '#213a2a' },
    lines: {
      intro: 'Ư... buồn ngủ quá... ngươi cũng ngủ đi...',
      hurt: ['Á, tỉnh rồi!', 'Đừng lay ta!', 'Ối!'],
      attack: ['Phấn ngủ đây!', 'Ngáp nào~', 'Ngủ ngon nhé!'],
      dazed: 'Zzz... chóng mặt... zzz...',
      lose: 'Thôi... ta đi ngủ hẳn đây...',
      win: 'Ngủ ngon~ mai học tiếp nhé!'
    }
  });

  // 6. Glitchy robot: screen face, antenna lamp, shoots sparks.
  B.register({
    id: 'bot-loi-404',
    name: 'Bot Lỗi 404',
    title: 'Không tìm thấy kiến thức',
    palette: { ...FACE, b: '#c7d3e3', d: '#8d9bb3', h: '#eef3fa', n: '#2b3550', w: '#7dffb0', p: '#2ea86a', k: '#7dffb0', m: '#1d6b45', t: '#7dffb0', r: '#ff5a6a', y: '#ffd23f' },
    frames: B.creature((d, P) => {
      d.rect(10, 26, 21, 5, 'n');
      for (let x = 12; x < 30; x += 4) d.px(x + (P.frame || 0), 28, 'd');
      d.rect(14, 20, 13, 7, 'b'); d.rect(23, 20, 4, 7, 'd'); d.px(17, 23, 'r');
      d.rect(9, 4, 23, 17, 'b'); d.rect(28, 4, 4, 17, 'd'); d.rows(10, 5, ['hhh', 'h..']);
      d.rect(12, 7, 17, 11, 'n');
      d.px(20, 2, 'n'); d.px(20, 3, 'n'); d.rect(19, 0, 3, 2, P.attack || P.windup ? 'y' : 'r');
      if (P.attack) d.rows(2, 11, ['nnnnnnn', 'n......', 'nn.....']); else d.rows(5, 12, ['nnnn', 'n...', 'nn..']);
      if (P.windup) d.rows(32, 7, ['nnn', '..n', '.nn']); else d.rows(32, 12, ['nnnn', '...n', '..nn']);
      d.face(20, 8, { mouthDy: 5 });
    }),
    shot: ['..yy', '.yy.', 'yyyy', '.yy.', 'yy..'],
    scene: { sky: '#cfeff0', hill: '#93d3d6', ground: '#5d9ea8', grass: '#467f8a', nightSky: '#0d1b2a', nightHill: '#163447', nightGround: '#1d4250', nightGrass: '#15333f' },
    lines: {
      intro: 'BÍP BÍP. LỖI 404: KHÔNG TÌM THẤY BÀI HỌC.',
      hurt: ['LỖI! LỖI!', 'Bíp... ối!', 'Quá tải!'],
      attack: ['Xẹt xẹt!', 'Khởi động lại đi!', 'BÍP!'],
      dazed: 'Đang... tải... lại... 3%...',
      lose: 'Tắt nguồn... tạm biệt...',
      win: 'BÍP BÍP. NGƯƠI CẦN CẬP NHẬT.'
    }
  });

  // 7. Night owl: big ringed eyes, beak for a mouth, flaps a wing to throw a feather.
  B.register({
    id: 'cu-thuc-khuya',
    name: 'Cú Thức Khuya',
    title: 'Học dồn cả đêm trước hôm thi',
    palette: { ...FACE, b: '#9b6b48', d: '#744c33', h: '#c4936b', c: '#f1dcb8', e: '#c9a77d', y: '#ffb53f', g: '#ffd23f', v: '#5e3d29' },
    frames: B.creature((d, P) => {
      d.ellipse(20, 18, 12, 12, 'b', 'd');
      d.rows(8, 3, ['b...', 'bb..', 'bbb.', 'bbbb']); d.rows(28, 3, ['...d', '..dd', '.ddd', 'dddd']);
      d.ellipse(20, 23, 7, 7, 'c');
      d.rows(16, 21, ['e.e', '.e.']); d.rows(21, 24, ['e.e', '.e.']); d.rows(17, 27, ['e.e']);
      d.ellipse(15, 14, 4.2, 4.2, 'g'); d.ellipse(25, 14, 4.2, 4.2, 'g');
      if (P.attack) d.rows(1, 12, ['...vvv', '.vvvvv', 'vvvvvv', '..vvvv']); else d.rows(8, 17, ['v', 'vv', 'vv', 'v']);
      if (P.windup) d.rows(31, 9, ['vv.', 'vvv', '.vv']); else d.rows(31, 17, ['.v', 'vv', 'vv', '.v']);
      d.rect(15, 30, 3, 1, 'y'); d.rect(23, 30, 3, 1, 'y');
      const beak = { smile: ['yyy', '.y.'], flat: ['yyy', '.y.'], wobble: ['yyy', '.y.'], open: ['yyy', 'mmm', '.y.'], grin: ['yyy', 'mmm', '.y.'] };
      d.face(20, 12, { gap: -0.5, mouthDy: 6, mouths: beak });
    }),
    shot: ['v....', '.vh..', '..vh.', '...vv'],
    scene: { sky: '#c9d4f2', hill: '#8fa0d4', ground: '#5f6fa6', grass: '#4a578a', nightSky: '#0c1230', nightHill: '#1a2452', nightGround: '#222d5a', nightGrass: '#1a2348' },
    lines: {
      intro: 'Hú hú! Học dồn một đêm là đủ!',
      hurt: ['Hú?!', 'Rụng lông!', 'Tỉnh ngủ rồi!'],
      attack: ['Hú hú!', 'Thức khuya nào!', 'Lông vũ đây!'],
      dazed: 'Mắt... díp... lại...',
      lose: 'Hú... đi ngủ sớm thôi...',
      win: 'Hú hú! Đêm nay học bù nhé!'
    }
  });

  // 8. Chaos dragon: the last chapter's boss. Wings, horns, a fireball.
  B.register({
    id: 'rong-hon-mang',
    final: true,
    name: 'Rồng Hỗn Mang',
    title: 'Chúa tể cuối tháp',
    palette: { ...FACE, b: '#d8443a', d: '#a12d2f', h: '#ff7d68', c: '#ffd77a', y: '#ffe9a8', v: '#6b1f3a', n: '#4a1428', r: '#ff8a2a', g: '#ffd23f' },
    frames: B.creature((d, P) => {
      const flap = P.windup ? -3 : (P.frame || 0) ? 1 : 0;
      // Bat wings behind the body, both sides, with dark spokes.
      d.rows(0, 6 + flap, ['v.........', 'vv......v.', 'vvv...vvv.', 'vnvvvvvvvv', 'vvnvvvvvvv', '.vvnvvvvvv', '..vvnvvvvv', '...vvvvvv.', '.....vvv..']);
      d.rows(30, 5 + flap, ['.........v', '.v......vv', '.vvv...vvv', 'vvvvvvvvnv', 'vvvvvvvnvv', 'vvvvvvnvv.', 'vvvvvnvv..', '.vvvvvv...', '..vvv.....']);
      d.rows(32, 23, ['dd....', 'ddddd.', '..dddg', '....gg']);
      d.ellipse(21, 21, 11, 9.5, 'b', 'd');
      d.rows(29, 13, ['g.', 'gg']); d.rows(31, 17, ['g.', 'gg']); d.rows(32, 21, ['g', 'gg']);
      d.ellipse(19, 24, 6, 6, 'c');
      d.rows(17, 21, ['yyyy', '....', 'yyyy']);
      d.rect(13, 28, 4, 3, 'd'); d.rect(24, 28, 4, 3, 'd');
      d.rows(12, 28, ['g.g']); d.rows(23, 28, ['g.g']);
      d.ellipse(20, 10, 8.5, 7.5, 'b', 'd');
      // The mouth lives on the snout (no second mouth on the face): a closed jaw line with two fangs,
      // or an open jaw with fire inside when it attacks or laughs.
      const sx = P.attack ? -2 : 0;
      const mouth = P.mouth || 'smile';
      const open = mouth === 'open' || mouth === 'grin';
      if (open) {
        d.rect(5 + sx, 9, 9, 4, 'b');
        d.rect(6 + sx, 13, 8, 2, 'm'); d.rect(6 + sx, 13, 3, 1, 'r'); d.px(6 + sx, 14, 'r');
        d.px(7 + sx, 13, 'y'); d.px(11 + sx, 13, 'y');
        d.rect(6 + sx, 15, 8, 2, 'b'); d.rect(6 + sx, 16, 8, 1, 'd');
      } else {
        d.rect(6 + sx, 10, 8, 6, 'b'); d.rect(6 + sx, 15, 8, 1, 'd');
        if (mouth === 'wobble') d.rows(6 + sx, 13, ['k.k.k.k', '.k.k.k.']);
        else d.rect(6 + sx, 13, 7, 1, 'k');
        d.px(8 + sx, 14, 'y'); d.px(11 + sx, 14, 'y');
      }
      d.px(6 + sx, 10, 'n'); d.px(8 + sx, 10, 'n');
      d.rows(12, 0, ['yy...', '.yy..', '..yyy']); d.rows(24, 0, ['...yy', '..yy.', 'yyy..']);
      d.rows(15, 4, ['hh', 'h.']);
      d.face(20, 6, { mouths: { smile: null, open: null, grin: null, flat: null, wobble: null } });
    }, { eyes: 'angry', mouth: 'smile' }),
    shot: ['.gg.', 'grrg', 'grrg', '.gg.'],
    scene: { sky: '#ffc9a8', hill: '#d9826a', ground: '#8f4b3e', grass: '#6e3830', nightSky: '#1e0d18', nightHill: '#45182a', nightGround: '#4a2027', nightGrass: '#38171e' },
    lines: {
      intro: 'Leo tới đỉnh tháp rồi sao? Để xem ngươi nhớ được bao nhiêu!',
      hurt: ['GÀO!', 'Không thể nào!', 'Vảy ta nứt rồi!'],
      attack: ['Lửa hỗn mang!', 'Cháy rụi đi!', 'GRAAA!'],
      dazed: 'Ta... chưa từng... thua...',
      lose: 'Ngươi... xứng đáng... đứng trên đỉnh tháp...',
      win: 'Ha ha! Đỉnh tháp còn xa lắm!'
    }
  });

  // 9. Tangled octopus (for longer courses): tentacles wiggle between frames, squirts ink.
  B.register({
    id: 'bach-tuoc-roi-nao',
    name: 'Bạch Tuộc Rối Não',
    title: 'Trộn lẫn mọi khái niệm',
    palette: { ...FACE, b: '#d77bd0', d: '#a8559f', h: '#f6b4ef', n: '#2b2142', s: '#f6b4ef' },
    frames: B.creature((d, P) => {
      d.ellipse(20, 12, 11, 10.5, 'b', 'd', -Infinity, 18);
      d.rows(13, 5, ['hh', 'h.']);
      [9, 13, 17, 21, 25, 29].forEach((x, i) => {
        for (let y = 18; y <= 29; y++) {
          const wig = ((y + i + (P.frame || 0) * 2) % 6 < 3) ? 0 : 1;
          const reach = P.attack && i === 0 ? -Math.floor((y - 18) / 2) : 0;
          d.px(x + wig + reach, y, i >= 4 ? 'd' : 'b'); d.px(x + wig + 1 + reach, y, i >= 4 ? 'd' : 'b');
          if (y % 3 === 0) d.px(x + wig + reach, y, 's');
        }
      });
      d.face(20, 8);
    }, { eyes: 'open', mouth: 'wobble' }),
    shot: ['.nn.', 'nnnn', 'nnnn', '.nn.'],
    scene: { sky: '#bfe3f2', hill: '#7cc0d8', ground: '#e8d6a6', grass: '#c9b47e', nightSky: '#081a2c', nightHill: '#123450', nightGround: '#4f4a3a', nightGrass: '#3e3a2d' },
    lines: {
      intro: 'Khái niệm nào cũng giống nhau thôi... trộn hết nào!',
      hurt: ['Rối quá!', 'Tách ra rồi!', 'Ối xúc tu!'],
      attack: ['Phun mực!', 'Rối chưa?', 'Xoắn xoắn!'],
      dazed: 'Tám tay... thắt nút hết rồi...',
      lose: 'Ngươi... gỡ rối được hết sao...',
      win: 'Rối tung rồi nhé, ôn lại đi!'
    }
  });

  // 10. Absent-minded snowman (for longer courses): top hat, scarf, snowballs.
  B.register({
    id: 'nguoi-tuyet-dang-tri',
    name: 'Người Tuyết Đãng Trí',
    title: 'Học trước quên sau',
    palette: { ...FACE, b: '#f7fbff', d: '#c6d8ec', h: '#ffffff', n: '#2b3550', r: '#e8445a', e: '#b4323f', c: '#ff9a3c', g: '#7a5236' },
    frames: B.creature((d, P) => {
      d.ellipse(20, 23, 11, 8, 'b', 'd');
      d.ellipse(20, 11, 8, 7, 'b', 'd');
      d.rect(13 + (P.windup ? 1 : 0), 0, 11, 4, 'n'); d.rect(11, 4, 15, 1, 'n'); d.rect(13, 3, 11, 1, 'r');
      d.rect(12, 16, 16, 2, 'r'); d.rect(24, 18, 3, 5, 'e');
      d.rows(15, 21, ['n', '.', '.', 'n']);
      if (P.attack) d.rows(2, 10, ['gg.....', '..ggggg', '.g.....']); else d.rows(4, 19, ['g......', '.gggggg', 'g......']);
      if (P.windup) d.rows(29, 9, ['.....g', 'ggggg.', '.....g']); else d.rows(30, 19, ['.....g', 'gggggg.', '.....g']);
      d.face(20, 7, { mouthDy: 5 });
      d.rows(18, 11, ['cc', 'ccc']);
    }, { mouth: 'flat' }),
    shot: ['.dd.', 'dbbd', 'dbbd', '.dd.'],
    scene: { sky: '#dcecff', hill: '#bcd6f2', ground: '#eef5ff', grass: '#c9dcf2', nightSky: '#0f1a33', nightHill: '#20345a', nightGround: '#5a6c8f', nightGrass: '#46587a' },
    lines: {
      intro: 'Ơ... ta định nói gì nhỉ? À! Ngươi sẽ quên bài!',
      hurt: ['Lạnh gáy!', 'Rơi mũi rồi!', 'Ối tan!'],
      attack: ['Ném tuyết!', 'Đóng băng nào!', 'Bụp!'],
      dazed: 'Ta là ai... đây là đâu...',
      lose: 'Mùa xuân tới rồi... ta tan đây...',
      win: 'Hì, ngươi cũng quên giống ta rồi!'
    }
  });
})();
