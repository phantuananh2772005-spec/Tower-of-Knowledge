// API tài khoản: đăng ký, đăng nhập, Google, khôi phục mật khẩu, cài đặt và đổi thông tin.

const { authAttemptLimit } = require('../middlewares/auth-attempt-limit');
const { clientIp } = require('../middlewares/client-ip');
const express = require('express');
const router = express.Router();
const authService = require('../services/auth.service');
const { authenticate, optionalAuthenticate } = require('../middlewares/auth.middleware');
const googleIdentity=require('../services/google-identity.service');
// Cookie giữ mã của bước đăng nhập Google. httpOnly để mã JavaScript trên trang không đọc được, sống 10 phút.
const challengeCookie='tok_google_challenge';
const cookieOptions={httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/api/auth',maxAge:600000};
// Lấy cookie đó từ yêu cầu.
function readChallenge(req){
  const value=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(challengeCookie+'='));
  try{return value?decodeURIComponent(value.slice(challengeCookie.length+1)):'';}catch{return '';}
}
// Chặn yêu cầu gửi từ trang web khác (chống giả mạo yêu cầu, CSRF).
function assertSameOrigin(req){
  if(req.headers.origin && new URL(req.headers.origin).host!==req.get('host'))throw new Error('Nguồn yêu cầu xác thực không hợp lệ.');
}
// Cho giao diện biết có bật Google và gửi mã qua email hay không.
router.get('/config',(req,res)=>res.apiSuccess({googleClientId:googleIdentity.clientId()||null,passwordRecoveryEmail:require('../services/recovery-mail.service').configured()}));
// Đếm số yêu cầu khôi phục theo địa chỉ mạng, tối đa 20 lần trong 10 phút. Giới hạn theo tài khoản nằm trong cơ sở dữ liệu.
const recoveryRequests = new Map();
// Quá giới hạn thì trả mã 429 và thời gian chờ.
function recoveryLimit(req,res,next) {
  const now=Date.now(), key=clientIp(req);
  for(const [ip,item] of recoveryRequests) if(item.until<=now) recoveryRequests.delete(ip);
  const item=recoveryRequests.get(key)||{count:0,until:now+600000};
  if(item.count>=20 || (!recoveryRequests.has(key)&&recoveryRequests.size>=10000)) {
    res.setHeader('Retry-After','600');
    return res.apiError('Bạn đã thử nhiều lần. Vui lòng đợi 10 phút.','RECOVERY_RATE_LIMIT',429);
  }
  item.count++;recoveryRequests.set(key,item);next();
}
// Ba bước khôi phục mật khẩu: tìm tài khoản, gửi mã, đặt mật khẩu mới. no-store để trình duyệt không lưu lại.
for(const action of ['lookup','request','reset']) router.post('/password-recovery/'+action,recoveryLimit,async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  try {assertSameOrigin(req);return res.apiSuccess(await require('../services/password-recovery.service')[action](req.body));}
  catch(error){
    const message=error.message.startsWith('MAIL_')?'Chưa gửi được email. Vui lòng thử lại sau hoặc đăng nhập bằng Google.':error;
    return res.apiError(message,'RECOVERY_FAILED',400);
  }
});
// Phát mã dùng một lần trước khi mở nút đăng nhập Google.
router.get('/google/challenge',optionalAuthenticate,(req,res)=>{
  try{
    const mode=['link','recover'].includes(req.query.mode)?req.query.mode:'login';
    const challenge=googleIdentity.challenge(mode,mode === 'link' ? (req.user?.id ?? null) : null);
    res.setHeader('Cache-Control','no-store');res.cookie(challengeCookie,challenge.cookie,cookieOptions);
    return res.apiSuccess({clientId:challenge.clientId,nonce:challenge.nonce,csrf:challenge.csrf});
  }catch(error){return res.apiError(error,'GOOGLE_UNAVAILABLE',400);}
});
// Đăng nhập hoặc đăng ký bằng Google.
router.post('/google',async(req,res)=>{
  try{assertSameOrigin(req);const result=await googleIdentity.signIn(req.body,readChallenge(req));res.clearCookie(challengeCookie,{...cookieOptions,maxAge:0});return res.apiSuccess(result);}
  catch(error){return res.apiError(error,'GOOGLE_LOGIN_FAILED',401);}
});
// Chứng minh chủ tài khoản bằng Google để đặt lại mật khẩu.
router.post('/google/recover',recoveryLimit,async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  try{assertSameOrigin(req);const result=await googleIdentity.recover(req.body,readChallenge(req));res.clearCookie(challengeCookie,{...cookieOptions,maxAge:0});return res.apiSuccess(result);}
  catch(error){return res.apiError(error,'GOOGLE_RECOVERY_FAILED',400);}
});
// Liên kết Google vào tài khoản đang đăng nhập.
router.post('/google/link',authenticate,async(req,res)=>{
  try{assertSameOrigin(req);const result=await googleIdentity.link(req.user.id,req.body,readChallenge(req));res.clearCookie(challengeCookie,{...cookieOptions,maxAge:0});return res.apiSuccess(result);}
  catch(error){return res.apiError(error,'GOOGLE_LINK_FAILED',400);}
});
// Hủy liên kết Google.
router.delete('/google/link',authenticate,async(req,res)=>{
  try{return res.apiSuccess(await googleIdentity.unlink(req.user.id));}
  catch(error){return res.apiError(error,'GOOGLE_UNLINK_FAILED',400);}
});

