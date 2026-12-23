// Self-contained hand-off to the game's validated classroom configuration.
(() => {
  const {docs,files,stages,title:activity}=/*DATA*/;
  const screen=/*BRIEFING*/;
  let kind=0,station=0;
  const entry=$('teacherBtn');
  entry.lastChild.textContent='云港课堂';entry.onclick=brief;
  function back(){hide();entry.focus({preventScroll:true});}
  function enter(edit){
    const open=()=>classroom.openExample(docs[kind],edit);
    if (!classroom.hasDraft()) {open();return;}
    show('CLASSROOM  /  HANDOVER','重新载入云港任务？','<p>将替换本页当前的备课和上次复盘。本页课堂档案里的配置会保留。请先导出要保存的成绩。</p>',
      [['取消',brief],['查看当前备课',()=>classroom.prepare()],['重新载入',open,true]],brief);
    $('modalActions').firstElementChild.focus({preventScroll:true});
  }
  function brief(){
    show('NOVA  /  CLOUDPORT',activity,screen,[],back);
    const art=$('airIllustration'),flagCanvas=$('airFlag');
    flag(flagCanvas.getContext('2d'),0,0,150);
    $('airJet').src=vehicleAssets['hero'+pilot+'1'];
    const modes=Array.from(document.querySelectorAll('#airMode [data-session]'));
    const steps=Array.from(document.querySelectorAll('#airPath [data-step]'));
    function action(n,focus=false){
      kind=n;
      modes.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===kind)));
      $('airStats').textContent=kind?'每题 30 秒　·　老师发题并揭晓':'每题 14 秒　·　预计 4 分 46 秒';
      $('airCue').textContent=kind?'按回车发题、揭晓和继续。下一题仍由老师发出。':'四组轮答，每组四题。按 B 停表讨论，按 T 暂停。';
      $('airStartText').textContent=kind?'开始带练':'开始上课';
      $('airSave').title=files[n];
      if(focus)modes[kind].focus({preventScroll:true});
    }
    function stationAt(n,focus=false){
      station=(n+4)%4;
      const item=stages[station];
      steps.forEach((b,i)=>{b.setAttribute('aria-pressed',String(i===station));b.tabIndex=i===station?0:-1;});
      $('airStationIndex').textContent='0'+(station+1)+' / 04';
      $('airFocus').textContent=item.focus;
      $('airHint').textContent=item.hint;
      art.dataset.place=String(station);
      if(focus)steps[station].focus();
    }
    for(const [i,b] of modes.entries())b.onclick=()=>action(i);
    for(const [i,b] of steps.entries())b.onclick=()=>stationAt(i);
    $('airPath').onkeydown=e=>{
      if(!['Home','End','ArrowRight','ArrowLeft'].includes(e.key))return;
      e.preventDefault();e.stopPropagation();stationAt(e.key==='Home'?0:e.key==='End'?3:station+(e.key==='ArrowRight'?1:-1),true);
    };
    $('airMode').onkeydown=e=>{if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();e.stopPropagation();action(1-kind,true);}};
    $('airStart').onclick=()=>enter(false);
    $('airAdjust').onclick=()=>enter(true);
    $('airNormal').onclick=back;
    $('airDesk').onclick=()=>classroom.prepare();
    $('airSound').onclick=()=>{$('audio').onclick();voice();};
    $('airFull').hidden=!document.fullscreenEnabled;
    $('airFull').onclick=()=>$('fullBtn').onclick();
    function voice(){
      $('airSound').setAttribute('aria-pressed',String(sound));$('airSound').setAttribute('aria-label',sound?'关闭声音':'开启声音');
      $('airSound').querySelector('use').setAttribute('href',sound?'#sound':'#mute');
    }
    $('airSave').onclick=()=>{
      const href=URL.createObjectURL(new Blob([docs[kind]],{type:'application/json;charset=utf-8'}));
      const link=document.createElement('a');link.href=href;link.download=files[kind];link.click();setTimeout(()=>URL.revokeObjectURL(href),12000);
      $('airCue').textContent='课例可导入原版的「教师中心 → 课堂档案」。';
    };
    voice();action(kind);stationAt(station);
    $('airBrief').focus({preventScroll:true});
  }
  brief();
})();
