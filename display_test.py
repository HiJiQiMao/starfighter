"""Switch renderers without navigating or writing classroom data to browser storage."""
import sys
from preview import sync_playwright,url,out
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome' if '--chrome' in sys.argv else 'msedge',headless=True,args=['--mute-audio','--enable-unsafe-swiftshader'])
 p=b.new_page(viewport={'width':1280,'height':768},offline=True,has_touch=True)
 errors=[];navigations=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('framenavigated',lambda f:navigations.append(f.url[:5]));p.set_default_timeout(18000)
 p.goto(url)
 # Old GPU contexts must be collectible even when the page and roster stay open.
 # Keep only weak references. Collect outside the answer timer, after the last swap.
 cdp=p.context.new_cdp_session(p)
 cdp.send('HeapProfiler.enable')
 p.evaluate("""()=>{
   window.retired=[];
   window.watchDisplayForTest=()=>{
     const canvas=document.getElementById('world'),gl=canvas.getContext('webgl2');
     if(!gl) throw Error('Expected a live WebGL display');
     retired.push([new WeakRef(canvas),new WeakRef(gl)]);
   };
 }""")
 def hit(sel):p.locator(sel).first.click()
 try:
  hit('#bankBtn');hit('#modalActions .gold');p.locator('#fileBank').set_input_files({'name':'test.csv','mimeType':'text/csv','buffer':'题目,正确答案,干扰项1\n自拟临时题目,星球,地壳'.encode()})
  p.wait_for_function("()=>!document.querySelector('#modalActions .gold').disabled");hit('#modalActions .gold')
  hit('#moreBtn');hit('[data-mode=relay]');hit('#importRoster');p.locator('#groupsCount').select_option('2');p.locator('#namesPaste').fill('模拟甲\n模拟乙\n模拟丙\n模拟丁');hit('#shuffleNames');hit('#modalActions .gold');hit('#closeBtn');hit('#closeBtn')
  for i in range(6):
   if i%2==0:p.evaluate('watchDisplayForTest()')
   hit('#guide');hit('#changeRenderer');p.locator('#home').wait_for();p.wait_for_timeout(280)
   assert p.locator('#subjectTitle').text_content()=='我的题库'
   assert p.evaluate("!!document.getElementById('world').getContext('webgl2')")==bool(i%2)
  assert len(navigations)==1
  hit('#moreBtn');hit('[data-mode=relay]');assert p.locator('#clearRoster').count()==1;assert p.locator('#rounds').input_value()=='2';hit('#modalActions .gold');p.locator('#challenge').wait_for();assert '模拟' in p.locator('.lock b').inner_text();assert '自拟临时题目' in p.locator('#task').inner_text();p.evaluate("watchDisplayForTest();document.getElementById('world').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()")
  p.locator('#fallbackMsg').wait_for();p.get_by_text('继续飞行').click();assert p.evaluate("!!document.getElementById('world').getContext('2d')");assert '模拟' in p.locator('.lock b').inner_text();p.locator('[data-answer]').first.tap();p.locator('.yes').first.wait_for();assert '模拟' not in p.evaluate('JSON.stringify(localStorage)') and '自拟临时题目' not in p.evaluate('JSON.stringify(localStorage)')
  for _ in range(4):
   p.wait_for_timeout(150)
   cdp.send('HeapProfiler.collectGarbage')
   alive=p.evaluate('retired.map(pair=>pair.map(ref=>!!ref.deref()))')
   if not any(any(pair) for pair in alive): break
  assert alive==[[False,False]]*4,('Detached canvases or WebGL contexts still retained',alive)
  print('PASS reclaimed three retired 3D displays and one lost WebGL context')
  assert not errors,errors;print('Kept roster and questions through six display changes, class GPU loss and answer. No reload or storage leak.')
 except Exception:
  print(errors,p.locator('body').inner_text()[-240:]);p.screenshot(path=out/'renderer-failure.jpg');raise
 finally:b.close()
