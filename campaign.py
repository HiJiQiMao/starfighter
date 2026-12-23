from preview import sync_playwright, url, out
import sys, json, time
from pathlib import Path
from collections import Counter
accept={r[0]:r[1] for _,rows in json.loads(Path('art/questions.json').read_text('utf-8-sig')) for r in rows}
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge',headless=True,args=['--mute-audio','--disable-webgl' if '--gpu' not in sys.argv else '--enable-unsafe-swiftshader']);p=b.new_page(viewport={'width':1280,'height':768},has_touch=True,offline=True,accept_downloads=True);err=[];ext=[];p.on('pageerror',lambda e:err.append(str(e)));p.on('request',lambda r:ext.append(r.url[:55]) if r.url.startswith(('http:','https:')) else None)
 p.set_default_timeout(18000);p.add_init_script('''(()=>{let t=performance.now();const req=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=fn=>req(()=>fn(t+=96))})()''');p.goto(url)
 assert p.evaluate("!!document.getElementById('world').getContext('webgl2')")==('--gpu' in sys.argv), 'Unexpected renderer'
 def hit(x):p.locator(x).first.click()
 def snap(n):p.screenshot(path=out/(n+'.jpg'),quality=92)
 def back():p.keyboard.press('Escape');hit('#modalActions button');p.get_by_text('首页',exact=True).click()
 def challenge():p.locator('#challenge').wait_for(timeout=25000)
 def fly(which,return_after=None):
  begin=time.monotonic();cnt=0;keep=False;print('start flight',which,flush=True)
  while time.monotonic()-begin<125:
   p.wait_for_timeout(47);status=p.evaluate('''()=>{const e=id=>document.getElementById(id);return {end:!e('modal').hidden,boss:!e('bossBar').hidden,ready:e('charge').innerText==='释放',safe:e('escapeLane').hidden?null:parseFloat(e('escapeLane').style.left),task:!e('prompt').hidden?e('question').textContent:null,ans:e('left').querySelector('span').textContent}}''')
   if status['end']:break
   if status['task']:
    cnt+=1;c=status['ans']==accept[status['task']];hit('#left' if (c if which!='mistake' else not c) else '#right');
    if return_after and cnt>=return_after:return cnt
   elif status['safe']!=None:p.mouse.click(status['safe'],445)
   elif status['boss']:
    p.mouse.click(640,500)
    if not keep:keep=True;snap('map-boss-'+which)
   if status['ready']:p.keyboard.press('Space')
  assert status['end'],(which,'flight timed out',cnt,status)
  print('end flight',which,round(time.monotonic()-begin,1),flush=True)
  assert not err,err[:2];return cnt
 try:
  hit('#moreBtn');hit('[data-mode="expedition"]')
  for i in range(6):
   assert p.locator('.node:enabled').count()>=i+1;hit('[data-mission="%d"]'%i);hit('#modalActions .gold');cnt=fly(str(i));title=p.locator('#title').inner_text();print(i,cnt,title,flush=True);assert cnt==6 and '前哨解放' in title
   p.get_by_text('远征地图',exact=True).click();snap('maps')
  p.reload();hit('#moreBtn');hit('[data-mode="expedition"]');assert p.locator('.node:enabled').count()==6;print('map save',p.locator('#body p').inner_text(),flush=True);hit('#closeBtn');hit('#moreBtn');hit('[data-mode="survival"]');fly('survival');assert p.locator('.gear').count()==3;snap('survive');hit('.gear');assert '第 2 波' in p.locator('#distance').inner_text();back()
  hit('#launchBtn');fly('mistake',1);p.keyboard.press('Escape');hit('#modalActions button');assert p.locator('#againWrong').is_visible()
  if not p.locator('.mistake').first.is_visible():hit('#body details summary')
  p.locator('.mistake').first.wait_for();wrong=p.locator('.mistake').first.inner_text().splitlines()[0];assert wrong in accept
  with p.expect_download() as d:hit('#exportWrong')
  assert wrong in Path(d.value.path()).read_text('utf-8-sig');hit('#againWrong');p.locator('#prompt').wait_for();assert p.locator('#question').inner_text()==wrong;back();print('retry OK',flush=True)
  hit('#moreBtn');hit('[data-mode="relay"]');p.locator('#roster').fill('赤,蓝');p.locator('#rounds').select_option('1');p.locator('#explain').check();hit('#modalActions .gold');challenge();p.keyboard.press('KeyA');p.locator('#explainNext').wait_for();p.wait_for_timeout(1600);assert p.locator('#explainNext').is_visible();snap('lecture');p.keyboard.press('Space');p.locator('#challenge').wait_for(state='hidden');challenge();p.keyboard.press('ArrowRight');hit('#explainNext');assert p.locator('#exportScores').is_visible();p.get_by_text('首页',exact=True).click();print('lecture ok')
  assert not err+ext,(err,ext);print('CAMPAIGN PASS')
 except Exception:
  print('fail',err[:1],p.locator('body').inner_text()[-480:]);snap('campaign-error');raise
 finally:b.close()
