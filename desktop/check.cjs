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
  // Test the packaged UI in its isolated, ephemeral check partition. Do not
  // write any class, bank or score data into the portable application folder.
  const el=q=>document.querySelector(q);
  const touch=q=>{
    const t=el(q);
    if(!t||t.disabled||t.closest('[hidden]'))throw Error('Unavailable control '+q);
    t.click();
  };
  for(const id of ['#quickDuel','#quickTeam','#quickVoyage','#fleetBtn','#moreBtn','#teacherBtn']){
    if(!el(id)?.getBoundingClientRect().width)throw Error('Missing shortcut '+id);
  }
  touch('#quickDuel');touch('[data-quick-mode=coop]');
  if(!el('#quickPace')?.checked||!el('#originalOptions')?.checked)throw Error('Patrol setup');
  touch('#closeBtn');touch('#quickTeam');touch('[data-quick-mode=relay]');
  if(!el('[data-groups="4"]'))throw Error('Team setup');
  touch('#closeBtn');touch('#quickVoyage');
  if(document.querySelectorAll('.starNode').length!==10 || el('#starSector')?.options.length!==10)throw Error('Star chart');
  touch('[data-stage="1"]');touch('[data-voyage=rush]');touch('#starLaunch');
  if(el('#flight').hidden || !el('#home').hidden || !el('#modal').hidden || el('#app').dataset.sector!=='0')throw Error('Launch');
  touch('#pauseBtn');
  if(el('#modal').hidden || !el('#title').textContent.includes('暂停'))throw Error('Pause');
  touch('#modalActions .gold');
  if(!el('#modal').hidden || el('#flight').hidden)throw Error('Resume');
  return {title:document.title,canvas:[canvas.width,canvas.height],launch:launch.textContent.trim(),music:before,quick:true,stages:100,pause:true};
 })()`);
 const version=require('./package.json').version.split('.').slice(0,2).join('.');
 if(result.title!=='星穹战机 '+version)throw Error('Desktop game version mismatch');
 console.log('NOVA_SUNCHASE_OK',JSON.stringify(result));
};
