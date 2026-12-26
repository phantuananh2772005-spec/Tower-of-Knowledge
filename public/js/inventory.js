// Phụ kiện thú cưng trên giao diện: cửa hàng, tủ đồ, đeo thử, và vẽ phụ kiện lên thú cưng ở mọi nơi nó xuất hiện.

const sparkyWitchHatId = 'sparky_witch_hat';
const sparkyWitchAssets = '/assets/accessories/sparky-witch-v7/';
const sparkyWitchIdle = sparkyWitchAssets + 'sparky-witch-v7.webp';

function createWitchHatIcon() {
  const image = document.createElement('img');
  image.src = sparkyWitchAssets + 'witch-hat-v7.webp';
  image.alt = '';
  image.className = 'sparky-witch-item-icon';
  return image;
}

let accessoryCatalog=[];
let accessoryRequestPending=false;
// Mở trang bằng liên kết mời đấu (?room=TOK-...) thì điền sẵn mã phòng.
function applyRoomInvitationFromUrl(){
  const url=new URL(location.href),code=(url.searchParams.get('room')||'').toUpperCase();
  if(!/^TOK-[A-Z0-9]{4,12}$/.test(code)||!currentUserAccount?.userId)return;
  navTo('minigame');selectArenaMode('casual');
  const input=document.getElementById('input_casual_room_code');if(input)input.value=code;
  url.searchParams.delete('room');history.replaceState(null,'',url);
  showToast('Đã điền mã '+code+'. Bấm Tham gia để vào phòng của bạn bè.','info');
}
// ---------- Phụ kiện ----------
// Món HEAD là đồ đội đầu, món AURA là hào quang hợp với mọi thú cưng. Mỗi con nhớ riêng món đang đeo (worn_by).
// Rê chuột vào món đồ trong tủ thì đeo thử.
const accessoryHosts=['current-pet-icon-large','tower-buddy-pet','hub-pet-avatar','sidebar-pet-avatar','arena-lobby-pet','casual-lobby-pet','my-pet','vs-my-pet'];
let accessoryPreview=null;

// Mã trên máy chủ của thú cưng đang đồng hành.
function currentPetServerId(){
  return (typeof allPets!=='undefined'&&allPets.find(p=>p.id===currentEquippedPet?.id)?.serverId)||null;
}
// Những món thú cưng đang đeo.
function wornOnCurrentPet(){
  const serverId=currentPetServerId();
  if(accessoryCatalog.length&&serverId)return accessoryCatalog.filter(item=>(item.worn_by||[]).includes(serverId));
  return currentUserAccount?.accessories||[];
}
// Mũ dùng chung chỉ mời cho thú cưng đội vừa (xem FITS trong pet-gear.js).
function itemFitsCurrentPet(item){
  if(item.slot==='HEAD'&&!item.pet_id&&window.PetGear?.has(item.id)&&!(PetGear.fits(currentPetServerId(),item.id)||PetGear.fits(currentEquippedPet?.image,item.id)))return false;
  return !item.pet_id||item.pet_id===currentPetServerId();
}
// Hình nhỏ của món đồ.
function createAccessoryIcon(item){
  if(item.id===sparkyWitchHatId)return createWitchHatIcon();
  if(window.PetGear?.has(item.id)){const hat=document.createElement('img');hat.className='acc-gear-icon';hat.src=PetGear.src(item.id);hat.alt='';hat.setAttribute('aria-hidden','true');return hat;}
  const swatch=document.createElement('span');
  swatch.className='acc-swatch';swatch.setAttribute('aria-hidden','true');
  if(item.slot==='AURA'){swatch.appendChild(createAuraLayer(item));}
  const dot=document.createElement('span');dot.className='acc-swatch-pet';
  dot.textContent='🐾';
  swatch.appendChild(dot);
  return swatch;
}
// Hào quang: vầng sáng màu cùng các ký hiệu bay quanh.
const AURA_LOOKS={
  aura_bubbles:{glyph:'🫧',color:'#8fd3ff'},aura_books:{glyph:'📖',color:'#f5c76b'},aura_tower:{glyph:'✦',color:'#ffd65a'},
  aura_flame:{glyph:'🔥',color:'#ff7a3d'},aura_thunder:{glyph:'⚡',color:'#7aa7ff'},aura_extreme:{glyph:'💥',color:'#ff4d6d'},
  aura_hearts:{glyph:'💕',color:'#ff8fb8'},aura_podium:{glyph:'🏅',color:'#ffcf4d'},aura_crown:{glyph:'👑',color:'#ffd700'},
  aura_snow:{glyph:'❄',color:'#bfe6ff'},aura_lixi:{glyph:'🧧',color:'#ff5a4f'},aura_pumpkin:{glyph:'🎃',color:'#ff9a3c'}
};
function createAuraLayer(item){
  const layer=document.createElement('span');layer.className='pet-aura-layer pet-aura--'+item.id;layer.setAttribute('aria-hidden','true');
  const look=AURA_LOOKS[item.id];
  if(look){layer.classList.add('pet-aura--float');layer.dataset.glyph=look.glyph;layer.style.setProperty('--aura-color',look.color);}
  return layer;
}

