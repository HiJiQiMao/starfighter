"""Exercise cross-screen classroom and solo flows in an offline Edge tab."""
import argparse
from pathlib import Path

from preview import sync_playwright, url
from ui_clock import answers, clock

parser = argparse.ArgumentParser()
parser.add_argument('--html', type=Path, help='Optional alternate build for comparisons')
args = parser.parse_args()
source = args.html.resolve().as_uri() if args.html else url

# Only use synthetic roster data. No direct access to the game's objects.
sample = '题目,正确答案,干扰项1\r\n离线测试题甲,晴天,雨天\r\n离线测试题乙,白色,黑色'
names = ['星舟小甲', '星舟小乙', '星舟小丙', '星舟小丁']
tests = []


def case(title):
    def add(fn):
        tests.append((title, fn))
        return fn
    return add


def run(js):
    return page.evaluate('()=>{' + js + '}')


def check(value, expected):
    if value != expected:
        raise AssertionError(f'got {value!r}, expected {expected!r}')


def upload():
    page.locator('#fileBank').set_input_files({
        'name': 'local.csv', 'mimeType': 'text/csv', 'buffer': sample.encode('utf-8-sig')
    })
    page.wait_for_function("()=>!el('#modalActions .gold').disabled", polling=40)
    assert '可用 2 题' in page.locator('#checkImport').text_content()
    run("ui('#useOnce')")


def records():
    return run("return JSON.parse(localStorage['nova.sunchase4.pilotBook']).runs")


@case('远征后五关的暂停、结算、重开和本机记录')
def mission_progress():
    for m in [4, 1, 2, 3, 5]:
        details = run("""
            begin('expedition');ui('[data-mission="%s"]');ui('#modalActions .gold');
            questionNow();soloAnswer(true);tap('Escape');
            const pause=el('#body p').textContent;
            ui('#modalActions button');const result=el('#body').textContent;
            ui('#modalActions .gold');advance();const mission=el('#app').dataset.mission;
            finishNow();homeNow();ui('#logs');
            const log=el('#body').textContent;ui('#closeBtn');
            return [pause,result,log,mission]
        """ % m)
        label = f'第 {m+1} 关'
        check([label in text for text in details[:3]]+[details[3]], [True,True,True,str(m)])
        assert any(r['stage']==m+1 and '星际远征' in r['mode'] for r in records())


@case('生存选卡进第二波后暂停、战报与记录使用同一波数')
def survival_label():
    data = run("""
        begin('survival');until(()=>!!el('[data-gear]'),400);tap('Digit1');advance(3);
        const status=el('#distance').textContent;tap('KeyP');const paused=el('#body').textContent;
        ui('#modalActions button');const report=el('#body').textContent;
        homeNow();ui('#logs');return [status,paused,report,el('#body').textContent].map(v=>v.includes('第 2 波'))
    """)
    check(data,[True]*4)


@case('双人已获击落分，首题前返航保留成绩')
def pair_early_exit():
    data=run("""
        begin('duel');ui('#modalActions .gold');advance(32);
        finishNow(); const scores=Array.from(document.querySelectorAll('.tally strong'),e=>parseInt(e.textContent));
        homeNow();ui('#logs');return [scores,el('#body').textContent]
    """)
    total=sum(data[0])
    assert total>0, data
    check([r['score'] for r in records()],[total])
    assert '双人空战' in data[1] and '第 1 关' not in data[1],data


@case('双人及班级飞行记录区分错题练习，记录不显示虚构关卡')
def review_history():
    for mode in ['duel','relay']:
        run("""
            begin('%s');ui('#modalActions .gold');challengeNow();twoAnswers();
            finishNow();ui('#retryTeam');challengeNow();twoAnswers();finishNow();
            homeNow()
        """ % mode)
    data=run("ui('#logs');return [...document.querySelectorAll('.record')].map(r=>r.textContent)")
    check([len(data),sum('错题' in row for row in data),sum('第 1 关' in row for row in data)],[4,2,0])


@case('玩法大厅更换内置题库后回原入口，保留单人模式')
def hub_subject():
    state=run("""
        ui('#rushBtn');ui('#moreBtn');ui('#modalActions button:last-child');ui('.bank:nth-of-type(2)');ui('#modalActions .gold');
        return [!el('#modal').hidden,el('#title').textContent,el('#body').textContent.includes('24 题'),el('#rushBtn').getAttribute('aria-pressed')]
    """)
    check(state,[True,'选择玩法',True,'true'])
    check(run("ui('#modalActions button:last-child');tap('Escape');return el('#title').textContent"),'选择玩法')


