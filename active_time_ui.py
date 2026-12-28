"""A visible question owns real time, even after dropped frames. The flight itself has bounded catch-up."""
import argparse,json,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
from ui_clock import clock,answers
root=Path(__file__).resolve().parent
ap=argparse.ArgumentParser(description=__doc__)
ap.add_argument('--gpu',action='store_true');ap.add_argument('--chrome',action='store_true')
ap.add_argument('--html',type=Path,default=root/'星穹战机 3.0.html')
args=ap.parse_args();(root/'test-out').mkdir(exist_ok=True);out=Path(tempfile.mkdtemp(dir=root/'test-out',prefix='clocks-'))
print('Evidence',out,flush=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome' if args.chrome else 'msedge',headless=True,args=['--mute-audio','--enable-unsafe-swiftshader' if args.gpu else '--disable-webgl'])
    p=b.new_page(offline=True,viewport={'width':1366,'height':768},has_touch=True);p.set_default_timeout(7000)
    errors=[];p.on('console',lambda m:errors.append(m.text[:180]) if m.type=='error' else None)
    p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r: errors.append(r.url[:65]) if r.url.startswith(('http:','https:')) else None)
    p.add_init_script(clock+';window.correct='+json.dumps(answers)+''';
        window.gold=()=>ui('#modalActions .gold');window.reopen=()=>{advance(2);ui('#quickDuel')};
        window.second=()=>parseInt(el('#roundLabel').textContent.match(/(\\d+) 秒/)[1]);
        window.gateSec=()=>parseInt(el('#tacticClock').textContent);
        window.setValue=(s,v)=>{const e=el(s);e.focus();e.value=String(v);e.dispatchEvent(new Event('input',{bubbles:true}));e.blur()};''')
    run=p.evaluate
    def reload():p.reload();run('advance(2)')
    try:
        p.goto(args.html.resolve().as_uri());run('reopen()')
        assert run("!!el('#world').getContext('webgl2')")==args.gpu
        assert run("el('#quickPace').checked&&el('#originalOptions').checked&&!el('#explain').checked")
        run("ui('#matchAdvanced summary');ui('#quickPace');ui('#originalOptions');ui('#explain')")
        reload();run('reopen()');assert run("!el('#quickPace').checked&&!el('#originalOptions').checked&&el('#explain').checked")
        run("ui('#matchAdvanced summary');ui('#quickPace');ui('#originalOptions');ui('#explain');ui('#closeBtn');ui('#quickTeam')")
        assert run("el('#quickPace').checked&&el('#originalOptions').checked&&!el('#explain').checked")
        run("ui('#closeBtn');ui('#comfortBtn');ui('[data-pace=pair]');setValue('#pace-first',2);setValue('#pace-gap',1.7);setValue('#pace-delay',18);ui('#closeBtn')")
        reload();run('reopen()');assert not run("el('#quickPace').checked")
        run('gold();advance(16)');assert p.locator('#challenge').is_hidden()
        run('challengeNow()');assert run('second()')==18
        run('advance(1,2460)');assert run('second()')==16
        run('advance(1,3200)');assert p.locator('#modal').is_visible() and '暂停' in p.locator('#title').inner_text()
        run('advance(4,1500);gold();advance(1,10)');assert run('second()')==16
        run('advance(5,3000)');assert run('second()')==1
        run('advance(1,530);advance(1,70)');assert run("el('#challenge').classList.contains('reveal')")
        run('challengeNow()');assert run('second()')==18
        reload();run("ui('#quickTeam');gold();challengeNow();advance(1,2550)");assert run('second()')==10
        print('PASS separate settings, launch timing, real seconds, auto pause and full next question',flush=True)
        reload();run("ui('#quickVoyage');ui('[data-stage=\"1\"]');ui('[data-voyage=quiz]');ui('[data-answer-mode=fly]');ui('#starLaunch');until(()=>!el('#energyGates').hidden,180)")
        assert run('gateSec()')==12
        run('advance(1,2005)');assert run('gateSec()')==10
        run('advance(1,3100)');assert p.locator('#modal').is_visible()
        run('gold();advance(1,20)');assert run('gateSec()')==10
        run('advance(3,3000);advance(1,930)');assert run('gateSec()')==1
        run('''(()=>{const answer=correct[el('#tacticPrompt').textContent];const b=[...document.querySelectorAll('[data-lane]')].find(b=>b.lastElementChild.textContent===answer);b.click();advance(1,260)})()''')
        # The final 45 ms is enough to lock the requested gate. Keep a full
        # crossing instead of teleporting to the other side at the deadline.
        assert p.locator('#energyGates').get_attribute('data-locked')=='true'
        assert run('gateSec()')==1 and p.locator('#tacticFeedback').is_hidden()
        run('advance(1,170)');assert p.locator('#energyGates').is_visible()
        run('advance(1,20)');assert '穿门成功' in p.locator('#tacticFeedback').inner_text()
        reload();run("ui('#quickVoyage');ui('[data-stage=\"1\"]');ui('[data-voyage=quiz]');ui('[data-answer-mode=fly]');ui('#starLaunch');until(()=>!el('#energyGates').hidden,180)")
        # Steer to the opposite edge, then let the next frame arrive later than the dash.
        run("""(()=>{const answer=correct[el('#tacticPrompt').textContent],buttons=[...document.querySelectorAll('[data-lane]')];
        const choice=buttons.find(b=>b.lastElementChild.textContent===answer),side=buttons.indexOf(choice)<buttons.length/2?'KeyD':'KeyA';
        key(side);advance(10);key(side,'keyup');choice.click();advance(1,950)})()""")
        assert '穿门成功' in p.locator('#tacticFeedback').inner_text()
        assert not errors,errors
        print('PASS gate full time, long frame, stalled projector, late dash and no errors',flush=True)
    except Exception:
        print('Details',errors,run("[el('#title').textContent,el('#roundLabel').textContent,el('#tacticClock').textContent,el('#tacticFeedback').textContent,localStorage.getItem('nova.sunchase4.quick.pair.v1')]"),flush=True)
        p.screenshot(path=out/'issue.jpg');raise
    finally:b.close()
