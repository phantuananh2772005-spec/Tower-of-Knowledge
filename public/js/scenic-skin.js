// The default illustrated look (sky scene) used when no purchased UI theme is worn.
// The old holiday variants and their picker were removed: purchasable UI themes (js/ui-themes.js) replace them.
(()=>{'use strict';
const root=document.documentElement;
const palette=['#fdf6df','#fffdf4','#ecdcae','#3b2f16'];
root.dataset.scenicTheme='sky';
['--scene-bg','--scene-paper','--scene-border','--scene-ink'].forEach((key,i)=>root.style.setProperty(key,palette[i]));
// Function and navigation icons use their standard art.
const icons=()=>document.querySelectorAll('img[data-seasonal-icon]').forEach(img=>{if(img.getAttribute('src')!==img.dataset.seasonalSource)img.src=img.dataset.seasonalSource});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',icons,{once:true});else icons();
})();
