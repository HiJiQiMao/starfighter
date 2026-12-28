"""Maximum size offline class. Two separate browsers, synthetic seats and a full custom bank."""
from pathlib import Path
import io,sys,json,hashlib,csv,time
root=Path(__file__).resolve().parent
from ui_clock import clock
from playwright.sync_api import sync_playwright
base=root/'test-out';base.mkdir(exist_ok=True)
game=root/'星穹战机 3.0.html'
if '--teacher-pack' in sys.argv:
    base=Path(sys.argv[sys.argv.index('--teacher-pack')+1]).resolve()
    game=base/'星穹战机 3.0-教师课堂包'/'星穹战机 3.0.html'
    assert game.read_bytes()==(root/game.name).read_bytes()
output={'html':hashlib.sha256(game.read_bytes()).hexdigest(),'browsers':[]};errors=[];t=time.monotonic()
script='''(start,end)=>{
const seen=[];
for(let i=start;i<end;i++){
  challengeNow();let turn=el('#matchRound').innerText,student=el('.lock b').innerText,q=el('#task').innerText;
  const expected=`第${i%12+1}组 · ${Math.floor((i%240)/12)+1}号`;
  if(!turn.startsWith((i+1)+' / 480')||!student.startsWith(expected)||!q.startsWith('课堂样题'))throw new Error(JSON.stringify([i,turn,student,q,expected]));
  advance(1,250);const right=i%5!==4;
  const b=[...document.querySelectorAll('.lock button')].find(x=> (x.querySelector('span').innerText==='正确'+q.slice(4))===right);
  if(!b||b.disabled)throw new Error('invalid answer at '+i); b.click();advance();
  if(!el('.lock b').innerText.includes('锁定'))throw new Error('lock '+i);
  ui('#deskAdvance');advance();
  if(!el('.lock b').innerText.includes(right?'答对':'答错')) throw new Error('judgment '+i);
  if(!right && i%40===39){ui('#deskRepair');advance();[...document.querySelectorAll('.lock button')].find(x=>x.querySelector('span').innerText==='正确'+q.slice(4)).click();advance();ui('#deskAdvance');advance();if(!el('#feedback').innerText.includes('补答成功'))throw new Error('practice '+i)}
  ui('#deskAdvance');advance();seen.push(q);
}return seen;
}'''
qraw=('\ufeff题目,正确答案,干扰项1,干扰项2,干扰项3,解析,题型\r\n'+'\r\n'.join(f'课堂样题{i},正确{i},干扰A{i},干扰B{i},干扰C{i},测试解析{i},单选题' for i in range(2499))).encode()
roster=('\ufeff姓名,学号\r\n'+'\r\n'.join(f'模拟学员{i:03},id{i:04}' for i in range(1,241))).encode()
url=game.as_uri();gold='#modalActions .gold';second='#modalActions button:nth-child(2)';observed=[]
def hit(s):p.evaluate('s=>{ui(s);advance(1,25)}',s)
def download(s):
    with p.expect_download() as down:hit(s)
    return Path(down.value.path()).read_bytes()
def put(key,name,data):p.locator(key).set_input_files(dict(name=name,mimeType='application/octet-stream',buffer=data))
def wait(js):p.wait_for_function(js,polling=40,timeout=14000)
def has(s): return s in p.locator('#body').inner_text()
def clean():
    stored=p.evaluate('JSON.stringify(localStorage)+JSON.stringify(sessionStorage)');assert all(k not in stored for k in ['模拟学员','课堂样题','测试解析','id0022'])
    assert not errors,errors
def block(a,b):
    for i in range(a,b,20):
        got=p.evaluate('([a,b])=>('+script+')(a,b)',[i,i+20]);assert len(got)==20;observed.extend(got);assert len(set(observed))==len(observed)
        print('PASS',i+20,'rounds',round(time.monotonic()-t,1),'s',flush=True)
def new(b):
    p=b.new_page(offline=True,viewport=dict(width=640,height=360),accept_downloads=True)
    p.on('pageerror',lambda err:errors.append(str(err)));p.on('request',lambda r:errors.append(r.url[:64]) if r.url.startswith(('http:','https:')) else None)
    p.add_init_script(clock);p.goto(url);p.evaluate('advance(3)'); assert p.evaluate("!!el('#world').getContext('2d')")
    return p
def start(channel):
    b=pw.chromium.launch(channel=channel,headless=True,args=['--mute-audio','--disable-webgl']);output['browsers'].append((channel,b.version));return b
