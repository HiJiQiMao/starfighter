from preview import sync_playwright,url,out
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge',headless=True,args=['--mute-audio','--disable-webgl']);p=b.new_page(viewport={'width':1366,'height':768},has_touch=True,offline=True);p.set_default_timeout(14000);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto(url)
 def hit(q):p.locator(q).first.click()
 def snap(n):p.screenshot(path=out/(n+'.jpg'),quality=93)
 try:
  for mode in ['duel','raid']:
   pair=mode=='duel';hit('#moreBtn');hit('[data-mode="'+mode+'"]');hit('#matchImport');p.locator('#fileBank').set_input_files({'name':'QA.csv','mimeType':'text/csv','buffer':'题目,正确答案,干扰项1,干扰项2,干扰项3,解析\n太阳系最大行星是？,木星,地球,土星,水星,木星体积最大。'.encode()});p.wait_for_function("()=>!document.querySelector('#modalActions .gold').disabled");hit('#modalActions .gold');p.locator('#originalOptions').check();p.locator('#explain').check();hit('#modalActions .gold');p.locator('#challenge').wait_for();assert p.locator('[data-answer]').count()==(8 if pair else 4);p.wait_for_timeout(80);snap(mode+'4');x=p.locator('.lock').first.locator('button span').all_text_contents().index('木星');
   if pair:
    p.keyboard.press('Key'+'ASDF'[x]);assert not p.locator('.yes').count();assert '锁定' in p.locator('.lock').first.locator('b').inner_text();p.keyboard.press('Key'+'HJKL'[x]);
   else:p.keyboard.press('Digit'+str(x+1))
   p.locator('#explainNext').wait_for();assert all('答对' in v for v in p.locator('.lock b').all_text_contents());p.set_viewport_size({'width':360,'height':640});p.wait_for_timeout(250);snap(mode+'4-mobile');hit('#explainNext');p.keyboard.press('Escape');hit('#modalActions button');p.get_by_text('首页',exact=True).click();p.set_viewport_size({'width':1366,'height':768});print(mode,'four options PASS')
  assert not errors,errors
 except Exception:
  print('errors',errors[:2],p.locator('body').inner_text()[-320:]);snap('four-failed');raise
 finally:b.close()
