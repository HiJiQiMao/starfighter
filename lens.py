from preview import sync_playwright,boot,out
import sys
with sync_playwright() as pw:
 b,p=boot(pw);p.set_default_timeout(9500)
 def shot(n):p.mouse.move(720,350);p.wait_for_timeout(760);p.screenshot(path=out/(n+'.jpg'),quality=93)
 if 'clean' in sys.argv:p.add_style_tag(content='#home,#tools{opacity:0!important}')
 for i in range(3):
  if i:p.locator('.pilot').nth(i).click()
  shot('jet'+str(i))
 print('renderer',p.evaluate('!!document.querySelector("#world").getContext("webgl2")'));b.close()
