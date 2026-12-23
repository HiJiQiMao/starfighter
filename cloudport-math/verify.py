"""Test the local, offline math example against the unmodified game.
Run from the project directory after node cloudport-math/build.mjs.
"""
import argparse, csv, hashlib, io, json, os, re, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright
BASE = Path(__file__).resolve().parent
ROOT = BASE.parent
os.chdir(ROOT)
sys.path.insert(0,str(ROOT))
from ui_clock import clock
GAME = ROOT/'星穹战机 1.0.html'
PAGE = '云港补给行动-数学课堂.html'
FIRST = '#modalActions button:first-child'
SECOND = '#modalActions button:nth-child(2)'
GO = '#modalActions .gold'
NAMES = ['云港装货','海岛分送','穿越山谷','准点返航']
SIZES = [(1366,768),(1920,1080),(1280,720),(1024,768),(1024,600),(768,1024),(390,844),(320,568),(568,320),(960,540),(2560,1080),(720,960),(640,480),(844,390),(360,640),(1280,960),(800,600),(414,896),(896,414),(432,600),(500,500),(725,416),(1120,803),(3840,2160)]

def sha(f):return hashlib.sha256(f.read_bytes()).hexdigest()
def parse(raw):return list(csv.reader(io.StringIO(raw.decode('utf-8-sig'))))
def expect_rows(rows):
    assert len(rows)==len({r[0] for r in rows})==16
    for i,r in enumerate(rows):
        assert len(r)==7 and len(set(r[1:5]))==4 and r[5] and r[6]=='单选题'
        nums=list(map(int,re.findall(r'\d+',r[0])))
        if i<12:
            a,b=nums;want=a*b if i<4 else a//b if i<8 else a-b
            assert int(r[1].split()[0])==want and str(want) in r[5]
            if 4<=i<8:assert a%b==0
        else:
            h,m,d=nums;hour,minute=divmod(h*60+m+d,60)
            assert hour==h+1 and r[1]==f'{hour} 时 {minute:02d} 分' and r[1] in r[5]
            for v in r[1:5]:assert int(v.split()[2])<60

def download(pg,func):
    with pg.expect_download() as dl:func()
    assert dl.value.failure() is None
    return dl.value.suggested_filename,Path(dl.value.path()).read_bytes()

def watch(page):
    errors=[]
    page.on('request',lambda r:errors.append(r.url[:90]) if r.url.startswith(('http:','https:')) else None)
    page.on('pageerror',lambda e:errors.append(str(e)[:310]))
    page.on('console',lambda m:errors.append(m.text[:190]) if m.type=='error' else None)
    page.on('crash',lambda _:errors.append('crash'))
    return errors

