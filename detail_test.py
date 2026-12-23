"""Exercise the hangar, debrief, scroll containment and all five flag stars offline."""
from preview import sync_playwright, url, out
from pathlib import Path
import sys

def test(pw,gpu):
 b=pw.chromium.launch(channel='msedge',headless=True,args=['--mute-audio','--enable-unsafe-swiftshader' if gpu else '--disable-webgl'])
 p=b.new_page(viewport={'width':1366,'height':768},has_touch=True,offline=True);p.set_default_timeout(16000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r:errors.append(r.url[:80]) if r.url.startswith(('https:','http:')) else None)
 p.goto(url)
 def hit(x):p.locator(x).first.click()
 def bounds(sel):
  r=p.evaluate('''q=>[...document.querySelectorAll(q)].filter(el=>el.offsetWidth).filter(el=>{let b=el.getBoundingClientRect();return b.left< -1||b.right>innerWidth+1||b.top< -1||b.bottom>innerHeight+1}).map(el=>el.id||el.className)''',sel)
  if r:errors.append((w,h,'offscreen',r))
 def viewport(w,h):p.set_viewport_size({'width':w,'height':h});p.wait_for_timeout(370)
 def grab(label):p.screenshot(path=out/('detail-'+str(int(gpu))+'-'+label+'.jpg'),quality=93)
 try:
  assert p.evaluate('''()=>{const flag=document.getElementById('national'),c=flag.getContext('2d');return flag.width*2===flag.height*3&&[[5,5],[10,2],[12,4],[12,7],[10,9]].every(([x,y])=>c.getImageData(x*5,y*5,1,1).data[1]>204)&&c.getImageData(120,58,1,1).data[1]<40}''')
  assert p.evaluate("!!document.getElementById('world').getContext('webgl2')")==gpu
  hit('#evoBtn');hit('[data-form="6"]');p.wait_for_timeout(430)
  for j in range(3):
   for k in [1,2,3,4,5,6]:
    hit(f'#gallery .pip:nth-child({k})');assert p.locator('#world').get_attribute('data-preview')==str(k)
   hit('#galleryPilot')
  if gpu:
   p.mouse.move(820,400);p.mouse.down();p.mouse.move(1100,548,steps=6);p.mouse.up();assert float(p.locator('#world').get_attribute('data-elevation'))>0 and float(p.locator('#world').get_attribute('data-orbit'))>0
  hit('#magnify');assert p.locator('#magnify').get_attribute('aria-pressed')=='true';hit('#resetView');assert p.locator('#magnify').get_attribute('aria-pressed')=='false';assert p.locator('#world').get_attribute('data-orbit')=='0'
  p.keyboard.press('ArrowRight');assert p.locator('#world').get_attribute('data-preview')=='1';p.keyboard.press('ArrowLeft')
  sizes=[(320,568),(390,844),(768,1024),(1024,768),(844,390),(568,320),(640,360),(1280,720),(1280,1024),(900,900),(1536,864)]
  for w,h in sizes:
   viewport(w,h);bounds('#gallery button,#gallery>div,#gallery footer');grab('hangar'+str(w)+'x'+str(h));assert p.locator('#gallery .pip[aria-pressed=true]').inner_text()=='6'
   if p.evaluate('''()=>{let r=id=>document.querySelector(id).getBoundingClientRect(),a=r('#gallery>div'),b=r('#gallery footer');return a.right>b.left&&a.left<b.right&&a.bottom>b.top&&a.top<b.bottom}'''):errors.append((w,h,'gallery overlap'))
  hit('#exitGallery');hit('#closeBtn');hit('#launchBtn');p.locator('#prompt').wait_for();hit('#right');p.keyboard.press('Escape');hit('#modalActions button');p.wait_for_timeout(390)
  for w,h in sizes:
   viewport(w,h);bounds('#modal,#panel,#modalActions button');grab('report'+str(w)+'x'+str(h))
   assert not p.evaluate("document.getElementById('app').scrollTop||document.getElementById('app').scrollLeft")
   assert 'undefined' not in p.locator('#panel').inner_text()
  hit('#modalActions button');assert p.locator('#brand').is_visible();print('gallery and report',gpu,errors,flush=True);assert not errors,errors
 finally:b.close()
if __name__=='__main__':
 with sync_playwright() as pw:test(pw,'--gpu' in sys.argv)