// Mũ phù thủy của Sparky được vẽ liền vào ảnh động riêng (sparky-witch-v7.webp, cao hơn 24px để chứa mũ).
// Đội mũ thì đổi ảnh và nới ảnh lên trên đúng phần mũ, nên thân Sparky không xê dịch.
const SPARKY_IDLE_RE=/\/assets\/sparky_idle\.(?:webp|gif)(?:[?#].*)?$/;
const HAT_ROOM=24/84;
const hatSizer=typeof ResizeObserver==='function'?new ResizeObserver(entries=>entries.forEach(e=>fitHatImage(e.target))):null;
function fitHatImage(img){
  if(!img.classList.contains('tt-hat-on'))return;
  img.style.height='';img.style.marginTop='';img.style.objectPosition='';
  const w=img.clientWidth,h=img.clientHeight;if(!w||!h)return;
  // s là khung vuông của Sparky, mũ cần thêm phần room phía trên, ưu tiên dùng chỗ trống sẵn có.
  const size=Math.min(w,h),room=size*HAT_ROOM,above=(h-size)/2,grow=Math.max(0,room-above);
  const top=above-room+grow,free=h+grow-size-room;
  img.style.height=(h+grow)+'px';img.style.marginTop=(-grow)+'px';
  img.style.objectPosition='50% '+(free>0.5?top/free*100:50)+'%';
}
function setSparkyHat(img,on){
  if(on){
    if(!img.dataset.idleSrc)img.dataset.idleSrc=img.getAttribute('src');
    if(img.getAttribute('src')!==sparkyWitchIdle)img.src=sparkyWitchIdle;
    if(!img.classList.contains('tt-hat-on')){img.classList.add('tt-hat-on');hatSizer?.observe(img);}
    fitHatImage(img);
  }else if(img.dataset.idleSrc){
    hatSizer?.unobserve(img);img.classList.remove('tt-hat-on');
    img.style.height='';img.style.marginTop='';
    if(img.getAttribute('src')===sparkyWitchIdle)img.src=img.dataset.idleSrc;
    delete img.dataset.idleSrc;
  }
}
function isSparkyImage(img){return Boolean(img.dataset.idleSrc)||SPARKY_IDLE_RE.test(img.getAttribute('src')||'');}

let applyingVisuals=false;
function appStateReady(){try{return Boolean(currentUserAccount)&&typeof currentEquippedPet!=='undefined';}catch{return false;}}
// Vẽ phụ kiện lên mọi hình thú cưng đang có trên trang.
function applyAccessoryVisuals(){
  if(!appStateReady())return;
  applyingVisuals=true;
  try{
    const worn=wornOnCurrentPet().filter(item=>item.status==='ACTIVE');
    const bySlot={HEAD:worn.find(item=>item.slot==='HEAD')||null,AURA:worn.find(item=>item.slot==='AURA')||null};
    if(accessoryPreview&&itemFitsCurrentPet(accessoryPreview))bySlot[accessoryPreview.slot]=accessoryPreview;
    const head=bySlot.HEAD,aura=bySlot.AURA;
    const currentIsSparky=currentEquippedPet?.id==='dragon';
    const currentHat=currentIsSparky&&head?.id===sparkyWitchHatId;
    // Danh sách nhiều thú cưng thì hiện đồ đang đeo thật, không hiện đồ đeo thử.
    const sparkyHatSaved=accessoryCatalog.some(item=>item.id===sparkyWitchHatId&&item.status==='ACTIVE'&&(item.worn_by||[]).includes('pet_sparky'));
    const hosts=accessoryHosts.map(id=>document.getElementById(id)).filter(Boolean);
    document.querySelectorAll('img').forEach(img=>{
      if(!isSparkyImage(img))return;
      const host=hosts.find(h=>h.contains(img));
      if(host)setSparkyHat(img,currentHat);
      else if(img.closest('#owned-pets-list, #shop-pets-grid'))setSparkyHat(img,sparkyHatSaved);
    });
    for(const host of hosts){
      host.querySelectorAll(':scope > .pet-accessory-badge, :scope > .pet-aura-layer, :scope > .pet-badge').forEach(el=>el.remove());
      window.PetGear?.clear(host);
      host.classList.toggle('has-pet-aura',Boolean(aura));
      if(aura){
        if(getComputedStyle(host).position==='static')host.style.position='relative';
        host.prepend(createAuraLayer(aura));
      }
      // Mũ dùng chung vẽ chồng lên đầu thú cưng (xem pet-gear.js).
      if(head&&head.id!==sparkyWitchHatId&&window.PetGear?.has(head.id)){
        if(getComputedStyle(host).position==='static')host.style.position='relative';
        PetGear.place(host,host.querySelector('img:not(.pet-gear)'),head.id);
      }
    }
  }finally{applyingVisuals=false;}
}
// Hình thú cưng được vẽ lại ở nhiều nơi, nên theo dõi trang và gắn lại phụ kiện sau mỗi lần đổi.
if(typeof MutationObserver==='function'){
  let queued=false;
  new MutationObserver(records=>{
    if(applyingVisuals||queued)return;
    // Bỏ qua hình do chính tệp này vẽ, nếu không sẽ vẽ đi vẽ lại mãi.
    const ours=n=>n.classList?.contains('pet-gear')||n.classList?.contains('acc-gear-icon')||n.classList?.contains('collection-gear');
    if(!records.some(r=>(r.type==='attributes'&&!ours(r.target))||[...r.addedNodes].some(n=>n.nodeType===1&&!ours(n)&&(n.tagName==='IMG'||n.querySelector?.('img')))))return;
    queued=true;requestAnimationFrame(()=>{queued=false;applyAccessoryVisuals();});
  }).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['src']});
  let resizeTimer=0;
  addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(applyAccessoryVisuals,120);});
}

