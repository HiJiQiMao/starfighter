"""Playwright regression for the classroom bank editor and portable course files."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import io,sys,csv,json,threading,http.server,functools,shutil
ROOT=Path(__file__).resolve().parent
out=ROOT/'test-out'/'bank-v2'
out.mkdir(exist_ok=True,parents=True)
game=ROOT/'星穹战机 3.0.html'
def sheet(n=25):
    stream=io.StringIO()
    writer=csv.writer(stream)
    writer.writerow(['题目','正确答案','干扰项1','干扰项2','干扰项3','解析'])
    for i in range(1,n+1):
        writer.writerow([f'第{i}题：{i} + 1 = ?',str(i+1),str(i+2),str(i+3),'',f'解析{i}'])
    writer.writerow(['重复','重复','重复'])
    writer.writerow(['第1题：1 + 1 = ?','3','4'])
    return dict(name='五年级数学.csv',mimeType='text/csv',buffer=stream.getvalue().encode('utf-8-sig'))

def check(browser,url,tag):
    p=browser.new_page(viewport={'width':1366,'height':768},offline=url.startswith('file:'),accept_downloads=True)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)[:240]))
    p.set_default_timeout(15000)
    def hit(q):p.locator(q).first.click()
    def txt(q):return p.locator(q).inner_text()
    def gold():hit('#modalActions .gold')
    def btn(name):p.get_by_role('button',name=name,exact=True).click()
    def dl(q,ext):
        with p.expect_download() as event:hit(q)
        file=out/(tag+ext)
        event.value.save_as(file)
        assert file.stat().st_size
        return file
    try:
        p.goto(url,wait_until='domcontentloaded',timeout=48000)
        hit('#bankBtn');hit('#newImport')
        p.locator('#fileBank').set_input_files(sheet())
        p.wait_for_function("document.querySelector('#checkImport').innerText.includes('可用 25 题')")
        assert '跳过 2 行' in txt('#checkImport')
        hit('#importManage')
        assert p.locator('.libItem').count()==20 and '解析1' in txt('#libRows')
        p.screenshot(path=out/(tag+'-desk.jpg'),quality=92)
        for w,h in [(320,568),(390,844),(820,540),(1366,768)]:
            p.set_viewport_size(dict(width=w,height=h))
            dims=p.evaluate("""()=>['#body','#panel','#modalActions','.libTools','.libPages','.libTop'].map(s=>document.querySelector(s)).filter(e=>e.scrollWidth-e.clientWidth>2).map(e=>[e.id||e.className,e.scrollWidth,e.clientWidth])""")
            if w==320:p.screenshot(path=out/(tag+'-small.jpg'),quality=91)
            assert not dims,dims
        hit('#libNext');assert '第25题' in txt('#libRows')
        p.locator('#libSearch').fill('解析25')
        assert p.locator('.libItem').count()==1
        hit('[data-edit="24"]')
        p.locator('#libField0').fill('第1题：1 + 1 = ?');gold();assert '重复' in txt('#libError')
        challenge='新题 </script><script>window.UNSAFE=1</script> & $&'
        p.locator('#libField0').fill(challenge)
        p.locator('#libField1').fill('正确选项')
        p.locator('#libField2').fill('正确选项');gold();assert '重复' in txt('#libError')
        p.locator('#libField2').fill('错误选项')
        p.locator('#libField5').fill('独立课件解析')
        gold();assert challenge in txt('#libRows')
        hit('#libRename');p.locator('#libName').fill('单元测试');gold()
        hit('#libAdd')
        for i,v in enumerate(['新增题目','正确','错误']):p.locator('#libField'+str(i)).fill(v)
        gold();assert '新增题目' in txt('#libRows')
        hit('[data-check="25"]');hit('#libPrev');hit('[data-check="2"]');hit('#libBatch');gold()
        assert '24 题' in txt('#libCount')
        btn('保存到本机');assert '已保存' in txt('#libInfo'),txt('#libError')
        btn('返回');hit('#importManage')
        assert '24 题' in txt('#libCount') and '单元测试' in txt('#libPicker')
        hit('#libExport')
        data=json.loads(dl('#libJSON','.json').read_text('utf-8'))
        assert len(data['banks'][0]['rows'])==24 and data['banks'][0]['rows'][-1][0]==challenge
        assert '独立课件解析' in dl('#libCSV','.csv').read_text('utf-8-sig')
        excel=dl('#libExcel','.xlsx')
        assert excel.read_bytes().startswith(b'PK')
        html=dl('#libHTML','.html')
        assert html.stat().st_size>9000000
        print(tag,'PASS 25 rows, edit, search, pages, warnings, batch, save, HTML/JSON/XLSX/CSV downloads',flush=True)
        btn('返回题库');gold()
        assert txt('#subjectTitle')=='我的题库'
        hit('#extraMenu summary');hit('#teacherBtn');assert '24 题' in txt('#lessonBank'),txt('#lessonBank')
        hit('#lessonBank');hit('#courseManage');p.locator('#libSearch').fill('独立课件解析')
        assert challenge in txt('#libRows')
        gold();btn('返回首页')
        p.reload(wait_until='domcontentloaded');hit('#bankBtn');hit('#bankLibrary')
        assert '单元测试' in txt('#libPicker')
        hit('#libRemove');gold();assert '单元测试' not in txt('#libPicker')
        p.locator('#libFile').set_input_files(str(excel))
        p.wait_for_function("document.querySelector('#libInfo')?.innerText.includes('可用 24 题')")
        btn('保存到本机')
        p.locator('#libFile').set_input_files(str(html))
        p.wait_for_function("document.querySelector('#libInfo')?.innerText.includes('已追加')")
        hit('#libExport');p.locator('#libScope').select_option('all')
        allfile=dl('#libJSON','-all.json')
        assert len(json.loads(allfile.read_text('utf-8'))['banks'])==2
        btn('返回题库')
        p.locator('#libFile').set_input_files(str(allfile))
        p.wait_for_function("document.querySelector('#libInfo')?.innerText.includes('已追加 2 份')")
        assert p.locator('#libPicker option').count()==8
        assert not p.evaluate('!!window.UNSAFE')
        print(tag,'PASS teacher sync, storage, delete, XLSX + course reimport',flush=True)
        p.close()
        p=browser.new_page(offline=True,viewport={'width':1100,'height':720},accept_downloads=True)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('request',lambda r:errors.append(r.url[:80]) if r.url.startswith('http') else None)
        p.set_default_timeout(16000)
        p.goto(html.as_uri());assert txt('#subjectTitle')=='我的题库'
        hit('#extraMenu summary');hit('#teacherBtn');assert '24 题' in txt('#lessonBank')
        hit('#lessonBank');hit('#courseManage');hit('#libNext')
        assert challenge in txt('#libRows') and not p.evaluate('!!window.UNSAFE')
        hit('#libExport');second=dl('#libHTML','-copy.html')
        assert abs(second.stat().st_size-html.stat().st_size)<5000
        p.goto(second.as_uri());hit('#launchBtn');p.locator('#prompt').wait_for(timeout=25000)
        assert ('第' in txt('#question') or challenge in txt('#question')) and not errors,(txt('#question'),errors)
        print(tag,'PASS fresh offline course, HTML re-export, real solo question, no page errors',flush=True)
    except Exception:
        print('page errors',errors,flush=True)
        if not p.is_closed():
            print(p.locator('#body').inner_text()[:210],flush=True)
            p.screenshot(path=out/(tag+'-issue.jpg'),quality=85)
        raise
    finally:
        if not p.is_closed():p.close()

class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

if __name__=='__main__':
    with sync_playwright() as pw:
        for kind in sys.argv[1:] or ['offline']:
            server=None
            url=game.as_uri()
            if kind=='site':
                site=out/'site'
                shutil.copyfile(game,site/game.name)
                server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(site)))
                threading.Thread(target=server.serve_forever,daemon=True).start()
                url=f'http://127.0.0.1:{server.server_port}/'
            elif kind=='live':url='https://hijiqimao.github.io/starfighter/'
            browser=pw.chromium.launch(channel='msedge' if kind=='offline' else 'chrome',headless=True,args=['--disable-webgl','--mute-audio'])
            try:check(browser,url,kind)
            finally:
                browser.close()
                if server:server.shutdown()
