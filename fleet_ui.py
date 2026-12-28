"""Only synthetic student IDs. Exercise hangar actions on an unmodified standalone page."""
from pathlib import Path
import argparse,json,tempfile,csv
from playwright.sync_api import sync_playwright
from ui_clock import clock,answers
root=Path(__file__).resolve().parent
ap=argparse.ArgumentParser();ap.add_argument('--gpu',action='store_true');ap.add_argument('--chrome',action='store_true');ap.add_argument('--html',type=Path,default=root/'星穹战机 3.0.html');args=ap.parse_args()
(root/'test-out').mkdir(exist_ok=True)
out=Path(tempfile.mkdtemp(dir=root/'test-out',prefix='hangar-'));print('Evidence',out,flush=True)
helpers=r'''
window.fleet=()=>JSON.parse(localStorage.getItem('nova.sunchase4.savedClasses.v1')).classes;
window.pilots=()=>fleet()[0].hangar.pilots;
window.pick=(sel,value)=>{let e=el(sel);e.value=value;if(e.value!==value)throw Error('option '+sel+' '+value);e.dispatchEvent(new Event('change',{bubbles:true}))};
window.fillText=(sel,v)=>{let e=el(sel);e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))};
window.gold=()=>ui('#modalActions .gold');
window.selectStudent=no=>{pick('#studentPilot',no);gold();advance()};
window.bindPair=(mode='duel')=>{begin(mode);if(!el('#autoPatrol').checked)ui('#autoPatrol');ui('[data-seat="0"]');selectStudent('ID01');ui('[data-seat="1"]');if([...el('#studentPilot').options].some(o=>o.value==='ID01'))throw Error('repeated seat');selectStudent('ID02');pick('#rounds','4');advance()};
window.lock=(...ok)=>{
  challengeNow();
  const buttons=[...document.querySelectorAll('#answerGrid .lock')].map((card,i)=>{
    const value=correct[(card.querySelector('.sideQuestion') || el('#task')).textContent];if(!value)throw Error('no answer');
    return [...card.querySelectorAll('button')].find(e=>(e.querySelector('span')?.textContent===value)===ok[i]);
  });
  for(const b of buttons){if(!b||b.disabled)throw Error('bad answer');b.click();}advance();
};
window.reportNow=()=>until(()=>!!el('#refit')||!el('#modal').hidden,140);
window.craftRows=()=>pilots().map(p=>[p.no,p.owned.length,p.correct,p.played,p.wins,!!p.pending]);
window.policy=(mode,count='2',floor=false)=>{ui('#setupRewards');pick('#rewardMode',mode);pick('#rewardCount',count);el('#rewardFloor').checked=floor;gold()};
'''
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome' if args.chrome else 'msedge',headless=True,args=['--mute-audio','--enable-unsafe-swiftshader']+([] if args.gpu else ['--disable-webgl']))
 p=b.new_page(offline=True,has_touch=True,viewport={'width':1366,'height':768},accept_downloads=True)
 p.set_default_timeout(9500);errors=[]
 p.on('dialog',lambda d:d.accept());p.on('pageerror',lambda e:errors.append(str(e)[:500]));p.on('console',lambda e:errors.append(e.text[:300]) if e.type=='error' else None)
 p.on('request',lambda r:errors.append(r.url[:64]) if r.url.startswith(('http:','https:')) else None)
 p.add_init_script(clock+'\nwindow.correct='+json.dumps(answers)+';\n'+helpers+"\nlocalStorage.setItem('nova.sunchase4.light','"+json.dumps(not args.gpu)+"');")
 run=p.evaluate
 def snap(name):
  run('advance(2,16)');p.screenshot(path=out/(name+'.jpg'),quality=92,animations='disabled')
 def download(sel,name):
  with p.expect_download() as e:run('s=>ui(s)',sel)
  file=out/name;e.value.save_as(file);return file
 def reload():
  p.goto(args.html.resolve().as_uri());p.reload();run('document.fonts.ready.then(()=>advance(9))');assert run("!!el('#world').getContext('webgl2')")==args.gpu
 def validate(sizes,tag):
  for w,h in sizes:
   p.set_viewport_size(dict(width=w,height=h));p.wait_for_timeout(55);run('advance(2)')
   over=run('''()=>[...document.querySelectorAll('#body,.refitBench,#refit,#refitList,#refit>header,#refit>footer,.pilotPicker,.pilotTable,.rewardOptions,.numberList')].filter(e=>e.clientWidth>0 && (e.scrollWidth>e.clientWidth+3||e.getBoundingClientRect().right>innerWidth+3||e.getBoundingClientRect().left< -3)).map(e=>[e.id||e.className,e.scrollWidth,e.clientWidth])''')
   snap(f'{tag}-{w}');assert not over,(tag,w,over)
 sizes=[(320,568),(390,844),(1024,600),(1366,768)]
 try:
  reload();p.locator('#fleetBtn').tap();p.locator('#studentFree').tap();run("advance(3);ui('[data-airframe=\"2\"]'); for(let j=0;j<5;j++){ui('[data-mount=\"'+j+'\"]');ui('[data-component=\"'+(11+j)+'\"]')} advance(6)")
  assert run("el('#refitShip').textContent.includes('白隼') && el('#world').dataset.preview==='6' && !el('#saveAircraft')")
  validate(sizes,'trial');run("ui('#refitLarger');advance();ui('#refitReset');ui('#refitClose');advance()")
  assert run("!localStorage.getItem('nova.sunchase4.savedClasses.v1') && !el('#world').dataset.preview && !el('#world').previewGear && el('#app').dataset.hero==='0'")
  run(r"""ui('#teacherBtn');ui('#lessonRoster');pick('#deskCount','2');fillText('#deskPaste','私测甲\tID01\n私测乙\tID02\n私测丙\n私测丁');ui('#deskOrder');ui('#classNumbers');ui('#fillNumbers');""")
  snap('identity');run("ui('#acceptNumbers');fillText('#classTitle','私测班');ui('#classSave')")
  assert run('pilots().length===4&&pilots().every(p=>p.craft===0&&!p.owned.length&&!p.gear.some(Boolean))')
  run("ui('#classAdjust');for(const e of document.querySelectorAll('[data-group]'))e.value=e.value.replace('私测甲','测试改名');ui('#classApply');ui('#classSave');gold();ui('#rewardRules')")
  assert run("pilots().find(p=>p.no==='ID01').name")== '测试改名'
  snap('policy');run("pick('#rewardCount','3');gold();ui('#modalActions button');ui('#fleetBtn')")
  snap('picker');run("selectStudent('ID01');advance()")
  assert run("el('[data-airframe=\"1\"]').disabled && el('[data-component=\"1\"]').disabled")
  snap('basic');run("ui('#refitClose');bindPair()")
  assert run("el('#chooseShips').textContent.includes('测试改名') && el('#chooseShips').textContent.includes('私测乙')")
  snap('identical');run("policy('finish','2',true);gold();challengeNow();advance(2)")
  assert run("[...document.querySelectorAll('#sides .side span')].filter(e=>e.textContent.includes('赤霄')).length")==2
  snap('duel');run("lock(true,true);lock(true,false);lock(true,false);lock(true,false);reportNow()")
  assert run("el('#refitTimer').textContent==='30 s'&& !el('#refit').textContent.includes('测试改名') && el('#refit').dataset.load==='crate'")
  assert run("pilots().find(p=>p.no==='ID02').owned.length===1")
  run("ui('#refitPause');advance(315);ui('#refitLarger');advance()")
  assert run("el('#refitTimer').textContent==='30 s'")
  validate(sizes,'victory');run("ui('#refitPause');ui('[data-component][aria-pressed=true]');advance(5)")
  assert run("el('#wearCrate').disabled");run("ui('[data-component][aria-pressed=false]');advance(299)")
  assert run("!el('#refit') && pilots().find(p=>p.no==='ID01').owned.length===2 && pilots().find(p=>p.no==='ID01').gear.filter(Boolean).length===2")
  print('PASS trial separation, new and renamed pilots, locked gear, identical airframe, loser floor, pause and 30 seconds',flush=True)
  run("gold();lock(true,true);lock(true,false);lock(true,false);lock(true,false);reportNow();advance()")
  before=run("pilots().find(p=>p.no==='ID01').gear");run("ui('#bankCrate');advance()")
  assert run("pilots().find(p=>p.no==='ID01').gear")==before
  assert run("pilots().find(p=>p.no==='ID01').owned.length===4 && pilots().find(p=>p.no==='ID01').wins===2")
  run("homeNow();ui('#fleetBtn');selectStudent('ID01');ui('[data-airframe=\"2\"]');for(let j=0;j<5;j++){ui('[data-mount=\"'+j+'\"]');el('[data-component]:not(:disabled):not([data-component=\"0\"])')?.click()}advance(4)")
  snap('modified');run("ui('#saveAircraft');advance()")
  assert run("pilots().find(p=>p.no==='ID01').craft===2")
  reload();run("ui('#teacherBtn');ui('#leagueBtn');ui('[data-league=power]')")
  validate(sizes,'podium');assert run("document.querySelectorAll('[data-podium]').length===3 && el('.podium b').textContent==='测试改名'")
  score=download('#modalActions .gold','ranking.csv');data=list(csv.reader(score.read_text('utf-8-sig').splitlines()));assert len(data)==5 and data[1][1]=='测试改名' and 'ID01' not in str(data)
  run("ui('[data-podium=\"0\"]');advance(6)");snap('podiumShip');assert run("el('#refitShip').textContent.includes('白隼')&&!el('#saveAircraft')")
  run("ui('#refitClose');ui('[data-league=ace]');ui('#modalActions button');ui('#lessonRoster')")
  exporting=download('#classExport','public.json').read_text('utf8');assert 'hangar' not in exporting and 'ID01' not in exporting
  private=download('#backupFleet','private.json');assert 'ID01' in private.read_text('utf8')
  p.locator('#restoreFleet').set_input_files(private);p.wait_for_function('fleet().length===2',polling=50);assert run("fleet()[0].hangar.uid!==fleet()[1].hangar.uid && JSON.stringify(fleet()[0].hangar.pilots)===JSON.stringify(fleet()[1].hangar.pilots)")
  run("ui('#closeBtn');ui('#modalActions button');advance();bindPair();policy('choose');gold();lock(true,true);advance();")
  snap('field');assert run("el('#refitTimer').textContent==='8 s'&&document.querySelectorAll('[data-hand]').length===2")
  run("ui('[data-hand=\"0\"] button');advance(40);ui('[data-hand=\"1\"] button');advance(3);lock(true,true);advance(82)")
  assert run("!el('#refit') && pilots().find(p=>p.no==='ID01').owned.length===6")
  run("lock(false,false);lock(false,false);reportNow();homeNow();bindPair();policy('instant');gold();lock(true,false)")
  assert run("!el('#refit') && pilots().find(p=>p.no==='ID01').owned.length===7")
  run('finishNow();homeNow();advance()');print('PASS skip, change craft, reload, two rankings, CSV, public classes, private recovery, B field simultaneous + timeout, B instant',flush=True)
  run("ui('#teacherBtn');ui('[data-template=raid]');ui('#rewardRules');pick('#rewardMode','finish');gold();ui('#lessonRoster');pick('#classPicker','0');gold();gold();advance();")
  initial=run('pilots().map(p=>p.owned.length)');run("for(let i=0;i<4;i++)lock(true);reportNow();advance()")
  assert run("el('#refitTitle').textContent.includes('MVP') && !/私测|测试改名|ID01/.test(el('#app').innerText)")
  snap('mvp');run("ui('#wearCrate');advance();")
  assert run("el('.fleetResult').textContent.includes('全班盲盒') && !/私测|测试改名|ID01/.test(el('#app').innerText)")
  result=run('pilots().map(p=>p.owned.length)');changes=[v-w for v,w in zip(result,initial)];assert sorted(changes)==[1,1,1,2],changes
  run("homeNow();ui('#moreBtn');ui('#openVoyage');ui('#starStudent');selectStudent('ID01');ui('[data-stage=\"1\"]');ui('[data-voyage=rush]');ui('#starLaunch');advance(21)")
  assert run("el('#tier').textContent.includes('Lv.') && !el('#tier').textContent.startsWith('Lv.1')")
  snap('solo');run("for(let n=0;n<840&&!el('#refit')&&el('#modal').hidden;n++){if(el('#skill').classList.contains('ready'))ui('#skill');advance()}")
  assert run("el('#refitTitle')?.textContent.includes('远征')"),run("el('#title').innerText")
  reload();run("ui('#fleetBtn');selectStudent('ID01');advance()")
  assert run("el('#refit').dataset.load==='crate'");run("ui('#bankCrate');advance()")
  assert run("el('#refit').dataset.load==='personal' && !pilots().find(p=>p.no==='ID01').pending")
  run("ui('#refitClose');advance()")
  assert not errors,errors
  print('PASS whole class raid, MVP anonymity, voyage from saved fighter, interrupted award recovery, no page errors or external requests',flush=True)
  # Corrupt or concurrently changed original records must remain intact.
  run("ui('#fleetBtn');selectStudent('ID01');advance();localStorage.setItem('nova.sunchase4.savedClasses.v1','{broken');ui('#saveAircraft')")
  assert run("!el('#refitAlert').hidden && el('#refitAlert').textContent.includes('另一窗口')")
  reload();run("ui('#teacherBtn');ui('#lessonRoster');pick('#deskCount','2');fillText('#deskPaste','学生壹\\n学生贰');ui('#deskOrder');fillText('#classTitle','新班');ui('#classSave')")
  assert run("el('#deskError').textContent.includes('暂停写入')&&localStorage.getItem('nova.sunchase4.savedClasses.v1')==='{broken'")
  assert not errors,errors
  print('PASS concurrent edits and damaged local data cannot be overwritten',flush=True)
 except Exception:
  print('Issues',errors,run("[el('#title').innerText,el('#refitTitle')?.textContent,el('#deskError')?.textContent,el('#setupError')?.textContent,el('#app').innerText.slice(0,480)]"),flush=True)
  p.screenshot(path=out/'failure.jpg');raise
 finally:b.close()
