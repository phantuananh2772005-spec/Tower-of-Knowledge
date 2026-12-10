const sparkyWitchHatId = 'sparky_witch_hat';
const sparkyWitchAssets = '/assets/accessories/sparky-witch-v7/';
const sparkyWitchIdle = sparkyWitchAssets + 'sparky-witch-v7.gif';

function createWitchHatIcon() {
  const image = document.createElement('img');
  image.src = sparkyWitchAssets + 'witch-hat-v7.png';
  image.alt = '';
  image.className = 'sparky-witch-item-icon';
  return image;
}

let accessoryCatalog=[];
let accessoryRequestPending=false;
function applyRoomInvitationFromUrl(){
  const url=new URL(location.href),code=(url.searchParams.get('room')||'').toUpperCase();
  if(!/^TOK-[A-Z0-9]{4,12}$/.test(code)||!currentUserAccount?.userId)return;
  navTo('minigame');selectArenaMode('casual');
  const input=document.getElementById('input_casual_room_code');if(input)input.value=code;
  url.searchParams.delete('room');history.replaceState(null,'',url);
  showToast('Đã điền mã '+code+'. Bấm Tham gia để vào phòng của bạn bè.','info');
}
// ---------- Pet accessories ----------
// HEAD items are drawn for one pet (pet_id); AURA items fit every pet. Each pet remembers what it
// wears (worn_by lists the pets wearing an item). Hovering an item in the wardrobe tries it on.
const accessoryHosts=['current-pet-icon-large','hub-pet-avatar','sidebar-pet-avatar','arena-lobby-pet','casual-lobby-pet','my-pet'];
let accessoryPreview=null;

function currentPetServerId(){
  return (typeof allPets!=='undefined'&&allPets.find(p=>p.id===currentEquippedPet?.id)?.serverId)||null;
}
function wornOnCurrentPet(){
  const serverId=currentPetServerId();
  if(accessoryCatalog.length&&serverId)return accessoryCatalog.filter(item=>(item.worn_by||[]).includes(serverId));
  return currentUserAccount?.accessories||[];
}
function itemFitsCurrentPet(item){return !item.pet_id||item.pet_id===currentPetServerId();}
function createAccessoryIcon(item){
  if(item.id===sparkyWitchHatId)return createWitchHatIcon();
  const swatch=document.createElement('span');
  swatch.className='acc-swatch';swatch.setAttribute('aria-hidden','true');
  if(item.slot==='AURA'){const layer=document.createElement('span');layer.className='pet-aura-layer pet-aura--'+item.id;swatch.appendChild(layer);}
  const dot=document.createElement('span');dot.className='acc-swatch-pet';dot.textContent='🐾';swatch.appendChild(dot);
  return swatch;
}

function applyAccessoryVisuals(){
  const worn=wornOnCurrentPet().filter(item=>item.status==='ACTIVE');
  const bySlot={HEAD:worn.find(item=>item.slot==='HEAD')||null,AURA:worn.find(item=>item.slot==='AURA')||null};
  if(accessoryPreview&&itemFitsCurrentPet(accessoryPreview))bySlot[accessoryPreview.slot]=accessoryPreview;
  const head=bySlot.HEAD,aura=bySlot.AURA;
  const sparkyWearsHat=head?.id===sparkyWitchHatId&&currentEquippedPet?.id==='dragon';
  const portrait=document.querySelector('#current-pet-icon-large > img');
  if(portrait){
    if(sparkyWearsHat){
      if(!portrait.dataset.originalPetImage){
        portrait.dataset.originalPetImage=portrait.getAttribute('src');
        portrait.src=sparkyWitchIdle;portrait.classList.add('sparky-witch-idle');
      }
    }else if(portrait.dataset.originalPetImage){
      portrait.src=portrait.dataset.originalPetImage;delete portrait.dataset.originalPetImage;
      portrait.classList.remove('sparky-witch-idle');
    }
  }
  for(const id of accessoryHosts){
    const host=document.getElementById(id);if(!host)continue;
    host.querySelectorAll(':scope > .pet-accessory-badge, :scope > .pet-aura-layer').forEach(el=>el.remove());
    host.classList.toggle('has-pet-aura',Boolean(aura));
    if(!head&&!aura)continue;
    if(getComputedStyle(host).position==='static')host.style.position='relative';
    if(aura){const layer=document.createElement('span');layer.className='pet-aura-layer pet-aura--'+aura.id;layer.setAttribute('aria-hidden','true');host.prepend(layer);}
    if(!head||id==='current-pet-icon-large'&&sparkyWearsHat)continue;
    if(head.id===sparkyWitchHatId){
      if(!sparkyWearsHat)continue;
      const hat=createWitchHatIcon();hat.classList.add('pet-accessory-badge','sparky-witch-badge');hat.alt=head.name;host.appendChild(hat);
      continue;
    }
    const badge=document.createElement('span');badge.className='pet-accessory-badge';badge.textContent='✨';
    badge.title='Phụ kiện: '+head.name;badge.setAttribute('aria-label','Phụ kiện: '+head.name);host.appendChild(badge);
  }
}

