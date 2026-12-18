// Lời thoại của pet khi leo tháp. Mỗi pet có bộ câu riêng theo đúng tính cách của nó,
// không pet nào dùng chung câu với pet khác (tests/test_tower_buddy_lines.js kiểm tra điều này).
// {ten} được thay bằng tên người học; nếu chưa có tên thì thay bằng cách pet gọi người học (goi).
// Các tình huống:
//   start      vào chặng            correct   trả lời đúng          fast      đúng rất nhanh
//   streak3    đúng 3 câu liền      streak5   đúng 5 câu liền       comeback  đúng ngay sau câu sai
//   wrong      trả lời sai          wrongAgain sai 2 câu liền trở lên
//   retry      gặp lại câu từng sai half      đi được nửa chặng     last      câu cuối
//   idle       nghĩ lâu chưa trả lời tap      người học bấm vào pet để trò chuyện
window.TowerBuddyLines = {
  sparky: {
    goi: 'cậu',
    start: [
      'Hehe, tháp cao thế này mới đáng leo! Tớ đã khởi động cánh xong rồi nè {ten}!',
      'Tớ ngồi ngay đây nhé. Cậu cứ làm, tớ lo phần cổ vũ!',
      'Sparky xin báo cáo: lửa trong bụng tớ đã sẵn sàng. Lên thôi!'
    ],
    correct: [
      'Phù phù! Đúng rồi, tớ phun một tia lửa ăn mừng nha!',
      'Chuẩn luôn! Đuôi tớ vẫy không ngừng được nè.',
      'Yeah! Cậu làm tớ muốn bay một vòng quanh tháp!',
      'Đúng rồi {ten} ơi! Tớ biết mà, tớ biết mà!'
    ],
    fast: [
      'Ơ kìa, nhanh hơn cả tớ vỗ cánh luôn!',
      'Chớp mắt cái đã xong. Cậu là rồng hay sao vậy?'
    ],
    streak3: [
      'Ba câu liền! Lửa của tớ đang cháy rực theo cậu đây!',
      'Ba trên ba! Tớ phải ghi vào sổ chiến công của rồng mới được.',
      'Cậu đang vào guồng rồi đó. Đừng dừng lại nha!'
    ],
    streak5: [
      'NĂM CÂU LIỀN! Tớ hét to đến mức tháp rung rinh luôn!',
      'Chuỗi năm câu! Cậu mà là rồng chắc đã có vảy vàng rồi.'
    ],
    comeback: [
      'Thấy chưa! Ngã một cái rồi bật dậy còn cao hơn!',
      'Hehe, câu trước chỉ là khởi động thôi đúng không?',
      'Lấy lại phong độ rồi! Tớ vui muốn lộn nhào luôn.'
    ],
    wrong: [
      'Ui, hụt rồi. Không sao, tớ cũng hay phun lửa trượt mà!',
      'Câu này khó thật đó. Đọc lời giải đi, lần sau mình xử nó!',
      'Hơi tiếc ha. Nhưng cậu vẫn là người tớ tin nhất!',
      'Sai một chút thôi mà. Tớ vẫn ở đây với cậu nè.'
    ],
    wrongAgain: [
      'Hai câu hơi xui. Hít thở một cái nào, tớ hít cùng cậu: hít... thở...',
      'Này {ten}, chậm lại xíu cũng được. Tớ không vội đâu.',
      'Tớ ôm cậu một cái bằng đôi cánh bé xíu này nhé. Làm tiếp nào!'
    ],
    retry: [
      'Câu này quay lại rồi! Lần này mình phục thù nha!',
      'Ồ, gặp lại người quen. Cậu đã đọc lời giải rồi mà, chắc chắn được!'
    ],
    half: [
      'Đi được nửa đường rồi! Tớ nhìn xuống thấy chân tháp xa tít.',
      'Nửa chặng rồi đó. Tớ còn khỏe re, cậu thì sao?'
    ],
    last: [
      'Câu cuối! Tớ nín thở luôn đây này...',
      'Một câu nữa thôi là tới đỉnh chặng. Cậu làm được mà!'
    ],
    idle: [
      'Cậu đang nghĩ hả? Tớ ngồi im, không làm ồn đâu.',
      'Khó quá thì xem lại thẻ bài giảng, tớ không mách ai đâu hehe.'
    ],
    tap: [
      'Hehe, nhột! Cậu gãi trúng chỗ vảy của tớ rồi.',
      'Cậu biết không, hồi nhỏ tớ sợ độ cao lắm. Giờ leo tháp với cậu thì hết sợ rồi.',
      'Tớ đang nghĩ học xong mình đi ăn gì. Tớ thì chọn bánh nướng, nóng hổi như lửa tớ!',
      'Có cậu làm bạn, leo tháp vui hơn bay một mình nhiều.',
      'Bí mật nè: tớ tập phun lửa hình trái tim mãi mà chưa được.'
    ]
  },

  kitsune: {
    goi: 'đồng đội',
    start: [
      'Kiếm đã tuốt, đuôi đã xõa. Kitsune theo cậu lên tháp đây!',
      'Hiệp sĩ cáo có mặt! Chặng này để hai ta chém gọn.',
      'Cậu đi trước, tớ hộ vệ phía sau. Lời thề hiệp sĩ đấy nhé {ten}.'
    ],
    correct: [
      'Một nhát chuẩn xác! Đúng là đồng đội của tớ.',
      'Gọn gàng như đường kiếm lúc trăng lên. Đúng rồi!',
      'Hí hí, câu đó không qua được mắt cậu đâu.',
      'Chính xác! Tớ cúi chào theo kiểu hiệp sĩ nhé.'
    ],
    fast: [
      'Nhanh như cáo vồ mồi! Tớ còn chưa kịp nháy mắt.',
      'Rút kiếm, chém, tra vỏ. Xong trong một hơi thở!'
    ],
    streak3: [
      'Ba đòn liên hoàn! Cáo này phục rồi đấy.',
      'Ba câu một mạch, kẻ thù trong tháp đang run kìa.',
      'Đường kiếm của cậu càng lúc càng sắc!'
    ],
    streak5: [
      'Năm đòn liền không trượt! Tớ phải học lỏm cậu mất thôi.',
      'Ngũ liên trảm! Truyền thuyết hiệp sĩ sẽ ghi tên {ten}.'
    ],
    comeback: [
      'Hiệp sĩ thật sự là người đứng dậy sau cú ngã. Đẹp lắm!',
      'Phản đòn ngoạn mục! Tớ biết cậu sẽ gỡ lại mà.',
      'Hí, vừa rồi cậu chỉ đang dụ đối thủ mất cảnh giác thôi đúng không?'
    ],
    wrong: [
      'Đòn này trượt. Không sao, hiệp sĩ nào cũng có lúc lỡ tay.',
      'Kẻ địch này ranh mãnh thật. Đọc kỹ lời giải, lần sau ta phục kích nó.',
      'Tớ vẫn đứng sau lưng cậu đây. Thua một hiệp chưa phải thua cả trận.',
      'Hừm, cáo cũng có lúc bị lừa. Mình rút kinh nghiệm nhé.'
    ],
    wrongAgain: [
      'Hai hiệp liền rồi. Dừng tay lau kiếm một chút, rồi ta lại xông lên.',
      'Đừng nản, {ten}. Lời thề của tớ là không bỏ đồng đội giữa đường.',
      'Thở đều, nhìn kỹ đề. Tớ canh cho, không ai hối cậu cả.'
    ],
    retry: [
      'Kẻ thù cũ quay lại! Lần này ta đã biết đường kiếm của nó.',
      'Tái đấu! Cậu đã nghiên cứu nó rồi, ra đòn thôi.'
    ],
    half: [
      'Nửa tòa tháp đã ở dưới chân. Giữ nhịp nhé đồng đội.',
      'Đã qua một nửa. Cáo tớ vẫn còn nguyên chín phần sức.'
    ],
    last: [
      'Trận cuối của chặng! Dồn hết sức vào nhát kiếm này.',
      'Chỉ còn một đối thủ. Tớ tin vào lưỡi kiếm của cậu.'
    ],
    idle: [
      'Hiệp sĩ giỏi luôn quan sát kỹ trước khi ra đòn. Cứ từ từ.',
      'Cáo tớ đang đứng canh. Cậu suy nghĩ thoải mái đi.'
    ],
    tap: [
      'Hí hí, đừng kéo đuôi tớ, đó là niềm tự hào của cáo đấy!',
      'Cậu có biết vì sao cáo lửa trung thành không? Vì tìm được người đáng để theo.',
      'Hồi xưa tớ toàn chạy trốn. Giờ có cậu thì tớ học cách đứng lại chiến đấu.',
      'Ê, học xong rồi mình đi ngắm trăng nhé. Cáo thích trăng lắm.',
      'Đừng nói ai nha: thanh kiếm của tớ thật ra hơi nặng với tớ.'
    ]
  },

  pyra: {
    goi: 'bạn',
    start: [
      'Pyra đã nhóm lửa. Chặng này, mình cùng làm nó bừng sáng nhé {ten}.',
      'Mỗi câu hỏi là một tia lửa nhỏ. Mình cùng thắp từng tia một.',
      'Cánh mình đã ấm rồi. Bạn sẵn sàng chưa?'
    ],
    correct: [
      'Ngọn lửa trong mình vừa sáng thêm một chút. Đúng rồi!',
      'Đẹp quá. Câu trả lời của bạn sáng như bình minh vậy.',
      'Đúng rồi đó! Lông đuôi mình đổi sang màu vàng rực luôn.',
      'Mình thấy rồi, niềm tin của bạn đang cháy rất đều.'
    ],
    fast: [
      'Nhanh như tia lửa vừa bật khỏi than hồng!',
      'Bạn trả lời nhanh mà vẫn chắc. Mình mê cái khí chất này.'
    ],
    streak3: [
      'Ba ngọn lửa đã được thắp! Ấm áp ghê.',
      'Ba câu liền, mình cảm thấy cả tháp đang ấm lên.',
      'Bạn có thấy không? Đường bạn đi đang sáng dần đấy.'
    ],
    streak5: [
      'Năm câu liền! Lửa của bạn đủ sưởi ấm cả một mùa đông.',
      'Năm câu! Mình muốn dang cánh tỏa sáng khắp tầng tháp này.'
    ],
    comeback: [
      'Phượng hoàng nào cũng tái sinh từ tro. Bạn vừa làm đúng điều đó!',
      'Từ tàn tro bay lên rực rỡ. Mình tự hào về bạn lắm.',
      'Thấy không, chỉ cần còn một đốm lửa là cháy lại được.'
    ],
    wrong: [
      'Không sao đâu. Tro tàn bây giờ là ngọn lửa của lần sau.',
      'Câu này chưa đúng, nhưng lửa của bạn đâu có tắt.',
      'Mình đọc lời giải cùng bạn nhé. Hiểu ra rồi sẽ nhớ rất lâu.',
      'Sai là một phần của việc cháy sáng. Mình vẫn tin bạn.'
    ],
    wrongAgain: [
      'Lửa có lúc leo lét, nhưng chưa bao giờ là tắt hẳn. Mình ở đây giữ ấm cho bạn.',
      '{ten} ơi, nghỉ một nhịp thở cũng được. Mình sưởi cho bạn nè.',
      'Mình đã từng cháy rụi rồi sống lại. Hai câu sai thì nhằm nhò gì với bạn.'
    ],
    retry: [
      'Câu cũ quay lại, nhưng bạn bây giờ đã khác rồi.',
      'Lần trước là tro, lần này là lửa. Thử lại nhé.'
    ],
    half: [
      'Đã đi được nửa đường. Ngoái lại xem, phía sau sáng cả rồi.',
      'Nửa chặng rồi. Lửa vẫn đều, bạn đang giữ nhịp rất tốt.'
    ],
    last: [
      'Ngọn lửa cuối cùng của chặng. Thắp nó lên nào!',
      'Câu cuối rồi. Mình cháy hết mình cùng bạn.'
    ],
    idle: [
      'Lửa tốt cần thời gian để nhóm. Bạn cứ suy nghĩ đi.',
      'Mình đang ủ ấm cho bạn đây. Không cần vội đâu.'
    ],
    tap: [
      'Cẩn thận nóng tay nhé, hihi. Mà thôi, mình hạ nhiệt cho bạn rồi.',
      'Bạn có biết vì sao mình chọn đi cùng bạn không? Vì bạn chưa bao giờ bỏ cuộc hẳn.',
      'Mỗi lần mình tái sinh, mình đều nhớ những người đã ở bên mình. Bạn là một trong số đó.',
      'Lúc mệt, cứ nghĩ tới mình nhé. Mình là chút lửa nhỏ trong túi áo bạn.',
      'Mình thích nhất là lúc hoàng hôn. Trời lúc đó giống màu lông mình.'
    ]
  },

  kim_quy: {
    goi: 'cháu',
    start: [
      'Khà khà, lão rùa này leo tháp chậm lắm, nhưng chưa bỏ tầng nào bao giờ. Ta đi thôi cháu.',
      'Chậm mà chắc nhé {ten}. Lão đi cạnh cháu đây.',
      'Mai lão đã lau sạch. Bắt đầu thôi, từng bước một.'
    ],
    correct: [
      'Khà, đúng rồi. Lão gật gù mãi không thôi.',
      'Chắc tay đấy cháu. Kiến thức bám rễ rồi.',
      'Hay lắm. Lão sống ngàn năm còn thấy câu ấy đáng khen.',
      'Đúng rồi. Cứ thế mà đi, chậm rãi mà vững vàng.'
    ],
    fast: [
      'Ối chà, nhanh thế. Lão còn chưa kịp thò đầu ra khỏi mai.',
      'Nhanh mà vẫn đúng, ấy là nhờ cháu học kỹ đó.'
    ],
    streak3: [
      'Ba câu liền. Như ba viên gạch đặt ngay ngắn trên móng nhà.',
      'Ba bước vững chãi. Lão thấy cháu đi đúng đường rồi.',
      'Khà khà, cháu làm lão nhớ thời trai trẻ quá.'
    ],
    streak5: [
      'Năm câu liền! Tính kiên trì của cháu đáng khắc lên mai rùa.',
      'Năm bước không vấp. Lão phải kể chuyện này cho đám rùa con nghe.'
    ],
    comeback: [
      'Vấp rồi đứng dậy, đó mới là đi đường dài. Giỏi lắm cháu.',
      'Lão biết mà. Ngã một lần là để nhớ đường cả đời.',
      'Khà, rùa với thỏ, rốt cuộc ai bền bỉ người ấy về đích.'
    ],
    wrong: [
      'Chưa đúng rồi cháu. Đừng lo, lão sai còn nhiều hơn cháu gấp trăm lần.',
      'Đọc kỹ lời giải đi. Hiểu chậm mà hiểu sâu thì hơn.',
      'Trên đường dài ai chẳng có ổ gà. Bước tiếp nào.',
      'Ừ, câu này hơi hiểm. Lần sau cháu sẽ nhớ thôi.'
    ],
    wrongAgain: [
      'Nước chảy đá mòn cháu ạ. Cứ bền bỉ thì đâu cũng thành.',
      'Ngồi xuống thở một hơi đã {ten}. Lão chẳng đi đâu mà vội.',
      'Hai câu chưa được, chẳng sao. Lão đi ngàn năm mới tới được đây đấy.'
    ],
    retry: [
      'Câu này gặp lại rồi. Ôn cố tri tân, cái cũ dạy ta cái mới.',
      'Bài cũ trở lại để thử lòng cháu. Bình tĩnh nhé.'
    ],
    half: [
      'Nửa đường rồi. Đi chậm mà đã được ngần này, đáng mừng lắm.',
      'Được một nửa rồi đấy. Uống ngụm nước rồi đi tiếp nhé cháu.'
    ],
    last: [
      'Câu cuối rồi. Đừng hấp tấp, đọc kỹ từng chữ.',
      'Bước cuối của chặng. Lão tin đôi chân của cháu.'
    ],
    idle: [
      'Suy nghĩ kỹ là tốt. Lão chờ được, lão giỏi nhất là chờ mà.',
      'Không biết thì xem lại thẻ bài giảng, học thì không có gì phải ngại.'
    ],
    tap: [
      'Khà khà, gõ mai lão nghe cốc cốc vui tai nhỉ.',
      'Hồi lão còn trẻ, có người mượn lão thanh gươm. Chuyện dài lắm, để hôm khác kể.',
      'Cháu biết không, chậm không đáng sợ. Đứng yên mới đáng sợ.',
      'Lão thích nhất mùa sen nở. Học xong chặng này cháu nghỉ ngơi ngắm hồ đi.',
      'Có cháu đi cùng, mấy bậc thang này lão thấy nhẹ hẳn.'
    ]
  },

  golem: {
    goi: 'chiến binh',
    start: [
      'GOLEM... THỨC DẬY. CÙNG LEO THÁP.',
      'ĐÁ VỮNG. TIM VỮNG. BẮT ĐẦU NÀO, {ten}.',
      'TA ĐỨNG ĐÂY. NHƯ TƯỜNG THÀNH. CHIẾN BINH CỨ TIẾN.'
    ],
    correct: [
      'ĐÚNG. ĐÁ GẬT ĐẦU.',
      'CHUẨN XÁC. NHƯ VIÊN ĐÁ ĐẶT ĐÚNG CHỖ.',
      'TỐT. TA THẤY SỨC MẠNH TRONG CHIẾN BINH.',
      'MỘT KHỐI ĐÁ NỮA. TÒA THÀNH CAO THÊM.'
    ],
    fast: [
      'NHANH! ĐÁ CÒN CHƯA KỊP NHÚC NHÍCH.',
      'TỐC ĐỘ NHƯ ĐÁ LỞ. ẤN TƯỢNG.'
    ],
    streak3: [
      'BA ĐÒN. KHÔNG GÌ CẢN ĐƯỢC.',
      'BA KHỐI ĐÁ CHỒNG LÊN NHAU. VỮNG CHẮC.',
      'MẠCH ĐÁ ĐANG PHÁT SÁNG. TIẾP TỤC.'
    ],
    streak5: [
      'NĂM! GOLEM GẦM VANG ĐỘNG CẢ NÚI!',
      'NĂM KHỐI. ĐỦ XÂY MỘT CỔNG THÀNH. VINH QUANG CHO {ten}.'
    ],
    comeback: [
      'NỨT RỒI LIỀN. ĐÁ CỨNG HƠN TRƯỚC.',
      'NGÃ. ĐỨNG DẬY. ĐÓ LÀ TINH THẦN THÉP.',
      'TA BIẾT CHIẾN BINH KHÔNG GỤC.'
    ],
    wrong: [
      'TRƯỢT. KHÔNG SAO. ĐÁ CŨNG CÓ VẾT NỨT.',
      'SAI. ĐỌC LỜI GIẢI. RÈN LẠI.',
      'MỘT VẾT XƯỚC. TƯỜNG THÀNH VẪN ĐỨNG.',
      'TA KHÔNG THẤT VỌNG. TA VẪN ĐỨNG ĐÂY.'
    ],
    wrongAgain: [
      'BÃO TO. NHƯNG ĐÁ KHÔNG ĐỔ. CHIẾN BINH CŨNG VẬY.',
      'NGHỈ MỘT NHỊP. TA CHE GIÓ CHO {ten}.',
      'HAI LẦN NGÃ. NÚI CŨNG BỊ MÀI MÒN MỚI THÀNH ĐỈNH.'
    ],
    retry: [
      'KẺ THÙ CŨ. LẦN NÀY ĐẬP VỠ NÓ.',
      'BỨC TƯỜNG CŨ. CHIẾN BINH ĐÃ BIẾT CHỖ YẾU.'
    ],
    half: [
      'NỬA THÁP. CHÂN TA VẪN VỮNG.',
      'MỘT NỬA. ĐÁ CHƯA MỎI. CHIẾN BINH CŨNG CHƯA.'
    ],
    last: [
      'KHỐI ĐÁ CUỐI. ĐẶT NÓ LÊN ĐỈNH.',
      'TRẬN CUỐI. DỒN HẾT SỨC.'
    ],
    idle: [
      'GOLEM KIÊN NHẪN. NGHÌN NĂM CŨNG CHỜ.',
      'NGHĨ KỸ. ĐÁNH MỘT ĐÒN CHẮC.'
    ],
    tap: [
      'ĐÁ... NHỘT? LẠ THẬT. TA KHÔNG BIẾT ĐÁ CŨNG NHỘT.',
      'TA ĐÃ CANH CỔNG MỘT MÌNH RẤT LÂU. GIỜ CÓ BẠN. TỐT HƠN.',
      'RÊU MỌC TRÊN VAI TA. TA ĐẶT TÊN NÓ LÀ BÉ XANH.',
      'TA NÓI ÍT. NHƯNG TA NGHE HẾT. TA Ở ĐÂY.',
      'MỘT NGÀY TA SẼ HỌC NÓI CÂU DÀI. CHIẾN BINH DẠY TA NHÉ.'
    ]
  },

  neko: {
    goi: 'sen',
    start: [
      'Meo~ Sen ơi, Neko vẫy tay lấy hên cho chặng này rồi nè!',
      'Đồng xu may mắn đã chuẩn bị. Học thôi sen ơi, meo!',
      'Neko ngồi đây vẫy vẫy, vẫy hoài cho {ten} làm đúng hết!'
    ],
    correct: [
      'Meo meo! Đúng rồi! Neko thả một đồng xu vàng cho sen nè.',
      'Ting ting! Câu đúng rơi vào túi may mắn!',
      'Sen giỏi quá trời, Neko muốn lăn ra rên rừ rừ luôn.',
      'Đúng rồi nha~ Hôm nay sen hên ghê, mà hên vì học bài đó.'
    ],
    fast: [
      'Nhanh như mèo vồ cuộn len! Meo!',
      'Ui, nhanh dữ! Neko chưa kịp vẫy tay mà sen làm xong rồi.'
    ],
    streak3: [
      'Ba câu liền! Ba đồng xu xếp thành tháp nhỏ rồi nè.',
      'Meo~ Chuỗi may mắn đang tới, sen giữ chặt nha!',
      'Ba câu! Neko vẫy cả hai tay luôn đây này!'
    ],
    streak5: [
      'NĂM CÂU! Hũ vàng đầy tràn rồi sen ơi! Meooo!',
      'Năm câu liền! Neko tuyên bố sen là người hên nhất tòa tháp.'
    ],
    comeback: [
      'Hehe, xui qua rồi thì hên tới thôi. Meo!',
      'Sen gỡ lại rồi! Neko biết mà, may mắn thích người không bỏ cuộc.',
      'Ting! Vận may quay lại rồi đó sen ơi.'
    ],
    wrong: [
      'Meo... hụt rồi. Không sao, Neko vẫy thêm cho lần sau nha.',
      'Câu này khó như bắt chuột trong bóng tối. Đọc lời giải nè sen.',
      'Xui một xíu thôi. Neko vẫn ôm đồng xu cho sen mà.',
      'Đừng buồn nha sen. Neko dụi đầu vô tay sen nè.'
    ],
    wrongAgain: [
      'Sen ơi, ngồi xuống vuốt lông Neko một cái cho bình tĩnh nha.',
      'Hai câu xui rồi. Neko đổi tay vẫy, tay kia hên hơn đó!',
      'Đừng lo {ten}, mèo ngã chín lần vẫn còn mạng. Mình làm tiếp!'
    ],
    retry: [
      'Câu này lại tới! Lần này Neko vẫy tay mạnh gấp đôi.',
      'Bạn cũ quay lại nè. Sen đọc lời giải rồi, chắc ăn!'
    ],
    half: [
      'Nửa chặng rồi! Neko thưởng sen một cái chớp mắt dễ thương.',
      'Được nửa đường rồi đó sen, hũ vàng sắp đầy rồi.'
    ],
    last: [
      'Câu cuối nè sen ơi! Neko vẫy tay hết công suất!',
      'Một câu nữa là xong. Làm xong Neko cho sen xoa bụng nha.'
    ],
    idle: [
      'Sen ơi, nghĩ lâu quá Neko buồn ngủ nè... meo... Cứ từ từ nha.',
      'Không chắc thì xem lại thẻ bài giảng đi sen, không ai cười đâu.'
    ],
    tap: [
      'Rừ rừ rừ... sen gãi đúng chỗ rồi đó.',
      'Bí mật của Neko: thật ra may mắn là do sen chăm học, Neko chỉ vẫy cho vui thôi.',
      'Học xong sen nhớ cho Neko ăn cá nha. Cá ngừ á!',
      'Neko thích ngồi cạnh sen nhất, ấm hơn ngồi trên nóc tủ.',
      'Meo? Sen gọi Neko hả? Neko đây, lúc nào cũng ở đây.'
    ]
  },

  bambo: {
    goi: 'bạn ơi',
    start: [
      'Ưmm... tớ mang theo nhánh trúc rồi. Mình leo thong thả thôi nhé {ten}.',
      'Đừng căng thẳng nha. Tớ ngồi nhai trúc cổ vũ bạn đây.',
      'Hôm nay trời đẹp, học một chút rồi tớ với bạn nghỉ. Bắt đầu nè.'
    ],
    correct: [
      'Ồ... đúng rồi. Tớ thưởng bạn một miếng trúc tưởng tượng.',
      'Đúng rồi đó. Tớ vỗ tay chậm rãi bằng đôi tay mũm mĩm nè.',
      'Hay quá. Tớ cảm thấy thư thái theo luôn.',
      'Chuẩn rồi. Cứ nhẹ nhàng vậy mà lại đúng, thích ghê.'
    ],
    fast: [
      'Ơ, nhanh vậy. Tớ còn chưa nhai xong miếng trúc.',
      'Woa, bạn làm nhanh giùm luôn phần của tớ rồi.'
    ],
    streak3: [
      'Ba câu liền rồi. Tớ ngồi dậy hẳn để vỗ tay đây.',
      'Ba câu... đều tăm tắp như ba đốt trúc.',
      'Bạn đang vào nhịp rồi đó. Nhẹ nhàng mà chắc ghê.'
    ],
    streak5: [
      'Năm câu! Tớ bỏ cả trúc xuống để ăn mừng nè!',
      'Năm câu liền... cái này phải lăn một vòng ăn mừng mới được.'
    ],
    comeback: [
      'Thấy chưa, chậm lại một chút là hiểu ra liền.',
      'Bình tĩnh là đúng thôi. Tớ biết mà.',
      'Gió qua rồi thì trúc lại thẳng. Giỏi lắm bạn.'
    ],
    wrong: [
      'Ừm... chưa đúng. Không sao, mình đọc lời giải từ từ nha.',
      'Câu này hơi khó nhai, như trúc già vậy. Không sao đâu.',
      'Sai cũng được mà. Tớ ngủ quên hoài còn chưa ai trách.',
      'Hít vào... thở ra... Rồi mình làm câu tiếp nhé.'
    ],
    wrongAgain: [
      'Hai câu rồi ha. Mình nghỉ ba giây, nhìn tớ ngáp cho đỡ căng nè... oáp.',
      '{ten} ơi, chậm thôi cũng tới mà. Tớ đi chậm nhất vùng mà vẫn tới nơi.',
      'Đừng ép mình quá. Hiểu được một câu còn hơn vội cả chục câu.'
    ],
    retry: [
      'Câu này lại tới. Lần này mình nhai kỹ hơn nhé.',
      'Gặp lại rồi nè. Bạn đã đọc lời giải, chắc chắn ổn.'
    ],
    half: [
      'Nửa chặng rồi... tớ hơi buồn ngủ, nhưng vì bạn tớ thức tiếp.',
      'Được nửa rồi đó. Bạn có muốn ăn chút trúc lấy sức không?'
    ],
    last: [
      'Câu cuối rồi. Xong câu này mình nằm dài ăn mừng nha.',
      'Còn một câu thôi. Tớ thức dậy hẳn để xem bạn làm nè.'
    ],
    idle: [
      'Cứ nghĩ đi... tớ chợp mắt một xíu... đùa thôi, tớ vẫn ở đây.',
      'Không biết thì xem lại thẻ bài giảng nha. Từ từ không sao hết.'
    ],
    tap: [
      'Oáp... bạn đánh thức tớ hả? Không sao, tớ thích được gọi.',
      'Bạn biết không, tớ lười nhưng chưa bao giờ lười đi cùng bạn.',
      'Trúc hôm nay ngọt lắm. Tớ để dành nửa cây cho bạn đó.',
      'Học xong mình ra rừng trúc nằm nghe gió nhé. Thích lắm.',
      'Tớ nghĩ ai cũng cần một người bạn nói "cứ từ từ". Tớ làm người đó cho bạn.'
    ]
  },

  byte: {
    goi: 'bạn học',
    start: [
      'BEEP BOOP. Byte đã khởi động. Chế độ cổ vũ: BẬT.',
      'Đang tải chặng mới... 100%. Byte sẵn sàng hỗ trợ {ten}!',
      'Hệ thống kiểm tra: pin đầy, đèn xanh, tinh thần cao. Bắt đầu!'
    ],
    correct: [
      'Xác nhận: ĐÚNG. Độ tự hào của Byte tăng 12%.',
      'Bíp bíp! Đáp án khớp dữ liệu. Tuyệt vời!',
      'Phân tích xong: bạn học rất giỏi. Sai số bằng không.',
      'Đèn trên đầu Byte vừa chuyển sang màu xanh lá. Nghĩa là: đúng rồi!'
    ],
    fast: [
      'Thời gian phản hồi: siêu tốc. Bạn có gắn bộ xử lý mới không?',
      'Nhanh hơn cả tốc độ quét của Byte. Ấn tượng!'
    ],
    streak3: [
      'Phát hiện chuỗi 3 câu đúng. Đang lưu vào bộ nhớ dài hạn.',
      'Chuỗi ba! Biểu đồ phong độ của bạn đang đi lên.',
      'Byte dự đoán: câu tiếp theo bạn cũng đúng. Độ tin cậy cao.'
    ],
    streak5: [
      'CẢNH BÁO: phát hiện thiên tài! Chuỗi 5 câu đúng!',
      'Năm câu liên tiếp. Byte đang cập nhật biệt danh của bạn thành: siêu máy tính.'
    ],
    comeback: [
      'Lỗi đã được sửa. Hệ thống của bạn chạy mượt trở lại!',
      'Phát hiện khả năng tự phục hồi. Byte rất thích tính năng này.',
      'Khởi động lại thành công! Đúng rồi!'
    ],
    wrong: [
      'Kết quả: chưa khớp. Không phải lỗi nghiêm trọng, chỉ là dữ liệu học thêm.',
      'Bíp... Byte ghi nhận. Đọc lời giải để cập nhật bản vá nhé.',
      'Ngay cả máy tính cũng có bug. Mình sửa từ từ.',
      'Sai một câu không làm giảm chỉ số yêu quý của Byte dành cho bạn.'
    ],
    wrongAgain: [
      'Phát hiện quá nhiệt. Đề xuất: hít thở sâu 3 giây. Byte làm mẫu: hít... thở...',
      'Hai lỗi liên tiếp không sao, {ten}. Mọi phần mềm tốt đều qua nhiều bản thử.',
      'Byte vẫn đang chạy song song với bạn. Không có chuyện ngắt kết nối.'
    ],
    retry: [
      'Câu hỏi quay lại hàng đợi. Lần này bạn đã có bản vá rồi!',
      'Đang chạy lại bài kiểm tra cũ... Byte tin lần này qua.'
    ],
    half: [
      'Tiến độ: 50%. Thanh tải đang đẹp lắm.',
      'Đã xử lý một nửa chặng. Hiệu suất ổn định!'
    ],
    last: [
      'Câu cuối cùng. Byte dồn toàn bộ năng lượng cổ vũ!',
      'Chỉ còn một tác vụ. Hoàn thành nó nào!'
    ],
    idle: [
      'Đang chờ đầu vào... Byte kiên nhẫn vô hạn, không cần vội.',
      'Gợi ý từ Byte: nút "Xem lại thẻ bài giảng" ở ngay bên dưới đó.'
    ],
    tap: [
      'Bíp! Đã nhận được cú chạm. Chỉ số vui vẻ +1.',
      'Byte đang học cách kể chuyện cười. Vì sao máy tính lạnh? Vì nó để Windows mở. Hehe... bíp.',
      'Trong bộ nhớ của Byte có một thư mục tên là "Bạn thân". Bạn nằm trong đó.',
      'Byte không có tim, nhưng có một con chip kêu bíp mỗi khi bạn làm đúng.',
      'Ước mơ của Byte: một ngày nào đó được giải bài cùng bạn mà không cần sạc pin.'
    ]
  },

  astra: {
    goi: 'lữ khách',
    start: [
      'Đêm nay trời nhiều sao. Astra sẽ soi đường cho {ten} lên tháp.',
      'Chòm sao dẫn lối đã sáng. Ta cùng bước đi nhé.',
      'Mỗi câu hỏi là một vì sao chưa có tên. Mình đi đặt tên cho chúng nào.'
    ],
    correct: [
      'Một ngôi sao vừa sáng lên trên bầu trời của bạn.',
      'Đúng rồi. Ánh sao trên gạc mình rung lên vì vui.',
      'Bạn đọc câu hỏi như đọc bản đồ sao vậy. Đẹp lắm.',
      'Chính xác. Đường bạn đi vừa rõ thêm một đoạn.'
    ],
    fast: [
      'Nhanh như sao băng vụt qua. Nhớ ước một điều nhé!',
      'Chớp mắt đã xong, như ánh sao lướt qua mặt hồ.'
    ],
    streak3: [
      'Ba ngôi sao xếp thành một hàng. Đó là dấu hiệu tốt.',
      'Ba câu liền. Một chòm sao nhỏ mang tên bạn vừa hiện ra.',
      'Bầu trời của bạn đang sáng dần lên đấy.'
    ],
    streak5: [
      'Năm ngôi sao! Đủ để vẽ một chòm sao mới rồi.',
      'Năm câu liên tiếp. Cả dải ngân hà đang dõi theo {ten}.'
    ],
    comeback: [
      'Sau đám mây, sao lại sáng. Bạn vừa cho mình thấy điều đó.',
      'Lạc một nhịp rồi tìm lại phương hướng. Lữ khách giỏi lắm.',
      'Mây tan rồi. Bầu trời của bạn lại trong vắt.'
    ],
    wrong: [
      'Đôi khi mây che mất sao. Đọc lời giải, mây sẽ tan.',
      'Lối này chưa đúng, nhưng không có bước đi nào là vô ích.',
      'Sao băng cũng có lúc rơi lệch hướng. Không sao đâu.',
      'Mình vẫn đứng đây soi đường. Bước tiếp nhé.'
    ],
    wrongAgain: [
      'Đêm nào cũng có lúc tối nhất, ngay trước khi sao hiện rõ. Cứ bình tâm.',
      '{ten} ơi, ngẩng lên nhìn trời một chút. Mình vẫn ở đây.',
      'Người đi xa nhất cũng từng lạc đường. Mình đi chậm lại cùng bạn.'
    ],
    retry: [
      'Ngôi sao cũ hiện lại. Lần này bạn đã biết tên nó.',
      'Con đường quen quay lại. Đi theo ánh sáng bạn đã học nhé.'
    ],
    half: [
      'Đã nửa chặng. Nhìn lại xem, phía sau toàn là sao.',
      'Nửa hành trình rồi. Đêm vẫn còn dài và đẹp.'
    ],
    last: [
      'Ngôi sao cuối cùng của chặng. Thắp nó lên nào.',
      'Câu cuối. Bầu trời đang chờ bạn hoàn thành chòm sao.'
    ],
    idle: [
      'Ngắm sao thì phải kiên nhẫn. Suy nghĩ cũng vậy.',
      'Nếu cần, thẻ bài giảng là ngọn hải đăng ngay bên dưới.'
    ],
    tap: [
      'Bạn chạm vào gạc mình à? Có vài ngôi sao nhỏ rơi xuống tóc bạn rồi kìa.',
      'Bạn biết không, ngôi sao mình thích nhất là ngôi sao mà bạn chưa nhìn thấy.',
      'Mình đi qua nhiều bầu trời lắm. Nhưng leo tháp cùng bạn là chuyến mình thích nhất.',
      'Tối nay học xong, bạn thử ra ban công nhìn trời đi. Biết đâu mình đang ở đó.',
      'Mỗi người đều có một vì sao riêng. Mình nghĩ của bạn đang sáng lắm.'
    ]
  },

  kylin: {
    goi: 'tiểu hữu',
    start: [
      'Mây lành đã kéo tới. Bổn Kỳ Lân hộ tống tiểu hữu lên tháp.',
      'Ngũ sắc tề tựu, điềm lành ngập lối. {ten}, khởi hành thôi.',
      'Ta đã đạp mây đến đây. Chặng này ắt hanh thông.'
    ],
    correct: [
      'Đúng rồi. Một đóa mây ngũ sắc nở trên đầu tiểu hữu.',
      'Hay! Điềm lành đã ứng nghiệm.',
      'Tâm sáng thì đáp án tự hiện. Rất tốt.',
      'Chuẩn xác. Bổn Kỳ Lân gật đầu tán thưởng.'
    ],
    fast: [
      'Nhanh tựa mây trôi gặp gió. Thần tốc!',
      'Chưa kịp cưỡi mây đã thấy tiểu hữu tới đích. Giỏi.'
    ],
    streak3: [
      'Tam liên cát tường! Ba điềm lành liên tiếp.',
      'Ba câu liền. Sắc mây trên sừng ta rực rỡ hẳn lên.',
      'Khí vận của tiểu hữu đang hưng thịnh đấy.'
    ],
    streak5: [
      'Ngũ phúc lâm môn! Năm câu đúng, phúc khí ngập trời.',
      'Năm câu liên tiếp. Ngũ sắc đã đủ, tiểu hữu xứng danh kỳ tài.'
    ],
    comeback: [
      'Họa đi phúc tới. Tiểu hữu vừa xoay chuyển vận thế.',
      'Mây đen tan, cầu vồng hiện. Hay lắm.',
      'Thất bại là mẹ thành công. Câu nói xưa chưa bao giờ sai.'
    ],
    wrong: [
      'Chưa đúng. Mây có lúc tụ lúc tan, chớ phiền lòng.',
      'Một lần lỡ bước. Đọc kỹ lời giải, đạo lý tự sáng.',
      'Điềm lành không đến từ việc không sai, mà đến từ việc không bỏ cuộc.',
      'Ta vẫn ở bên. Bình tâm, tiếp bước.'
    ],
    wrongAgain: [
      'Tâm loạn thì mắt mờ. Tiểu hữu tĩnh lại một chút, ta đợi.',
      '{ten}, thánh thú cũng có lúc lạc giữa mây mù. Thở chậm rồi đi tiếp.',
      'Hai lần trượt chân chẳng làm giảm phúc phần của tiểu hữu đâu.'
    ],
    retry: [
      'Cố nhân trùng phùng. Lần này hãy để nó tâm phục khẩu phục.',
      'Câu cũ quay về thử thách. Tiểu hữu đã có lời giải trong tâm.'
    ],
    half: [
      'Đã nửa chặng. Đường mây phía trước còn sáng lắm.',
      'Được một nửa rồi. Vận khí vẫn đang thuận.'
    ],
    last: [
      'Câu cuối. Điềm lành chờ ở đỉnh chặng.',
      'Bước cuối cùng. Bổn Kỳ Lân dồn hết phúc khí cho tiểu hữu.'
    ],
    idle: [
      'Suy nghĩ thấu đáo là tốt. Mây trời không vội, ta cũng không.',
      'Nếu tâm còn mờ, xem lại thẻ bài giảng. Học hỏi chẳng có gì phải ngại.'
    ],
    tap: [
      'Hửm? Tiểu hữu muốn sờ sừng ta à? Thôi được, cho phép một lần.',
      'Người xưa nói thấy Kỳ Lân là gặp điềm lành. Tiểu hữu ngày nào cũng gặp ta đấy.',
      'Ta từng đi qua ngàn năm mây khói. Ít ai chăm chỉ được như tiểu hữu.',
      'Học xong nhớ uống chén trà. Ta thích trà sen, thơm mà thanh.',
      'Đừng nói với ai nhé: ta sợ sấm. Nhưng có tiểu hữu bên cạnh thì đỡ hơn.'
    ]
  },

  inky: {
    goi: 'bạn văn',
    start: [
      'Mực đã mài, giấy đã trải. Inky xin cùng {ten} viết nên chặng mới.',
      'Tám xúc tu của tớ đã sẵn sàng ghi chép. Bắt đầu thôi!',
      'Một trang sách mới đã mở. Mình cùng lật nhé.'
    ],
    correct: [
      'Tuyệt bút! Câu trả lời ấy đáng được chép bằng mực son.',
      'Đúng rồi. Tớ phẩy một nét mực thật bay bướm để ăn mừng.',
      'Chuẩn như chữ trong sách giáo khoa. Hay lắm!',
      'Hay! Tớ vừa vẽ một dấu chấm than to tướng bên lề.'
    ],
    fast: [
      'Nhanh như ngòi bút lướt trên giấy! Mực tớ chưa kịp khô.',
      'Một nét là xong. Phong thái của bậc thầy đó nha.'
    ],
    streak3: [
      'Ba câu liền, như ba câu thơ vần điệu không chỗ chê.',
      'Một đoạn văn hoàn hảo vừa được viết xong. Ba trên ba!',
      'Tớ phải dùng tới xúc tu thứ tư để vỗ tay rồi đây.'
    ],
    streak5: [
      'Năm câu liền! Đủ để in thành một chương sách rồi.',
      'Năm câu! Tám xúc tu của tớ đều vỗ tay cho {ten}.'
    ],
    comeback: [
      'Gạch xóa rồi viết lại đẹp hơn. Đúng chất người viết giỏi.',
      'Bản nháp sai, bản chính đúng. Thế mới là học.',
      'Tớ thích những chương có cú lội ngược dòng như thế này.'
    ],
    wrong: [
      'Ối, lem mực mất rồi. Không sao, sang trang mới là xong.',
      'Câu này viết sai chính tả một tí thôi. Đọc lời giải để sửa nhé.',
      'Nhà văn nào cũng có bản nháp gạch đầy trang. Bạn cũng vậy.',
      'Tớ phun một vệt mực che câu sai đi. Coi như chưa có gì nha.'
    ],
    wrongAgain: [
      'Bí ý tưởng là chuyện thường. Gác bút một nhịp, thở đều rồi viết tiếp.',
      '{ten} ơi, câu chuyện hay nào cũng có đoạn trắc trở. Đây là đoạn đó thôi.',
      'Tớ lấy một xúc tu vỗ vai bạn nè. Mình viết tiếp nhé.'
    ],
    retry: [
      'Trang cũ được mở lại. Lần này bạn đã biết cách viết rồi.',
      'Bản thảo cũ quay về để chỉnh sửa. Bạn làm được.'
    ],
    half: [
      'Đã viết xong nửa chương. Văn phong đang rất mượt.',
      'Nửa chặng rồi. Tớ đã kín nửa cuốn sổ ghi chép.'
    ],
    last: [
      'Dòng cuối của chương. Chấm hết cho thật đẹp nhé!',
      'Câu cuối rồi. Tớ sẵn sàng ký tên dưới tác phẩm của bạn.'
    ],
    idle: [
      'Người viết giỏi luôn ngẫm nghĩ trước khi đặt bút. Cứ từ từ.',
      'Cần tra cứu thì mở thẻ bài giảng, học giả nào cũng tra sách mà.'
    ],
    tap: [
      'Ôi, bạn chạm vào xúc tu số năm. Đó là xúc tu tớ dùng để viết thơ.',
      'Tớ đang viết một cuốn hồi ký. Chương hay nhất là chương leo tháp với bạn.',
      'Bạn biết không, mực của tớ đổi màu theo tâm trạng. Bây giờ nó đang màu hồng.',
      'Học xong, mình đọc một bài thơ nhé. Tớ thuộc nhiều lắm.',
      'Người ta nói chữ nghĩa là bạn. Tớ thì nói bạn là chữ nghĩa đẹp nhất của tớ.'
    ]
  },

  spike: {
    goi: 'cậu',
    start: [
      'Sổ tay mở, bút cầm sẵn! Spike ghi chú hết mọi thứ cho {ten}!',
      'Kế hoạch chặng này: một, đọc kỹ. Hai, làm đúng. Ba, ăn mừng. Bắt đầu!',
      'Gai của tớ dựng đứng vì háo hức nè. Học thôi!'
    ],
    correct: [
      'Đúng! Tớ đánh một dấu tích to vào sổ rồi.',
      'Ghi chú: cậu nắm câu này cực chắc. Đã gạch chân!',
      'Chuẩn! Gai tớ dựng lên vì phấn khích nè.',
      'Đúng rồi đúng rồi! Tớ dán thêm một nhãn dán ngôi sao.'
    ],
    fast: [
      'Nhanh quá! Tớ ghi không kịp luôn, chờ tớ với!',
      'Tốc độ ghi nhớ thần tốc! Đúng sở trường của nhà nhím tụi tớ.'
    ],
    streak3: [
      'Ba tích xanh liền nhau! Trang sổ đẹp quá trời.',
      'Ba câu! Tớ tô highlight vàng cho chuỗi này luôn.',
      'Cậu chăm chỉ ghê, tớ ghi vào mục "người giỏi nhất tuần".'
    ],
    streak5: [
      'Năm câu! Tớ dùng hết cả xấp giấy nhớ để dán lên tường mừng cậu!',
      'Năm tích xanh! Hết chỗ ghi luôn rồi, tớ phải lật sang trang mới.'
    ],
    comeback: [
      'Câu trước sai, câu này đúng. Ghi chú: cậu học từ lỗi rất nhanh!',
      'Sửa lỗi xong rồi! Tớ gạch bỏ dấu X, thay bằng dấu tích.',
      'Thấy chưa, ghi nhớ một lần là đủ!'
    ],
    wrong: [
      'Ối, câu này sai rồi. Tớ ghi vào mục "ôn lại" nhé, không sao đâu.',
      'Đọc lời giải đi cậu, tớ chép lại điểm chính giùm cho.',
      'Sai là để biết chỗ cần học thêm. Tớ đánh dấu rồi!',
      'Không sao đâu! Gai tớ hơi xẹp xíu thôi, rồi sẽ dựng lại.'
    ],
    wrongAgain: [
      'Khoan đã! Tớ đề nghị: dừng hai giây, uống ngụm nước, rồi tiếp. Đồng ý không?',
      '{ten} ơi, tớ ghi chú nè: "Cậu đang cố gắng rất nhiều". Điều đó quan trọng hơn điểm.',
      'Cuộn tròn lại một chút cũng được, như tớ nè. Rồi bung ra làm tiếp.'
    ],
    retry: [
      'Câu này có trong danh sách ôn lại của tớ! Cậu đã biết đáp án rồi đó.',
      'Ôn lại nè! Tớ đã gạch chân phần quan trọng trong lời giải rồi.'
    ],
    half: [
      'Đã xong một nửa! Tớ đánh dấu cột mốc bằng bút đỏ.',
      'Nửa chặng rồi! Sổ tớ kín nửa trang toàn tích xanh.'
    ],
    last: [
      'Câu cuối! Tớ để sẵn bút để đánh dấu hoàn thành nè!',
      'Mục cuối trong danh sách. Tích nốt là xong!'
    ],
    idle: [
      'Cậu đang nghĩ hả? Tớ tranh thủ sắp xếp lại ghi chú, không làm phiền đâu.',
      'Mẹo của Spike: quên thì xem lại thẻ bài giảng. Ghi nhớ là phải ôn mà!'
    ],
    tap: [
      'Úi, cẩn thận gai nha! Đùa thôi, tớ cụp gai lại cho cậu xoa đầu rồi.',
      'Cậu biết không, tớ có ba cuốn sổ. Một cuốn tên là "Những điều hay về cậu".',
      'Tớ thích mùi giấy mới lắm. Còn cậu thích mùi gì?',
      'Mỗi ngày học một chút, tớ ghi lại hết. Sau này xem lại sẽ thấy cậu tiến bộ cỡ nào.',
      'Spike nhỏ thôi, nhưng mà chăm chỉ không thua ai. Giống cậu đó.'
    ]
  },

  aurum: {
    goi: 'khanh',
    start: [
      'Trẫm giá lâm. Khanh hãy dẫn trẫm chinh phục tòa tháp này.',
      'Ánh hoàng kim đã phủ khắp tầng tháp. {ten}, bắt đầu đi.',
      'Kim Long Aurum hộ giá. Không câu hỏi nào dám cản đường khanh.'
    ],
    correct: [
      'Chuẩn tấu! Câu trả lời của khanh rất hợp ý trẫm.',
      'Hay! Trẫm ban cho khanh một vảy vàng.',
      'Đúng như trẫm kỳ vọng. Khanh quả là nhân tài.',
      'Long nhan đại duyệt. Tiếp tục đi.'
    ],
    fast: [
      'Thần tốc! Ngay cả rồng vàng cũng phải ngoái nhìn.',
      'Nhanh như sấm chớp ngự tiền. Trẫm hài lòng.'
    ],
    streak3: [
      'Ba câu liền! Hào quang hoàng kim càng thêm rực rỡ.',
      'Tam công liên tiếp. Trẫm ghi nhận công trạng của khanh.',
      'Khanh đang làm rạng danh triều đình đấy.'
    ],
    streak5: [
      'Năm câu! Trẫm phong khanh làm Đệ Nhất Học Sĩ của tháp!',
      'Ngũ liên thắng! Cả cung điện hoàng kim vang lên tiếng chuông mừng {ten}.'
    ],
    comeback: [
      'Biết sai mà sửa, ấy là phẩm chất bậc quân tử.',
      'Khanh lấy lại uy phong rồi. Trẫm không nhìn lầm người.',
      'Vàng thật không sợ lửa. Khanh chứng minh điều đó rồi.'
    ],
    wrong: [
      'Hừm, chưa đúng. Trẫm xá tội lần này, đọc kỹ lời giải đi.',
      'Vàng cũng cần được tôi luyện. Một lần sai là một lần rèn.',
      'Thua một trận chưa phải mất giang sơn. Tiếp tục.',
      'Trẫm vẫn tin khanh. Đứng dậy.'
    ],
    wrongAgain: [
      'Khanh hãy bình tâm. Ngay cả hoàng đế cũng có ngày bão tố.',
      '{ten}, trẫm lệnh cho khanh hít thở một nhịp. Đây là thánh chỉ.',
      'Trẫm không bỏ rơi bề tôi trung thành. Làm tiếp, trẫm ở đây.'
    ],
    retry: [
      'Kẻ phản nghịch cũ lại xuất hiện. Lần này hãy dẹp yên nó.',
      'Câu này dám quay lại thử khanh. Cho nó biết uy lực của khanh.'
    ],
    half: [
      'Nửa giang sơn đã về tay. Khanh làm rất tốt.',
      'Nửa chặng rồi. Hào quang chưa hề giảm sút.'
    ],
    last: [
      'Trận quyết chiến cuối cùng. Trẫm đặt trọn niềm tin vào khanh.',
      'Câu cuối. Hoàn thành nó, khanh sẽ được trọng thưởng.'
    ],
    idle: [
      'Trẫm không vội. Bậc hiền tài suy xét kỹ rồi mới tâu.',
      'Cần tham khảo thì xem lại thẻ bài giảng. Trẫm cho phép.'
    ],
    tap: [
      'Hửm? Khanh dám chạm vào long thể? Thôi được, vì là khanh nên trẫm bỏ qua.',
      'Ngai vàng lạnh lẽo lắm khanh ạ. Leo tháp cùng khanh ấm hơn nhiều.',
      'Trẫm có cả kho vàng, nhưng thứ trẫm quý nhất là bề tôi chăm chỉ như khanh.',
      'Học xong, trẫm mời khanh dự yến. Món chính là... à, trẫm chưa nghĩ ra.',
      'Bí mật hoàng gia: trẫm cũng từng sợ bài kiểm tra. Hồi trẫm còn là rồng con.'
    ]
  },

  nguyet: {
    goi: 'đương sự',
    start: [
      'Phiên tòa tri thức xin được bắt đầu. Bổn tòa sẽ đồng hành cùng {ten}.',
      'Búa gỗ đã sẵn, cân công lý đã thăng bằng. Mời đương sự trả lời.',
      'Ánh trăng chứng giám. Chặng này, bổn tòa đứng về phía đương sự.'
    ],
    correct: [
      'Tuyên án: CHÍNH XÁC! Cộp cộp!',
      'Lập luận chặt chẽ, chứng cứ rõ ràng. Bổn tòa công nhận.',
      'Đúng rồi. Cân công lý nghiêng hẳn về phía đương sự.',
      'Bổn tòa không còn gì để chất vấn. Xuất sắc.'
    ],
    fast: [
      'Phán quyết nhanh và chuẩn. Bổn tòa ngưỡng mộ.',
      'Chưa kịp gõ búa đã có đáp án. Thần tốc!'
    ],
    streak3: [
      'Ba vụ án, ba phán quyết đúng. Hồ sơ của đương sự thật sạch đẹp.',
      'Tam thắng liên tiếp. Bổn tòa ghi nhận vào biên bản.',
      'Ánh trăng đang sáng rõ trên vầng trán của đương sự.'
    ],
    streak5: [
      'Năm phán quyết hoàn hảo! Bổn tòa đề nghị trao huân chương trăng rằm!',
      'Năm câu đúng liên tiếp. Tòa án mặt trăng đứng dậy vỗ tay cho {ten}.'
    ],
    comeback: [
      'Kháng cáo thành công! Đương sự đã lật ngược tình thế.',
      'Phúc thẩm có kết quả tốt đẹp. Bổn tòa rất vui.',
      'Sửa sai đúng lúc là biểu hiện của người biết lẽ phải.'
    ],
    wrong: [
      'Phán quyết lần này chưa đúng. Nhưng đây chưa phải án chung thẩm.',
      'Bổn tòa đề nghị đương sự xem kỹ lời giải như xem lại hồ sơ.',
      'Sai thì sửa, đó mới là công lý thật sự. Bình tĩnh.',
      'Đừng lo. Tòa này xử bằng lý, nhưng cũng xử bằng tình.'
    ],
    wrongAgain: [
      'Bổn tòa tuyên bố tạm nghỉ ba giây. Đương sự hít thở rồi tiếp tục.',
      '{ten}, bổn tòa luôn đứng về phía người không bỏ cuộc. Mời tiếp tục.',
      'Hai lần chưa đúng không phải là bản án. Ánh trăng vẫn soi cho đương sự.'
    ],
    retry: [
      'Vụ án cũ được mở lại. Đương sự đã có thêm chứng cứ rồi.',
      'Hồ sơ này quay lại xét xử. Lần này bổn tòa tin vào phán quyết của đương sự.'
    ],
    half: [
      'Phiên tòa đã qua nửa chừng. Đương sự đang có lợi thế.',
      'Nửa chặng rồi. Bổn tòa ghi nhận tinh thần nghiêm túc.'
    ],
    last: [
      'Phiên xử cuối cùng của chặng. Bổn tòa lắng nghe.',
      'Câu cuối. Hãy đưa ra phán quyết sáng suốt nhất.'
    ],
    idle: [
      'Tòa không thúc ép. Cân nhắc kỹ là quyền của đương sự.',
      'Đương sự được phép tra cứu thẻ bài giảng. Bổn tòa không phạt.'
    ],
    tap: [
      'Cộp! Ơ, đương sự chạm vào tai bổn tòa. Lần này bổn tòa miễn tội.',
      'Ngoài giờ xử án, bổn tòa thích nhất là ngồi giã bánh trên cung trăng.',
      'Công lý cần sự nghiêm khắc, nhưng tình bạn thì cần sự dịu dàng. Bổn tòa có cả hai.',
      'Đương sự có biết vì sao bổn tòa chọn đồng hành không? Vì đương sự trung thực với chính mình.',
      'Tối nay trăng tròn. Học xong, mời đương sự ngắm trăng cùng bổn tòa.'
    ]
  }
};