with sync_playwright() as pw:
    b=start('chrome' if '--chrome' in sys.argv else 'msedge');p=new(b)
    try:
        hit('#teacherBtn');hit('[data-template=raid]');hit('[data-rule=lecture]');hit('#lessonRoster');p.locator('#deskCount').select_option('12');put('#rosterFile','roster.csv',roster);wait("el('#rosterStats').innerText.includes('240 人')");hit('#deskOrder');hit(gold)
        hit('#lessonBank');put('#courseFile','bank.csv',qraw);wait("el('#coursePreview').innerText.includes('2499 题')");hit('#useOnce')
        p.locator('[data-rule=rounds]').fill('41');assert p.locator(gold).is_disabled();p.locator('[data-rule=rounds]').fill('40');assert not p.locator(gold).is_disabled();hit(gold)
        block(0,240);p.evaluate('challengeNow();advance(10)');q=p.locator('#task').inner_text();order=p.locator('.lock button span').all_text_contents();remaining=p.locator('#roundLabel').inner_text();hp=p.locator('#matchRound').inner_text()
        hit('#deskPause');hit('#backupLesson');anon=download(gold);hit('#backupNames');named=download(gold);assert '模拟学员' not in anon.decode() and '模拟学员240' in named.decode() and 'id0022' not in named.decode();assert len(json.loads(named)['actions'])==246;clean()
        print('PASS first browser serialized progress at turn 241/480; no roster in anonymous file',flush=True)
    except Exception:print('first browser failed',errors,p.locator('body').inner_text()[-400:]);raise
    finally:b.close()
    b=start('msedge');p=new(b)
    try:
        for named_flag,raw in [(False,anon),(True,named)]:
            if named_flag:p.close();p=new(b)
            hit('#teacherBtn');hit(second);put('#readPlan','progress.json',raw);wait("!el('#applyPlan').disabled || el('#deskError').innerText.length>0");assert not p.locator('#applyPlan').is_disabled(),p.locator('#deskError').inner_text();hit('#applyPlan');assert '暂停' in p.locator('#title').inner_text();p.evaluate('advance(5,1350)');hit(gold)
            assert p.locator('#task').inner_text()==q and p.locator('.lock button span').all_text_contents()==order
            assert p.locator('#roundLabel').inner_text()==remaining and p.locator('#matchRound').inner_text()==hp
            assert '模拟学员' not in p.locator('body').text_content();clean()
        print('PASS Edge loaded both progress files; same question, choices, time and boss HP',flush=True)
        block(240,480);assert has('384 / 480') and has('母舰已击破') and has('240 / 240 人');hit(gold);assert has('80%')
        hit('[data-report=people]');assert p.locator('#rollCall tbody tr').count()==240;hit('#onlyPending');assert p.locator('#rollCall tbody tr').count()==0
        public=download('#lessonScore');assert '模拟学员' not in public.decode();hit('#realNames');personal=download('#lessonScore')
        records=list(csv.reader(io.StringIO(personal.decode('utf-8-sig'))));assert records[2][:4]==['480','480','384','80%'] and records[2][-2:]==['240','240'];line=lambda word:next(i for i,r in enumerate(records) if r and word in r)
        people=records[line('实际提交')+1:line('实际提交')+241];assert len({r[1] for r in people})==240 and all(r[2]=='2' and r[4]=='2' for r in people)
        assert sum(int(r[11]) for r in people)==384*600 and sum(int(r[14]) for r in people)==12 and sum(int(r[15]) for r in people)==12
        actions=records[line('轮次')+1:];assert len(actions)==492
        regular=[r for r in actions if '不计分补答' not in r[-1]];assert [r[3] for r in regular]==observed
        for i,row in enumerate(regular):assert row[:3]==[str(i+1),'第'+str(i%12+1)+'组',f'模拟学员{i%240+1:03}'] and int(row[7])==(600 if i%5!=4 else 0),(i,row)
        hit('[data-report=items]');assert p.locator('.itemRow').count()==480;missed=download('#lessonMissed');assert len(list(csv.reader(io.StringIO(missed.decode('utf-8-sig')))))==97
        hit('[data-report=timeline]');p.locator('#replayIndex').fill('491');assert '480 轮' in p.locator('#playback').inner_text()
        hit(gold);review=download(second);assert len(json.loads(review)['rows'])==len(json.loads(review)['previous'])==96 and '模拟学员' not in review.decode()
        hit('#closeBtn');hit(second);hit('#clearLesson');hit(gold);assert '模拟学员' not in p.locator('body').text_content() and '课堂样题' not in p.locator('body').text_content();clean()
        output.update(seconds=round(time.monotonic()-t,1),profiles=240,teams=12,bank=2499,rounds=480,unique=len(set(observed)),correct=384,incorrect=96,practice=12,points=230400,seats_verified=240,transfer_turn=241,anonymous_checked=True,named_checked=True,analysis_items=480,review_questions=96,network_or_page_errors=errors,passed=True)
        (base/'large-class.json').write_text(json.dumps(output,ensure_ascii=False,indent=2),'utf8');print('PASS',output,flush=True)
    except Exception:print('Edge fail',errors,p.locator('body').inner_text()[-570:]);raise
    finally:b.close()