// Nút của món đồ nên là gì: mua, đeo, đang đeo, hay chưa đủ điều kiện.
function itemState(item){
  const serverId=currentPetServerId();
  const target=item.pet_id||serverId;
  const wornHere=(item.worn_by||[]).includes(target);
  if(item.status!=='ACTIVE')return{kind:'locked',label:'Tạm khóa'};
  if(!item.owned&&item.unlock_source&&item.unlock_source!=='SHOP'){
    const label={ACHIEVEMENT:'Thành tựu',LEVEL:'Cấp '+item.unlock_ref,SEASON:'Mùa giải',EVENT:'Sự kiện'}[item.unlock_source]||'Chưa mở';
    return{kind:'earn',label};
  }
  if(item.owned)return wornHere?{kind:'worn',label:'Đang dùng'}:{kind:'owned',label:'Trang bị ngay'};
  if(!item.pet_owned)return{kind:'needs-pet',label:'Cần '+item.pet_name};
  if(item.minimum_level>Number(currentUserAccount.level||1))return{kind:'level',label:'Cấp '+item.minimum_level};
  return{kind:'buy',label:item.price_coins+' Xu'};
}

// Phụ kiện trong Cửa hàng.
function renderShopItems(){
  const grid=document.getElementById('shop-items-grid');if(!grid)return;
  grid.replaceChildren();
  for(const item of accessoryCatalog.filter(entry=>!entry.unlock_source||entry.unlock_source==='SHOP')){
    const state=itemState(item);
    const card=document.createElement('div');card.dataset.itemId=item.id;card.dataset.state=state.kind;
    card.className='shop-item-card bg-[var(--card)] border border-[var(--border)] rounded-xl p-3 flex items-center gap-3';
    const info=document.createElement('div');info.className='min-w-0 flex-1';
    const name=document.createElement('strong');name.className='block text-xs';name.textContent=item.name;
    const scope=document.createElement('span');scope.className='acc-scope'+(item.pet_id?' is-pet':'');
    scope.textContent=item.pet_id?'Dành cho '+item.pet_name:'Mọi linh vật';
    const detail=document.createElement('p');detail.className='text-[10px] text-[var(--muted-foreground)] mt-1';detail.textContent=item.description;
    info.append(name,scope,detail);
    const button=document.createElement('button');button.id='btn_item_'+item.id;button.type='button';
    button.className='acc-action shrink-0 px-3 py-2 rounded-xl border border-emerald-500/30 text-xs font-bold text-emerald-600';
    button.dataset.state=state.kind;button.textContent=state.label;
    button.disabled=accessoryRequestPending||!['buy','owned'].includes(state.kind);
    button.onclick=()=>state.kind==='buy'?purchaseAccessory(item.id):equipOwnedAccessory(item.id);
    card.append(createAccessoryIcon(item),info,button);grid.appendChild(card);
  }
}

