// The default illustrated look (sky scene) used when no purchased UI theme is worn.
// The old holiday variants and their picker were removed: purchasable UI themes (js/ui-themes.js) replace them.
(()=>{'use strict';
const root=document.documentElement,dir='/assets/scenic/sky-v1/';
const palette=['#f3f6ee','#fbfcf3','#d6ddc5','#183e35'];
root.dataset.scenicTheme='sky';
['--scene-bg','--scene-paper','--scene-border','--scene-ink'].forEach((key,i)=>root.style.setProperty(key,palette[i]));
const image=name=>`image-set(url("${dir+name}.avif") type("image/avif"),url("${dir+name}.webp") type("image/webp"))`;
const vars={'--scene-header-pc':image('header-1440'),'--scene-header-mobile':image('header-640'),'--scene-sidebar':image('sidebar-320'),'--scene-frame':`url("${dir}frame-640.webp")`,'--scene-corner':`url("${dir}corner-mobile.webp")`,'--scene-book':`url("${dir}book-mobile.webp")`};
Object.entries(vars).forEach(([key,value])=>root.style.setProperty(key,value));
// Function and navigation icons use their standard art.
const icons=()=>document.querySelectorAll('img[data-seasonal-icon]').forEach(img=>{if(img.getAttribute('src')!==img.dataset.seasonalSource)img.src=img.dataset.seasonalSource});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',icons,{once:true});else icons();
})();
