"""Exercise the shipped offline page. Observe actual canvas transforms and DOM, never inject game state."""
from preview import sync_playwright, url, out

from ui_clock import answers, clock

with sync_playwright() as pw:
    b=pw.chromium.launch(channel='msedge',headless=True,args=['--disable-webgl','--mute-audio'])
    p=b.new_page(offline=True,viewport={'width':1280,'height':768},accept_downloads=True)
    p.set_default_timeout(13000)
    issues=[]
    p.on('pageerror',lambda err:issues.append(str(err)))
    p.on('request',lambda r:issues.append(r.url[:52]) if r.url.startswith(('http:','https:')) else None)
    p.add_init_script(clock)
    def run(js):return p.evaluate('()=>{'+js+'}')
    def load():
        p.goto(url)
        p.evaluate('(answers)=>window.correct=answers',answers)
        p.wait_for_timeout(160)
        run('advance(2)')
    def check(title, cond, data=None):
        if not cond:raise AssertionError((title,data))
        print('PASS',title, data if data is not None else '',flush=True)
    def upload(data):
        p.locator('#fileBank').set_input_files({'name':'local.csv','mimeType':'text/csv','buffer':data.encode('utf-8-sig')})
        p.wait_for_function("()=>!el('#checkImport').textContent.includes('正在检查')",polling=40)
        return p.locator('#checkImport').text_content()
    try:
        load()
        run("ui('#launchBtn');advance(9)")
        x=run('return ships.at(-1).x')
        def travel(keys):
            run(keys+'; advance(4)')
            return round(run('return ships.at(-1).x')-x,1)
        a=travel("key('KeyA');key('KeyD');key('KeyA','keyup')")
        check('快速换向时松开旧键，继续向右飞',a>180,a)
        run("key('KeyD','keyup');finishNow();ui('#modalActions .gold');advance(9)")
        a=travel("key('KeyA');key('KeyD');key('KeyD','keyup')")
        check('松开新键后恢复仍按住的左键',a< -180,a)
        run("key('KeyA','keyup');finishNow();ui('#modalActions .gold');advance(9)")
        a=travel("key('ArrowRight');key('KeyD');key('ArrowRight','keyup')")
        check('同向两键只松开一个仍可移动',a>220,a)
        run("tap('KeyP');ui('#modalActions .gold');advance(9);key('KeyD','keyup');finishNow();ui('#modalActions .gold');advance(9)")
        check('暂停并重开后没有遗留横移',abs(run('return ships.at(-1).x')-x)<1)
        result=run('''questionNow();const first=el('#question').textContent;soloAnswer();finishNow();
          ui('#againWrong');questionNow();const retry=el('#question').textContent;soloAnswer(false);finishNow();
          ui('#modalActions .gold');questionNow();const label=el('#topic').textContent;
          const second=el('#question').textContent;soloAnswer(true);questionNow();const third=el('#question').textContent;
          finishNow();homeNow();return [first,retry,label,second!==third]''')
        check('单人错题再战后恢复正常题库',result[0]==result[1] and '错题' not in result[2] and result[3])
        run("begin('duel');ui('#modalActions .gold');advance(9)")
        a=run('''const start=ships.slice(-2).map(s=>s.x);
          key('KeyA');key('KeyD');key('KeyA','keyup');key('ArrowLeft');key('ArrowRight');key('ArrowRight','keyup');advance(3);
          const dx=ships.slice(-2).map((s,i)=>Math.round(s.x-start[i]));key('KeyD','keyup');key('ArrowLeft','keyup');return dx''')
        check('双人键盘同时反向和分别松键，红蓝互不干扰',a[0]>85 and a[1]<-85,a)
        for mode in ['duel','coop','relay','raid']:
            result=run('''finishNow();homeNow();begin('%s');
              if(el('#roster'))el('#roster').value='甲,乙';
              el('#rounds').value=el('#roster')?'3':'6';ui('#modalActions .gold');challengeNow();
              const before=el('#matchRound').textContent.split('题')[0];twoAnswers(false);
              until(()=>el('#challenge').hidden);finishNow();ui('#retryTeam');challengeNow();
              const retry=el('#matchRound').textContent.split('题')[0];twoAnswers(false);
              until(()=>!el('#modal').hidden || el('#challenge').hidden);
              if(el('#modal').hidden)finishNow();ui('#retryTeam');challengeNow();twoAnswers(false);
              until(()=>!el('#modal').hidden || el('#challenge').hidden);if(el('#modal').hidden)finishNow();
              ui('#modalActions .gold');challengeNow();return [before,retry,el('#matchRound').textContent.split('题')[0],el('#matchMode').textContent]'''%mode)
            check(mode+' 连续两次重练后恢复原轮数和题库',result[0]==result[2] and result[0]!=result[1] and '错题' not in result[3],result)
        result=run('''finishNow();homeNow();ui('#rushBtn');begin('expedition');ui('[data-mission="4"]');ui('#modalActions .gold');
          advance(30);const value=parseFloat(el('#progress').style.width);questionNow();soloAnswer();finishNow();
          ui('#againWrong');questionNow();soloAnswer();finishNow();ui('#modalActions .gold');advance();
          const mission=el('#app').dataset.mission;finishNow();homeNow();return [value,mission,el('#rushBtn').getAttribute('aria-pressed')]''')
        check('第五关 31 秒进度、重练后回到远征和原首页偏好',abs(result[0]-300/31)<0.01 and result[1:] == ['4','true'],result)
        result=run('''ui('#quizBtn');begin('expedition');ui('[data-mission="0"]');ui('#modalActions .gold');
          let answers=0;
          for (let i=0;i<950 && el('#modal').hidden;i++) {
            if(!el('#prompt').hidden) {soloAnswer(answers++>0); continue}
            if(!el('#escapeLane').hidden) {
              const x=parseFloat(el('#escapeLane').style.left);const fighter=ships.at(-1);
              if (fighter && Math.abs(x-fighter.x)>65) tap(x<fighter.x?'KeyA':'KeyD');
            }
            if(el('#skill').classList.contains('ready'))tap('Space');advance();
          }
          return [el('#title').textContent, el('#body').textContent.includes('历史最佳 ★★★'),answers]''')
        check('本局星级与地图历史最佳分开显示',result[0].count('★') in [1,2] and result[1] and result[2]==6,result)
        run("homeNow();ui('#bankBtn');ui('#modalActions .gold')")
        sample='题目,正确答案,干扰项1,干扰项2,干扰项3,解析,题型\r\n'
        msg=upload(sample+'这个问题的答案是？,答案甲,答案乙\r\n冰是水的固态,TRUE,,,,,判断题\r\n1-4,-3,+4.5')
        check('离线导入表头词、布尔判断和负数题', '可用 3 题' in msg,msg)
        count=run("ui('#modalActions .gold');ui('#bankBtn');return document.querySelectorAll('.bank.on').length")
        check('自选题库启用时内置题库没有虚假勾选',count==0)
        run("ui('#modalActions .gold')")
        limits=sample+'\r\n'.join(f'测试{i},对,错' for i in range(2499))
        msg=upload(limits)
        check('题库上限允许 2499 题','可用 2499 题' in msg,msg[:65])
        msg=upload(limits+'\r\n超出,是,否')
        check('超限表格给出提示，同时禁用旧预览','2,500' in msg and run("return el('#modalActions .gold').disabled"),msg[:65])
        run("ui('#closeBtn');ui('#closeBtn');ui('#guide');ui('#changeRenderer');ui('#guide')")
        check('无 WebGL 时仍保留再次尝试 3D 的入口',run("return !!el('#changeRenderer') && !!el('#world').getContext('2d') && el('#subjectTitle').textContent==='我的题库'"))
        check('全程离线、无未捕获错误',not issues,issues)
    except Exception:
        print('issues',issues,'DOM',p.locator('body').inner_text()[-520:],flush=True)
        p.screenshot(path=out/'regression-ui-error.jpg',quality=88)
        raise
    finally:b.close()