// Tủ đồ ở trang Thú cưng.
function renderWardrobe(){
  const grid=document.getElementById('pet-wardrobe-grid');if(!grid)return;
  const petName=document.getElementById('wardrobe-pet-name');if(petName)petName.textContent=currentEquippedPet?.name||'linh vật';
  const items=accessoryCatalog.filter(item=>item.status==='ACTIVE'&&itemFitsCurrentPet(item));
  const count=document.getElementById('wardrobe-count');
  if(count)count.textContent=items.filter(item=>item.owned).length+'/'+items.length;
  grid.replaceChildren();
  renderWardrobeFilters(items);
  if(!items.length){const empty=document.createElement('p');empty.className='wardrobe-empty';empty.textContent='Chưa có món đồ nào cho linh vật này.';grid.appendChild(empty);return;}
  const shown=items.filter(item=>wardrobeFilter==='ALL'||item.slot===wardrobeFilter)
    .sort((a,b)=>(b.owned-a.owned));
  for(const item of shown){
    const state=itemState(item);
    const tile=document.createElement('button');tile.type='button';tile.className='wardrobe-tile is-'+state.kind;
    tile.dataset.itemId=item.id;tile.disabled=accessoryRequestPending;
    tile.setAttribute('aria-pressed',String(state.kind==='worn'));
    const name=document.createElement('strong');name.textContent=item.name;
    const note=document.createElement('small');
    note.textContent=state.kind==='worn'?'Đang mặc · bấm để tháo':state.kind==='owned'?'Bấm để mặc':state.label;
    tile.append(createAccessoryIcon(item),name,note);
    tile.title=item.owned?item.description:item.description+' Rê chuột để mặc thử.';
    tile.onmouseenter=tile.onfocus=()=>{accessoryPreview=item;applyAccessoryVisuals();};
    tile.onmouseleave=tile.onblur=()=>{if(accessoryPreview===item){accessoryPreview=null;applyAccessoryVisuals();}};
    tile.onclick=()=>{
      accessoryPreview=null;
      if(state.kind==='worn')return removeAccessory(item.slot);
      if(state.kind==='owned')return equipOwnedAccessory(item.id);
      if(state.kind==='earn'&&typeof openCollection==='function')return openCollection('items',item.id);
      showShopItem(item.id);
    };
    grid.appendChild(tile);
  }
}

let wardrobeFilter='ALL';
// Bộ lọc theo loại phụ kiện.
function renderWardrobeFilters(items){
  const bar=document.getElementById('pet-wardrobe-filters');if(!bar)return;
  const slots=[['ALL','Tất cả'],['HEAD','Mũ'],['AURA','Hào quang']];
  bar.replaceChildren(...slots.filter(([slot])=>slot==='ALL'||items.some(item=>item.slot===slot)).map(([slot,label])=>{
    const chip=document.createElement('button');chip.type='button';chip.className='wardrobe-chip';
    chip.setAttribute('aria-pressed',String(wardrobeFilter===slot));
    const list=slot==='ALL'?items:items.filter(item=>item.slot===slot);
    chip.textContent=label+' '+list.filter(item=>item.owned).length+'/'+list.length;
    chip.onclick=()=>{wardrobeFilter=slot;renderWardrobe();};
    return chip;
  }));
}

function showShopItem(id){
  if(window.SidebarNavigation?.openShop)SidebarNavigation.openShop('shop-accessories');else navTo('shop');
  setTimeout(()=>{const card=document.querySelector('#shop-items-grid [data-item-id="'+CSS.escape(id)+'"]');if(!card)return;
    card.classList.remove('is-spotlit');void card.offsetWidth;card.classList.add('is-spotlit');},450);
}

