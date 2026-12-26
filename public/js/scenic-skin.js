// Giao diện minh họa mặc định (cảnh bầu trời) khi không dùng chủ đề đã mua.
(()=>{'use strict';
const root=document.documentElement;
const palette=['#f2f9fe','#ffffff','#d0e3f2','#1b2f4b'];
root.dataset.scenicTheme='sky';
['--scene-bg','--scene-paper','--scene-border','--scene-ink'].forEach((key,i)=>root.style.setProperty(key,palette[i]));
// Biểu tượng chức năng và menu dùng bộ hình chuẩn.
const icons=()=>document.querySelectorAll('img[data-seasonal-icon]').forEach(img=>{if(img.getAttribute('src')!==img.dataset.seasonalSource)img.src=img.dataset.seasonalSource});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',icons,{once:true});else icons();
})();
