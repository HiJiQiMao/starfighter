"""Exercise simultaneous touch, read pause and three themes in each pair entry."""
from pathlib import Path
import argparse, json, tempfile
from playwright.sync_api import sync_playwright
from ui_clock import clock, answers

root=Path(__file__).resolve().parent
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--html',type=Path,default=root/'星穹战机 3.0.html')
parser.add_argument('--browser',choices=('chrome','msedge'),default='chrome')
parser.add_argument('--gpu',action='store_true')
args=parser.parse_args()
(root/'test-out').mkdir(exist_ok=True)
out=Path(tempfile.mkdtemp(dir=root/'test-out',prefix='pair-gates-'))
print('Evidence',out,flush=True)
viewports=[(320,568),(390,844),(568,320),(844,390),(1024,600),(1366,768),(1920,1080)]

def test(page):
    at=page.locator;run=page.evaluate
    page.set_default_timeout(9500)
    errors=[]
    page.on('request',lambda r:errors.append(r.url[:96]) if r.url.startswith(('http:','https:')) else None)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.add_init_script(clock+';window.correct='+json.dumps(answers)+''';
      window.gold=()=>ui('#modalActions .gold');
      window.openPair=()=>{ui('#quickDuel');gold();challengeNow()};
      window.targets=()=>[...document.querySelectorAll('#answerGrid .lock')].map(el=>{
        const q=(el.querySelector('.sideQuestion')||document.querySelector('#task')).innerText;
        const b=[...el.querySelectorAll('[data-answer]')].find(b=>b.querySelector('span').innerText===correct[q]);
        const r=b.getBoundingClientRect();
        return {x:r.x+r.width*.5,y:r.y+r.height*.5,i:Number(b.dataset.answer),n:el.querySelectorAll('[data-answer]').length,key:b.querySelector('kbd').innerText};
      });
      window.geometry=()=>[...document.querySelectorAll('#challenge, #tactics, #task, .sideQuestion, [data-answer], [data-lane], #pauseBtn')].filter(b=>b.offsetWidth).map(b=>{
        const r=b.getBoundingClientRect();return [r.x,r.y,r.width,r.height]
      });''')
    touch=page.context.new_cdp_session(page)
    def send(event,pts):
        touch.send('Input.dispatchTouchEvent',{'type':event,'touchPoints':[dict(id=i+1,x=x,y=y,radiusX=3,radiusY=3,force=1) for i,(x,y) in enumerate(pts)]})
    def shot(label):
        run('advance(1,16)');page.screenshot(path=out/(label+'.jpg'),quality=92,animations='disabled')
    def resize(w=1366,h=768):
        page.set_viewport_size(dict(width=w,height=h));page.wait_for_timeout(90);run('advance(3,16)')
    def reload():
        page.reload()
        page.wait_for_function("typeof document.querySelector('#quickDuel')?.onclick==='function'",polling=35)
        run('document.fonts.ready.then(()=>advance(4))')
    def upload(name,rows):
        run("ui('#bankBtn');ui('#newImport')")
        at('#fileBank').set_input_files(dict(name=name+'.json',mimeType='application/json',buffer=json.dumps(rows,ensure_ascii=False).encode()))
        page.wait_for_function("!el('#modalActions .gold').disabled",polling=30)
        run('gold()')
    def size_checks(tag):
        for w,h in viewports:
            resize(w,h)
            bad=run('''()=>[...document.querySelectorAll('#challenge,#task,.lock,#pauseBtn,#audio,[data-answer],[data-lane]')].filter(b=>{
              const r=b.getBoundingClientRect();if(!r.width||!r.height)return false;
              return r.x<-.5||r.y<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5||b.scrollWidth>b.clientWidth+2||
                (b.matches('button') && (!b.contains(document.elementFromPoint(r.x+r.width*.5,r.y+r.height*.5))||r.height<35));
            }).map(b=>[b.id||b.className,b.textContent.slice(0,14),b.getBoundingClientRect().toJSON()])''')
            if bad or w in [320,568,844,1366]: shot(f'{tag}-{w}')
            assert not bad,(tag,w,h,bad)
        resize()
    def reveal():
        run('advance(5,100)');assert 'reveal' in at('#challenge').get_attribute('class')
        assert all('答对' in label for label in at('.lock b').all_inner_texts()),at('.lock b').all_inner_texts()
    def correct_doors():
        # Read actual screen coordinates. This catches both projection errors
        # and discrepancies between a keypad label and the gate it activates.
        signs=run("""[...document.querySelectorAll('#laneSigns i')].map(el=>{
            const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
            return [el.innerText,x,y,document.elementFromPoint(x,y).id];})""")
        assert signs and all(s[3]=='world' for s in signs),signs
        assert [s[0] for s in signs]==at('[data-gate] kbd').all_inner_texts()
        coords={key:(x,y) for key,x,y,_ in signs}
        return [coords[b['key']] for b in run('targets()')]
    def tap_two(doors=False):
        pts=correct_doors() if doors else [(v['x'],v['y']) for v in run('targets()')]
        send('touchStart',pts);send('touchEnd',[]);run('advance(1,125)')
        assert at('[data-gate][aria-pressed=true]').count()==2 and at('.yes,.no').count()==0
        reveal()
    page.goto(args.html.resolve().as_uri());run('advance(4)')
    assert run("!!el('#world').getContext('webgl2')")==args.gpu
    assert at('#app').get_attribute('data-board')=='glass'
    run("ui('#comfortBtn');ui('[data-pace=pair]');ui('[data-answer-mode=fly]')")
    assert not at('#readPause').is_checked();shot('settings')
    run("ui('[data-pace=solo]')");assert at('#readPause').is_checked() and at('[data-answer-mode=choice]').get_attribute('aria-pressed')=='true'
    reload();run("ui('#quickDuel')");assert not at('#readPause').is_checked()
    assert '自动穿门' in at('#readHint').inner_text()
    run('gold();challengeNow();advance(2)')
    before=run('geometry()')
    far=correct_doors()
    y=690
    origins=[(200,y),(1160,y)]
    def swipe(points,destinations):
        send('touchStart',points)
        send('touchMove',destinations)
        send('touchEnd',[])
        run('advance(3)')
    def selected():
        return run("[...document.querySelectorAll('[data-gate][aria-pressed=true]')].map(e=>Number(e.dataset.gate))")
    # Lower-screen swipes use relative movement. Releasing a finger keeps the
    # selection adjustable. A second swipe can start anywhere on the same side.
    swipe(origins,[(33,y),(1330,y)])
    counts=[t['n'] for t in run('targets()')]
    assert selected()==[0,counts[1]-1]
    swipe([(333,y),(920,y)],[(590,y),(701,y)])
    assert selected()==[counts[0]-1,0]
    send('touchStart',origins);send('touchMove',[(36,y),(1330,y)])
    run('advance(2)');send('touchCancel',[]);run('advance(1)')
    assert selected()==[counts[0]-1,0]
    assert not at('.yes,.no').count()
    run('advance(40)')
    assert all(a[1]<b[1] for a,b in zip(far,correct_doors()))
    assert before==run('geometry()')
    shot('auto-mid')
    # Toggle the live reading preference twice. Gates should stop in place
    # and then resume their approach on the remaining clock.
    def toggle():
        run("ui('#pauseBtn');ui('#modalActions button:nth-child(2)');ui('#readPause');ui('#closeBtn');gold();advance(2)")
    toggle()
    stopped=correct_doors();run('advance(10)')
    assert stopped==correct_doors()
    toggle()
    run("until(()=>el('#roundLabel').innerText.includes('1 秒'))")
    near=correct_doors()
    assert all(a[1]<b[1] for a,b in zip(stopped,near))
    swipe([(x+(-66 if x<683 else 66),yy) for x,yy in near],near)
    assert selected()==[t['i'] for t in run('targets()')]
    assert at('#laneSigns i.aimed').count()==2 and not at('.yes,.no').count()
    shot('auto-near')
    run("until(()=>!document.querySelector('#laneSigns i'))")
    assert not at('.yes,.no').count()
    reveal()
    run('challengeNow();advance(2)')
    doors=correct_doors()
    page.touchscreen.tap(*doors[0]);run('advance(8)')
    assert '已锁定' in at('.u0 b').inner_text() and not at('.yes,.no').count()
    assert '滑动选道' in at('.u1 b').inner_text()
    p=at('.u1 [data-gate]').nth(run('targets()[1].i'))
    p.tap();reveal()
    run('challengeNow();advance(121)')
    assert all('超时' in label for label in at('.lock b').all_inner_texts())
    reload();run("ui('#quickDuel');ui('[data-quick-mode=coop]');gold();challengeNow();advance(5)")
    doors=correct_doors()
    swipe([(x+(-55 if x<683 else 55),yy) for x,yy in doors],doors)
    run("until(()=>!document.querySelector('#laneSigns i'))")
    reveal()
    assert '合击' in at('#strikeCall').inner_text()
    print('PASS real two-finger steering, cancel, late re-aim, freeze, automatic pass, staggered lock and timeout',flush=True)
    reload();run("ui('#quickDuel');ui('#readPause');ui('#closeBtn')")
    # A file reload can briefly hide preferences even with no bank or class saved.
    page.add_init_script('''(()=>{
      if (!sessionStorage.getItem('simulateMissingPrefs')) return;
      sessionStorage.removeItem('simulateMissingPrefs');
      const get=Storage.prototype.getItem;
      Storage.prototype.getItem=function(key){
        if (this===localStorage && key.endsWith('pairAnswer.v1')) return null;
        return get.call(this,key);
      };
    })()''')
    run("sessionStorage.setItem('simulateMissingPrefs','1')")
    reload();run("ui('#quickDuel')");shot('ready');assert at('#readPause').is_checked()
    assert at('[data-answer-mode=fly]').get_attribute('aria-pressed')=='true'
    run('gold();challengeNow();advance(10)')
    assert at('.laneList').count()==2 and len(set(at('.sideQuestion').all_inner_texts()))==2
    size_checks('split');before=run('geometry()');run('advance(19)');assert run('geometry()')==before
    two=run('targets()');page.touchscreen.tap(two[0]['x'],two[0]['y']);run('advance(2)');shot('crossing')
    assert '穿门中' in at('.u0 b').inner_text() and '请选择' in at('.u1 b').inner_text()
    run('advance(4)');assert '已锁定' in at('.u0 b').inner_text() and not at('.yes,.no').count()
    assert before==run('geometry()');page.keyboard.press(two[1]['key'].lower());reveal();shot('reveal')
    run('challengeNow()');tap_two();print('PASS independent preferences, stable geometry, dual tap, keyboard and same-frame crossing',flush=True)
    reload();run("ui('#quickDuel');ui('[data-quick-mode=coop]');ui('[data-board-tone=night]');gold();challengeNow();advance(9)")
    assert at('#app').get_attribute('data-board')=='night' and not at('.sideQuestion').count()
    size_checks('coop');tap_two(doors=True);assert '合击' in at('#strikeCall').inner_text()
    run("challengeNow();ui('#pauseBtn');ui('#modalActions button:nth-child(2)')")
    assert at('#readPause').is_checked();run("ui('[data-board-tone=light]');ui('#readPause');ui('#closeBtn');gold();advance(3)")
    assert at('#app').get_attribute('data-board')=='light';shot('cruise')
    reload();run("ui('#quickDuel')");assert not at('#readPause').is_checked();run("ui('#readPause');gold();challengeNow();advance(10)")
    y=595
    # Tap / slight wobble must never choose a gate. A cancellation clears both previews.
    origin=[(497,y),(869,y)]
    send('touchStart',origin);send('touchMove',[(x+3,y+5) for x,_ in origin]);send('touchEnd',[]);run('advance(3)')
    assert not at('[data-gate][aria-pressed=true]').count()
    send('touchStart',origin);send('touchMove',[(380,y),(981,y)]);run('advance(2)')
    assert at('[data-gate][aria-pressed=true]').count()==2
    send('touchCancel',[]);run('advance(2)');assert not at('[data-gate][aria-pressed=true]').count()
    dest=correct_doors();start=[(x+(-55 if x<683 else 55),y) for x,_ in dest]
    send('touchStart',start);send('touchMove',dest);run('advance(3)');shot('aim')
    for i,item in enumerate(run('targets()')): assert at(f'.u{i} [data-gate][aria-pressed=true]').get_attribute('data-gate')==str(item['i'])
    send('touchEnd',[]);reveal()
    run('challengeNow();advance(4)');dest=correct_doors()
    send('touchStart',[(x,620) for x,_ in dest]);send('touchMove',dest);send('touchEnd',[]);reveal()
    run('challengeNow();advance(4)');resize(844,390);tap_two(doors=True);resize()
    print('PASS coop, tone, live pause toggle, real two-finger aim, cancel and re-aim',flush=True)
    for mode in ('duel','coop'):
        reload();run(f"begin('{mode}');gold();challengeNow()")
        assert at('.laneList').count()==2
        page.keyboard.press('a' if run('targets()[0].i')==0 else 'd')
        page.keyboard.press('ArrowLeft' if run('targets()[1].i')==0 else 'ArrowRight')
        reveal();shot('manual-'+mode)
    reload();run("ui('#quickVoyage')");shot('map');run("ui('[data-stage=\"1\"]');ui('#starLaunch');until(()=>!el('#tactics').hidden)");shot('solo-choice')
    reload();run("ui('#launchBtn');questionNow()");shot('classic')
    reload();run("openPair();advance(8)");shot('split-questions')
    assert not errors,errors
    print('PASS both manual modes, independent solo default, no page errors and no network',flush=True)

# Use a disposable regular profile to exercise file:// persistence over real reloads.
with sync_playwright() as pw, tempfile.TemporaryDirectory() as profile:
    browser=pw.chromium.launch_persistent_context(profile,channel=args.browser,headless=True,
        offline=True,has_touch=True,viewport={'width':1366,'height':768},
        args=['--mute-audio','--enable-unsafe-swiftshader' if args.gpu else '--disable-webgl'])
    page=browser.pages[0]
    try:test(page)
    except Exception:
        page.screenshot(path=out/'issue.jpg',quality=93);raise
    finally:browser.close()
