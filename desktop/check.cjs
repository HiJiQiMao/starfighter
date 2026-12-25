'use strict';
module.exports=async function check(win){
 const page=win.webContents;
 await new Promise(resolve=>setTimeout(resolve,450));
 const result=await page.executeJavaScript(`(()=>{
  if(!window.starfighterBanks || typeof window.starfighterBanks.read()!=='string')throw Error('portable storage unavailable');
  if(!window.starfighterClasses || typeof window.starfighterClasses.read()!=='string')throw Error('class storage unavailable');
  const canvas=document.querySelector('#world');
  const launch=document.querySelector('#launchBtn');
  const music=document.querySelector('#musicBtn');
  if(!canvas||canvas.tagName!=='CANVAS')throw Error('world canvas missing');
  if(!launch||!music)throw Error('home controls missing');
  if(document.querySelectorAll('#app button').length<8)throw Error('home controls incomplete');
  const before=music.getAttribute('aria-pressed');music.click();
  const after=music.getAttribute('aria-pressed');music.click();
  if(before===after||music.getAttribute('aria-pressed')!==before)throw Error('music toggle');
  return {title:document.title,canvas:[canvas.width,canvas.height],launch:launch.textContent.trim(),music:before};
 })()`);
 const version=require('./package.json').version.split('.').slice(0,2).join('.');
 if(result.title!=='星穹战机 '+version)throw Error('Desktop game version mismatch');
 console.log('NOVA_SUNCHASE_OK',JSON.stringify(result));
};
