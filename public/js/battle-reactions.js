// Gửi biểu cảm trong trận đấu: bảng chọn, thời gian chờ 3 giây giữa hai lần gửi, bong bóng hiện trên màn hình.

(()=>{'use strict';
 // Tên và nét vẽ của từng biểu cảm.
 const labels={hello:'Chào bạn',cheer:'Cố lên',nice:'Hay lắm',thanks:'Cảm ơn',wow:'Bất ngờ',respect:'Chơi đẹp'};
 const faces={hello:'<path d="M9 16q7 7 14 0M10 11h1m10 0h1"/>',cheer:'<path d="m8 11 4-3 3 3m4 0 3-3 3 3M11 17q5 6 10 0"/>',nice:'<path d="m8 10 3 2 4-2m3 0 3 2 4-2M11 18q5 5 10 0"/>',thanks:'<path d="M9 12q2-4 5 0m4 0q2-4 5 0M12 19q4 3 8 0"/>',wow:'<circle cx="11" cy="11" r="1"/><circle cx="21" cy="11" r="1"/><ellipse cx="16" cy="20" rx="3" ry="4"/>',respect:'<path d="M9 11h4m6 0h4M11 18q5 5 10 0M26 2l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z"/>'};
 const icon=id=>'<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="13" class="reaction-face"/>'+faces[id]+'</svg>';
 // Trạng thái của trận hiện tại; localBot là trận với bot nên không gửi qua mạng.
 let socket=null,match=null,user=null,localBot=false,handler=null,cooldown=0,timer=null,bubbleTimers=[];
 const trigger=document.getElementById('b-reaction-toggle'),panel=document.getElementById('b-reaction-panel'),grid=document.getElementById('b-reaction-grid'),status=document.getElementById('b-reaction-status'),mute=document.getElementById('b-reaction-mute');
 // Tắt biểu cảm của đối thủ, nhớ trong phiên làm việc.
 let muted=sessionStorage.getItem('tok-reaction-muted')==='1';mute.checked=muted;
 function close(){panel.hidden=true;trigger.setAttribute('aria-expanded','false');}
 // Chỉ gửi được khi trận đang diễn ra.
 function live(){return (localBot||(match&&socket?.connected))&&typeof B!=='undefined'&&!B.over&&currentAppView==='battle';}
 // Hiện bong bóng biểu cảm trong 2,6 giây.
 function paint(sender,id){if(!labels[id]||!live()||(muted&&sender!==user))return;const bubble=document.getElementById(sender===user?'my-reaction':'op-reaction');bubble.innerHTML=icon(id)+'<small>'+labels[id]+'</small>';bubble.hidden=false;bubbleTimers.push(setTimeout(()=>{bubble.hidden=true;},2600));}
 // Khóa nút trong thời gian chờ.
 function refresh(){const wait=Math.max(0,Math.ceil((cooldown-Date.now())/1000));grid.querySelectorAll('button').forEach(b=>b.disabled=wait>0||!live());status.textContent=wait?'Chờ '+wait+' giây để gửi tiếp.':'';if(!wait){clearInterval(timer);timer=null;}}
 // Tạo các nút; bấm thì gửi sự kiện match_reaction tới máy chủ.
 for(const[id,label]of Object.entries(labels)){const b=document.createElement('button');b.type='button';b.setAttribute('aria-label',label);b.innerHTML=icon(id)+'<span>'+label+'</span>';b.onclick=()=>{if(!live()||Date.now()<cooldown)return;cooldown=Date.now()+3000;refresh();clearInterval(timer);timer=setInterval(refresh,250);if(localBot){paint(user,id);close();return;}socket.timeout(4000).emit('match_reaction',{match_id:match,reaction:id},(err,result)=>{if(err||!result?.ok){status.textContent=result?.reason==='cooldown'?'Bạn vừa gửi biểu cảm. Hãy chờ một chút.':'Chưa gửi được biểu cảm. Thử lại sau nhé.';}});close();};grid.appendChild(b);}
 trigger.onclick=()=>{if(trigger.disabled)return;panel.hidden=!panel.hidden;trigger.setAttribute('aria-expanded',String(!panel.hidden));refresh();if(!panel.hidden)grid.querySelector('button:not(:disabled)')?.focus();};
 mute.onchange=()=>{muted=mute.checked;sessionStorage.setItem('tok-reaction-muted',muted?'1':'0');if(muted)document.getElementById('op-reaction').hidden=true;};
 document.addEventListener('click',e=>{if(!e.target.closest('#b-reactions'))close();});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){close();trigger.focus();}});
 // start gọi khi vào trận, stop gọi khi rời trận để gỡ hết bộ lắng nghe.
 window.BattleReactions={stop(){close();if(socket&&handler)socket.off('match_reaction',handler);match=null;localBot=false;handler=null;trigger.disabled=true;clearInterval(timer);timer=null;bubbleTimers.forEach(clearTimeout);bubbleTimers=[];for(const id of ['my-reaction','op-reaction'])document.getElementById(id).hidden=true;},start(s,id,uid,bot){this.stop();socket=s;user=uid;localBot=!!bot;match=bot?null:id;cooldown=0;trigger.disabled=!localBot&&(!match||!socket);trigger.title='Gửi biểu cảm';handler=e=>{if(e?.match_id===match)paint(e.sender,e.reaction);};socket?.on('match_reaction',handler);}};
})();