// Đổi thú cưng thì vẽ lại tủ đồ và các thẻ trong cửa hàng.
function renderAccessoryOverlays(){
  applyAccessoryVisuals();renderWardrobe();
  if(document.getElementById('shop-items-grid')?.childElementCount)renderShopItems();
}
function renderAccessories(){renderShopItems();applyAccessoryVisuals();renderWardrobe();}

// Gửi yêu cầu đeo hoặc tháo lên máy chủ.
async function sendEquip(body,token=localStorage.getItem('tok_token')){
  const response=await fetch('/api/items/equipped',{method:'PUT',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)}),result=await response.json();
  if(!result.success)throw Error(result.error?.message||'Không trang bị được phụ kiện.');
  return result.data;
}
// Đeo món đã có.
async function equipOwnedAccessory(id){
  const token=localStorage.getItem('tok_token');
  const item=accessoryCatalog.find(entry=>entry.id===id);
  if(!token||!item?.owned||item.status!=='ACTIVE'||accessoryRequestPending)return;
  const petId=item.pet_id||currentPetServerId();
  accessoryRequestPending=true;renderAccessories();
  try{
    await sendEquip({accessory_id:id,pet_id:petId},token);
    if(token!==localStorage.getItem('tok_token'))return;
    const onOtherPet=item.pet_id&&item.pet_id!==currentPetServerId();
    showToast(onOtherPet?`Đã cất ${item.name} cho ${item.pet_name}. Bé sẽ mặc khi đồng hành cùng bạn.`:'Đã trang bị '+item.name+'.','success');
  }catch(error){showToast(error.message,'error');}
  finally{accessoryRequestPending=false;if(token===localStorage.getItem('tok_token'))await loadRealItems();}
}
// Tháo món đang đeo.
async function removeAccessory(slot=null){
  const token=localStorage.getItem('tok_token');
  if(!token||accessoryRequestPending)return;
  accessoryRequestPending=true;renderAccessories();
  try{await sendEquip({accessory_id:null,slot,pet_id:currentPetServerId()},token);showToast('Đã tháo phụ kiện.','success');}
  catch(error){showToast(error.message||'Không tháo được phụ kiện.','error');}
  finally{accessoryRequestPending=false;if(token===localStorage.getItem('tok_token'))await loadRealItems();}
}
// Tải danh sách phụ kiện.
async function loadRealItems(){
  const token=localStorage.getItem('tok_token');if(!token)return;
  try{
    const response=await fetch('/api/items',{headers:{Authorization:'Bearer '+token}}),result=await response.json();
    if(!result.success)throw Error(result.error?.message||'Không tải được phụ kiện.');
    if(token!==localStorage.getItem('tok_token'))return;
    accessoryCatalog=result.data;
    currentUserAccount.accessories=accessoryCatalog.filter(item=>item.owned&&item.equipped);
    currentUserAccount.accessory=currentUserAccount.accessories.find(item=>item.slot==='HEAD')||currentUserAccount.accessories[0]||null;
    renderAccessories();
  }catch(error){showToast(error.message||'Không tải được phụ kiện.','error');}
}
// Mua phụ kiện, có hỏi lại trước khi trừ Xu.
async function purchaseAccessory(id){
  const item=accessoryCatalog.find(row=>row.id===id),token=localStorage.getItem('tok_token');
  if(!item||item.owned||item.status!=='ACTIVE'||!token||accessoryRequestPending)return;
  const agreed=await askConfirm({icon:'🎁',title:`Mua ${item.name}?`,price:Number(item.price_coins),ok:'Mua'});
  if(!agreed||item.owned||accessoryRequestPending||token!==localStorage.getItem('tok_token'))return;
  accessoryRequestPending=true;renderAccessories();
  try{
    const response=await fetch('/api/items/'+encodeURIComponent(id)+'/buy',{method:'POST',headers:{Authorization:'Bearer '+token}}),result=await response.json();
    if(!result.success)throw Error(result.error?.message||'Không mua được phụ kiện.');
    if(token!==localStorage.getItem('tok_token'))return;
    userCoins=result.data.coin_balance;updateCoinsUI();
    showToast('Đã thêm '+item.name+' vào tủ đồ. Bấm "Trang bị ngay" để mặc.','success');
  }catch(error){showToast(error.message||'Chưa lưu được phụ kiện.','error');}
  finally{accessoryRequestPending=false;if(token===localStorage.getItem('tok_token'))await loadRealItems();}
}