@case('玩法大厅导入或取消文件，按原路径返回')
def hub_custom():
    run("""ui('#rushBtn');ui('#moreBtn');ui('#modalActions button:last-child');
           ui('#newImport');tap('Escape');ui('#newImport')""")
    upload()
    data=run("""return [!el('#modal').hidden,el('#title').textContent,el('#body').textContent.includes('我的题库 · 2 题'),
                        el('#rushBtn').getAttribute('aria-pressed')]""")
    check(data,[True,'选择玩法',True,'true'])


@case('飞行指南教师导题取消返回指南，确认导入可直接答题')
def guide_import():
    check(run("ui('#guide');ui('#quickBank');tap('Escape');return el('#title').textContent"),'飞行指南')
    run("ui('#closeBtn');ui('#rushBtn');ui('#guide');ui('#quickBank')")
    upload()
    check(run("""const quiz=el('#quizBtn').getAttribute('aria-pressed');ui('#launchBtn');questionNow();
                 return [quiz,el('#question').textContent.startsWith('离线测试题')]"""),['true',True])


@case('从双人设置导入题库，退出后单人无尽仍可直接飞行')
def import_preference():
    run("ui('#rushBtn');begin('coop');ui('#matchImport')")
    upload()
    data=run("""
        const title=el('#title').textContent;ui('#modalActions .gold');challengeNow();
        const q=el('#task').textContent;finishNow();homeNow();
        const rush=el('#rushBtn').getAttribute('aria-pressed');ui('#launchBtn');advance(40);
        return [title,q.startsWith('离线测试题'),rush,el('#prompt').hidden]
    """)
    check(data,['双人合作',True,'true',True])


@case('手填队名退回再进保留，换班可清除')
def manual_roster():
    run("begin('relay')")
    page.locator('#roster').fill('星舟甲队，星舟乙队')
    data=run("""tap('Escape');ui('[data-mode=raid]');return [el('#roster').value,!!el('#clearRoster')]""")
    check(data,['星舟甲队，星舟乙队',True])
    check(run("""ui('#clearRoster');return !el('#roster').value.includes('星舟') && !el('#clearRoster')"""),True)


@case('轮换名单结算、清除、换班后隐藏页面和本机存档均无旧姓名')
def clear_roster():
    run("begin('relay');ui('#importRoster')")
    page.locator('#namesPaste').fill('\n'.join(names))
    run("""ui('#shuffleNames');ui('#modalActions .gold');ui('#explain');ui('#modalActions .gold');
           for(let i=0;i<4;i++){challengeNow();twoAnswers(false);ui('#explainNext')}
           until(()=>!!el('#exportScores'))""")
    report=page.locator('#body').text_content()
    assert all(n in report for n in names),report[:80]
    run("homeNow();begin('raid');ui('#clearRoster')")
    data=run("""return ['#battle','#modal','body'].map(id=>el(id).textContent.includes('星舟小'))
                     .concat([JSON.stringify(localStorage).includes('星舟小'),!!el('#clearRoster')])""")
    check(data,[False]*5)
    check(run("""ui('#modalActions .gold');challengeNow();return el('#battle').textContent.includes('星舟小')"""),False)


@case('大厅直接开课时，240 人只错一题或只对一题都不会误报满分或零分')
def hall_accuracy():
    # Exercise both non-teacher entry points with the maximum real roster.
    run("localStorage.setItem('nova.sunchase4.timings',JSON.stringify({team:{first:0,gap:0}}))")
    page.reload()
    page.evaluate('(a)=>window.correct=a', answers)
    run('advance(2)')
    for mode, hits, expected in [('relay',239,'99.6%'),('raid',1,'0.4%')]:
        run("begin('%s');ui('#importRoster')" % mode)
        page.locator('#namesPaste').fill('\n'.join(f'模拟座号{i}' for i in range(240)))
        run("ui('#shuffleNames');ui('#modalActions .gold');if(!el('#explain').checked)ui('#explain');ui('#modalActions .gold')")
        for start in range(0,240,40):
            page.evaluate("""([start,hits])=>{
                for(let i=start;i<start+40;i++){challengeNow();twoAnswers(i<hits);ui('#explainNext')}
            }""",[start,hits])
        run("until(()=>!!el('#exportScores'))")
        check(page.locator('.missionRibbon .accuracy').inner_text(),expected)
        assert f'答对 {hits} / 240' in page.locator('.missionRibbon').inner_text()
        check(run("homeNow();return JSON.stringify(localStorage).includes('模拟座号')"),False)


