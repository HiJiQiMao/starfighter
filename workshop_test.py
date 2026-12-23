"""Inspect service-point positioning and verify upgrade prices and bounds in a temporary profile."""
from preview import sync_playwright, url, out
import json

def test(pw,gpu):
 browser=pw.chromium.launch(channel='msedge',headless=True,args=['--mute-audio','--enable-unsafe-swiftshader' if gpu else '--disable-webgl'])
 p=browser.new_page(viewport={'width':1440,'height':850},has_touch=True,offline=True);p.set_default_timeout(13000);errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 def click(sel):p.locator(sel).first.click()
 def state():return p.evaluate("JSON.parse(localStorage.getItem('nova.sunchase4.pilotBook'))")
 def shot(name):p.wait_for_timeout(420);p.screenshot(path=out/('service-'+str(int(gpu))+'-'+name+'.jpg'),quality=92)
 try:
  p.goto(url);click('#hangar');assert p.locator('[data-buy]:disabled').count()==4;click('#closeBtn');assert not p.locator('#serviceView').count()
  p.evaluate("localStorage.setItem('nova.sunchase4.pilotBook',JSON.stringify({cash:4000,best:{},levels:[0,0,0,0],runs:[]}))");p.reload();click('#hangar');cash=4000
  for k in range(4):
   p.locator('.shopRow').nth(k).hover();shot(str(k));assert p.locator('#world').get_attribute('data-part')==str(k)
   assert p.locator('#aimPart i').count()==1 and not p.locator('#aimPart').text_content();assert '星币' in p.locator('#serviceView>div>span').text_content()
   bounds=p.locator('#aimPart').bounding_box();assert bounds and 580<bounds['x']<1435 and 80<bounds['y']<750,bounds
   click('[data-buy="%d"]'%k);cash-=[35,30,25,80][k];assert state()['cash']==cash and state()['levels'][k]==1;assert p.locator('.shopRow.chosen .lit').count()==1
  for step in range(2,6):
   click('[data-buy="0"]');cash-=35*step;assert state()['cash']==cash
  assert p.locator('[data-buy="0"]').is_disabled();assert p.locator('.shopRow.chosen .lit').count()==5
  for w,h in [(320,568),(390,844),(844,390),(1024,768),(1366,768)]:
   p.set_viewport_size({'width':w,'height':h});shot(str(w));assert p.evaluate('document.querySelector("#panel").scrollWidth<=document.querySelector("#panel").clientWidth+1')
  click('#modalActions .gold');assert not p.locator('#serviceView').count();p.wait_for_timeout(300);assert '115 / 115' in p.locator('#health').inner_text();assert p.locator('#wing').inner_text()=='×1';assert not errors,errors
  print('workshop',gpu,cash,state()['levels'],'OK',flush=True)
 except Exception:
  print(errors,p.locator('body').inner_text()[-260:]);shot('fail');raise
 finally:browser.close()
if __name__=='__main__':
 with sync_playwright() as pw:
  for gpu in (True,False):test(pw,gpu)
