import sys, pathlib
from playwright.sync_api import sync_playwright
out=pathlib.Path('test-out');out.mkdir(exist_ok=True)
url=next(pathlib.Path('.').glob('星穹*.html')).resolve().as_uri()
def boot(pw):
 b=pw.chromium.launch(channel='msedge',headless=True,args=['--enable-unsafe-swiftshader','--mute-audio','--disable-background-timer-throttling']);p=b.new_page(viewport={'width':1440,'height':850},has_touch=True,offline=True);p.on('console',lambda m:print(m.type,m.text[:290],flush=True) if m.type in ('error','warning') else None);p.on('pageerror',lambda e:print('ERROR',e,flush=True));p.goto(url);p.wait_for_timeout(550);return b,p
def snap(p,n):
 p.wait_for_timeout(300);p.screenshot(path=out/(n+'.jpg'),quality=91);print(n,p.locator('body').inner_text()[:380],flush=True)
if __name__=='__main__':
 with sync_playwright() as pw:
  b,p=boot(pw);snap(p,'home');p.set_viewport_size({'width':400,'height':852});snap(p,'mobile');b.close()
