// Hộp thoại quên mật khẩu: tìm tài khoản, chọn nhận mã qua email hoặc xác minh bằng Google, rồi đặt mật khẩu mới.

(() => {
  let dialog;
  window.openPasswordRecovery = function () {
    if (dialog) return;
    const previousFocus=document.activeElement;
    const panel=document.createElement('div');dialog=panel;
    panel.id='modal-password-recovery';panel.className='fixed inset-0 z-[95] flex items-center justify-center p-3 bg-black/60';
    panel.innerHTML=`<section role="dialog" aria-modal="true" aria-labelledby="recovery-title" class="bg-[var(--card)] text-[var(--foreground)] border border-[var(--border)] rounded-2xl p-5 w-full max-w-sm max-h-[90dvh] overflow-y-auto space-y-4">
      <div class="flex justify-between items-center"><h2 id="recovery-title" class="font-bold">Quên mật khẩu</h2><button type="button" id="recovery-close" aria-label="Đóng" class="w-11 h-11">×</button></div>
      <p id="recovery-intro" class="text-xs">Nhập tên đăng nhập để tìm tài khoản của bạn.</p>
      <form id="recovery-search" class="space-y-3"><label class="block text-xs">Tên đăng nhập<input id="recovery-username" autocomplete="username" required maxlength="100" class="block w-full mt-1 p-3 rounded-xl border border-[var(--border)] bg-[var(--background)]"></label><button id="recovery-find" class="w-full p-3 rounded-xl bg-emerald-600 text-white">Tìm tài khoản</button></form>
      <div id="recovery-google-flow" hidden class="space-y-3"><p id="recovery-hint" class="text-xs break-all"></p><button id="recovery-google" type="button" class="w-full p-3 rounded-xl bg-emerald-600 text-white">Tiếp tục với Google</button><button id="recovery-send" type="button" hidden class="w-full p-3 rounded-xl border border-[var(--border)]">Gửi mã về email</button><button id="recovery-back" type="button" class="w-full p-2 text-xs underline">Tìm tài khoản khác</button></div>
      <p id="recovery-verified" class="text-xs break-all" role="status"></p>
      <form id="recovery-form" class="space-y-3"><div id="recovery-password-flow" hidden class="space-y-3">
        <div id="recovery-code-flow" hidden class="space-y-1"><label class="block text-xs">Mã 6 số trong email<input id="recovery-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="······" class="block w-full mt-1 p-3 rounded-xl border border-[var(--border)] bg-[var(--background)] text-center text-lg font-bold tracking-[0.4em]"></label><button id="recovery-resend" type="button" class="w-full p-2 text-xs underline disabled:no-underline disabled:opacity-60">Gửi lại mã</button></div>
        <label class="block text-xs">Mật khẩu mới (8–128 ký tự)<input id="recovery-password" type="password" autocomplete="new-password" minlength="8" required class="block w-full mt-1 p-3 rounded-xl border border-[var(--border)] bg-[var(--background)]"></label>
        <label class="block text-xs">Nhập lại mật khẩu mới<input id="recovery-confirm" type="password" autocomplete="new-password" minlength="8" required class="block w-full mt-1 p-3 rounded-xl border border-[var(--border)] bg-[var(--background)]"></label>
        <button id="recovery-submit" class="w-full p-3 rounded-xl bg-emerald-600 text-white">Lưu mật khẩu mới</button><button id="recovery-change" type="button" hidden class="w-full p-2 text-xs underline">Chọn cách khác</button></div></form>
      <p id="recovery-status" role="status" aria-live="polite" class="text-xs"></p></section>`;
    const find=id=>panel.querySelector('#recovery-'+id);
    // lookupToken: vé tìm tài khoản; recoveryToken: chứng nhận sau khi xác minh Google. Chỉ giữ trong bộ nhớ, đóng là mất.
    let lookupToken=null,recoveryToken=null,email=null,busy=false,maskedEmail='',resendTimer=null;
    const status=value=>find('status').textContent=value;
    const buttons=()=>['find','submit','send','google','back','change'].map(find);
    function stopResendTimer(){clearInterval(resendTimer);resendTimer=null;}
    // Đếm ngược 60 giây trước khi được gửi lại mã.
    function startResendTimer(){
      stopResendTimer();const until=Date.now()+60000,button=find('resend');
      const tick=()=>{const left=Math.ceil((until-Date.now())/1000);button.disabled=left>0;button.textContent=left>0?`Gửi lại mã sau ${left} giây`:'Gửi lại mã';if(left<=0)stopResendTimer();};
      resendTimer=setInterval(tick,1000);tick();
    }
    // Màn hình chọn cách xác minh.
    function showChoices(){
      recoveryToken=null;find('code').value=find('password').value=find('confirm').value='';
      find('verified').textContent='';find('password-flow').hidden=find('code-flow').hidden=find('change').hidden=true;
      find('code').required=false;find('google-flow').hidden=false;status('');
    }
    // Đóng và xóa mọi vé đang giữ.
    function close(){stopResendTimer();window.removeEventListener('tok-google-recovery',verified);lookupToken=recoveryToken=null;panel.remove();dialog=null;previousFocus?.focus();}
    // Google xác minh xong (sự kiện từ google-signin.js) thì cho nhập mật khẩu mới.
    function verified(event){
      if(!lookupToken)return;
      recoveryToken=event.detail.recoveryToken;email=event.detail.email;
      stopResendTimer();find('code-flow').hidden=find('change').hidden=true;find('code').required=false;find('code').value='';
      find('google-flow').hidden=true;find('password-flow').hidden=false;
      find('verified').textContent='Xác minh thành công. Bạn có thể đặt mật khẩu mới.';
      status('');find('password').focus();
    }
    window.addEventListener('tok-google-recovery',verified);
    find('close').onclick=close;
    // Phím Esc để đóng; phím Tab chỉ đi vòng trong hộp thoại.
    panel.addEventListener('keydown',event=>{
      if(event.key==='Escape')close();
      if(event.key==='Tab'){
        const items=[...panel.querySelectorAll('button,input')].filter(el=>!el.disabled&&el.getClientRects().length);
        if(event.shiftKey&&document.activeElement===items[0]){event.preventDefault();items.at(-1).focus();}
        else if(!event.shiftKey&&document.activeElement===items.at(-1)){event.preventDefault();items[0].focus();}
      }
    });
    // Gọi API khôi phục mật khẩu.
    async function post(action,body){const response=await fetch('/api/auth/password-recovery/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const result=await response.json();if(!response.ok||!result.success)throw Error(result.error?.message||'Chưa xử lý được yêu cầu.');return result.data;}
    // Khóa các nút khi đang xử lý, có lỗi thì hiện lỗi.
    async function run(action){if(busy)return;busy=true;buttons().forEach(button=>button.disabled=true);status('Đang xử lý…');try{await action();}catch(error){status(error.message||'Lỗi kết nối. Hãy thử lại.');}finally{busy=false;buttons().forEach(button=>button.disabled=false);}}
    find('search').onsubmit=event=>{event.preventDefault();run(async()=>{
      lookupToken=recoveryToken=null;
      const result=await post('lookup',{username:find('username').value});
      if(dialog!==panel)return;
      lookupToken=result.lookupToken;maskedEmail=result.maskedEmail;
      find('hint').textContent=result.emailCode?'Tài khoản này liên kết với '+maskedEmail+'. Chọn cách xác minh để đặt lại mật khẩu.':'Để đặt lại mật khẩu, hãy đăng nhập bằng tài khoản Google '+maskedEmail+'.';
      find('send').hidden=!result.emailCode;
      find('search').hidden=find('intro').hidden=true;find('google-flow').hidden=false;status('');find('google').focus();
    });};
    find('google').onclick=()=>openGoogleDialog('recover',lookupToken);
    // Yêu cầu máy chủ gửi mã.
    async function sendCode(){
      const result=await post('request',{lookup_token:lookupToken});
      if(dialog!==panel)return;
      lookupToken=result.lookupToken;startResendTimer();showCodeForm(result.message);
    }
    // Màn hình nhập mã 6 số.
    function showCodeForm(message){
      recoveryToken=null;
      find('google-flow').hidden=true;find('password-flow').hidden=find('code-flow').hidden=find('change').hidden=false;
      find('code').value='';find('code').required=true;find('verified').textContent='Mã đã gửi tới '+maskedEmail+'.';
      status(message);find('code').focus();
    }
    // Mã gửi chưa quá một phút vẫn dùng được, nên quay lại thì không gửi thêm.
    find('send').onclick=()=>resendTimer?showCodeForm('Dùng mã vừa gửi trong email. Xem cả mục thư rác.'):run(sendCode);
    find('resend').onclick=()=>run(sendCode);
    find('change').onclick=()=>{showChoices();find('google').focus();};
    find('code').oninput=()=>{find('code').value=find('code').value.replace(/\D/g,'').slice(0,6);};
    find('back').onclick=()=>{stopResendTimer();lookupToken=recoveryToken=null;find('google-flow').hidden=true;find('search').hidden=find('intro').hidden=false;status('');find('username').focus();};
    find('form').onsubmit=event=>{event.preventDefault();const code=find('code').value,byCode=!find('code-flow').hidden;if(!byCode&&!recoveryToken){status('Hãy xác minh bằng Google trước.');return;}if(byCode&&!/^\d{6}$/.test(code)){status('Nhập đủ 6 số trong email.');find('code').focus();return;}if(find('password').value!==find('confirm').value){status('Hai mật khẩu chưa trùng nhau.');return;}run(async()=>{
      const result=await post('reset',{...(byCode?{lookup_token:lookupToken,code}:{email,recovery_token:recoveryToken}),password:find('password').value});
      if(dialog!==panel)return;
      stopResendTimer();find('code').value='';find('code-flow').hidden=find('change').hidden=find('send').hidden=true;
      find('password').value=find('confirm').value='';recoveryToken=lookupToken=null;find('password-flow').hidden=true;find('verified').textContent='';status(result.message);
      find('google-flow').hidden=false;find('hint').textContent='';find('back').hidden=true;find('google').textContent='Trở về đăng nhập';find('google').onclick=()=>{close();openAuthModal('login');};
      if(localStorage.getItem('tok_token')){clearUserDataAndUI();localStorage.removeItem('tok_token');localStorage.removeItem('tok_admin_token');}
    });};
    document.body.appendChild(panel);find('username').focus();
  };
})();

