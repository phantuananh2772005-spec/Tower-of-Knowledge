// Local development only: shows "Vào nhanh tài khoản test" on the sign-in form when the server
// offers /api/dev/quick-login (only a local server with .dev-account.local does).
(function(){
  const button=document.getElementById('btn-dev-quick-login');
  if(!button||!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname))return;
  fetch('/api/dev/quick-login',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(res=>{
    if(!res?.success)return;
    button.querySelector('b').textContent='('+res.data.username+')';
    button.hidden=false;
  }).catch(()=>{});
  button.addEventListener('click',async()=>{
    button.disabled=true;
    try{
      const res=await (await fetch('/api/dev/quick-login',{method:'POST'})).json();
      if(!res.success)throw Error(res.error?.message||'Không đăng nhập nhanh được.');
      localStorage.setItem('tok_token',res.data.token);
      applyUserData(res.data.user);
      closeAuthModal();
      await reloadAllAccountData();
      showToast('✓ Đã vào nhanh tài khoản test '+currentUserAccount.displayName);
    }catch(error){showToast(error.message,'error');}
    finally{button.disabled=false;}
  });
})();
