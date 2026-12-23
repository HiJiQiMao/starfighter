from preview import sync_playwright, url, out
from pathlib import Path
import sys
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge',headless=True,args=['--mute-audio','--disable-webgl']);p=b.new_page(viewport={'width':1280,'height':740},offline=True,has_touch=True,accept_downloads=True);errors=[];external=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r:external.append(r.url[:70]) if r.url.startswith(('http:','https:')) else None);p.set_default_timeout(8500);p.goto(url)
 def hit(x):p.locator(x).first.click()
 try:
  assert p.evaluate("typeof XLSX==='undefined' && document.querySelector('#sheetSource').type==='application/json'")
  hit('#bankBtn');assert p.evaluate("typeof XLSX==='undefined'");hit('#modalActions .gold')
  assert p.evaluate("typeof XLSX.read==='function' && !document.querySelector('#sheetSource')")
  print('sheetjs loaded on first import',p.evaluate('XLSX.version'),flush=True)
  with p.expect_download() as file:hit('#template')
  template=Path(file.value.path()).read_bytes()
  def check(name,data,n=None):
   p.locator('#fileBank').set_input_files({'name':name,'mimeType':'application/octet-stream','buffer':data});p.wait_for_function("()=>!document.querySelector('#checkImport').textContent.includes('正在检查')");msg=p.locator('#checkImport').inner_text();print(name,msg[:200],flush=True)
   if n!=None:assert '可用 '+str(n)+' 题' in msg
  check('下载模板.csv',template,3)
  for path in sys.argv[1:]:check(Path(path).name,Path(path).read_bytes())
  check('错误.csv','题目,正确答案,干扰项1\n一次,1,1\n漏题,2,\n'.encode(),0);assert p.locator('#modalActions .gold').is_disabled()
  check('班级.csv','题目,正确答案,干扰项1\n今天几号,11,12\n今天几号,11,12'.encode('gb18030'),1)
  hit('#modalActions .gold');assert p.locator('#subjectTitle').inner_text()=='我的题库';hit('#launchBtn');p.locator('#prompt').wait_for(timeout=16000);assert '今天几号' in p.locator('#question').inner_text();p.keyboard.press('Escape');hit('#modalActions button');p.get_by_text('首页',exact=True).click();p.reload();assert p.locator('#subjectTitle').inner_text()=='全科挑战';assert '今天几号' not in p.evaluate('JSON.stringify(localStorage)')
  assert p.evaluate("typeof XLSX==='undefined'")
  hit('#moreBtn');hit('[data-mode="relay"]');hit('#matchImport');check('test.csv',template,3);hit('#modalActions .gold');assert p.locator('#roster').is_visible();assert '我的题库' in p.locator('#body').inner_text();p.screenshot(path=out/'class-import.jpg',quality=93)
  assert not errors and not external,(errors,external);print('import ok',flush=True)
 except Exception:
  print('FAILED',errors,flush=True);p.screenshot(path=out/'bank-error.jpg');raise
 finally:b.close()
