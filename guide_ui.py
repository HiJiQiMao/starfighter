"""Download self-contained guide samples offline and load each into the actual teacher page."""
from pathlib import Path
import json,re
from preview import sync_playwright,url,out
from ui_clock import clock,answers

def check(browser):
    errors=[]
    def track(page):
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('request',lambda r:errors.append(r.url[:48]) if r.url.startswith(('http:','https:')) else None)
        page.set_default_timeout(9000)
    book=browser.new_page(offline=True,accept_downloads=True,viewport={'width':1366,'height':768});track(book)
    book.goto(Path('教师使用指南.html').resolve().as_uri())
    assert book.evaluate('''()=>document.querySelectorAll('figure img').length===14 && [...document.querySelectorAll('figure img')].every(im=>im.complete && im.naturalWidth===1366)''')
    assert book.evaluate('''()=>[...document.querySelectorAll('a')].every(a=>document.getElementById(a.hash.slice(1)))''')
    for w,h in [(1366,768),(320,568),(390,844),(844,390),(1024,768)]:
        book.set_viewport_size(dict(width=w,height=h))
        assert book.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
        book.screenshot(path=out/f'guide-{w}.jpg',quality=91)
        book.locator('figure button').first.click();assert book.locator('dialog').is_visible();book.keyboard.press('Escape');assert not book.locator('dialog').is_visible()
    book.locator('[href="#plan"]').click()
    def save(sel):
        with book.expect_download() as file:book.locator(sel).click()
        return file.value.suggested_filename,Path(file.value.path()).read_bytes()
    cases=[save(f'[data-file="{n}"]') for n in range(5)]
    for name,data in cases:assert data==(Path('课堂示例')/name).read_bytes(),name
    # Intercept print only on the test page. Count actual PDF pages in memory without printing or persisting a file.
    book.evaluate('window.print=()=>window.testPrint=true');book.locator('#printOne').click()
    assert book.evaluate("window.testPrint && document.body.classList.contains('cardOnly')")
    book.emulate_media(media='print')
    assert book.locator('#printCard').is_visible() and book.locator('header').is_hidden()
    for paper in ('A4','Letter'):
        raw=book.pdf(format=paper,print_background=False)
        pages=re.findall(rb'/Type\s*/Page\b',raw)
        assert len(pages)==1,(paper,len(pages))
        book.evaluate("document.body.classList.add('cardOnly')")
    book.set_viewport_size({'width':680,'height':928})
    book.screenshot(path=out/'operation-card.jpg',quality=92,full_page=True)
    book.evaluate('window.dispatchEvent(new Event("afterprint"))');book.emulate_media(media='screen')
    assert book.locator('header').is_visible() and book.locator('#printCard').is_hidden()
    book.set_viewport_size({'width':1366,'height':768})
    book.locator('#minutes').fill('1');assert book.locator('#arrange').is_disabled() and '69 秒' in book.locator('#fits').inner_text()
    book.locator('[data-minutes="5"]').click();book.locator('#arrange').click()
    assert book.locator('#rounds').input_value()=='4' and '16 题' in book.locator('#duration').inner_text()
    book.locator('#teams').fill('12');book.locator('#minutes').fill('1000');book.locator('#arrange').click()
    assert book.locator('#rounds').input_value()=='40' and '480 题' in book.locator('#duration').inner_text()
    book.locator('#minutes').fill('');assert book.locator('#arrange').is_disabled()
    book.locator('[data-minutes="10"]').click();book.locator('#arrange').click()
    assert book.locator('#rounds').input_value()=='2'
    book.locator('#preset').select_option('3');book.locator('[data-minutes="5"]').click();book.locator('#arrange').click()
    assert book.locator('#rounds').input_value()=='3' and '233 秒' in book.locator('#fits').inner_text()
    assert '已预留追赶' in book.locator('#calculation').inner_text()
    book.locator('[data-minutes="3"]').click();book.locator('#arrange').click()
    assert book.locator('#rounds').input_value()=='2' and '151 秒' in book.locator('#fits').inner_text()
    print('PASS 3/5 minute race plans reserve time only for trailing groups after round one',flush=True)
    print('PASS one-page A4/Letter quick card, 1/5/10-minute and 480-turn limits',flush=True)
    book.locator('#preset').select_option('1');book.locator('#teams').fill('12');book.locator('#rounds').fill('42')
    assert book.locator('form button').is_disabled()
    book.locator('#teams').fill('6');book.locator('#rounds').fill('3');book.locator('#delay').fill('15');assert '18 题' in book.locator('#duration').inner_text()
    name,raw=save('form button');cases.append((name,raw));assert json.loads(raw)['plan']['teams']==6
    for index,kind in enumerate(['warm','teach','raid','race','review','quest']):
        book.locator('#preset').select_option(str(index));book.locator('#subject').select_option(str(index%5));book.locator('#minutes').fill('15');book.locator('#arrange').click()
        if kind=='quest':book.locator('#teams').fill('2');book.locator('#rounds').fill('1')
        name,raw=save('form button');cases.append((name,raw));data=json.loads(raw);plan=data['plan']
        assert data.keys()=={'format','plan','version'} and plan['concealed'] is True
        assert plan['type']==kind and plan['subject']==index%5
        if kind=='quest':assert plan['chain']==2
        if kind=='race':assert plan['assist'] and plan['speed']==100
        if kind=='raid':assert plan['timeLimit']<=900
    # A zero-second flight is valid. The classroom still needs a ten second minimum for a timed raid.
    book.locator('#preset').select_option('2');book.locator('#teams').fill('2');book.locator('#rounds').fill('1')
    for k,v in [('first','0'),('gap','0'),('reveal','1'),('delay','5')]:book.locator('#'+k).fill(v)
    assert '0 分 12 秒' in book.locator('#duration').inner_text()
    name,raw=save('form button');cases.append((name,raw));assert json.loads(raw)['plan']['timeLimit']==10
    book.locator('#gap').fill('60.001');assert book.locator('form button').is_disabled() and book.locator('#arrange').is_disabled()
    book.locator('#first').fill('6.5');book.locator('#gap').fill('1.25');book.locator('#reveal').fill('7.2');book.locator('#manual').select_option('1')
    book.locator('#hold').select_option('1');assert book.locator('#reveal').is_disabled() and '0 分 42 秒' in book.locator('#duration').inner_text()
    book.locator('#minutes').fill('1');book.locator('#arrange').click();assert book.locator('#rounds').input_value()=='1'
    name,raw=save('form button');cases.append((name,raw));plan=json.loads(raw)['plan']
    assert plan['timeLimit']==18 and plan['timing']==dict(first=6.5,gap=1.25,reveal=7.2,manual=True)
    print('PASS planner handles instant starts, custom timing, teacher-controlled prompts, manual reveal and invalid values',flush=True)
    print('PASS guide 14 built-in images, links, 5 sizes, zoom, 5 identical downloads and planner',flush=True)
    book.close()
    p=browser.new_page(offline=True,viewport={'width':1366,'height':768});track(p);p.add_init_script(clock+';window.correct='+json.dumps(answers));p.goto(url)
    def cmd(js):return p.evaluate('()=>{'+js+'}')
    def hit(selector):cmd('ui('+json.dumps(selector)+');advance(1)')
    def put(i,el):
        name,data=cases[i];p.locator(el).set_input_files(dict(name=name,mimeType='application/octet-stream',buffer=data))
    for i in [0,1,2,*range(5,len(cases))]:
        hit('#teacherBtn');hit('#modalActions button:nth-child(2)');put(i,'#readPlan');p.wait_for_function('!el("#applyPlan").disabled',polling=50)
        hit('#applyPlan');plan=json.loads(cases[i][1])['plan'];assert str(plan['teams']*plan['rounds']) in p.locator('#planPreview').inner_text()
        assert p.locator('[data-template][aria-pressed=true]').get_attribute('data-template')==plan['type']
        assert ('24 题' if plan['subject'] else '96 题') in p.locator('#lessonBank').inner_text()
        manual=plan.get('timing',{}).get('manual',False)
        if manual:assert '老师发题' in p.locator('#timingLabel').inner_text()
        hit('#modalActions .gold')
        if manual:
            cmd('advance(68)');assert '已停表' in p.locator('#deskLive').inner_text();hit('#deskAdvance')
        cmd('challengeNow();twoAnswers(true)')
        assert p.locator('#deskAdvance').is_visible()==plan['lecture'];p.reload();cmd('advance(2)')
    hit('#teacherBtn');hit('#lessonRoster');put(3,'#rosterFile');p.wait_for_function('el("#rosterStats").textContent.includes("12 人")',polling=50);hit('#modalActions .gold')
    hit('#lessonBank');put(4,'#courseFile');p.wait_for_function('el("#coursePreview").textContent.includes("地球")',polling=50);hit('#modalActions .gold')
    hit('#modalActions .gold');cmd('challengeNow()');assert '号' in p.locator('.lock b').inner_text();assert not errors,errors
    print('PASS real HTML imports and opens all three examples, all six generated templates and both CSV files; offline',flush=True);p.close()
if __name__=='__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch(channel='msedge',headless=True,args=['--mute-audio','--disable-webgl'])
        try:check(b)
        finally:b.close()
