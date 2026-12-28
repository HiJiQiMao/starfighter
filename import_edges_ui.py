"""Offline first-sheet and error recovery checks, with synthetic inputs."""
from pathlib import Path
import base64, json, hashlib
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent;game=root/'星穹战机 3.0.html';result={};issues=[]
(root/'test-out'/'perf').mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='msedge',headless=True,args=['--mute-audio','--disable-webgl'])
    p=browser.new_page(offline=True,viewport={'width':1366,'height':768})
    p.set_default_timeout(8000)
    p.on('pageerror',lambda e:issues.append(str(e)))
    p.on('request',lambda r:issues.append(r.url[:60]) if r.url.startswith(('https:','http:')) else None)
    p.goto(game.resolve().as_uri())
    def click(x):p.locator(x).first.click()
    def check(key,condition,msg):
        assert condition,(key,str(msg)[:120]);result[key]=True;print('PASS',key,flush=True)
    def load(name,payload):
        p.locator('#fileBank').set_input_files({'name':name,'mimeType':'application/octet-stream','buffer':payload})
        p.wait_for_function("()=>!document.getElementById('checkImport').textContent.includes('正在检查')")
        return p.locator('#checkImport').inner_text()
    try:
        check('deferred startup',p.evaluate('typeof XLSX')=='undefined','XLSX')
        click('#bankBtn');click('#newImport')
        for ext in ['xls','xlsx']:
            buf=p.evaluate('''ext=>{const book=XLSX.utils.book_new();
            const first=XLSX.utils.aoa_to_sheet([['题目','答案','干扰项'],['单位测试甲','1','2'],['单位测试乙','-5','+4.5']]);
            XLSX.utils.book_append_sheet(book,first,'一');XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['不能读第二页','是','否']]),'二');
            return XLSX.write(book,{type:'base64',bookType:ext})}''',ext)
            msg=load('two.'+ext,base64.b64decode(buf));check(ext+' first sheet', '可用 2 题' in msg and '单位测试甲' in msg,msg)
        msg=load('q.tsv','题目\t正确答案\t干扰项\n文字 <b>保留原样</b>\t甲\t乙'.encode('utf-8-sig'))
        check('TSV and text escaping','可用 1 题' in msg and '<b>保留原样</b>' in msg and not p.locator('#checkImport p b').count(),msg)
        msg=load('sample.txt',b'a,b,c')
        check('delimited TXT','可用 1 题' in msg and p.locator('#modalActions .gold').is_enabled(),msg)
        for name,data,reason in [('blank.csv',b'','有内容'),('bad.doc',b'a,b,c','Excel'),('oversize.xlsx',b'x'*(5*1024*1024+1),'5 MB')]:
            msg=load(name,data);check(name,reason in msg and p.locator('#modalActions .gold').is_disabled(),msg)
        large=base64.b64decode(p.evaluate('''()=>{const b=XLSX.utils.book_new();const s=XLSX.utils.aoa_to_sheet([['题目','答案','干扰项'],['首题','正确','错误']]);s.A2502={t:'s',v:'不能被截掉'};s['!ref']='A1:C2502';XLSX.utils.book_append_sheet(b,s,'一');return XLSX.write(b,{type:'base64',bookType:'xlsx'})}'''))
        msg=load('sparse.xlsx',large);check('sparse XLSX limit after blanks','2,500' in msg and p.locator('#modalActions .gold').is_disabled(),msg)
        msg=load('ok.csv','题目,答案,干扰项\n正常恢复,5,6'.encode('utf8'));check('retry good file after rejects','可用 1 题' in msg and p.locator('#modalActions .gold').is_enabled(),msg)
        click('#useOnce');click('#moreBtn');click('[data-mode=relay]');click('#importRoster')
        p.locator('#groupsCount').select_option('12')
        for n in [240,241]:
            p.locator('#namesPaste').fill('\n'.join(f'测试姓名{i}' for i in range(n)))
            click('#shuffleNames');msg=p.locator('#groupList').inner_text()
            check(f'roster {n}',('共 240 人' in msg and p.locator('#groupList p b').count()==12 and all(t.count('测试姓名')==20 for t in p.locator('#groupList p:has(b)').all_text_contents()) and p.locator('#modalActions .gold').is_enabled()) if n==240 else ('最多导入 240 人' in msg and p.locator('#modalActions .gold').is_disabled()),msg)
        check('no local class data or external request',not issues and p.evaluate("!/(测试姓名|正常恢复|首题)/.test(JSON.stringify(localStorage))"),issues)
    finally:
        browser.close();(root/'test-out'/'perf'/'import-edges.json').write_text(json.dumps(dict(sha256=hashlib.sha256(game.read_bytes()).hexdigest(),passed=result,issues=issues),indent=2),'utf8')
