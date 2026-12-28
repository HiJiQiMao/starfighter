"""Verify the public bank and roster workflows with disposable offline data."""
import argparse
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
from ui_clock import clock

root = Path(__file__).resolve().parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--html', type=Path, default=root/'星穹战机 3.0.html')
parser.add_argument('--browser', default='chrome')
parser.add_argument('--gpu', action='store_true')
args = parser.parse_args()
(root/'test-out').mkdir(exist_ok=True)
evidence = Path(tempfile.mkdtemp(dir=root/'test-out',prefix='materials-'))
print('Evidence',evidence)


def exercise(page):
    at = page.locator
    run = page.evaluate
    page.set_default_timeout(6000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda req: errors.append(req.url[:90]) if req.url.startswith(('http:', 'https:')) else None)
    page.add_init_script(clock.replace(', bank:0',''))
    page.goto(args.html.resolve().as_uri())
    run('document.fonts.ready.then(()=>advance(4))')

    def hit(selector):
        at(selector).first.tap()
        run('advance(1,16)')

    def confirm():
        hit('#modalActions .gold')

    def shot(label):
        page.screenshot(path=evidence/(label+'.jpg'),quality=90,animations='disabled')

    def wait(selector):
        at(selector).first.wait_for()

    def upload(selector,name,content):
        at(selector).set_input_files(dict(name=name,mimeType='text/plain',buffer=content.encode('utf-8-sig')))

    def stored(key):
        return run("k=>JSON.parse(localStorage.getItem('nova.sunchase4.'+k))",key)

    def layouts(label):
        for w,h in [(320,568),(390,844),(568,320),(1024,600),(1366,768)]:
            page.set_viewport_size({'width':w,'height':h})
            run('advance(2,16)')
            bad=run('''()=>[...document.querySelectorAll('#panel,#body,#modalActions,.listTools,.columnPicker,.seatGrid,.sheetRows,.materialPanel .desk')]
              .filter(e=>e.clientWidth && e.scrollWidth>e.clientWidth+2).map(e=>[e.id||e.className,e.clientWidth,e.scrollWidth])''')
            if bad or w in (390,1366):
                shot(f'{label}-{w}')
            assert not bad,(w,h,bad)
            assert run('''()=>[...document.querySelectorAll('#modalActions button')].filter(e=>e.offsetWidth).every(e=>{
              const b=e.getBoundingClientRect();return b.top>0&&b.bottom<=innerHeight+1&&e.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))
            })'''), (label,w,h)

    hit('#classBtn')
    layouts('roster')
    with page.expect_download() as result:
        hit('#classSample')
    template=Path(result.value.path()).read_bytes()
    at('#classSheet').set_input_files(dict(name='示例班.csv',mimeType='text/csv',buffer=template))
    wait('#className')
    assert at('#previewSeats span').count()==4 and '云朵·04' in at('#previewSeats').inner_text()
    assert at('#nameColumn').input_value()=='0' and at('#numberColumn').input_value()=='1'
    hit('#modalActions button')
    assert stored('savedClasses.v1') is None
    upload('#classSheet','传错了.csv','题干,A,B,正确答案\n第二题,是,否,A')
    wait('#firstRow')
    assert '题目表格' in at('#classAlert').inner_text() and at('#modalActions .gold').is_disabled()
    hit('#closeBtn')
    hit('#classPaste')
    at('#pasteRoster').fill('学号\t姓名\n09\t飞行甲\n09\t飞行乙')
    confirm()
    assert '学号 09 重复' in at('#classAlert').inner_text() and at('#modalActions .gold').is_disabled()
    hit('#closeBtn')
    hit('#classPaste')
    at('#pasteRoster').fill('测试名单\n学号\t班级\t姓名\n09\t甲\t飞行甲\n02\t甲\t飞行乙\n\t甲\t飞行甲\n10\t甲\t飞行丙')
    confirm()
    assert at('#firstRow').input_value()=='3'
    assert at('#nameColumn').input_value()=='2' and at('#numberColumn').input_value()=='0'
    assert '飞行甲·01' in at('#previewSeats').inner_text() and '自动编号 1 人' in at('#rosterStats').inner_text()
    at('#numberColumn').select_option('2')
    assert at('#modalActions .gold').is_disabled()
    at('#numberColumn').select_option('0')
    at('#className').fill('飞行测试班')
    layouts('roster-preview')
    confirm()
    assert '飞行测试班 · 4 人' in at('#activeClass').inner_text()
    hit('#quickTeam')
    assert '4 人 · 4 组' in at('.readyTeams').inner_text() and at('#hallClass').input_value()=='0'
    hit('#closeBtn')
    hit('#quickDuel')
    hit('[data-seat="0"]')
    at('#studentPilot').select_option('09')
    confirm()
    hit('[data-seat="1"]')
    assert not at('#studentPilot option[value="09"]').count()
    at('#studentPilot').select_option('01')
    confirm()
    assert '飞行甲·09' in at('#chooseShips').inner_text() and '飞行甲·01' in at('#chooseShips').inner_text()
    hit('#matchClass')
    layouts('roster-saved')
    hit('#classNumbersQuick')
    at('#lastNumber').fill('6')
    at('#absentIds').fill('2、4')
    confirm()
    assert at('#previewSeats span').count()==4
    confirm()
    assert '通用学号' in at('#studentClass option:checked').inner_text()
    confirm()
    assert '飞行甲' not in at('#chooseShips').inner_text()
    hit('#closeBtn')
    hit('#classBtn')
    page.once('dialog',lambda d:d.dismiss())
    hit('#deleteClass')
    assert at('#classListPicker option').count()==2
    page.once('dialog',lambda d:d.accept())
    hit('#deleteClass')
    assert at('#classListPicker option').count()==1
    confirm()
    assert '飞行测试班' in at('#activeClass').inner_text()
    saved=stored('savedClasses.v1')
    print('PASS class template, column selection, homonyms, invalid sheets, absences, player isolation and class switch')

    hit('#bankBtn')
    layouts('bank')
    hit('#newImport')
    layouts('import')
    hit('#pasteSheet')
    rows=[['题干','A','B','C','D','答案','解析']]
    rows.extend([[f'航线题{i:02d}','云层','大海','青山','星空','C','解析'] for i in range(25)])
    at('#pasteQuestions').fill('\n'.join('\t'.join(row) for row in rows))
    hit('#checkPaste')
    wait('#sheetName')
    assert '可用 25 题' in at('#checkImport').inner_text() and '青山' in at('#checkImport').inner_text()
    at('#sheetName').fill('航线练习')
    layouts('preview')
    confirm()
    assert '航线练习' in at('#activeBank').inner_text()
    hit('#bankBtn')
    assert at('#previewRows tbody tr').count()==20
    hit('#previewNext')
    assert '航线题24' in at('#previewRows').inner_text() and at('#previewNext').is_disabled()
    at('#previewSearch').fill('航线题04')
    assert at('#previewRows tbody tr').count()==1
    hit('[data-builtin="1"]')
    hit('#closeBtn')
    assert '航线练习' in at('#activeBank').inner_text()
    hit('#bankBtn')
    hit('#mineOnly')
    assert not at('[data-builtin]').count()
    hit('#closeBtn')
    page.reload()
    run('advance(4)')
    assert '航线练习' in at('#activeBank').inner_text()
    hit('#quickDuel')
    assert '航线练习' in at('#matchSelect').inner_text()
    hit('[data-answer-mode=fly]')
    confirm()
    run('challengeNow()')
    before=at('.sideQuestion').all_inner_texts()
    assert len(set(before))==2 and all(q.startswith('航线题') for q in before)
    hit('#pauseBtn')
    hit('#changeQuestion')
    run('advance(2)')
    after=at('.sideQuestion').all_inner_texts()
    assert len(set(after))==2 and all(a!=b and b.startswith('航线题') for a,b in zip(before,after))
    for seat in ('.u0','.u1'):
        at(seat+' button').filter(has_text='青山').tap()
    run('advance(6)')
    assert all('答对' in label for label in at('.lock b').all_inner_texts())
    assert saved==stored('savedClasses.v1') and not errors,errors
    print('PASS paste and name, A/B/C/D, search, pagination, preview cancel, mine only, reload, redraw, simultaneous grading')


with sync_playwright() as pw:
    browser=pw.chromium.launch(channel=args.browser,headless=True,args=['--enable-unsafe-swiftshader' if args.gpu else '--disable-webgl'])
    page=browser.new_page(has_touch=True,offline=True,accept_downloads=True,viewport={'width':1366,'height':768})
    try:
        exercise(page)
    except Exception:
        page.screenshot(path=evidence/'error.jpg',quality=92)
        raise
    finally:
        browser.close()
