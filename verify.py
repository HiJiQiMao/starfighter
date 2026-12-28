from preview import sync_playwright, url, out, pathlib
import json,sys,time,traceback
from pathlib import Path
answers={r[0]:r[1] for _,rows in json.loads(Path('art/questions.json').read_text('utf-8-sig')) for r in rows}
fast='--fast' in sys.argv
light='--light' in sys.argv
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge',headless=True,args=['--mute-audio','--disable-webgl' if light else '--enable-unsafe-swiftshader']);p=b.new_page(viewport={'width':1280,'height':768},offline=True,has_touch=True,accept_downloads=True)
 p.set_default_timeout(12000);errors=[];external=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r:external.append(r.url[:70]) if r.url.startswith(('http:','https:')) else None)
 if fast:p.add_init_script('''(()=>{let t=performance.now(),frame=-1;const req=window.requestAnimationFrame.bind(window);Object.defineProperty(performance,'now',{value:()=>t});window.requestAnimationFrame=fn=>req(stamp=>{if(frame!==stamp){frame=stamp;t+=98}fn(t)})})()''')
 p.goto(url);p.wait_for_timeout(600)
 assert p.evaluate("!!document.getElementById('world').getContext('webgl2')") != light, 'Unexpected renderer'
 def see(n):
  if not fast:p.wait_for_timeout(360);p.screenshot(path=out/(n+('-light' if light else '')+'.jpg'),quality=93)
  print(n,errors[:1],flush=True);assert not errors
 def hit(x):p.locator(x).first.click()
 def openmode(k):hit('#moreBtn');hit('[data-mode='+k+']')
 def pauseleave():
  p.keyboard.press('Escape');assert '暂停' in p.locator('#title').inner_text();hit('#modalActions button');p.get_by_text('首页',exact=True).click()
 try:
  hit('#moreBtn');see('modes');hit('#closeBtn');hit('#extraMenu summary');hit('#evoBtn');see('tech');hit('[data-form="6"]')
  p.wait_for_timeout(350);see('showroom');hit('#galleryPilot');hit('#prevForm');see('ship5');hit('#exitGallery')
  hit('#closeBtn');openmode('expedition');see('routeMap');assert p.locator('.node:disabled').count()==5;hit('.node');hit('#modalActions .gold');p.wait_for_timeout(550);pauseleave()
  openmode('survival');p.wait_for_timeout(550);assert '生存' in p.locator('#distance').inner_text();pauseleave()
  for k in ['duel','coop','relay','raid']:
   pair=k in ['duel','coop'];openmode(k);see(k+'-setup');assert p.evaluate("[...document.images].every(i=>i.src.startsWith('data:'))");p.locator('#rounds').select_option('4' if pair else '1')
   if pair:
    seen=set()
    for turn in range(6):
     pairNames=tuple(t.split(' · ')[-1] for t in p.locator('#chooseShips b').all_text_contents());assert len(set(pairNames))==2;seen.add(pairNames)
     hit('[data-switch-pilot="%d"]'%(turn%2))
    assert len(seen)==6;hit('[data-switch-pilot="1"]');see(k+'-roster')
   if not pair:p.locator('#roster').fill('金鹏队，云雀队');
   hit('#modalActions .gold');p.wait_for_timeout(650);see(k+'-flight');
   if pair:
    p.keyboard.down('KeyA');p.keyboard.down('ArrowRight');p.wait_for_timeout(180);p.keyboard.up('KeyA');p.keyboard.up('ArrowRight')
   counter=0
   while True:
    p.wait_for_function('''()=>!document.querySelector('#modal').hidden||(!document.querySelector('#challenge').hidden&&!document.querySelector('#challenge').classList.contains('reveal'))''',timeout=32000)
    if p.locator('#modal').is_visible():break
    counter+=1;assert counter<7
    def side_correct(side):
     card=p.locator('#answerGrid .lock').nth(side);local=card.locator('.sideQuestion')
     task=(local if local.count() else p.locator('#task')).inner_text()
     return int(card.locator('[data-answer] span').first.inner_text()!=answers[task])
    correct=side_correct(0)
    if counter==1:
     see(k+'-question');p.keyboard.press('Escape');assert '暂停' in p.locator('#title').inner_text();hit('#modalActions .gold')
    if pair:
     p.keyboard.press('KeyD' if correct else 'KeyA')
     p.wait_for_function("()=>document.querySelector('[data-side=\\\"0\\\"]').disabled")
     assert not p.locator('.yes').count();p.keyboard.press('ArrowRight' if side_correct(1)^(k=='duel') else 'ArrowLeft')
    else:p.locator('[data-answer]').nth(correct).tap()
    p.wait_for_function("()=>document.querySelector('#challenge').classList.contains('reveal')");
    if counter==1:see(k+'-reveal')
    if pair and counter==2:
     p.wait_for_function("()=>document.querySelector('#challenge').hidden||!document.querySelector('#modal').hidden");p.keyboard.press('KeyW');p.keyboard.press('ArrowUp')
   print(k,counter,p.locator('#title').inner_text(),flush=True);see(k+'-result');assert counter>=1
   with p.expect_download() as dl:hit('#exportScores')
   assert '正确答案' in Path(dl.value.path()).read_text(encoding='utf-8-sig');p.get_by_text('首页',exact=True).click()
  p.set_viewport_size({'width':390,'height':844});openmode('duel');hit('#modalActions .gold');p.locator('#challenge').wait_for(timeout=24000);see('phone-duel');p.locator('[data-side="0"]').first.tap();p.locator('[data-side="1"]').last.tap();p.wait_for_timeout(140);pauseleave();assert not errors+external,(errors,external)
  print('ALL MODES OK',flush=True)
 except Exception:
  print('FAILED',errors[:2],p.locator('body').inner_text()[-550:],flush=True);p.screenshot(path=out/('ui-error-'+str(light)+'.jpg'));raise
 finally:b.close()
