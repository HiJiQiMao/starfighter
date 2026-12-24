"""Offline tests with damaged local state, teacher inputs, delayed actions, and repeated use."""
from preview import url, out, sync_playwright
from pathlib import Path
import csv,io,sys
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='msedge',headless=True,args=['--mute-audio','--disable-webgl' if '--gpu' not in sys.argv else '--enable-unsafe-swiftshader'])
    p=b.new_page(offline=True,has_touch=True,accept_downloads=True,viewport={'width':1280,'height':768});p.set_default_timeout(16000)
    issues=[];p.on('pageerror',lambda e:issues.append(str(e)));p.on('request',lambda r:issues.append('external') if r.url.startswith(('http:','https:')) else None)
    p.add_init_script('''(()=>{let t=performance.now();const cb=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=fn=>cb(()=>fn(t+=87))})()''')
    def hit(q):p.locator(q).first.click()
    def aim(text):p.get_by_text(text,exact=True).first.click()
    def download(sel):
        with p.expect_download() as file:hit(sel)
        return Path(file.value.path()).read_bytes()
    def upload(sel,data):p.locator(sel).set_input_files({'name':'edit.csv','mimeType':'text/csv','buffer':data})
    def load(data):
        hit('#matchImport');upload('#fileBank',data);p.wait_for_function("()=>!document.querySelector('#modalActions .gold').disabled");hit('#modalActions .gold')
    try:
        p.goto(url)
        p.evaluate('''()=>{let pre='nova.sunchase4.';localStorage.setItem(pre+'pilotBook',JSON.stringify({cash:321,levels:[2,null,-4,198],runs:[null,[],{},'bad'],best:[]}));localStorage.setItem(pre+'stars','{partial');localStorage.setItem(pre+'quality','"none"');localStorage.setItem('nova.sunchase3.pilotBook','preserve')}''');p.reload()
        assert p.locator('#wallet').inner_text()=='321'
        hit('#logs');assert '完成首次' in p.locator('#body').inner_text();hit('#closeBtn');hit('#hangar');assert '满级' in p.locator('#body').inner_text();hit('#closeBtn');hit('#moreBtn');hit('[data-mode=relay]')
        for v,why in [('甲，乙，甲','重复'),('，'.join(str(i) for i in range(13)),'12 组'),('甲'*13+',乙','12 字'),('一组','至少')]:
            p.locator('#roster').fill(v);hit('#modalActions .gold');assert why in p.locator('#setupError').inner_text()
        hit('#importRoster');p.locator('#groupsCount').select_option('2');p.locator('#namesPaste').fill('代号甲\t01\n代号乙\t02');hit('#shuffleNames');hit('#modalActions .gold');p.locator('#rounds').select_option('1')
        q='题目,正确答案,干扰项1,干扰项2,干扰项3,解析,题型\r\n"唯一问题,飞行",甲,乙,丙,丁," <b>解析</b>,原文",单选题'.encode()
        load(q);assert p.locator('#rounds').input_value()=='1';p.locator('#originalOptions').check();p.locator('#explain').check();hit('#modalActions .gold')
        for word in ['乙','丙']:
            p.locator('#challenge').wait_for();aim(word);assert p.locator('#feedback b').count()==0;hit('#explainNext')
        p.locator('#saveMissed').wait_for();raw=download('#saveMissed');rows=list(csv.reader(io.StringIO(raw.decode('utf-8-sig'))));assert len(rows)==2 and rows[1][1:5]==['甲','乙','丙','丁'] and '代号' not in raw.decode();assert rows[1][5]=='<b>解析</b>,原文'
        score=download('#exportScores').decode('utf-8-sig');assert '代号甲' in score and '代号乙' in score
        hit('#retryTeam');assert p.locator('#matchMode').inner_text()=='错题再战';seen=[]
        for _ in range(2):
            p.locator('#challenge').wait_for();seen.append(p.locator('.lock b').inner_text());assert p.locator('[data-answer]').count()==4;aim('甲');hit('#explainNext')
        assert len(set(seen))==2 and '答对 2 / 2' in p.locator('#body').inner_text();assert not p.locator('#retryTeam').count();aim('首页')
        hit('#moreBtn');hit('[data-mode=duel]');load(raw);hit('#modalActions .gold');p.locator('#challenge').wait_for();assert p.locator('[data-answer]').count()==8 and p.locator('#task').inner_text()=='唯一问题,飞行';p.keyboard.press('Escape');assert '第 1 题' in p.locator('#body').inner_text();aim('返航结算');aim('首页');p.reload()
        state=p.evaluate('JSON.stringify(localStorage)');assert 'preserve' in state and '代号' not in state and '唯一问题' not in state
        assert not issues,issues;print('Settings, groups, duplicate misses, CSV round-trip, class privacy, 2.0 isolation PASS')
    except Exception:
        print(p.locator('body').inner_text()[-350:],issues);p.screenshot(path=out/'roundtrip-error.jpg');raise
    finally:b.close()