def real(b,dir,dest,rows,channel):
    # Real browser clock, no injected code, no preloaded storage. All controls
    # use real clicks and keypresses. Only observed content determines answers.
    width,height=(1366,768) if channel=='msedge' else (1280,720)
    pg=b.new_page(offline=True,accept_downloads=True,viewport={'width':width,'height':height});pg.set_default_timeout(35000)
    errors=watch(pg);t0=time.monotonic();pg.goto((dir/PAGE).as_uri());pg.locator('#airStart').wait_for();ready=round(time.monotonic()-t0,3)
    hit=lambda q:pg.locator(q).click()
    key=pg.keyboard.press
    start=time.monotonic();hit('#airStart');pg.locator('#teacherStrip').wait_for();flight=round(time.monotonic()-start,3)
    loc=pg.locator('#challenge:not(.reveal) .lock button:enabled');events=[]
    delays=[1.2,1.7,2,1.5,2.2,None,1.8,2.2,1.8,2.4,2.2,1.4,2,2.1,2.8,2.8]
    for i,(row,delay) in enumerate(zip(rows,delays)):
        loc.first.wait_for();at=round(time.monotonic()-start,3)
        assert pg.locator('#task').text_content()==row[0]
        label=pg.locator('#roundLabel').inner_text();assert NAMES[i//4] in label and '第'+str(i%4+1)+'组' in pg.locator('.lock b').inner_text()
        if i==0:assert '14 秒' in label and at>=3.15, (label,at)
        opts=pg.locator('#challenge .lock button span').all_text_contents();assert sorted(opts)==sorted(row[1:5]);right=opts.index(row[1]);verdict='超时' if delay is None else '答错' if i in (2,12,15) else '答对'
        if i==1:
            key('b');locked=pg.locator('#roundLabel').inner_text();assert '讨论中' in pg.locator('.lock b').inner_text()
            key('1');pg.wait_for_timeout(1780);assert pg.locator('#roundLabel').inner_text()==locked and not loc.count()
            key('b');loc.first.wait_for()
        if i==6:
            key('t');pg.get_by_role('button',name='继续上课').wait_for();pg.wait_for_timeout(920);pg.get_by_role('button',name='继续上课').click();loc.first.wait_for()
        if i==11:
            hit('#deskAdd');assert any(z in pg.locator('#roundLabel').inner_text() for z in ('18 秒','19 秒'))
        if delay is not None:
            pg.wait_for_timeout(round(1000*delay));j=right if verdict=='答对' else (right+1)%4
            if i%2:key(str(j+1))
            else:loc.nth(j).click()
        pg.locator('#challenge.reveal').wait_for();assert verdict in pg.locator('.lock b').inner_text(),(verdict,pg.locator('.lock b').inner_text())
        events.append(dict(index=i+1,station=i//4+1,group=i%4+1,right=right+1,result=verdict,at=at,done=round(time.monotonic()-start,3)))
        print('Real clock',channel,i+1,verdict,events[-1]['done'],flush=True)
    pg.locator('#airReport').wait_for();elapsed=round(time.monotonic()-start,3)
    hit('#airReport');assert '准点返航' in pg.locator('.routeAdvice b').inner_text()
    chart=parse(download(pg,lambda: hit(SECOND))[1]);assert [r[4] for r in chart[1:5]]==['3','3','4','2'] and chart[-1][3:]==['16','12','75%','4','1','4']
    hit('[data-review="3"]');assert '1 / 2' in pg.locator('#boardIndex').inner_text();key('1');key('Space');assert pg.locator('.boardFeedback').count()==1
    key('ArrowRight');assert not pg.locator('.boardFeedback').count();key('Escape');hit(GO)
    assert pg.locator('[data-lab="3"]').get_attribute('aria-pressed')=='true'
    key('3');key('Space');assert pg.locator('.routeDrawing').is_visible() and not pg.locator('.labExplain').count()
    key('Space');assert '选对了' in pg.locator('.labExplain').inner_text();key('Escape');key('Escape');hit(GO)
    scores=parse(download(pg,lambda:hit('#lessonScore'))[1]);assert scores[0][2]=='匿名编号' and scores[2][:8]==['16','16','12','75%','1','0','0','0'],scores[:3]
    hit(SECOND);hit('#clearLesson');hit(GO);assert not pg.locator('#lastLesson').count()
    assert not errors,errors
    render=pg.evaluate('''()=>{const gl=document.querySelector('#world').getContext('webgl2');if(!gl)return '2D';const e=gl.getExtension('WEBGL_debug_renderer_info');return gl.getParameter(e?e.UNMASKED_RENDERER_WEBGL:gl.RENDERER)}''')
    pg.close();return dict(ready=ready,flight=flight,events=events,elapsed=elapsed,grades=scores[2],anonymousChart=chart,cleared=True,errors=errors,renderer=render,viewport=[width,height])

class Fixed:
    def __init__(self,b,src,dest,rows,channel,flat=True,main=False,touch=False):
        self.rows,self.src,self.dest,self.channel,self.flat=rows,src,dest,channel,flat
        self.pg=b.new_page(offline=True,accept_downloads=True,has_touch=touch,viewport={'width':1366,'height':768},device_scale_factor=1)
        self.pg.set_default_timeout(8400);self.errors=watch(self.pg)
        self.pg.add_init_script(clock+';window.correct='+json.dumps({r[0]:r[1] for r in rows})+';localStorage.setItem("nova.sunchase4.light",'+json.dumps('true' if flat else 'false')+');')
        self.pg.goto((GAME if main else src/PAGE).as_uri());self.pg.evaluate('document.fonts.ready');self.run('advance(4)')
        self.pg.wait_for_timeout(160);self.run('advance(2)')
        assert self.run('return !!el("#world").getContext("'+('2d' if flat else 'webgl2')+'")') and not self.errors,self.errors
        self.loc=self.pg.locator
    def run(self,code):return self.pg.evaluate('()=>{'+code+'}')
    def click(self,q):self.run('ui('+json.dumps(q)+');advance()')
    def key(self,k):self.pg.keyboard.press(k);self.run('advance()')
    def close(self):
        self.pg.close();assert not self.errors,self.errors
    def save(self,tag):
        self.pg.wait_for_timeout(145);self.pg.screenshot(path=self.dest/(self.channel+'-'+tag+'.jpg'),type='jpeg',quality=95,animations='disabled')
    def size(self,w,h):self.pg.set_viewport_size(dict(width=w,height=h));self.run('advance(3,16)')
    def import_plan(self,content,main=False):
        self.click('#teacherBtn' if main else '#airDesk');self.click(SECOND)
        self.loc('#readPlan').set_input_files(content);self.pg.wait_for_function('!el("#applyPlan").disabled',polling=45);self.click('#applyPlan')
    def check_plan(self,manual):
        assert '16 题' in self.loc('#lessonBank').inner_text() and '16' in self.loc('#planPreview').inner_text()
        assert self.loc('[data-rule="delay"]').input_value()==('30' if manual else '14')
        assert self.loc('#planManual').is_checked()==manual==self.loc('[data-rule="lecture"]').is_checked()
        assert self.loc('[data-rule="concealed"]').is_checked()
    def bounds(self,sel):
        return self.pg.evaluate('''q=>[...document.querySelectorAll(q)].filter(e=>e.clientWidth>0&&e.scrollWidth>e.clientWidth+2).map(e=>[e.id||e.className||e.textContent.slice(0,10),e.clientWidth,e.scrollWidth])''',sel)
    def grades(self,mask):
        return parse(download(self.pg,lambda:self.click(mask))[1])
    def round(self,manual,main=False,mistakes=(),shots=False):
        keys=[];click,key,loc,run=self.click,self.key,self.loc,self.run
        if shots:self.save('flight')
        for i,r in enumerate(self.rows):
            if manual:
                run('advance(12)');assert loc('#challenge').is_hidden() and '已停表' in loc('#deskLive').inner_text(),loc('#deskLive').inner_text()
                if i%2:key('Enter')
                else:click('#deskAdvance')
            run('challengeNow()');q=loc('#task').text_content();assert q==r[0],(i,q,r[0])
            label=loc('#roundLabel').text_content()
            if not main:assert NAMES[i//4] in label,label
            assert ('30 秒' if manual else '14 秒') in label,label
            assert '第'+str(i%4+1)+'组' in loc('.lock b').inner_text()
            choices=loc('.lock button span').all_text_contents();assert sorted(choices)==sorted(r[1:5]);right=choices.index(r[1]);keys.append(right+1)
            if i==0:
                key('b');locked=loc('#roundLabel').inner_text();run('advance(22)');key('1');assert '讨论中' in loc('.lock b').inner_text() and locked==loc('#roundLabel').inner_text();key('b')
            if shots and i in (0,4,8,12):self.save('task'+str(i//4+1))
            if i==7:
                key('t');assert loc('#endClass').count();key('t');assert loc('#endClass').count()==0
            if i==10:
                click('#deskAdd');assert any(x in loc('#roundLabel').inner_text() for x in ('19 秒','18 秒','35 秒','34 秒'))
            choice=(right+1)%4 if i in mistakes else right
            if i%2:key(str(choice+1))
            else:run(f'twoAnswers({str(i not in mistakes).lower()})')
            if manual:
                run('advance(8)');assert '等待教师揭晓' in loc('#roundLabel').inner_text() and not loc('.lock button:enabled').count()
                key(str((choice+1)%4+1));assert not loc('#challenge.reveal').count()
                key('Enter') if i%2 else click('#deskAdvance')
            assert loc('#challenge.reveal').count() and ('答错' if i in mistakes else '答对') in loc('.lock b').inner_text(),(i,loc('.lock b').inner_text())
            if manual:
                run('advance(5)');assert loc('#challenge.reveal').count();key('Enter') if i%2==0 else click('#deskAdvance')
            else:run('advance(26)')
        assert loc('#studentView').count()==1
        assert all(sorted(keys[i::4])==[1,2,3,4] for i in range(4))
        return keys

def auto(b,src,dest,rows,channel):
    cases=[]
    for flat in [True,False]:
        for manual in [False,True]:
            t=Fixed(b,src,dest,rows,channel,flat=flat);run,key,click,loc=t.run,t.key,t.click,t.loc
            photos=not flat and not manual
            if manual:click('[data-session="1"]')
            if photos:t.save('front')
            click('#airStart');keys=t.round(manual,mistakes=[0,4,13,14],shots=photos)
            if photos:t.save('honors')
            click('#airReport');assert '准点返航' in loc('.routeAdvice b').inner_text()
            if photos:t.save('score')
            chart=t.grades(SECOND);assert [r[4] for r in chart[1:5]]==['3','3','4','2'] and chart[-1][3:]==['16','12','75%','4','0','4']
            assert loc('[data-review="2"]').is_disabled()
            click('[data-review="3"]');assert '1 / 2' in loc('#boardIndex').inner_text() and not loc('.boardFeedback').count()
            for i in (13,14):
                assert loc('#boardCard h3').inner_text()==rows[i][0]
                key('1');key('Space');assert rows[i][1] in loc('.boardFeedback').inner_text();key('ArrowRight')
            key('Escape');assert run('return document.activeElement.dataset.review')=='3'
            click(GO);assert loc('[data-lab="3"]').get_attribute('aria-pressed')=='true'
            for j,answer in enumerate((2,4,1,3)):
                key('ArrowRight');assert loc(f'[data-lab="{j}"]').get_attribute('aria-pressed')=='true'
                assert not loc('.labExplain,.routeDrawing,.labRight,[data-pick][aria-pressed=true]').count()
                key(str((answer%4)+1));key('Space');assert not loc('.labRight,.labExplain').count() and loc('.routeDrawing').count()==1
                if photos:t.save('hint'+str(j))
                key(str(answer));key('Enter');assert '选对了' in loc('.labExplain').inner_text()
                assert loc('.labRight').get_attribute('data-pick')==str(answer-1)
                if photos:t.save('explain'+str(j))
                key('1');assert '选对了' in loc('.labExplain').inner_text();key('Space');assert not loc('.labRight,.labExplain,.routeDrawing,[data-pick][aria-pressed=true]').count()
            click(FIRST);again=t.grades(SECOND);assert again==chart
            click(FIRST);click(GO);assert loc('#airReport').count()
            loc('#realNames').check(force=True);click('#airReport');assert t.grades(SECOND)==chart;click(FIRST);assert not loc('#realNames').is_checked()
            grades=t.grades('#lessonScore');assert grades[0][2]=='匿名编号' and grades[2][:8]==['16','16','12','75%','0','0','0','0'],grades[:3]
            click(SECOND);assert loc('#lastLesson').count();click(FIRST);assert '云港课堂' in loc('#teacherBtn').text_content();click('#teacherBtn');click('#airStart');assert loc('#app').get_attribute('data-panel')=='handover';click(FIRST)
            click('#airDesk');click('#lastLesson');assert t.grades('#lessonScore')==grades;click(SECOND);click('#clearLesson');click(GO);assert not loc('#lastLesson').count()
            click(FIRST);click('#teacherBtn');click('#airAdjust');t.check_plan(manual);click(FIRST);click('#teacherBtn');click('#airStart');click(GO);assert loc('#teacherStrip').is_visible()
            t.close();cases.append(dict(renderer='2D' if flat else '3D',manual=manual,positions=keys,answers=16,review=2,retry=4,summary=chart,grades=grades[2],cleared=True,errors=t.errors));print('Class',channel,'flat',flat,'manual',manual,flush=True)
    return cases

def layout(b,src,dest,rows,channel):
    t=Fixed(b,src,dest,rows,channel,touch=True);click,key,loc,run=t.click,t.key,t.loc,t.run
    assert run('return !window.XLSX && el("#airJet").complete && el("#airJet").naturalWidth>10')
    full=run('return document.fullscreenEnabled')
    for j,f in enumerate(sorted(src.glob('0*.json'))):
        click(f'[data-session="{j}"]');name,payload=download(t.pg,lambda:click('#airSave'));assert name==f.name and payload==f.read_bytes()
    click('[data-session="0"]');loc('[data-session="0"]').focus();key('ArrowRight');assert '30 秒' in loc('#airStats').inner_text();key('ArrowLeft');assert '14 秒' in loc('#airStats').inner_text()
    loc('[data-step="0"]').focus();key('End');assert '04 / 04' in loc('#airStationIndex').inner_text();key('ArrowRight');assert '01 / 04' in loc('#airStationIndex').inner_text();key('ArrowLeft');key('Home')
    audio=loc('#airSound').get_attribute('aria-pressed');click('#airSound');assert loc('#airSound').get_attribute('aria-pressed')!=audio
    click('#airSound');assert loc('#airSound').get_attribute('aria-pressed')==audio
    if full:
        run('el("#airFull").focus()');key('Enter');t.pg.wait_for_function('!!document.fullscreenElement',polling=50);key('Enter');t.pg.wait_for_function('!document.fullscreenElement',polling=50)
    key('Escape');assert '云港课堂' in loc('#teacherBtn').text_content() and loc('#modal').is_hidden();click('#teacherBtn')
    reports=[]
    inspect=r'''()=>{
      const root=el('#body'),rect=e=>e.getBoundingClientRect();let err=[],start=[];
      const els=[...document.querySelectorAll('#airBrief button,#airBrief h1,#airBrief p,#airStats,#airCue,#airFocus,.airBrand,.airTag,.airLive')];
      for(const e of els){
        if(!e.clientWidth)continue;
        const r=rect(e),name=e.id||e.className||e.textContent.trim().slice(0,10);
        if(r.x<-.5||r.right>innerWidth+.5||r.y<-.5||r.bottom>root.scrollHeight+1)err.push([name,'bounds',r.x,r.right,r.bottom,root.scrollHeight]);
        if(e.tagName!=='H1'&&e.scrollWidth>e.clientWidth+2)err.push([name,'width',e.clientWidth,e.scrollWidth]);
        if(e.tagName==='BUTTON'&&r.bottom<=innerHeight){
          const c=document.elementFromPoint((r.left+r.right)*.5,(r.top+r.bottom)*.5);
          if(!e.contains(c))err.push([name,'covered',c.id]);
        }
      }
      for(const [a,b] of [['.airBrand','.airTopTools'],['#airAdjust','#airStart'],['#airCue','#airSave'],['#airFocus','#airStart'],['#airHint','#airAdjust'],['.airLive','#airPath'],['.airDispatch p','#airMode'],['#airPath','#airStart']]){
        const x=rect(el(a)),y=rect(el(b));if(Math.min(x.right,y.right)-Math.max(x.left,y.left)>1&&Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top)>1)err.push(['overlap',a,b]);
      }
      const s=rect(el('#airStart'));if(s.bottom>innerHeight+1)err.push(['start below fold',s.bottom,innerHeight]);
      if(rect(root).x!==0 || root.scrollWidth>innerWidth+1)err.push(['body width',rect(root).x,root.scrollWidth]);
      return {err,top:Math.round(s.top),bottom:Math.round(s.bottom),scroll:root.scrollHeight-root.clientHeight};}'''
    for index,(w,h) in enumerate(SIZES):
        t.size(w,h);run('el("#body").scrollTop=0');stats=[]
        for j in range(4):
            run(f'ui(\'[data-step="{j}"]\');ui(\'[data-session="{j%2}"]\');');v=t.pg.evaluate(inspect);stats.append(v)
            assert not v['err'],(w,h,j,v)
            assert loc('#airIllustration').get_attribute('data-place')==str(j)
            if w==1366 or (w,h) in ((390,844),(320,568),(568,320),(768,1024),(1024,768)) and j==0:t.save(f'cover-{w}x{h}-{j}')
        assert max(r['top'] for r in stats)-min(r['top'] for r in stats)<=1,(w,h,stats)
        reports.append([w,h,stats[0]])
    def touch(q):
        t.pg.eval_on_selector(q,'e=>e.scrollIntoView({block:"nearest"})');run('advance(1)');r=loc(q).bounding_box();x=r['x']+r['width']/2;y=r['y']+r['height']/2
        assert t.pg.evaluate('([x,y,q])=>document.querySelector(q).contains(document.elementFromPoint(x,y))',[x,y,q]),(q,r)
        t.pg.touchscreen.tap(x,y);run('advance(1)')
    t.size(320,568);touch('[data-step="1"]');assert loc('#airIllustration').get_attribute('data-place')=='1'
    touch('[data-session="0"]');touch('#airStart');run('challengeNow()');assert loc('#task').text_content()==rows[0][0]
    for i in range(16):
        run('challengeNow()');q=loc('#task').text_content();assert q==rows[i][0]
        j=loc('.lock button span').all_text_contents().index(rows[i][1]);
        touch(f'.lock button:nth-of-type({j+1})');assert '答对' in loc('.lock b').inner_text();run('advance(26)')
        if i==0:t.size(568,320)
        if i==4:t.size(390,844)
        if i==8:t.size(1024,768)
    touch('#airReport');assert '全部答对' in loc('.routeAdvice b').text_content();assert loc('[data-review]:enabled').count()==0
    for i,(w,h) in enumerate(SIZES):
        t.size(w,h);wide=t.bounds('#panel,#body,#modalActions,#modalActions button,.routeRow,.routeReview button,.routeGrade')
        assert not wide,(w,h,wide)
        touch(f'[data-extra-task="{i%4}"]')
        for trial in range(4):
            click(f'[data-lab="{trial}"]');click('[data-pick="0"]');click(GO);assert not loc('.labRight').count();click(GO)
            wide=t.bounds('#panel,#body,#modalActions,#modalActions button,#routeLab nav button,#routeExercise,#routeSteps,[data-pick]');assert not wide,(w,h,trial,wide)
            assert run('''const b=el('#body').getBoundingClientRect(),r=el('#routeSteps').getBoundingClientRect();return r.bottom<=b.bottom+4 || el('#body').scrollHeight-el('#body').clientHeight-el('#body').scrollTop<3;'''),(w,h,trial)
        if i in (6,7,8):t.save(f'portrait-{w}x{h}')
        if i==7:
            t.size(568,320);assert run('return el("#routeSteps").getBoundingClientRect().bottom<el("#body").getBoundingClientRect().bottom+4');t.size(w,h)
        click(FIRST)
    t.close();return dict(sizes=reports,stations=4,examples=4,answers=16,fullscreen=full,errors=t.errors)

def imports(b,src,dest,rows,channel):
    collection=[]
    for j,f in enumerate(sorted(src.glob('0*.json'))):
        t=Fixed(b,src,dest,rows,channel,main=True);t.import_plan(str(f),main=True);t.check_plan(bool(j))
        t.click(GO);keys=t.round(bool(j),main=True);assert not t.loc('#airReport').count();t.click(GO)
        score=t.grades('#lessonScore');assert score[2][:5]==['16','16','16','100%','0']
        t.close();collection.append(dict(file=f.name,source=sha(f),positions=keys,grades=score[2],errors=t.errors))
    t=Fixed(b,src,dest,rows,channel,main=True);t.click('#teacherBtn');t.click('#lessonBank')
    assert t.run('return !window.XLSX');f=src/'教师用-题库与解析.csv';t.loc('#courseFile').set_input_files(str(f));t.pg.wait_for_function('el("#coursePreview").textContent.includes("饮用水")',polling=40)
    assert t.run('return !!window.XLSX');t.click(GO);assert '16 题' in t.loc('#lessonBank').inner_text();t.click(GO);t.run('challengeNow();twoAnswers(true)');assert '答对' in t.loc('.lock b').inner_text()
    t.close();collection.append(dict(file=f.name,source=sha(f),rows=16,errors=t.errors));return collection

def exceptions(b,src,dest,rows,channel):
    t=Fixed(b,src,dest,rows,channel);click,loc,key,run=t.click,t.loc,t.key,t.run
    # Do not overwrite a teacher's draft. Changing a field, even in a regular
    # project, should enable the handover confirmation until the desk is reset.
    click('#airDesk');loc('[data-rule="delay"]').fill('26');key('Enter');click(FIRST);click('#teacherBtn');click('#airAdjust')
    assert loc('#app').get_attribute('data-panel')=='handover';click(SECOND);assert loc('[data-rule="delay"]').input_value()=='26'
    click('#clearLesson');click(GO);click(FIRST);click('#teacherBtn');click('[data-session="1"]');click('#airStart')
    def ask(n):
        click('#deskAdvance');run('challengeNow()');assert loc('#task').text_content()==rows[n][0]
    def order(s):
        click('#deskPause');click('[data-order="'+s+'"]')
    ask(0);order('skip');ask(1);order('reveal');click('#deskAdvance')
    ask(2);run('twoAnswers(false)');click('#deskAdvance');order('reissue');run('twoAnswers(true)');click('#deskAdvance');click('#deskAdvance')
    ask(3);run('twoAnswers(true)');click('#deskAdvance');click('#deskAdvance')
    ask(4);run('advance(308)');click('#deskAdvance');click('#deskAdvance');ask(5)
    click('#deskPause');click('#backupLesson');name,blob=download(t.pg,lambda:click(GO));assert '进度' in name and '编号' in name
    click(FIRST);click('#endClass');click(GO)
    click('#airReport');stats=t.grades(SECOND);assert stats[1][3:]==['2','1','50%','1','0','1'] and stats[2][3:]==['1','0','0%','1','1','1'],stats
    assert [r[5] for r in stats[3:5]]==['—','—'] and stats[-1][3:]==['3','1','33%','2','1','2']
    click(FIRST);click(GO);scores=t.grades('#lessonScore');assert scores[2][:8]==['16','3','1','33%','1','1','1','1'],scores[:3]
    click(SECOND);click('#clearLesson');click(GO);assert not loc('#lastLesson').count();t.close()
    # A real anonymous progress download must be restorable in a clean context.
    u=Fixed(b,src,dest,rows,channel);u.import_plan({'name':name,'buffer':blob,'mimeType':'application/json'})
    assert u.loc('#app').get_attribute('data-panel')=='control';u.click(GO);assert u.loc('#task').text_content()==rows[5][0]
    u.run('twoAnswers(true)');u.click('#deskAdvance');u.click('#deskPause');u.click('#endClass');u.click(GO);u.click('#airReport')
    resumed=u.grades(SECOND);assert resumed[-1][3:]==['4','2','50%','2','1','2'],resumed
    u.close()
    # No lesson marks, and an unrelated regular class, are separate cases.
    v=Fixed(b,src,dest,rows,channel);v.click('#airStart');v.click('#deskPause');v.click('#endClass');v.click(GO);v.click('#airReport')
    zero=v.grades(SECOND);assert zero[-1][3:]==['0','0','—','0','0','0'] and not v.loc('[data-review]:enabled').count()
    v.click(FIRST);v.click(SECOND);v.click('#clearLesson');v.click(GO);v.click(GO);v.run('challengeNow()');assert v.loc('#task').text_content() not in (r[0] for r in rows)
    v.click('#deskPause');v.click('#endClass');v.click(GO);assert not v.loc('#airReport').count();v.close()
    return dict(unsavedDraft=True,unrelated=False,interrupted=scores[2],summary=stats,resume=resumed,empty=zero,errors=t.errors+u.errors+v.errors)

def sheet(b,src,dest,rows,channel):
    page=src/'云港补给行动-随堂练习单.html';u=b.new_page(offline=True,viewport={'width':1080,'height':1200});u.set_default_timeout(7500);errors=watch(u)
    u.goto(page.as_uri());u.evaluate('document.fonts.ready');assert not u.locator('details').get_attribute('open');u.locator('summary').click()
    assert u.locator('details section').count()==4 and u.locator('article').count()==4
    for j,(key,label) in enumerate([(2,'72 瓶'),(4,'9 袋'),(1,'76 千米'),(3,'14 时 18 分')]):
        assert ('第 '+str(key)+' 项') in u.locator('details section').nth(j).inner_text()
        opts=u.locator('article').nth(j).locator('.choices>div');assert opts.count()==4 and opts.nth(key-1).text_content()==str(key)+label
    widths=(1240,1024,900,740,568,390,320)
    for w in widths:
        u.set_viewport_size(dict(width=w,height=934));info=u.evaluate('''()=>[document.documentElement.scrollWidth,...[...document.querySelectorAll('article,.choices>div,header,details')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>[e.tagName,e.clientWidth,e.scrollWidth])]''');assert info==[w],info
    u.evaluate('window.print=()=>window.willPrint=true');u.locator('header button').click();assert u.evaluate('window.willPrint')
    u.set_viewport_size(dict(width=695,height=1040));u.emulate_media(media='print');assert u.locator('details').is_hidden() and u.locator('header').is_hidden() and u.locator('footer').is_visible()
    assert '参考答案' not in u.locator('body').inner_text();pages={}
    for k in ('A4','Letter'):
        data=u.pdf(format=k,print_background=False,display_header_footer=False);pages[k]=len(re.findall(rb'/Type\s*/Page\b',data));assert pages[k]==1,pages
    wide=u.evaluate('''()=>[...document.querySelectorAll('article,.choices>div,main,section')].filter(e=>e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1).map(e=>[e.tagName,e.clientWidth,e.scrollWidth,e.clientHeight,e.scrollHeight])''');assert not wide,wide
    u.screenshot(path=dest/(channel+'-paper.jpg'),quality=96,full_page=True);u.emulate_media(media='screen');u.set_viewport_size(dict(width=1044,height=650));u.locator('summary').click();u.screenshot(path=dest/(channel+'-sheet.jpg'),quality=95,full_page=True)
    u.locator('a').click();u.locator('#airStart').wait_for();assert u.url==(src/PAGE).as_uri() and not errors,errors;u.close()
    return dict(file=page.name,source=sha(page),pages=pages,widths=widths,answersHidden=True,errors=errors)

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--folder',type=Path,default=BASE/'课例');ap.add_argument('--browser',choices=['msedge','chrome'],default='msedge');ap.add_argument('--part',choices=['real','auto','layout','imports','exceptions','sheet','all'],default='all');a=ap.parse_args()
    src=a.folder.resolve();course=src/PAGE;digest=sha(course);dest=ROOT/'test-out'/'course-check'/digest[:12];dest.mkdir(exist_ok=True,parents=True)
    rows=parse((src/'教师用-题库与解析.csv').read_bytes())[1:];expect_rows(rows)
    jobs= ['layout','auto','imports','exceptions','sheet','real'] if a.part=='all' else [a.part]
    with sync_playwright() as pw:
        for job in jobs:
            b=pw.chromium.launch(channel=a.browser,headless=True,args=['--mute-audio','--enable-unsafe-swiftshader'])
            t=time.monotonic();ans=globals()[job](b,src,dest,rows,a.browser)
            assert sha(course)==digest
            record=dict(build=digest,main=sha(GAME),browser=a.browser,version=b.version,suite=job,duration=round(time.monotonic()-t,2),result=ans)
            b.close();(dest/f'{a.browser}-{job}.json').write_text(json.dumps(record,ensure_ascii=False,indent=2),'utf8');print('PASS',job,a.browser,digest[:12],record['duration'],flush=True)
if __name__=='__main__':main()
