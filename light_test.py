from preview import sync_playwright,url,out
with sync_playwright() as pw:
 for n,disable in [('fallback',True),('manual',False)]:
  b=pw.chromium.launch(channel='msedge',headless=True,args=['--mute-audio','--disable-webgl' if disable else '--enable-unsafe-swiftshader']);p=b.new_page(viewport={'width':1152,'height':712},offline=True,has_touch=True);p.set_default_timeout(8000);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto(url);p.wait_for_timeout(400);p.locator('#guide').click();print(p.locator('.rendererRow').inner_text(),flush=True)
  if disable:p.locator('#closeBtn').click()
  else:
   p.locator('#changeRenderer').click();p.locator('#home').wait_for()
  assert '轻量' in p.locator('#tip').inner_text();p.locator('#launchBtn').click();p.wait_for_timeout(1850);p.screenshot(path=out/(n+'.jpg'),quality=93);p.locator('#prompt').wait_for();p.locator('#left').tap();p.wait_for_timeout(400);assert '/1' in p.locator('#correct').inner_text();p.keyboard.press('Escape');p.get_by_text('返航结算').click();p.locator('#modalActions button').first.tap();
  if not disable:
   p.locator('#guide').click();
   p.locator('#changeRenderer').click();p.locator('#home').wait_for()
   p.wait_for_timeout(500);assert '轻量' not in p.locator('#tip').inner_text()
  print(n,'errors',errors,flush=True);assert not errors;b.close()
