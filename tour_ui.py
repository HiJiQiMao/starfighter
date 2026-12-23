"""Play advanced expedition through the released offline UI and check replay isolation."""
import json,sys
from preview import sync_playwright,url,out
from ui_clock import clock,answers

play=r'''(frames)=>{
  for(let n=0;n<frames;n++){
    if(!el('#modal').hidden)return 'report';
    if(!el('#prompt').hidden){soloAnswer(true);continue;}
    if(!el('#escapeLane').hidden){
      const dx=parseFloat(el('#escapeLane').style.left)-innerWidth/2;
      if(Math.abs(dx)>6)tap(dx<0?'ArrowLeft':'ArrowRight');
    }
    if(!el('#bossBar').hidden && el('#charge').textContent==='释放')tap('Space');
    advance();
  }
  return el('#bossBar').hidden?'running':'boss';
}'''

def check(b,gpu):
    p=b.new_page(offline=True,has_touch=True,viewport={'width':1280,'height':720});p.set_default_timeout(12000);errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('request',lambda r:errors.append(r.url[:38]) if r.url.startswith(('http:','https:')) else None)
    prefix='nova.sunchase4.'
    p.add_init_script(clock.replace('stars:[3,3,3,3,3,3],','')+';window.correct='+json.dumps(answers)+''';
    if(!localStorage.getItem('nova.sunchase4.pilotBook')){
        localStorage.setItem('nova.sunchase4.pilotBook',JSON.stringify({levels:[5,5,5,5]}));
        localStorage.setItem('nova.sunchase4.stars','[3,2,1,0,0,0]');
        localStorage.setItem('nova.sunchase4.campaign',JSON.stringify({version:1,clears:[[false,false]],title:999}));
    }''')
    def run(js):return p.evaluate('()=>{'+js+'}')
    def ui(selector):run('ui('+json.dumps(selector)+');advance(1,30)')
    def snap(label):p.screenshot(path=out/('expedition-'+label+('-gpu' if gpu else '')+'.jpg'),quality=92,animations='disabled')
    def read(sel):return p.locator(sel).inner_text()
    def data(k):return p.evaluate('k=>JSON.parse(localStorage.getItem(k))',prefix+k)
    def saves():return run('return JSON.stringify(localStorage)')
    def start(t,r):
        ui('[data-mission="0"]');ui(f'[data-tour="{t}"]');ui(f'[data-branch="{r}"]')
        assert '击落' in read('#contractGoal')
        if t==2:
            assert '5 题' in read('#contractGoal');snap('contract');ui('#routeFork summary');assert '修复机' in read('#routeFork');ui('#routeFork summary')
        ui('#modalActions .gold');run('advance(14)');snap(f'patrol-{t}-{r}')
        run('tap("ArrowLeft");advance(2);tap("ArrowRight");advance(2);')
        p.mouse.move(640,521);p.mouse.down();p.mouse.move(670,498);p.mouse.up()
    try:
        p.goto(url);run('advance(3)');p.evaluate('document.fonts.ready')
        assert run("return !!el('#world').getContext('webgl2')")==gpu
        assert read('#brand b')=='NOVA';run("begin('expedition')")
        assert '6 / 18' in read('#body p') and p.locator('[data-mission]:enabled').count()==4
        for i,(t,r) in enumerate([(2,1),(1,0),(2,1)]):
            start(t,r);boss=False
            for j in range(160):
                state=p.evaluate(play,10)
                if state=='report':break
                if state=='boss' and not boss:
                    boss=True;snap('boss-'+str(t));assert '锁定炮' in read('#bossName') or '交替封锁' in read('#bossName')
            assert '前哨解放' in read('#title'),read('body')[-600:]
            assert '答对 6 / 6' in read('#body') and boss
            snap('report-'+str(i));assert ('首次完成 +' in read('#body'))==(i<2),read('#body')
            stored=data('campaign');assert stored['version']==2 and stored['tasks'][0][t] and stored['routes'][r]
            assert data('stars')[1:]==[2,1,0,0,0];before=saves()
            if i==0:
                ui('#replayFlight');run('advance(9);tap("Escape")');assert read('#title')=='回放已暂停';ui('#modalActions .gold')
                ui('#replaySpeed');ui('#replaySpeed');assert read('#replaySpeed')=='4×'
                run('tap("ArrowRight");tap("Space");advance(9)');snap('replaying')
                run('until(()=>!el("#modal").hidden,500)');assert '战绩一致' in read('#replayMessage')
                assert saves()==before
                ui('#replayFlight');ui('#replayStop');assert '已退出回放' in read('#replayMessage') and saves()==before
            ui('#modalActions .gold')
            print('PASS',t,r,'route, reward and record',i,'GPU',gpu,flush=True)
        ui('#modalActions button:nth-child(2)');ui('[data-rank="5"]');assert '双线先锋' in read('#medalNotice');snap('titles')
        ui('#modalActions .gold');ui('#closeBtn');assert read('#brand b')=='双线先锋'
        p.reload();run('advance(3)');assert read('#brand b')=='双线先锋'
        run('begin("expedition")');start(1,0);run('finishNow()');before=saves();ui('#replayFlight');run('until(()=>!el("#modal").hidden)')
        assert '战绩一致' in read('#replayMessage') and before==saves();ui('#modalActions button')
        ui('#launchBtn');run('advance(8);finishNow()');assert not p.locator('#replayFlight').count();assert not errors,errors
        print('PASS title, reload, early return, deterministic replay, rewards and offline',flush=True)
    except Exception:
        snap('error');print(errors,read('body')[-600:]);raise
    finally:p.close()

if __name__=='__main__':
    gpu='--gpu' in sys.argv
    with sync_playwright() as pw:
        b=pw.chromium.launch(channel='msedge',headless=True,args=['--mute-audio','--enable-unsafe-swiftshader' if gpu else '--disable-webgl'])
        try:check(b,gpu)
        finally:b.close()
