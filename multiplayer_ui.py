"""Exercise the four classroom routes with real taps, two simultaneous pointers and a fixed game clock."""
import argparse, csv, json, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
from ui_clock import clock, answers

root=Path(__file__).resolve().parent
ap=argparse.ArgumentParser()
ap.add_argument('--html',type=Path,default=root/'星穹战机 3.0.html')
ap.add_argument('--gpu',action='store_true')
ap.add_argument('--chrome',action='store_true')
args=ap.parse_args()
(root/'test-out').mkdir(exist_ok=True)
out=Path(tempfile.mkdtemp(dir=root/'test-out',prefix='formation-'))
print('Evidence',out,flush=True)
helpers=r'''
window.pick=(sel,v)=>{let e=el(sel);e.value=v;if(e.value!==v)throw Error('missing '+sel+' '+v);e.dispatchEvent(new Event('change',{bubbles:true}))};
window.fill=(sel,v)=>{let e=el(sel);e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))};
window.gold=()=>ui('#modalActions .gold');
window.reportNow=()=>until(()=>!!el('#refit')||!el('#modal').hidden,170);
window.choice=(i,right)=>{
 const text=correct[(el('.u'+i+' .sideQuestion') || el('#task')).textContent];if(!text)throw Error('unknown task');
 const chosen=[...document.querySelectorAll('#answerGrid .u'+i+' button')].find(e=>(e.querySelector('span')?.textContent===text)===right);
 if(!chosen||chosen.disabled)throw Error('unavailable answer');return chosen;
};
window.answer=(...values)=>{challengeNow();for(let i=0;i<values.length;i++)choice(i,values[i]).click();advance(1,16)};
window.skipCut=()=>{if(!el('#skipCut').hidden)ui('#skipCut')};
window.students=()=>JSON.parse(localStorage.getItem('nova.sunchase4.savedClasses.v1')).classes[0].hangar.pilots;
window.bind=(i,n)=>{ui('[data-seat="'+i+'"]');pick('#studentPilot','N'+n);gold()};
window.hitCheck=e=>{let r=e.getBoundingClientRect(),top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return e.contains(top)&&r.width>=20&&r.height>=20};
window.outside=selectors=>[...document.querySelectorAll(selectors)].filter(e=>e.offsetWidth).filter(e=>{let b=e.getBoundingClientRect();return b.top<-.5||b.left<-.5||b.bottom>innerHeight+.5||b.right>innerWidth+.5}).map(e=>e.id||e.className);
window.collisions=()=>{
 const nodes=[...document.querySelectorAll('#challenge,#formationStrip,#onDeck,#matchTop,.side,#teacherStrip,#pauseBtn,#audio')].filter(e=>e.offsetWidth);
 let issues=[];
 for(let i=0;i<nodes.length;i++)for(let j=0;j<i;j++){
  const a=nodes[i],b=nodes[j],r=a.getBoundingClientRect(),t=b.getBoundingClientRect();
  if(Math.min(r.right,t.right)-Math.max(r.x,t.x)>3&&Math.min(r.bottom,t.bottom)-Math.max(r.y,t.y)>3)issues.push([a.id||a.className,b.id||b.className]);
 }
 return issues;
};
'''
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome' if args.chrome else 'msedge',headless=True,args=['--mute-audio','--enable-unsafe-swiftshader' if args.gpu else '--disable-webgl'])
    p=browser.new_page(offline=True,has_touch=True,viewport=dict(width=1366,height=768),accept_downloads=True)
    p.set_default_timeout(8000);errors=[]
    p.on('dialog',lambda d:d.accept());p.on('pageerror',lambda e:errors.append(str(e)[:220]))
    p.on('console',lambda e:errors.append(e.text[:220]) if e.type=='error' else None)
    p.on('request',lambda r:errors.append(r.url[:60]) if r.url.startswith(('http:','https:')) else None)
    p.add_init_script(clock+';window.correct='+json.dumps(answers)+';\n'+helpers)
    c=p.context.new_cdp_session(p)
    c.send('Emulation.setTouchEmulationEnabled',{'enabled':True,'maxTouchPoints':5})
    run=p.evaluate
    def snap(tag):
        run('advance(1,16)');p.wait_for_timeout(60)
        p.screenshot(path=out/(tag+'.jpg'),quality=93,animations='disabled')
    def tap(sel):
        p.locator(sel).first.tap();run('advance(1,16)')
    def size(w=1366,h=768):
        p.set_viewport_size(dict(width=w,height=h));p.wait_for_timeout(70);run('advance(2,16)')
    def touch_pair(red,blue):
        points=[]
        for i,ok in enumerate((red,blue)):
            x,y=run('([i,r])=>{let e=choice(i,r),b=e.getBoundingClientRect();if(!hitCheck(e))throw Error("touch blocked");return [b.x+b.width/2,b.y+b.height/2]}',[i,ok])
            assert (i==0)==(x<p.viewport_size['width']/2),(i,x)
            points.append(dict(id=i+1,x=x,y=y,radiusX=4,radiusY=4,force=1))
        c.send('Input.dispatchTouchEvent',dict(type='touchStart',touchPoints=points))
        p.wait_for_timeout(35)
        c.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
        run('advance(1,16)');assert run("el('#challenge').classList.contains('reveal')")
        assert [v.startswith('答对') for v in run("[...document.querySelectorAll('.lock b')].map(e=>e.textContent.split('　').pop())")]==[red,blue]
    viewports=[(320,568),(390,844),(568,320),(844,390),(820,1024),(1024,600),(1280,720),(1366,768),(1920,1080)]
    def geometry(tag,all_sizes=True):
        for w,h in viewports if all_sizes else [(1024,600),(1366,768)]:
            size(w,h);bad=run('collisions()');outside=run("outside('#formationStrip,.formationSeat,#task,#challenge,#answerGrid,#teacherStrip,#matchTop,.side,#audio,#pauseBtn')")
            if bad or outside or w in (568,1366):snap(f'{tag}-{w}')
            assert not bad and not outside,(tag,w,h,bad,outside)
            assert run("hitCheck(el('#pauseBtn')) && hitCheck(el('#audio'))"),(tag,w,h,'blocked tools')
            if w>=960:
                assert run("[...document.querySelectorAll('#answerGrid button')].every(hitCheck)"),(tag,w,h,'buttons')
        size()
    def start():
        tap('#modalActions .gold');run('advance(1,16)');assert run("!el('#challenge').hidden && el('#roundLabel').textContent.includes('秒')"), 'quick start needs a tap'
    def leave():
        run('skipCut();finishNow();homeNow();advance()');assert p.locator('#home').is_visible()
    try:
        p.goto(args.html.resolve().as_uri());run('document.fonts.ready.then(()=>advance(4))')
        assert run("!!el('#world').getContext('webgl2')")==args.gpu
        for w,h in viewports:
            size(w,h)
            assert not run("outside('#home button,#tools button,#pilots,h1')"),(w,h)
            assert run("[...document.querySelectorAll('#deck button,#actionRow button,#extraMenu summary')].every(hitCheck)"),(w,h,'quick buttons')
            run("ui('#extraMenu summary');advance(3)")
            assert run("[...document.querySelectorAll('#toolList button')].every(hitCheck)"),(w,h,'teacher menu')
            run("ui('#extraMenu summary');advance(3)")
        size();snap('home');tap('#quickVoyage');tap('#closeBtn');tap('#quickDuel');snap('select');start()
        assert len(set(p.locator('.sideQuestion').all_inner_texts()))==2
        geometry('duel');tap('#audio');assert run("el('#audio').ariaPressed==='true'");tap('#audio')
        tap('#pauseBtn');paused=run("el('#roundLabel').textContent");run('advance(130)');assert run("el('#roundLabel').textContent")==paused
        tap('#modalActions .gold');touch_pair(False,True);run('challengeNow()');touch_pair(False,True)
        assert run("!el('#skipCut').hidden && el('#superArt').getAnimations()[0].effect.getTiming().duration===950")
        tap('#skipCut');assert run("el('#superArt').hidden && el('#skipCut').hidden")
        run('answer(false,true);answer(false,true);answer(false,true);answer(false,true);reportNow()');snap('blue')
        assert '蓝方' in p.locator('#title').inner_text() and '1 连胜' in p.locator('.defendRow').inner_text()
        wallet=run("el('#wallet').textContent");tap('#newRival');tap('#closeBtn');assert run("el('#wallet').textContent")==wallet
        tap('#defend');run('for(let i=0;i<6;i++)answer(false,true);reportNow()')
        assert '蓝方守擂' in p.locator('.defendRow').inner_text() and '2 连胜' in p.locator('.defendRow').inner_text()
        tap('#retryTeam');run('while(el("#modal").hidden){if(!el("#challenge").hidden&&!el("#challenge").classList.contains("reveal"))answer(true,false);advance(3)}');assert not p.locator('#defend').count()
        run('homeNow();advance()');print('PASS paired touch, pause, mute, 950 ms, skip, blue-side streak and retry isolation',flush=True)
        tap('#quickDuel');tap('[data-quick-mode=coop]');run("pick('#rounds','12')");start();geometry('coop')
        # A promotion on answering must not lose the two aircraft while their
        # next sprites decode. Read draw calls in the actual answer frame.
        touch_pair(True,True);assert '合击' in p.locator('#strikeCall').inner_text()
        if not args.gpu:
            poses=run('ships.filter(p=>p.y>innerHeight*.72 && p.w>100)')
            assert len(poses)==2 and poses[0]['x']<683<poses[1]['x'],poses
        run('advance(3)');snap('sync')
        run('answer(true,false);answer(true,false);answer(false,false)');assert '待救援' in p.locator('.s1 small').inner_text();snap('down')
        run('answer(true,false)');assert '救援' in p.locator('#strikeCall').inner_text() and '45' in p.locator('.s1 small').inner_text();snap('rescue')
        run('for(let i=0;i<6;i++)answer(true,true);reportNow()');assert '17 / 22' in p.locator('#body').inner_text() and '母舰击破' in p.locator('#title').inner_text();run('homeNow()')
        print('PASS shared boss, double beam, downed seat, partner rescue and collective victory',flush=True)
        for count in (3,4):
            tap('#quickTeam');tap('[data-quick-mode=relay]');tap(f'[data-groups="{count}"]');run("pick('#rounds','2')");start()
            assert p.locator('.formationSeat').count()==count and p.locator('.seatFrame canvas').count()==count
            geometry(f'race-{count}',count==4)
            run('answer(true)');assert p.locator('.surging').count()==1 and '600' in p.locator('.surging').inner_text()
            snap(f'boost-{count}');run(f'for(let i=1;i<{2*count};i++)answer(i%{count}===0);reportNow()')
            assert p.locator('.record.tally').count()==count and '赤焰队' in p.locator('#title').inner_text()
            run('homeNow();advance()')
        print('PASS equal turns, 3 and 4 ship lanes, sprint, score and final ranking',flush=True)
        tap('#quickTeam');tap('#editList');run("fill('#roster',Array.from({length:12},(_,i)=>'中队'+(i+1)).join('，'));pick('#rounds','1')");start();geometry('raid12')
        run('for(let i=0;i<4;i++)answer(true)');assert run("[...document.querySelectorAll('.formationSeat strong')].reduce((n,e)=>n+parseInt(e.textContent),0)")==100
        snap('damage');run('for(let i=4;i<9;i++)answer(true)');assert '母舰击破' in p.locator('#strikeCall').inner_text()
        run('answer(true);answer(true);answer(true);reportNow()');assert '12 / 12' in p.locator('#body').inner_text();run('homeNow()')
        print('PASS 12-group damage, finishing blow, all groups still get their turn',flush=True)
        run(r'''ui('#teacherBtn');ui('#lessonRoster');pick('#deskCount','4');fill('#deskPaste','匿名甲\tN1\n匿名乙\tN2\n匿名丙\tN3\n匿名丁\tN4\n匿名戊\tN5\n匿名己\tN6\n匿名庚\tN7\n匿名辛\tN8');ui('#deskOrder');fill('#classTitle','测试班');ui('#classSave');gold();ui('#modalActions button');advance()''')
        assert run('students().length')==8
        tap('#quickDuel');run("bind(0,1);bind(1,2);pick('#rounds','4');gold();for(let i=0;i<4;i++)answer(true,false);reportNow();ui('#bankCrate');advance()")
        assert run("students().find(p=>p.no==='N1').wins===1")
        assert '匿名' not in p.locator('#body').inner_text();tap('#defend');run("for(let i=0;i<4;i++)answer(false,true);reportNow();ui('#bankCrate');advance()")
        assert run("students().find(p=>p.no==='N2').played===1 && students().filter(p=>p.played).length===3 && students().find(p=>p.no==='N1').played===2")
        run('homeNow()');tap('#quickTeam');run("pick('#hallClass','0')");start();geometry('class-boss',False)
        run("for(let i=0;i<8;i++)answer(true);reportNow()")
        assert 'MVP' in p.locator('#refit').inner_text();tap('#bankCrate')
        assert '匿名' not in p.locator('#body').inner_text() and run('students().every(p=>p.owned.length>0)')
        with p.expect_download() as down:run("ui('#exportScores')")
        dest=out/'scores.csv';down.value.save_as(dest);data=dest.read_text('utf-8-sig')
        assert '匿名' not in data and 'N1' not in data and '第1组' in data
        run('homeNow();advance()');assert run("el('#formationStrip').childElementCount===0 && !el('#battle').textContent.includes('匿名')")
        print('PASS bound challenger rotation, same ship, anonymous exports, class blind boxes, MVP and cleanup',flush=True)
        # Retrying misses creates a practice squad without a paid crew. The
        # class must still be anonymous on screen, in ARIA labels and in CSV.
        tap('#quickTeam');tap('[data-quick-mode=relay]');run("pick('#hallClass','0');pick('#rounds','1')");start()
        run('for(let i=0;i<4;i++)answer(false);reportNow()')
        assert p.locator('#retryTeam').is_visible() and '匿名' not in p.locator('#body').inner_text()
        before=run('students()')
        for retry in range(2):
            tap('#retryTeam');run('challengeNow()')
            assert '第1组' in p.locator('.lock b').inner_text()
            assert run("!el('#battle').innerText.includes('匿名') && ![...el('#battle').querySelectorAll('[aria-label]')].some(e=>e.getAttribute('aria-label').includes('匿名'))")
            run('for(let i=0;i<4;i++)answer(i===0);reportNow()')
            assert '匿名' not in p.locator('#body').inner_text() and run('students()')==before
            with p.expect_download() as down:run("ui('#exportScores')")
            dest=out/f'practice-{retry}.csv';down.value.save_as(dest);data=dest.read_text('utf-8-sig')
            assert '匿名' not in data and 'N1' not in data and '第1组' in data
        run('homeNow();advance()')
        print('PASS twice-retried bound roster remains numbered in battle, ARIA, reports and CSV, no duplicate rewards',flush=True)
        # A saved class may have severely uneven group sizes. A class of 240
        # students must never offer 229 questions per group across twelve groups.
        run("""(()=>{const big={title:'不均分',names:Array.from({length:12},(_,i)=>'组'+(i+1)),groups:[Array.from({length:229},(_,i)=>'学员'+(i+1)),...Array.from({length:11},(_,i)=>['访客'+i])]};const key='nova.sunchase4.savedClasses.v1',book=JSON.parse(localStorage.getItem(key));book.classes.push(big);localStorage.setItem(key,JSON.stringify(book))})()""")
        p.reload();run("advance(3);ui('#quickTeam');pick('#hallClass','1')")
        assert run("Math.max(...Array.from(el('#rounds').options,o=>+o.value))===40 && el('#rounds').value==='40' && el('#unevenTeams').textContent.includes('229')")
        run("pick('#hallClass','0');ui('#editList');ui('#importRoster');fill('#namesPaste','临时甲\\n临时乙\\n临时丙\\n临时丁');pick('#groupsCount','2');ui('#shuffleNames');gold()")
        assert run("el('#hallClass').value===''&&!el('#unevenTeams') && el('#rounds').value==='2' && !el('#body').textContent.includes('已启用个人机库')")
        print('PASS 480-turn cap for uneven classes, switching to a temporary roster clears all bindings',flush=True)
        for k in ['raid','race']:
            p.reload();run(f'advance(2);ui("#teacherBtn");ui("[data-template={k}]");gold();challengeNow();advance()');geometry('teacher-'+k)
            run("ui('#deskDiscuss');advance(32);ui('#deskDiscuss');twoAnswers(true);advance(2)")
            assert p.locator('#feedback').is_visible()
        assert not errors,errors
        print('PASS teacher layout, held clock, no console, page errors or network requests',flush=True)
    except Exception:
        print('Details',errors,run("[el('#title').textContent,el('#body').textContent.slice(0,230),el('#matchRound').textContent,el('#battle').dataset.patrol,el('#roundLabel').textContent]"),flush=True)
        snap('issue');raise
    finally:browser.close()