// Đăng ký tài khoản, có giới hạn số lần (authAttemptLimit).
router.post('/register', authAttemptLimit, async (req, res) => {
  try {
    const { username, email, password, display_name, theme } = req.body || {};
    const result = await authService.register({ username, email, password, display_name, theme });
    return res.apiSuccess(result, 201);
  } catch (err) {
    return res.apiError(err, 'REGISTRATION_FAILED', 400);
  }
});

// Đăng nhập, có giới hạn số lần để chống dò mật khẩu.
router.post('/login', authAttemptLimit, async (req, res) => {
  try {
    const { username, password } = req.body || {};
    const result = await authService.login({ username, password });
    return res.apiSuccess(result);
  } catch (err) {
    return res.apiError(err, 'LOGIN_FAILED', 401);
  }
});

// Thông tin người đang đăng nhập.
router.get('/me', authenticate, async (req, res) => {
  try {
    const user = await authService.getCurrentUser(req.user.id);
    return res.apiSuccess(user);
  } catch (err) {
    return res.apiError(err, 'USER_NOT_FOUND', 404);
  }
});

// Lưu cài đặt giao diện, âm thanh, tiến độ hướng dẫn.
router.put('/settings', authenticate, async (req, res) => {
  try {
    const { theme, sound_enabled, display_name, sound_config, tutorial_progress } = req.body || {};
    const updated = await authService.updateSettings(req.user.id, {
      theme, sound_enabled, display_name, sound_config, tutorial_progress
    });
    return res.apiSuccess(updated);
  } catch (err) {
    return res.apiError(err, 'UPDATE_FAILED', 400);
  }
});

// Đổi tên hiển thị hoặc tên đăng nhập.
router.put('/account', authenticate, async(req,res)=>{
  try {
    const { display_name, username } = req.body || {};
    return res.apiSuccess(await authService.updateAccount(req.user.id, { display_name, username }));
  }
  catch(err) { return res.apiError(err,'UPDATE_ACCOUNT_FAILED',400); }
});
// Đổi mật khẩu.
router.put('/password', authenticate, async(req,res)=>{
  try {
    const { current_password, new_password } = req.body || {};
    return res.apiSuccess(await authService.changePassword(req.user.id, { current_password, new_password }, req.user.iat, req.user.auth_method));
  }
  catch(err) { return res.apiError(err,'CHANGE_PASSWORD_FAILED',400); }
});
module.exports = router;
