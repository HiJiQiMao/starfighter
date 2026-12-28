"""Verify local file uploads, actual prompts, roster binding and bank removal in a fresh browser profile."""
import argparse
import base64
import csv
import io
import json
from pathlib import Path
import tempfile
from playwright.sync_api import sync_playwright
from ui_clock import clock

root = Path(__file__).resolve().parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--html',type=Path,default=root/'星穹战机 3.0.html')
parser.add_argument('--browser',choices=('chrome','msedge'),default='chrome')
parser.add_argument('--gpu',action='store_true')
args=parser.parse_args()
(root/'test-out').mkdir(exist_ok=True)
out=Path(tempfile.mkdtemp(dir=root/'test-out',prefix='switch-'))
print('Evidence',out,flush=True)

def table(first,count):
    return [['题目','正确答案','干扰项1','干扰项2','干扰项3','解析']]+[
        [first+str(i+1),str(i+10),str(i+15),str(i+30),str(i+40),'讲解'+str(i)] for i in range(count)]

def exercise(p):
    errors=[]
    p.on('pageerror',lambda exc:errors.append(str(exc)))
    p.on('request',lambda req:errors.append(req.url[:80]) if req.url.startswith(('http:','https:')) else None)
    p.on('dialog',lambda d:d.accept())
    p.set_default_timeout(7000)
    # Do not clear or rewrite the user's quiz, subject or reading settings on reload.
    p.add_init_script(clock.replace('Object.entries(options)','[]')+''';
    window.gold=()=>ui('#modalActions .gold');
    window.selectEntry=(selector,value)=>{const node=el(selector);node.value=value;
      if(node.value!==value)throw Error('unknown value '+value+' at '+selector);
      node.dispatchEvent(new Event('change',{bubbles:true}));};''')
    run=p.evaluate
    at=p.locator
    def click(s): run('s=>ui(s)',s)
    def loaded(): run('document.fonts.ready.then(()=>advance(3,16))')
    def refresh():
        p.reload();wait("typeof document.querySelector('#bankBtn')?.onclick==='function'");loaded()
    def wait(condition): p.wait_for_function(condition,polling=35)
    def read(key): return run("k=>JSON.parse(localStorage.getItem('nova.sunchase4.'+k))",key)
    def stored():return [d['name'] for d in (read('savedBanks.v1') or {'banks':[]})['banks']]
    def text(s):return at(s).inner_text()
    def screenshot(label):
        run('advance(2,16)');p.screenshot(path=out/(label+'.jpg'),quality=92,animations='disabled')
    def on_screen(loc):
        loc.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})");run('advance(2,16)')
        target=loc.evaluate('''e=>{const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
          return [x,y,r.height,e.contains(document.elementFromPoint(x,y))]}''')
        assert target[2]>=39 and target[3],target
        p.touchscreen.tap(*target[:2]);run('advance(2,16)')
    def sizes(label):
        for w,h in [(320,568),(568,320),(390,844),(1366,768)]:
            p.set_viewport_size({'width':w,'height':h});p.wait_for_timeout(85);run('advance(3,16)')
            bad=run('''()=>[...document.querySelectorAll('#body,#panel,#modalActions,.bankLine,.deleteBank,.personalBank,.bankShelf,.classBar,#classForm,.rosterTools')]
               .filter(b=>b.offsetWidth && b.scrollWidth>b.clientWidth+2).map(b=>[b.id||b.className,b.scrollWidth,b.clientWidth])''')
            assert not bad,(label,w,h,bad)
            screenshot(f'{label}-{w}')
    def upload(selector,name,rows):
        if isinstance(rows,bytes):data=rows
        elif name.endswith('.json'):data=json.dumps(rows,ensure_ascii=False).encode()
        elif name.endswith(('.xlsx','.xls')):
            data=base64.b64decode(run('''([rows,ext])=>{const book=XLSX.utils.book_new();
              XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet(rows),'第一张表');
              return XLSX.write(book,{type:'base64',bookType:ext})}''',[rows,name.split('.')[-1]]))
        else:
            buf=io.StringIO();csv.writer(buf,delimiter='\t' if name.endswith('.tsv') else ',').writerows(rows);data=buf.getvalue().encode('utf-8-sig')
        at(selector).set_input_files({'name':name,'mimeType':'application/octet-stream','buffer':data})
        return data
    def load(name,rows,mode='save',start=True):
        if start:run("ui('#bankBtn');ui('#newImport')")
        previous=read('savedBanks.v1')
        data=upload('#fileBank',name,rows)
        wait("!el('#checkImport').textContent.includes('正在检查')")
        assert '可用' in text('#checkImport') and at('#modalActions .gold').is_enabled(),text('#checkImport')
        assert read('savedBanks.v1')==previous,'preview modified storage'
        if mode=='save':run('gold()')
        elif mode=='once':click('#useOnce')
        return data
    def delete(name,confirm=True,expected=''):
        on_screen(p.get_by_role('button',name='删除题库 '+name,exact=True))
        assert '删除题库' in text('#title') and name in text('.removeNotice') and expected in text('.removeNotice'),text('#body')
        assert run("document.activeElement===el('#modalActions button')")
        if confirm:run('gold()')
        else:p.keyboard.press('Escape')
    def active(name):
        assert name in text('#activeBank'),(name,text('#activeBank'),read('customBank'))
    def actual(first):
        run("ui('#launchBtn');until(()=>!el('#prompt').hidden||!el('#tactics').hidden)")
        prompt=text('#question') if at('#prompt').is_visible() else text('#tacticPrompt')
        assert prompt.startswith(first),prompt
        refresh()
    def select(s,v):run('a=>selectEntry(...a)',[s,str(v)])
    p.goto(args.html.resolve().as_uri());loaded()
    alpha=table('语文练习',6);beta=table('数学练习',8);gamma=table('英语练习',5)
    labels=['随堂检测','随堂检测 (2)','单词复习']
    roster=[['班级','学号（可选）','学生姓名'],['一班','0001','学员甲'],['一班','0002','学员甲'],['一班','0002','学员甲'],['一班','0010','学员乙'],['一班','0011','学员丙']]
    run("ui('#rushBtn');ui('#bankBtn');ui('#newImport')")
    upload('#fileBank','名单.csv',roster);wait("el('#checkImport').textContent.includes('班级')")
    assert at('#modalActions .gold').is_disabled()
    load('随堂检测.csv',alpha,start=False);active(labels[0]);assert read('quiz')
    refresh();actual('语文练习');workbook=load('随堂检测.xlsx',beta);active(labels[1]);actual('数学练习')
    load('随堂检测.csv',beta);assert stored()==labels[:2];active(labels[1])
    run("ui('#quickDuel');ui('#matchImport')");load('单词复习.json',gamma[1:],start=False)
    assert labels[2] in text('#matchSelect') and stored()==labels
    run("ui('#matchSelect');ui('[data-mine=\\\"1\\\"]');ui('#modalActions .gold');gold();challengeNow()")
    prompts=at('.sideQuestion').all_inner_texts()
    assert len(set(prompts))==2 and all(q.startswith('数学练习') for q in prompts),prompts
    refresh();run("ui('#quickVoyage');ui('#starBank');ui('[data-mine=\\\"2\\\"]');ui('#modalActions .gold')")
    assert labels[0] in text('#starBank') and labels[1] not in text('#starBank')
    run("ui('#starLaunch');until(()=>!el('#tactics').hidden)")
    assert text('#tacticPrompt').startswith('语文练习')
    refresh();click('#teacherBtn');assert '6 题' in text('#lessonBank')
    run("ui('#lessonBank');ui('[data-subject=mine0]');gold();ui('#closeBtn')");active(labels[2]);actual('英语练习')
    print('PASS CSV, XLSX, JSON, changed/unchanged same-name uploads, actual solo, 1v1, voyage and lesson prompts',flush=True)
    run("ui('#quickTeam');ui('#importHallClass')")
    upload('#rosterFile','错传.csv',alpha);wait("el('#deskError').textContent.includes('题目表格')")
    assert at('#modalActions .gold').is_disabled()
    upload('#rosterFile','试飞一班.xlsx',roster);wait("el('#rosterStats').textContent.includes('4 个学号')")
    assert '重复 1' in text('#rosterStats') and '学员甲·2' in text('#groupPreview')
    assert at('#classTitle').input_value()=='试飞一班'
    select('#deskCount',2);run("ui('#deskOrder');ui('#classSave')")
    assert '已保存' in text('#classNotice'),text('#deskError');sizes('class')
    saved=read('savedClasses.v1');pilots=saved['classes'][0]['hangar']['pilots']
    assert {v['no'] for v in pilots}=={'0001','0002','0010','0011'} and len({v['name'] for v in pilots})==4
    run('gold()');assert at('#hallClass').input_value()=='0' and '4 人' in text('.readyTeams')
    click('#importHallClass')
    assert at('#classPicker').input_value()=='' and not text('#groupPreview')
    at('#rosterFile').set_input_files(root/'课堂示例'/'分组示例.csv')
    wait("el('#rosterStats').textContent.includes('12 个学号')")
    assert at('#classTitle').input_value()=='分组示例'
    run("ui('#deskOrder');ui('#classSave');gold()")
    both=read('savedClasses.v1')['classes']
    assert both[:1]==saved['classes'] and len(both)==2
    assert {p['name'] for p in both[1]['hangar']['pilots']}=={f'飞行员{i:02d}' for i in range(1,13)}
    assert at('#hallClass').input_value()=='1' and '12 人' in text('.readyTeams')
    run("ui('#importHallClass');ui('#closeBtn')")
    assert at('#hallClass').input_value()=='1'
    refresh()
    run("""ui('#quickDuel');ui('[data-seat="0"]')""")
    select('#studentClass',1)
    run("ui('#studentManage');ui('#closeBtn')")
    assert at('#studentClass').input_value()=='1' and '飞行员12' in text('#studentPilot')
    refresh()
    run("ui('#quickTeam');selectEntry('#hallClass','1');ui('#importHallClass')")
    select('#classPicker',1)
    run("ui('#classRemove');ui('#closeBtn')")
    assert at('#hallClass').input_value()=='' and '快速分组' in text('.readyTeams')
    assert read('savedClasses.v1')==saved and '重新选择班级' in text('#setupError')
    select('#hallClass',0)
    run("ui('#matchSelect');ui('[data-mine=\\\"1\\\"]');ui('#modalActions .gold')");assert at('#hallClass').input_value()=='0'
    run('gold();challengeNow()');assert text('#task').startswith('数学练习')
    first_team=text('#task')
    run("ui('#pauseBtn');ui('#changeQuestion');advance(2)")
    assert text('#task')!=first_team and text('#task').startswith('数学练习')
    refresh();run("ui('#quickDuel');ui('[data-seat=\\\"0\\\"]');ui('#studentManage');ui('#closeBtn')")
    select('#studentPilot','0001');run("gold();ui('[data-seat=\\\"1\\\"]')")
    assert '0001' not in text('#studentPilot');select('#studentPilot','0002');run('gold()')
    assert '学员甲·2' in text('#chooseShips')
    run("ui('#matchSelect');ui('[data-mine=\\\"0\\\"]');ui('#modalActions .gold')");assert '学员甲·2' in text('#chooseShips') and '单词复习' in text('#matchSelect')
    refresh();assert read('savedClasses.v1')==saved
    print('PASS multiple classes, sample roster, header mapping, ID zeros, duplicate names, seat isolation, team redraw and switch',flush=True)
    run("ui('#bankBtn');ui('#mineOnly')");assert not at('.bank').count();sizes('banks')
    delete(labels[1],False,'保持不变');assert stored()==labels and read('customBank')==labels[2]
    delete(labels[1],True,'保持不变');assert stored()==[labels[0],labels[2]]
    refresh();actual('英语练习');run("ui('#teacherBtn');ui('#lessonBank')");sizes('course')
    delete(labels[2],True,labels[0]);assert '语文练习' in text('#coursePreview')
    run("ui('#closeBtn')");assert labels[0] in text('#lessonBank');refresh();actual('语文练习')
    load('临时试卷.tsv',gamma,'once');active('临时试卷');click('#bankBtn')
    delete('临时试卷',True,labels[0]);assert read('customBank')==labels[0] and stored()==labels[:1]
    click('#closeBtn');load('临时试卷.tsv',gamma,'once');run("ui('#bankBtn');ui('#bankLibrary')")
    select('#libPicker',0);click('#libRename');at('#libName').fill('改名题库');run("gold();ui('#modalActions button:nth-child(2)')")
    assert read('customBank')=='改名题库' and stored()==['改名题库']
    refresh();active('改名题库');actual('语文练习')
    load('临时试卷.tsv',gamma,'once');click('#bankBtn');delete('改名题库',True,'保持不变')
    assert not read('customBank') and not stored();click('#closeBtn');active('临时试卷')
    refresh();assert text('#subjectTitle')=='全科挑战'
    load('随堂检测.csv',beta);run("ui('#bankBtn');ui('#mineOnly')");delete('随堂检测',True,'全科挑战')
    assert not stored() and not at('[data-mine]').count() and at('.bank.on').count()==1
    refresh();assert text('#subjectTitle')=='全科挑战' and not read('mineOnly.v1')
    load('随堂检测.csv',gamma);actual('英语练习');assert stored()==['随堂检测']
    print('PASS cancel, inactive / active / last / temporary deletion, rename, refresh, same-name reimport and new prompts',flush=True)
    run("ui('#launchBtn');questionNow();advance(18)")
    original=text('#question');bonus=text('#bonus');click('#pauseBtn');screenshot('change')
    on_screen(at('#changeQuestion'));run('advance(2,16)')
    assert original!=text('#question') and text('#question').startswith('英语练习')
    assert text('#bonus')==bonus and '1 / 6' in text('#topic') and '12 秒' in text('#topic')
    refresh();run("ui('#quickDuel');ui('[data-answer-mode=fly]');gold();challengeNow();advance(17)")
    old_pair=at('.sideQuestion').all_inner_texts();click('#pauseBtn');screenshot('pair-change')
    on_screen(at('#changeQuestion'));run('advance(3,16)');new_pair=at('.sideQuestion').all_inner_texts()
    assert len(set(new_pair))==2 and all(x!=y and y.startswith('英语练习') for x,y in zip(old_pair,new_pair))
    run("ui('.u0 [data-answer]');ui('#pauseBtn')");assert not at('#changeQuestion').count()
    run('gold();advance(6)');assert '已锁定' in text('.u0 b') and '滑动选道' in text('.u1 b')
    run("ui('.u1 [data-answer]');advance(6)");assert 'reveal' in at('#challenge').get_attribute('class')
    refresh();run("ui('#quickVoyage');ui('[data-answer-mode=fly]');ui('#starLaunch');until(()=>!el('#tactics').hidden)")
    first=text('#tacticPrompt');run("ui('#pauseBtn');ui('#changeQuestion');advance(2)")
    assert first!=text('#tacticPrompt') and text('#tacticPrompt').startswith('英语练习') and at('[data-lane]').count()==4
    refresh();load('单题.json',[['单题校验','对','错']],'once');run("ui('#quickDuel');gold();challengeNow();ui('#pauseBtn')")
    assert not at('#changeQuestion').count() and '没有其他' in text('#body')
    refresh();click('#quickDuel');click('#importHallClass');select('#classPicker',0);run('gold()')
    assert at('#studentClass').input_value()=='0' and '学员甲' in text('#studentPilot')
    refresh();print('PASS actual redraw, original reward and timer, paired lock, single-prompt fallback and quick roster return',flush=True)
    click('#bankBtn');old=read('savedBanks.v1')
    run('''()=>{const drop=Storage.prototype.removeItem;Storage.prototype.removeItem=function(k){
        if(k.endsWith('savedBanks.v1'))throw Error('denied');return drop.call(this,k)}}''')
    delete('随堂检测');assert '未保存' in text('#deleteError') and read('savedBanks.v1')==old
    refresh();active('随堂检测');load('二号题库.csv',alpha);click('#bankBtn')
    # A second browser tab changes the banks before the first can commit its stale list.
    other=p.context.new_page()
    try:
        other.goto(args.html.resolve().as_uri());other.evaluate("localStorage.setItem('nova.sunchase4.savedBanks.v1',JSON.stringify({...JSON.parse(localStorage.getItem('nova.sunchase4.savedBanks.v1')),revision:2}))")
    finally:other.close()
    delete('二号题库');assert '另一窗口' in text('#deleteError') and read('savedBanks.v1').get('revision')==2
    refresh();assert read('savedClasses.v1')==saved and not errors,errors
    print('PASS blocked storage and cross-tab protection, class and hangar unchanged. No page errors or network requests.',flush=True)
    run("ui('#bankBtn');ui('#bankLibrary')")
    previous=read('savedBanks.v1')
    # Hold one real file read until another file is chosen or the dialog is closed.
    run('''()=>{
      const read=File.prototype.arrayBuffer;
      File.prototype.arrayBuffer=async function(){
        const bytes=await read.call(this);
        if(this.name==='慢速导入.csv')await new Promise(resolve=>{window.finishRead=resolve});
        return bytes;
      };
    }''')
    def slow_import():
        run('window.finishRead=null')
        upload('#libFile','慢速导入.csv',gamma)
        wait("typeof window.finishRead==='function'")
        assert '正在读取' in text('#libInfo')
        assert not at('#libRows, #libUseOnce, #libPinBatch, #libRemove, #modalActions .gold').count()
        assert at('#modalActions button').count()==1 and at('#libFile').is_enabled()
    slow_import()
    p.keyboard.press('Escape')
    run('window.finishRead()')
    assert '语文练习' in text('#libRows') and '二号题库' in text('#libPicker option:checked')
    upload('#libFile','错传班级.csv',roster)
    wait("el('#libError').textContent.includes('班级名单')")
    assert '导入失败' in text('#libInfo') and '正在读取' not in text('#libInfo')
    assert not at('#libRows, #modalActions .gold').count()
    assert read('savedBanks.v1')==previous and read('customBank')=='二号题库'
    slow_import()
    upload('#libFile','管理页临时.csv',beta)
    wait("el('#libInfo').textContent.includes('可用 8 题')")
    run('window.finishRead()')
    assert '数学练习' in text('#libRows') and '管理页临时' in text('#libPicker option:checked')
    assert read('savedBanks.v1')==previous and read('customBank')=='二号题库'
    print('PASS slow import cancellation, bad roster and latest-file selection in bank editor',flush=True)
    assert text('#modalActions .gold')=='保存并使用'
    click('#libUseOnce');active('管理页临时')
    assert read('savedBanks.v1')==previous and read('customBank')=='二号题库'
    actual('数学练习');active('二号题库')
    run("ui('#bankBtn');ui('#bankLibrary')")
    upload('#libFile','管理页保存.xlsx',workbook)
    wait("el('#libInfo').textContent.includes('可用 8 题')")
    run('gold()');active('管理页保存')
    assert read('customBank')=='管理页保存'
    actual('数学练习');active('管理页保存')
    run("ui('#bankBtn');ui('.bank:nth-of-type(2)');ui('#modalActions .gold')")
    built_in=text('#subjectTitle')
    assert built_in not in ('全科挑战','我的题库')
    load('本页练习.csv',alpha,'once');click('#bankBtn');delete('本页练习')
    refresh();assert text('#subjectTitle')==built_in and not read('customBank')
    print('PASS editor save / temporary use, and original subject after temporary deletion',flush=True)
    example=root/'课堂示例'/'题库示例.csv'
    load(example.name,example.read_bytes())
    assert len(read('savedBanks.v1')['banks'][-1]['rows'])==6
    # Simulate just one empty storage read on file:// reload, including class data.
    p.add_init_script('''(()=>{
      if (!sessionStorage.getItem('simulateEmptyStorage')) return;
      sessionStorage.removeItem('simulateEmptyStorage');
      const get = Storage.prototype.getItem;
      Storage.prototype.getItem = function(key) {
        return this === localStorage ? null : get.call(this,key);
      };
    })()''')
    run("sessionStorage.setItem('simulateEmptyStorage','1')")
    refresh()
    active('题库示例')
    assert read('savedClasses.v1')==saved and not run("sessionStorage.getItem('simulateEmptyStorage')")
    run("ui('#quickDuel');gold();challengeNow()")
    examples={row[0] for row in list(csv.reader(io.StringIO(example.read_text('utf-8-sig'))))[1:]}
    prompts=set(at('.sideQuestion').all_inner_texts())
    assert len(prompts)==2 and prompts<=examples and not errors,(prompts,errors)
    print('PASS sample bank after a transient empty reload. Both 1v1 prompts come from the selected file.',flush=True)

with sync_playwright() as pw, tempfile.TemporaryDirectory() as profile:
    context=pw.chromium.launch_persistent_context(profile,channel=args.browser,headless=True,offline=True,has_touch=True,
        viewport={'width':1366,'height':768},args=['--mute-audio','--enable-unsafe-swiftshader' if args.gpu else '--disable-webgl'])
    page=context.pages[0]
    try:exercise(page)
    except Exception:
        print(page.locator('body').inner_text()[-530:],flush=True);page.screenshot(path=out/'issue.jpg',quality=92);raise
    finally:context.close()
