from preview import sync_playwright, url, out
import base64,sys,random
from pathlib import Path
rng=random.Random(122201)
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge',headless=True,args=['--disable-webgl','--mute-audio']);p=b.new_page(viewport={'width':1366,'height':768},offline=True,has_touch=True,accept_downloads=True);p.set_default_timeout(12500)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.add_init_script('''(()=>{let t=performance.now();const req=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=fn=>req(()=>fn(t+=85))})()''');p.goto(url)
 def hit(x):p.locator(x).first.click()
 def xlsx(rows):return base64.b64decode(p.evaluate('''rows=>{const b=XLSX.utils.book_new();XLSX.utils.book_append_sheet(b,XLSX.utils.aoa_to_sheet(rows),'Sheet1');return XLSX.write(b,{type:'base64',bookType:'xlsx'})}''',rows))
 def table(x,rows):p.locator(x).set_input_files({'name':'课堂测试.xlsx','mimeType':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','buffer':xlsx(rows)})
 def snapshot(n):p.screenshot(path=out/(n+'.jpg'),quality=90)
 try:
  hit('#moreBtn');hit('[data-mode="relay"]');assert p.evaluate("typeof XLSX==='undefined'")
  hit('#importRoster');assert p.evaluate("()=>{window.firstParser=window.XLSX;return typeof XLSX.read==='function'&&!document.querySelector('#sheetSource')}")
  p.locator('#groupsCount').select_option('2');p.locator('#namesPaste').fill('虚拟一号\n虚拟二号\n虚拟三号\n虚拟四号\n虚拟四号');hit('#shuffleNames');assert '重复 1 条' in p.locator('#groupList').inner_text()
  names=['示例甲','示例乙','示例丙','示例丁'];table('#classFile',[['姓名','学号（选填）']]+[[v,'test-ID-'+str(i)] for i,v in enumerate(names)]);p.wait_for_function("()=>document.querySelector('#groupList').innerText.includes('示例甲')");snapshot('groups');hit('#modalActions .gold');assert p.locator('#rounds').input_value()=='2';p.locator('#explain').check();hit('#modalActions .gold');got=[]
  for i in range(4):
   p.locator('#challenge').wait_for();p.wait_for_function("()=>!document.querySelector('#challenge').classList.contains('reveal')");g=p.locator('.lock b').inner_text();got+=[n for n in names if n in g];p.keyboard.press('ArrowLeft');hit('#explainNext')
  assert sorted(got)==sorted(names),got;assert p.locator('#exportScores').is_visible()
  with p.expect_download() as download:hit('#exportScores')
  text=Path(download.value.path()).read_text('utf-8-sig');assert all(n in text for n in names) and 'test-ID' not in text
  p.get_by_text('首页',exact=True).click();assert '示例' not in p.evaluate('JSON.stringify(localStorage)');hit('#moreBtn');hit('[data-mode="raid"]');hit('#clearRoster');assert p.locator('#clearRoster').count()==0;hit('#closeBtn');hit('#closeBtn');print('roster & download PASS',got,flush=True)
  hit('#bankBtn');hit('#modalActions .gold');assert p.evaluate('firstParser===XLSX');q=('海面出现阴影，观察天空和航行方向。'*7)[:120];a='第一个选项内容很长，请仔细看完整个句子再决定是否选择这个答案。'*1
  table('#fileBank',[['题目','正确答案','干扰项1'],[q,a,'另一个选项内容很长，我们用一段足够长的文字来检查这里是不是出现了重叠和遮挡。']]);p.wait_for_function("()=>document.querySelector('#checkImport').innerText.includes('可用 1 题')");hit('#modalActions .gold');hit('#launchBtn');p.locator('#prompt').wait_for();
  for w,h in [(1440,850),(360,640),(393,852),(844,390),(1024,768),(320,568)]:
   p.set_viewport_size({'width':w,'height':h});p.wait_for_timeout(80);layout=p.evaluate('''()=>{const box=id=>document.getElementById(id).getBoundingClientRect();return [box('gates').top-box('prompt').bottom,box('stats').top-box('tier').bottom,innerHeight-box('gates').bottom,document.querySelector('#prompt').scrollHeight-document.querySelector('#prompt').clientHeight]}''');print('long',w,h,layout,flush=True);snapshot('long'+str(w));assert min(layout[:3])>=-1
  assert not errors,errors;print('classroom UI OK')
 except Exception:
  print(errors,p.locator('body').inner_text()[-340:],flush=True);snapshot('classroom-error');raise
 finally:b.close()