@case('屏蔽音频和浏览器存储后能开局、提示并继续')
def unavailable():
    run("""Object.defineProperty(window,'AudioContext',{value:undefined,configurable:true});
           const deny=()=>{throw new DOMException('Disabled','SecurityError')};
           Storage.prototype.setItem=Storage.prototype.getItem=deny""")
    check(run("""ui('#audio');ui('#launchBtn');questionNow();soloAnswer(true);finishNow();
        const warned=el('#body').textContent.includes('浏览器无法保存');
        ui('#modalActions .gold');questionNow();return [warned,!el('#prompt').hidden]"""),[True,True])


@case('暂停和切换焦点不扣答题时间，两人锁定互不丢失')
def focus():
    check(run("""begin('duel');ui('#modalActions .gold');challengeNow();tap('KeyA');
        const before=el('#roundLabel').textContent;window.dispatchEvent(new Event('blur'));
        advance(156);const paused=el('#title').textContent;ui('#modalActions .gold');advance(1,1);
        const after=el('#roundLabel').textContent;
        const locked=el('.lock b').textContent.includes('已锁定');
        tap('ArrowRight');advance();return [paused,before===after,locked,el('#challenge').classList.contains('reveal')]
    """),['已暂停',True,True,True])


def two_fingers(left, right):
    # Dispatch real browser touch events, with stable finger IDs across moves.
    cdp = page.context.new_cdp_session(page)
    cdp.send('Emulation.setTouchEmulationEnabled',{'enabled': True,'maxTouchPoints':5})
    def send(kind, xs):
        points = [{'id':i+1,'x':x,'y':411,'radiusX':3,'radiusY':3,'force':1} for i,x in enumerate(xs)]
        cdp.send('Input.dispatchTouchEvent', {'type':'touch'+kind,'touchPoints':points})
    run("""window.fingers=[];el('#world').addEventListener('pointerdown',e=>fingers.push(e.pointerId))""")
    send('Start',[left])
    run('advance(3)')
    send('Start',[left,right])
    send('Move',[left-55,right+16])
    send('Move',[left-65,right+21])
    data=run("advance(4);return [fingers.length,ships.slice(-2).map(s=>Math.round(s.x))]")
    send('End',[])
    cdp.detach()
    assert data[0] >= 2, data
    return data[1]


@case('单人拖动时额外触点不会抢走方向')
def solo_pointer():
    run("ui('#launchBtn');advance(11)")
    pos=two_fingers(412,858)
    assert pos[-1]<422,pos


@case('双人同侧误触不会抢操控，另一侧正常可用')
def pair_pointer():
    run("begin('coop');ui('#modalActions .gold');advance(11)")
    pos=two_fingers(413,551)
    assert pos[0]<412 and pos[1]>700,pos
    pos=two_fingers(426,829)
    assert pos[0]<440 and pos[1]>772,pos


@case('历史旧存档保留原分数，无法还原关卡时不误报')
def legacy_progress():
    items = [{'mode':m,'pilot':'赤霄','date':'2026/12/20','score':640-i,'stage':stage}
             for i,(m,stage) in enumerate([('星际远征 · 王牌',1),('极限生存 · 标准',4),('双人合作',1),('无尽飞行 · 新兵',3)])]
    page.evaluate("(runs)=>localStorage.setItem('nova.sunchase4.pilotBook',JSON.stringify({runs,cash:575}))",items)
    page.reload()
    data=run("ui('#logs');return [...document.querySelectorAll('.record')].map(r=>r.textContent)")
    check(len(data),4)
    assert '第 1 关' not in data[0] and '第 4 波' in data[1] and '第 1 关' not in data[2] and '第 3 关' in data[3],data
    assert all(str(640-i) in v for i,v in enumerate(data))
    check(page.locator('#wallet').text_content(),'575')


