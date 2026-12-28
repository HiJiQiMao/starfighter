"""Offline 2.0 -> 3.0 migration in fresh, isolated browser contexts.
Pass --old <trusted previous single-file HTML> when running outside the Git checkout.
"""
import argparse, hashlib, json, tempfile, shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
from bank_editor_ui import sheet

root=Path(__file__).resolve().parent
ap=argparse.ArgumentParser(description=__doc__)
ap.add_argument('--old',type=Path,default=root/'星穹战机 2.0.html')
ap.add_argument('--browser',choices=['msedge','chrome','both'],default='both')
args=ap.parse_args()
old=args.old.resolve();new=root/'星穹战机 3.0.html'
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
before,after=sha(old),sha(new)
assert before=='89c62d88f397653de75cb00033cc9568ae3b54f3e56c7c166eff0b96a6edbf6e', 'Use the verified 2.0 baseline'
parent=root/'test-out';parent.mkdir(exist_ok=True)
out=Path(tempfile.mkdtemp(dir=parent,prefix='migration-'))
print('Checking',before[:12],'->',after[:12],out,flush=True)
def run(browser,channel):
    errors=[];result={'source':before,'target':after,'browser':channel,'version':browser.version}
    with tempfile.TemporaryDirectory(dir=out) as tmp:
        stable=Path(tmp)/'课堂战机.html';shutil.copyfile(old,stable)
        def open_profile():
            p=browser.new_page(offline=True,accept_downloads=True,viewport={'width':1366,'height':768})
            p.set_default_timeout(15000)
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.on('request',lambda r:errors.append(r.url[:90]) if r.url.startswith(('http:','https:')) else None)
            p.on('console',lambda m:errors.append(m.text[:160]) if m.type=='error' else None)
            p.goto(stable.as_uri(),timeout=50000);p.locator('#teacherBtn').wait_for(state='attached')
            return p
        def hit(q):p.locator(q).first.click()
        def info(q):return p.locator(q).first.inner_text()
        def fill(q,text):p.locator(q).fill(text)
        def readback():return p.evaluate("Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.startsWith('nova.sunchase4.')).map(([k,v])=>[k.substring('nova.sunchase4.'.length),v]))")
        def download(q):
            with p.expect_download() as d:hit(q)
            return Path(d.value.path()).read_bytes()
        def roster():
            if p.locator('#extraMenu').count(): hit('#extraMenu summary')
            hit('#teacherBtn');hit('#lessonRoster')
        p=open_profile();p.locator('.pilot').nth(2).click();hit('#routeNext');hit('#audio')
        roster();p.locator('#deskCount').select_option('2')
        fill('#deskPaste','飞行学员甲\n飞行学员乙\n飞行学员丙\n飞行学员丁');hit('#deskOrder')
        fill('#groupNames','春风,星光');fill('#classTitle','原版试用班');hit('#classSave')
        assert '已保存' in info('#classNotice')
        classes=download('#classExport');p.reload();hit('#bankBtn');hit('#newImport' if p.locator('#newImport').count() else '#modalActions .gold')
        p.locator('#fileBank').set_input_files(sheet())
        p.wait_for_function("document.querySelector('#checkImport').innerText.includes('可用 25 题')")
        hit('#importManage');p.get_by_role('button',name='保存到本机',exact=True).click()
        assert '已保存' in info('#libInfo')
        hit('#libExport');banks=download('#libJSON');p.get_by_role('button',name='返回题库',exact=True).click();hit('#modalActions .gold')
        # Produce a genuine multi-bank 2.0 file in the same session.
        hit('#bankBtn');hit('#bankLibrary');hit('#libNew');hit('#libRename');fill('#libName','旧版第二册');hit('#modalActions .gold')
        hit('#libAdd');fill('#libField0','另一道旧题');fill('#libField1','正确');fill('#libField2','错误');hit('#modalActions .gold')
        p.get_by_role('button',name='保存到本机',exact=True).click();p.locator('#libPicker').select_option('0');hit('#libExport')
        p.locator('#libScope').select_option('all');multi=download('#libJSON');assert len(json.loads(multi)['banks'])==2
        baseline=readback();assert {'savedClasses.v1','savedBanks.v1','pilot','route','sound','customBank'}<=baseline.keys(),baseline.keys()
        assert json.loads(baseline['savedClasses.v1'])==json.loads(classes)
        assert json.loads(baseline['savedBanks.v1'])['banks']==json.loads(multi)['banks']
        assert baseline['pilot']=='2' and baseline['route']=='1'
        print(channel,'2.0: saved 2 banks with 26 rows, 2 groups, 4 seats and preferences',flush=True)
        p.goto('about:blank');shutil.copyfile(new,stable);p.goto(stable.as_uri(),timeout=50000);p.locator('#quickVoyage').wait_for()
        assert p.title()=='星穹战机 3.0'
        assert info('#subjectTitle')=='我的题库',info('#subjectTitle')
        roster();p.locator('#classPicker').select_option('0')
        assert '原版试用班' in info('#classPicker') and '飞行学员丁' in info('#groupPreview') and '4 人' in info('#rosterStats')
        assert json.loads(download('#classExport'))==json.loads(classes)
        hit('#modalActions .gold');hit('#lessonBank');hit('#courseManage');hit('#libNext')
        assert '解析25' in info('#libRows');hit('#libExport')
        assert json.loads(download('#libJSON'))['banks']==json.loads(banks)['banks']
        now=readback();assert all(now.get(k)==v for k,v in baseline.items()),[k for k,v in baseline.items() if now.get(k)!=v]
        result.update(saved=sorted(baseline),bytesUnchanged=True);p.close()
        print(channel,'3.0: read 2.0 files at same URL, original local storage unchanged',flush=True)
        p=open_profile();assert 'savedClasses.v1' not in readback()
        prompts=[]
        def allow_append(dialog):
            prompts.append(dialog.message)
            if dialog.type=='confirm' and dialog.message.startswith('追加 1 个班级'):dialog.accept()
            else:dialog.dismiss()
        p.once('dialog',allow_append)
        roster();p.locator('#classFile').set_input_files(dict(name='旧班级.json',mimeType='application/json',buffer=classes))
        p.wait_for_function("document.querySelector('#classNotice').innerText.includes('已追加')")
        assert json.loads(download('#classExport'))==json.loads(classes)
        assert len(prompts)==1 and prompts[0].startswith('追加 1 个班级')
        p.reload();hit('#bankBtn');hit('#bankLibrary');p.locator('#libFile').set_input_files(dict(name='旧题库.json',mimeType='application/json',buffer=banks))
        p.wait_for_function("document.querySelector('#libInfo').innerText.includes('已追加')")
        assert '仅本页' in info('#libInfo') and 'savedBanks.v1' not in readback()
        p.get_by_role('button',name='保存到本机',exact=True).click()
        p.reload();restored=readback();assert json.loads(restored['savedBanks.v1'])['banks']==json.loads(banks)['banks']
        assert json.loads(restored['savedClasses.v1'])==json.loads(classes)
        # Reimport a batch with a duplicate title. Neither the earlier bank nor unrelated temporary data is overwritten.
        hit('#bankBtn');hit('#bankLibrary');p.locator('#libFile').set_input_files(dict(name='全部题库.json',mimeType='application/json',buffer=multi))
        p.locator('#libPinBatch').wait_for();assert '已追加 2 份' in info('#libInfo') and readback()==restored
        p.set_viewport_size(dict(width=320,height=568))
        assert p.evaluate("document.querySelector('#libPinBatch').getBoundingClientRect().right<=innerWidth")
        hit('#libPinBatch');assert '已保存这批 2 份' in info('#libInfo');p.reload()
        saved=json.loads(readback()['savedBanks.v1'])['banks'];assert len(saved)==3 and len({d['name'] for d in saved})==3
        assert saved[0]==json.loads(banks)['banks'][0] and [d['rows'] for d in saved[1:]]==[d['rows'] for d in json.loads(multi)['banks']]
        assert not errors,errors
        p.close();result.update(cleanImport=True,saveBatch=True,errors=errors)
        (out/(channel+'.json')).write_text(json.dumps(result,ensure_ascii=False,indent=2),'utf8')
        print('PASS',channel,'2.0 exports restored in a clean 3.0 browser context, no network or page errors',flush=True)
with sync_playwright() as pw:
    for channel in (['msedge','chrome'] if args.browser=='both' else [args.browser]):
        browser=pw.chromium.launch(channel=channel,headless=True,args=['--mute-audio','--disable-webgl'])
        try:run(browser,channel)
        finally:browser.close()
assert (before,after)==(sha(old),sha(new))
