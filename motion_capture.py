"""Capture the real Three.js code one fixed simulation step at a time for a silent motion preview."""
from preview import sync_playwright, url, out
from pathlib import Path
import io,json
from PIL import Image
bank={r[0]:r[1] for _,qs in json.loads(Path('art/questions.json').read_text('utf8')) for r in qs}
frames=[];errors=[];states=[]
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge',headless=True,args=['--enable-unsafe-swiftshader','--mute-audio']);p=b.new_page(viewport={'width':960,'height':540},offline=True);p.on('pageerror',lambda e:errors.append(str(e)))
 p.add_init_script('''(()=>{let now=0, queue=[],frame=0;let seed=13133;Math.random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);window.requestAnimationFrame=cb=>{queue.push(cb);return ++frame};window.showFrame=()=>{const pending=queue;queue=[];now+=50;for(const cb of pending)cb(now)};Object.defineProperty(performance,'now',{value:()=>now})})()''');p.goto(url);p.evaluate('document.fonts.ready');p.wait_for_timeout(380)
 def click(sel):p.evaluate('s=>document.querySelector(s).click()',sel)
 def capture(i):
  p.evaluate('()=>showFrame()');im=Image.open(io.BytesIO(p.screenshot(type='jpeg',quality=92))).convert('RGB');frames.append(im)
  if i in (0,38,43,50,55,69,80,121,166,201):im.save(out/('capture-'+str(i)+'.jpg'),quality=95)
  if i%40==0:print(i,errors[:1],flush=True)
 try:
  for i in range(7):p.evaluate('()=>showFrame()')
  qcount=0
  for i in range(218):
   if i==37:click('#launchBtn')
   if i==67:p.keyboard.down('ArrowLeft')
   if i==70:p.keyboard.up('ArrowLeft')
   if i==78:p.keyboard.down('ArrowRight')
   if i==83:p.keyboard.up('ArrowRight')
   q=p.evaluate("()=>document.getElementById('prompt').hidden?'':document.getElementById('question').textContent")
   if q:
    qcount+=1
    if qcount>=27:
     click('#left' if p.locator('#left span').text_content()==bank[q] else '#right');qcount=0
   if not q and i>100:
    safe=p.evaluate("()=>{let e=document.querySelector('#escapeLane');return e.hidden?0:parseFloat(e.style.left)}")
    if safe:p.mouse.click(safe,387)
   capture(i)
  assert not errors,errors
 finally:b.close()
frames[0].save('实机飞行演示.webp',save_all=True,append_images=frames[1:],duration=50,quality=80,method=4,loop=0)
im=Image.open('实机飞行演示.webp');print('validated',im.size,im.n_frames,Path('实机飞行演示.webp').stat().st_size,flush=True);assert im.n_frames>175
