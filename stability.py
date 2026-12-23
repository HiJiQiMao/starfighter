"""Repeated play on a single page. Save only anonymous run measurements and local failure screenshots."""
from pathlib import Path
import datetime as dt, time, json, hashlib, sys, traceback, os
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent;game=next(root.glob('星穹*.html'));dst=root/'test-out'/'stability';dst.mkdir(exist_ok=True,parents=True)
def digest():return hashlib.sha256(game.read_bytes()).hexdigest()[:12]
tz=dt.timezone(dt.timedelta(hours=8))
def now():return dt.datetime.now(tz)
def stamp():return now().isoformat(timespec='seconds')
start=now();stop=dt.datetime.fromisoformat(sys.argv[1]).astimezone(tz);seconds=(stop-start).total_seconds();clock=time.monotonic();assert 0<seconds<=5*3600
modes=['quiz','duel','raid','rush','coop','expedition','survival','relay']
sizes=[(1280,720),(1366,768),(393,852),(768,1024),(1280,800),(844,390),(1024,768),(390,844),(1440,850),(932,430),(1280,1024),(1138,712),(820,1180),(360,640),(1280,768),(1536,864)]

def remaining():return min((stop-now()).total_seconds(),seconds-(time.monotonic()-clock))

def run(p,n,mode,notes):
 w,h=sizes[(5*n+n//8)%len(sizes)];notes['size']=[w,h];p.set_viewport_size({'width':w,'height':h})
 def click(sel):p.locator(sel).first.click()
 def label(txt):p.get_by_text(txt,exact=True).first.click()
 def shown(sel):return p.locator(sel).first.is_visible()
 if n%4==2:
  click('#guide');click('#changeRenderer');p.wait_for_timeout(300)
 notes['engine']='3D' if p.evaluate("!!document.getElementById('world').getContext('webgl2')") else '2D'
 click('#routeNext');p.locator('.pilot').nth(n%3).click();click('#difficulty');click('[data-level="%d"]'%((n//3)%3))
 if n%5==3:
  click('#evoBtn');click('[data-form="%d"]'%(1+n%6));click('#magnify');click('#nextForm');click('#galleryPilot');p.keyboard.press('Escape');click('#closeBtn')
 if mode in ('quiz','rush'):
  click('#'+mode+'Btn');click('#launchBtn')
 else:
  click('#moreBtn');click('[data-mode='+mode+']')
  if mode=='expedition':click('.node');click('#modalActions .gold')
  elif mode!='survival':
   pair=mode in ('duel','coop')
   if not pair:p.locator('#roster').fill('山海队,云天队,星火队')
   p.locator('#rounds').select_option('4' if pair else '1');p.locator('#explain').check();p.locator('#originalOptions').set_checked(bool((n//8)%2));click('#modalActions .gold')
 if mode in ('quiz','rush','expedition','survival'):
  p.locator('#gates').wait_for(timeout=24000)
  if mode in ('quiz','expedition'):
   p.locator('#left' if n%3==1 else '#right').tap();p.wait_for_function("()=>document.querySelector('#correct').textContent.endsWith('/1')")
  else:
   p.keyboard.press('Digit2');p.wait_for_function("()=>document.querySelector('#gates').hidden",timeout=18000)
  click('#pauseBtn');label('继续飞行');p.keyboard.press('Escape');label('返航结算')
 else:
  count=0
  while not shown('#modal'):
   p.wait_for_function('''()=>!document.getElementById('modal').hidden||(!document.getElementById('challenge').hidden&&!document.getElementById('challenge').classList.contains('reveal'))''',timeout=25000)
   if shown('#modal'):break
   assert count<=4,'too many turns';count+=1
   if count==1:
    p.keyboard.press('Escape');label('继续飞行')
   for j in range(2 if pair else 1):
    field=p.locator('[data-side="%d"]'%j);field.nth((j+count+n)%field.count()).tap()
    if pair and not j:assert not p.locator('button.yes').count()
   p.locator('#explainNext').wait_for();assert p.locator('button.yes').count()==(2 if pair else 1)
   click('#explainNext')
  assert count>=1;notes['turns']=count
 p.locator('.missionRibbon').wait_for();p.wait_for_timeout(320)
 assert not any(x in p.locator('#panel').inner_text() for x in ['undefined','NaN','Infinity'])
 assert p.evaluate("""()=>{const a=document.querySelector('#app');return !a.scrollLeft&&!a.scrollTop&&document.querySelectorAll('#world').length===1&&document.querySelectorAll('#gallery').length===0}""")
 label('首页');p.locator('#brand').wait_for();click('#logs');notes['records']=p.locator('.record').count();assert notes['records']<=10
 notes['dom']=p.evaluate('document.getElementsByTagName("*").length');notes['bytes']=p.evaluate('JSON.stringify(localStorage).length');assert notes['bytes']<32000
 assert not p.evaluate("JSON.stringify(localStorage).includes('云天队')")
 # Leaving a modal open idles both renderers between rounds without keeping the GPU under load.

with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge',headless=True,args=['--mute-audio','--enable-unsafe-swiftshader']);p=b.new_page(viewport={'width':1280,'height':720},offline=True,has_touch=True);p.set_default_timeout(11000);errors=[]
 p.add_init_script('''(()=>{const raf=window.requestAnimationFrame.bind(window);let now=performance.now();window.requestAnimationFrame=f=>raf(()=>f(now+=82));})();''')
 p.on('pageerror',lambda e:errors.append(str(e)[:175]));p.on('request',lambda req:errors.append('unexpected network request') if req.url.startswith(('https:','http:')) else None)
 generation=0;build=None;results=[];n=0;bad=0
 def report(complete=False):
  status=dict(start=start.isoformat(timespec='seconds'),checked=stamp(),cases=n,passed=n-bad,failed=bad,generations=generation,complete=complete,deadline=stop.isoformat())
  tmp=dst/'latest.tmp';tmp.write_text(json.dumps(status,indent=2),'utf8');os.replace(tmp,dst/'status.json')
  if n==1 or n%15==0 or complete:print(status,flush=True)
 try:
  while remaining()>100:
   began=time.monotonic();mode=modes[n%8];item=dict(i=n,mode=mode,start=stamp(),build=digest());errors.clear()
   try:
    if build!=item['build']:
     p.goto(game.as_uri());build=item['build'];generation+=1
    else:p.locator('#closeBtn').click()
    item['generation']=generation;run(p,n,mode,item);assert not errors,errors;item['pass']=True
   except Exception as e:
    item.update({'pass':False,'error':str(e)[:300],'trace':traceback.format_exc()[-620:],'errors':errors[:3]});print('REVIEW',item,flush=True);bad+=1;build=None
    try:p.screenshot(path=dst/('check-%03d.jpg'%n),timeout=2000)
    except Exception:pass
   item['end']=stamp();results.append(item)
   with (dst/'runs.jsonl').open('a',encoding='utf8') as log:log.write(json.dumps(item,ensure_ascii=False)+'\n')
   n+=1;report()
   if '--quick' in sys.argv and n>=8:break
   time.sleep(max(0,min(remaining()-99, (2 if '--quick' in sys.argv else 73)-(time.monotonic()-began))))
 finally:b.close();report(True)
 if bad or ('--quick' in sys.argv and n<8):sys.exit(1)
