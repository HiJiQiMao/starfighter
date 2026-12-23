"""Unzip the 7-file teacher package and play a normal-speed lesson offline.
Pass --chrome for a second browser. Only the separate guide tests use a synthetic clock.
"""
import sys, os, tempfile, json, zipfile, hashlib, time, io, csv
from pathlib import Path
from release import ROOT as root, NAME, PAGE, BUNDLE, TEACHER_FILES as files, TEACHER_BUNDLE, TEACHER_FOLDER
import guide_ui
from playwright.sync_api import sync_playwright
save=root/TEACHER_BUNDLE
base=TEACHER_FOLDER+'/'
dst=Path(tempfile.mkdtemp(prefix='teacher-check-',dir=root/'test-out'))
print(dst,flush=True)
with zipfile.ZipFile(root/BUNDLE) as master,zipfile.ZipFile(save) as z:
    assert not z.testzip() and z.namelist()==[base+f for f in files]
    for name in files:assert (root/name).read_bytes()==z.read(base+name)==master.read(NAME+'/'+name)
    z.extractall(dst)
work=dst/base
assert len(list(x for x in work.rglob('*') if x.is_file()))==7
os.chdir(work);guide_ui.url=(work/PAGE).as_uri();guide_ui.out=dst
info={'files':files,'html':hashlib.sha256((work/PAGE).read_bytes()).hexdigest(),'zip':hashlib.sha256(save.read_bytes()).hexdigest(),'testing':[]}
with sync_playwright() as pw:
    for channel in (['msedge','chrome'] if '--chrome' in sys.argv else ['msedge']):
        b=pw.chromium.launch(channel=channel,headless=True,args=['--mute-audio','--enable-unsafe-swiftshader'])
        try:
            print(channel,b.version,flush=True)
            errors=[];network=[]
            p=b.new_page(offline=True,accept_downloads=True,viewport={'width':1366,'height':768})
            p.on('pageerror',lambda e: errors.append(str(e)));p.on('request',lambda r:network.append(r.url[:32]) if r.url.startswith(('http:','https:')) else None)
            p.set_default_timeout(18000)
            # No initialisation scripts or virtual clocks on the two-click classroom flow.
            t=time.monotonic();p.goto(guide_ui.url)
            p.get_by_role('button',name='教师中心',exact=True).click()
            p.get_by_role('button',name='开始上课',exact=True).click();p.locator('#teacherStrip').wait_for()
            running=round(time.monotonic()-t,2)
            ongpu=p.evaluate("!!document.querySelector('#world').getContext('webgl2')")
            timings=[]
            for i in range(4):
                button=p.locator('#challenge:not(.reveal) .lock button:enabled').first
                button.wait_for();timings.append(round(time.monotonic()-t,2)); assert '第'+str(i+1)+'组' in p.locator('.lock b').inner_text()
                assert button.get_attribute('aria-label') and p.locator('#task').inner_text() in p.locator('#lessonReader').text_content()
                if i==0:
                    p.keyboard.press('t');p.get_by_role('button',name='继续上课').click()
                if i%2==0:button.click()
                else:p.keyboard.press('1')
                p.locator('#challenge.reveal').wait_for()
            p.get_by_role('button',name='教师复盘',exact=True).click()
            with p.expect_download() as dl:p.locator('#lessonScore').click()
            rows=list(csv.reader(io.StringIO(Path(dl.value.path()).read_text('utf-8-sig'))))
            assert rows[2][0:2]==['4','4'] and rows[2][-2:]==['4','4'] and not errors and not network,(rows[:3],errors,network)
            p.get_by_role('button',name='备课',exact=True).click();p.locator('#clearLesson').click();p.get_by_role('button',name='确认清场',exact=True).click()
            assert not p.locator('#lastLesson').count() and not errors+network
            test={'browser':channel,'version':b.version,'webgl':ongpu,'time_to_game':running,'questions':timings,'answers':4,'report':True,'no_http':True,'cleared':True}
            print('PASS real time, original page, 2 clicks',test,flush=True);p.close()
            guide_ui.check(b);test['guide']=True;info['testing'].append(test)
        finally:b.close()
assert all((work/f).read_bytes()==(root/f).read_bytes() for f in files)
os.chdir(root);assert hashlib.sha256(save.read_bytes()).hexdigest()==info['zip']
(dst/'audit.json').write_text(json.dumps(info,ensure_ascii=False,indent=2),'utf8')
print('PASS',dst.name,save.name,save.stat().st_size,info['zip'],flush=True)