@case('单独拒绝星级写入会提示，地图在当前页面仍能解锁')
def failed_star_write():
    page.add_init_script("""(() => {
        const orig=Storage.prototype.setItem;
        Storage.prototype.setItem=function(k,v){
            if(k==='nova.sunchase4.stars')return orig.call(this,k,'[0,0,0,0,0,0]');
            return orig.call(this,k,v)
        }
    })()""")
    page.reload()
    page.evaluate('(a)=>window.correct=a',answers)
    page.wait_for_timeout(180)
    data=run("""
        const orig=Storage.prototype.setItem;
        Storage.prototype.setItem=function(k,v){
          if(k==='nova.sunchase4.stars')throw new DOMException('No space','QuotaExceededError');
          return orig.call(this,k,v)
        };
        advance(2);begin('expedition');ui('[data-mission="0"]');ui('#modalActions .gold');
        for (let i=0;i<950 && el('#modal').hidden;i++) {
          if(!el('#prompt').hidden) {soloAnswer(true);continue}
          if(!el('#escapeLane').hidden) {
            const x=parseFloat(el('#escapeLane').style.left);const fighter=ships.at(-1);
            if (fighter && Math.abs(x-fighter.x)>65) tap(x<fighter.x?'KeyA':'KeyD');
          }
          if(el('#skill').classList.contains('ready'))tap('Space');advance();
        }
        const text=el('#body').textContent,title=el('#title').textContent;
        if(!title.includes('前哨解放'))throw Error('mission incomplete: '+title);
        ui('#modalActions .gold');
        return [/星级.*未保存|未能保存.*星级/.test(text),!el('[data-mission="1"]').disabled,!!localStorage['nova.sunchase4.pilotBook']]
    """)
    check(data,[True]*3)


@case('同分榜只留十条，反复重开每局仅结算一次')
def many_runs():
    state=run("""let total=0;ui('#launchBtn');
        for(let i=0;i<15;i++){
          questionNow();soloAnswer(true);
          total+=parseInt(el('#cash').textContent.match(/[0-9]+/)[0]);
          finishNow();advance(2);
          if(i===14)homeNow();else ui('#modalActions .gold')
        }
        ui('#logs');return [total,Number(el('#wallet').textContent.replaceAll(',','')),document.querySelectorAll('.record').length]
    """)
    check(state,[state[0],state[0],10])
    rows=records()
    check([r['score'] for r in rows],sorted((r['score'] for r in rows),reverse=True))


@case('自定义问题返回首页后清除隐藏副本，再选内置题库生效')
def clear_custom():
    run("ui('#bankBtn');ui('#newImport')")
    upload()
    data=run("""ui('#launchBtn');questionNow();
             const q=el('#question').textContent;ui('#left');advance();finishNow();homeNow();
             const hidden=el('#flight').textContent.includes('离线测试题');
             ui('#bankBtn');ui('button.bank');ui('#modalActions .gold');ui('#launchBtn');questionNow();
             return [q.startsWith('离线测试题'),hidden,el('#question').textContent.startsWith('离线测试题'),
                     JSON.stringify(localStorage).includes('离线测试题')]
    """)
    check(data,[True,False,False,False])


if __name__=='__main__':
    failures=[]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='msedge', headless=True, args=['--disable-webgl','--mute-audio'])
        try:
            for title,fn in tests:
                page=browser.new_page(offline=True, has_touch=True, viewport={'width':1280,'height':768})
                page.set_default_timeout(5000)
                issues=[]
                page.on('pageerror',lambda e:issues.append(str(e)))
                page.on('request',lambda r:issues.append(r.url[:50]) if r.url.startswith(('http:','https:')) else None)
                page.on('console',lambda m:issues.append(m.text[:180]) if m.type=='error' else None)
                try:
                    page.add_init_script(clock)
                    page.goto(source)
                    page.evaluate('(a)=>window.correct=a',answers)
                    page.wait_for_timeout(105)
                    run('advance(2)')
                    fn()
                    assert not issues,issues
                    print('PASS',title,flush=True)
                except Exception as error:
                    failures.append(title)
                    print('FAIL',title,str(error)[:410],issues,flush=True)
                finally:
                    page.close()
        finally:
            browser.close()
    print(f'Flow UI {len(tests)-len(failures)}/{len(tests)}',flush=True)
    raise SystemExit(bool(failures))