function itemState(item){
  const serverId=currentPetServerId();
  const target=item.pet_id||serverId;
  const wornHere=(item.worn_by||[]).includes(target);
  if(item.status!=='ACTIVE')return{kind:'locked',label:'Tạm khóa'};
  if(item.owned)return wornHere?{kind:'worn',label:'Đang dùng'}:{kind:'owned',label:'Trang bị ngay'};
  if(!item.pet_owned)return{kind:'needs-pet',label:'Cần '+item.pet_name};
  if(item.minimum_level>Number(currentUserAccount.level||1))return{kind:'level',label:'Cấp '+item.minimum_level};
  return{kind:'buy',label:item.price_coins+' Xu'};
}

function renderShopItems(){
  const grid=document.getElementById('shop-items-grid');if(!grid)return;
  grid.replaceChildren();
  for(const item of accessoryCatalog){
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

function renderWardrobe(){
  const grid=document.getElementById('pet-wardrobe-grid');if(!grid)return;
  const petName=document.getElementById('wardrobe-pet-name');if(petName)petName.textContent=currentEquippedPet?.name||'linh vật';
  const items=accessoryCatalog.filter(item=>item.status==='ACTIVE'&&itemFitsCurrentPet(item));
  const count=document.getElementById('wardrobe-count');
  if(count)count.textContent=items.filter(item=>item.owned).length+'/'+items.length+' đã mở';
  grid.replaceChildren();
  if(!items.length){const empty=document.createElement('p');empty.className='wardrobe-empty';empty.textContent='Chưa có món đồ nào cho linh vật này.';grid.appendChild(empty);return;}
  for(const item of items){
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
      showShopItem(item.id);
    };
    grid.appendChild(tile);
  }
}

function showShopItem(id){
  if(window.SidebarNavigation?.openShop)SidebarNavigation.openShop('shop-accessories');else navTo('shop');
  setTimeout(()=>{const card=document.querySelector('#shop-items-grid [data-item-id="'+CSS.escape(id)+'"]');if(!card)return;
    card.classList.remove('is-spotlit');void card.offsetWidth;card.classList.add('is-spotlit');},450);
}

// Pet changes refresh the wardrobe and any shop cards already on screen; renderAccessories draws the shop.
function renderAccessoryOverlays(){
  applyAccessoryVisuals();renderWardrobe();
  if(document.getElementById('shop-items-grid')?.childElementCount)renderShopItems();
}
function renderAccessories(){renderShopItems();applyAccessoryVisuals();renderWardrobe();}

async function sendEquip(body,token=localStorage.getItem('tok_token')){
  const response=await fetch('/api/items/equipped',{method:'PUT',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)}),result=await response.json();
  if(!result.success)throw Error(result.error?.message||'Không trang bị được phụ kiện.');
  return result.data;
}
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
async function removeAccessory(slot=null){
  const token=localStorage.getItem('tok_token');
  if(!token||accessoryRequestPending)return;
  accessoryRequestPending=true;renderAccessories();
  try{await sendEquip({accessory_id:null,slot,pet_id:currentPetServerId()},token);showToast('Đã tháo phụ kiện.','success');}
  catch(error){showToast(error.message||'Không tháo được phụ kiện.','error');}
  finally{accessoryRequestPending=false;if(token===localStorage.getItem('tok_token'))await loadRealItems();}
}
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
async function purchaseAccessory(id){
  const item=accessoryCatalog.find(row=>row.id===id),token=localStorage.getItem('tok_token');
  if(!item||item.owned||item.status!=='ACTIVE'||!token||accessoryRequestPending)return;
  if(!confirm(`Mua ${item.name} với ${item.price_coins} Xu?`))return;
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
