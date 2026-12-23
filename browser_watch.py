"""A bounded series of short, fully offline browser journeys for the built game."""
import datetime as dt,hashlib,json,random,sys,time,traceback
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent
GAME=next(ROOT.glob('星穹*.html'))
LOG=ROOT/'test-out'/'browser-watch';LOG.mkdir(parents=True,exist_ok=True)
TZ=dt.timezone(dt.timedelta(hours=8))
def now():return dt.datetime.now(TZ)
def stamp():return now().isoformat(timespec='seconds')
PROFILES=[(1440,850),(1366,768),(1920,1080),(1024,768),(1280,720),(393,852),(360,640),(844,390),(768,1024),(412,915),(320,568),(1536,864),(1280,800),(1138,712),(1280,1024),(932,430)]
MODES=['quiz','duel','coop','relay','raid','survival','expedition','rush']
def visit(pw,i,force=None):
 rng=random.Random(i+50190);mode=force or MODES[i%8];w,h=PROFILES[(i*5+i//8)%len(PROFILES)];gpu=(i//8+i)%2==0
 meta=dict(i=i,at=stamp(),mode=mode,window=[w,h],engine='3d' if gpu else '2d',build=hashlib.sha256(GAME.read_bytes()).hexdigest()[:10]);errors=[]
 browser=pw.chromium.launch(channel='msedge',headless=True,args=['--mute-audio','--enable-unsafe-swiftshader' if gpu else '--disable-webgl']);page=browser.new_page(viewport={'width':w,'height':h},offline=True,has_touch=True)
 page.on('pageerror',lambda e:errors.append(str(e)[:260]));page.on('request',lambda r:errors.append('unexpected network resource') if r.url.startswith(('http:','https:')) else None)
 page.on('console',lambda m:errors.append(m.text[:260]) if m.type=='error' else None);page.set_default_timeout(14500)
 page.add_init_script('''(()=>{let t=performance.now();const req=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=fn=>req(()=>fn(t+=85))})()''')
 def tap(x):page.locator(x).first.tap()
 def hit(x):page.locator(x).first.click()
 def geom(selectors):
  bad=page.evaluate('''q=>[...document.querySelectorAll(q)].filter(n=>n.offsetWidth).filter(n=>{const b=n.getBoundingClientRect();return b.top< -1||b.left< -1||b.bottom>innerHeight+1||b.right>innerWidth+1}).map(n=>n.id||n.className)''',selectors)
  if bad:errors.append('outside '+str(bad))
 try:
  page.goto(GAME.as_uri());page.wait_for_timeout(320);geom('#home button,#tools button');assert page.evaluate("[...document.images].every(i=>i.complete&&i.naturalWidth>0&&i.src.startsWith('data:'))")
  assert page.evaluate("!!document.querySelector('#world').getContext('webgl2')")==gpu
  assert page.evaluate("document.querySelector('#national').getContext('2d').getImageData(25,25,1,1).data[1]>150"), 'flag'
  hit('#difficulty');hit('[data-level="%d"]'%(i%3));tap('.pilot:nth-child(%d)'%(1+(i+1)%3));
  for _ in range(i%3):tap('#routeNext')
  if i%3==2:
   tap('#evoBtn');tap('[data-form="%d"]'%(1+i%6));tap('#nextForm');tap('#galleryPilot');tap('#exitGallery');tap('#closeBtn')
  if mode in ['quiz','rush']:
   if mode=='rush':tap('#rushBtn')
   else:tap('#bankBtn');page.locator('#delay').select_option('20');page.locator('.bank').nth((i//8)%5).click()
   tap('#launchBtn')
  else:
   tap('#moreBtn');tap('[data-mode="%s"]'%mode)
   if mode=='expedition':tap('.node');tap('#modalActions .gold')
   elif mode!='survival':
    if mode in ['raid','relay']:
     page.locator('#roster').fill('航队甲，航队乙，航队丙');page.locator('#rounds').select_option('1')
    page.locator('#explain').check();tap('#modalActions .gold')
  if mode in ['quiz','rush','expedition','survival']:
   page.locator('#gates').wait_for(timeout=23000);geom('#gates button,#pauseBtn,#tier,#stats');
   gap=page.evaluate("document.querySelector('#stats').getBoundingClientRect().top-document.querySelector('#tier').getBoundingClientRect().bottom");assert gap>0,gap
   if mode in ['quiz','expedition']:
    tap('#left' if rng.random()<.5 else '#right');page.wait_for_function("()=>document.querySelector('#correct').textContent.endsWith('/1')")
   else:page.keyboard.press('Digit1');page.wait_for_function('()=>document.querySelector("#gates").hidden',timeout=18000)
  else:
   pair=mode in ['duel','coop'];page.locator('#challenge').wait_for(timeout=23000);geom('#answerGrid button,#pauseBtn');tap('[data-side="0"]');
   if pair:
    assert not page.locator('.lock .yes').count();page.locator('[data-side="1"]').last.tap()
   page.locator('#explainNext').wait_for();assert page.locator('.lock .yes').count()==(2 if pair else 1);tap('#explainNext')
  tap('#pauseBtn');page.get_by_text('继续飞行',exact=True).click();page.keyboard.press('Escape');page.get_by_text('返航结算',exact=True).click();page.get_by_text('首页',exact=True).click();assert page.locator('#home').is_visible()
  page.reload();page.wait_for_timeout(250);assert page.locator('#difficulty').inner_text().startswith(['新兵','标准','王牌'][i%3]);geom('#home button');assert not errors,errors
  meta.update(pass_=True)
 except Exception as e:
  meta.update(pass_=False,error=str(e)[:430],issues=errors[:3],trace=traceback.format_exc()[-640:]);
  try:page.screenshot(path=LOG/('failure-'+str(i)+'.jpg'),quality=80,timeout=2500)
  except Exception:pass
 finally:browser.close()
 return meta
if __name__=='__main__':
 stop=dt.datetime.fromisoformat(sys.argv[1]).astimezone(TZ) if len(sys.argv)>1 else None
 if stop and not (0<(stop-now()).total_seconds()<=5*3600):raise ValueError('Provide a deadline no more than five hours away')
 i=0;issues=0;passes=0;start=now();mo=time.monotonic();modes={}
 def remain():return min((stop-now()).total_seconds(),(stop-start).total_seconds()-(time.monotonic()-mo)) if stop else 1000
 print('Browser test started',stamp(),flush=True)
 while remain()>80:
  t=time.monotonic()
  try:
   with sync_playwright() as pw:res=visit(pw,i)
  except Exception as e:res={'i':i,'at':stamp(),'mode':MODES[i%8],'pass_':False,'error':str(e)[:400]}
  with (LOG/'history.jsonl').open('a',encoding='utf8') as f:f.write(json.dumps(res,ensure_ascii=False)+'\n')
  if res['pass_']:passes+=1
  else:issues+=1;print('REVIEW',res,flush=True)
  modes[res['mode']]=modes.get(res['mode'],0)+1
  i+=1;state=dict(start=start.isoformat(timespec='seconds'),checked=stamp(),cases=i,passed=passes,failed=issues,modes=modes)
  (LOG/'status.json').write_text(json.dumps(state,ensure_ascii=False,indent=2),encoding='utf8');
  if i==1 or i%12==0:print(state,flush=True)
  if not stop:break
  time.sleep(max(0,min(remain()-79, 180-(time.monotonic()-t))))
 print('Browser verification finished',stamp(),i,issues,flush=True)
