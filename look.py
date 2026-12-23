from preview import sync_playwright,boot,url,out
import sys,time
with sync_playwright() as pw:
 b,p=boot(pw);p.set_default_timeout(19000);err=[];p.on('pageerror',lambda e:err.append(str(e)))
 def hit(sel):p.locator(sel).first.click()
 def grab(n,t=360):
  p.wait_for_timeout(t);p.screenshot(path=out/(('space-' if 'space' in sys.argv else 'dusk-' if 'dusk' in sys.argv else '')+n+'.jpg'),quality=92);print(n,(p.locator('body').inner_text()[:76]),err[:2],flush=True)
 for _ in range(2 if 'space' in sys.argv else 1 if 'dusk' in sys.argv else 0):hit('#routeNext')
 if 'duel' in sys.argv:
  hit('#moreBtn');grab('hub');hit('[data-mode="duel"]');grab('setup');hit('#modalActions .gold');grab('flying',1500);p.locator('#challenge').wait_for();grab('task');p.keyboard.press('KeyD');p.keyboard.press('ArrowLeft');grab('lock')
 else:
  hit('#launchBtn');grab('coast',1900);p.locator('#prompt').wait_for();grab('question');hit('#left');grab('resume',1100);p.keyboard.press('Escape');grab('paused');
 assert not err; b.close()
