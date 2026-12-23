"""Rebuild the offline guide from its template, the five examples and the embedded screenshots."""
import argparse
import base64
import hashlib
from html import escape
import json
import os
from pathlib import Path
import re
import tempfile

ROOT = Path(__file__).resolve().parent
GUIDE = ROOT/'教师使用指南.html'
GAME = ROOT/'星穹战机 1.0.html'
TEMPLATE = ROOT/'teacher-guide.htm.in'
TOKEN = re.compile(r'\[\[(\w+)\|([^\]]+)\]\]')


def capture():
    """Capture the actual game in an offline, isolated Edge profile using simulated names."""
    from playwright.sync_api import sync_playwright
    from ui_clock import clock, answers
    shots, errors = {}, []
    digest = hashlib.sha256(GAME.read_bytes()).hexdigest()
    output = ROOT/'test-out'/'guide-shots'/digest[:12]
    output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='msedge',headless=True,args=['--mute-audio','--enable-unsafe-swiftshader'])
        page = browser.new_page(offline=True, viewport={'width':1366,'height':768}, has_touch=True)
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.on('console',lambda m: errors.append(m.text[:140]) if m.type=='error' else None)
        page.on('request',lambda r: errors.append(r.url[:36]) if r.url.startswith(('http:','https:')) else None)
        page.add_init_script(clock+';window.correct='+json.dumps(answers))
        page.goto(GAME.as_uri())
        page.evaluate('document.fonts.ready')
        def run(js): return page.evaluate('()=>{'+js+'}')
        def click(sel): run('ui('+json.dumps(sel)+');advance(1)')
        def shot(key):
            run('advance(3)')
            page.wait_for_timeout(150)
            assert not errors, errors
            shots[key] = page.screenshot(path=output/(key+'.jpg'),type='jpeg',quality=90,animations='disabled')
            print('Captured',key,flush=True)
        run('advance(6)')
        assert run("return !!el('#world').getContext('webgl2')")
        shot('home')
        click('#teacherBtn');shot('prepare')
        click('#modalActions button:nth-child(2)');shot('files');click('#closeBtn')
        click('#lessonRoster')
        page.locator('#deskPaste').fill('\n'.join('飞行员'+str(i+1).zfill(2) for i in range(12)))
        click('#deskOrder');shot('roster');click('#closeBtn')
        click('#lessonBank');shot('bank');click('#closeBtn')
        click('[data-template=teach]');click('#modalActions .gold')
        run('challengeNow();advance(24)');click('#deskDiscuss');shot('discuss');click('#deskDiscuss')
        click('#deskPause');shot('pause');click('#backupLesson');shot('backup');click('#closeBtn');click('#closeBtn')
        run('twoAnswers(false)');click('#deskAdvance');shot('reveal');click('#deskAdvance')
        for i in range(7): run(f'challengeNow();advance({18+i*6});twoAnswers(true);ui("#deskAdvance");ui("#deskAdvance");')
        shot('end');click('#projectMissed');click('#modalActions .gold');shot('board');click('#closeBtn')
        click('#modalActions .gold');shot('report');click('[data-report=items]');shot('items')
        click('#modalActions .gold');shot('review')
        browser.close()
    assert not errors and digest == hashlib.sha256(GAME.read_bytes()).hexdigest(), errors
    return shots


def build(new_screens=False, check=False):
    template=TEMPLATE.read_text('utf-8-sig')
    files = sorted((ROOT/'课堂示例').glob('0*.json'))+[ROOT/'课堂示例'/k for k in ('分组示例.csv','题库示例.csv')]
    assert len(files)==5 and template.count('__FILES__')==1
    examples=[dict(name=f.name,text=f.read_bytes().decode('utf-8')) for f in files]
    if new_screens:
        shots=capture()
    else:
        embedded=re.findall(r'<img data-shot="(\w+)" src="data:image/jpeg;base64,([^"]+)"',GUIDE.read_text('utf8'))
        shots={key:base64.b64decode(data,validate=True) for key,data in embedded}
    assert set(shots)=={name for name,_ in TOKEN.findall(template)} and len(shots)==14, 'Refresh screenshots with --capture'
    def picture(match):
        key,alt=match.groups()
        data=shots[key]
        assert data.startswith(b'\xff\xd8') and data.endswith(b'\xff\xd9')
        uri='data:image/jpeg;base64,'+base64.b64encode(data).decode('ascii')
        return f'<button aria-label="放大查看{escape(alt)}"><img data-shot="{key}" src="{uri}" alt="{escape(alt)}" width="1366" height="768" style="height:auto"></button>'
    html=TOKEN.sub(picture,template).replace('__FILES__',json.dumps(examples,ensure_ascii=False).replace('<','\\u003c'))
    assert 'https://' not in html and html.count('data:image/jpeg;base64,')==14 and not TOKEN.search(html)
    payload=html.encode('utf-8')
    if check:
        assert payload==GUIDE.read_bytes(), 'Guide template or examples have changed. Rebuild the guide.'
    else:
        with tempfile.NamedTemporaryFile(dir=ROOT,suffix='.tmp',delete=False) as f:
            f.write(payload)
        os.replace(f.name,GUIDE)
    print('Verified' if check else 'Built',GUIDE.name,len(payload),hashlib.sha256(payload).hexdigest())


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    group=parser.add_mutually_exclusive_group()
    group.add_argument('--capture', action='store_true', help='Refresh in-game images offline using Edge and Playwright')
    group.add_argument('--check', action='store_true', help='Compare all bytes without writing')
    args=parser.parse_args()
    build(args.capture,args.check)
