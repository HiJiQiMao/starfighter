"""Exercise seven real answer controls in the offline game and re-import course exports."""
import argparse, io, json, csv, base64, tempfile, random
from pathlib import Path
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright
from ui_clock import clock
root=Path(__file__).resolve().parent
args=argparse.ArgumentParser();args.add_argument('--gpu',action='store_true');args.add_argument('--html',type=Path,default=root/'星穹战机 3.0.html');args.add_argument('--chrome',action='store_true')
args=args.parse_args()
(root/'test-out').mkdir(exist_ok=True)
out=Path(tempfile.mkdtemp(dir=root/'test-out',prefix='exercises-'))
print('Evidence',out,flush=True)
# Real classroom image deliberately exceeds one Excel cell and includes commas.
image=Image.new('RGB',(420,234),'#113454'); draw=ImageDraw.Draw(image)
for i,n in enumerate([6,4,9,5]):draw.rounded_rectangle((32+98*i,202-19*n,94+98*i,202),7,'#45d9e9' if i!=2 else '#ffdf80')
noise=random.Random(8807)
for i in range(14200):
    x,y=noise.randrange(420),noise.randrange(234);rgb=image.getpixel((x,y));image.putpixel((x,y),tuple(min(255,c+noise.randrange(16)) for c in rgb))
buf=io.BytesIO();image.save(buf,'PNG');png=buf.getvalue();picture='data:image/png;base64,'+base64.b64encode(png).decode()
assert 32767<len(picture)<512*1024
rows=json.loads((root/'art/seven.json').read_text('utf8'));rows[-1][-1]=picture
labels=['single','judge','number','multi','order','spell','image']
answers={row[0]:row[1] for row in rows}
answer=r'''([root,value,wrong])=>{
  const panel=el(root);if(!panel)throw Error('pad '+root);
  const hit=b=>{if(!b || b.disabled || b.closest('[hidden]'))throw Error('inactive '+root+':'+b?.textContent);b.click()};
  if(panel.querySelector('.padField')){
    const type=(v)=>{for(const s of v)hit([...panel.querySelectorAll('[data-letter]')].find(e=>e.dataset.letter===s))};
    const number=!!panel.querySelector('[data-letter="0"]');
    type(number?'0':'B');hit(panel.querySelector('[data-undo]'));if(!panel.querySelector('.padCommit').disabled)throw Error('still active');
    type(wrong?(number?'1':'D'):value.toUpperCase());
  }else{
    const opts=[...panel.querySelectorAll('button span')];let list=value.split('|');
    if(wrong)list=panel.querySelector('.padCommit')?(panel.querySelector('[data-undo]')?.textContent && panel.querySelector('[data-token]')?.closest('[data-kind]').dataset.kind==='multi'?list.slice(0,1):list.reverse()):[opts.find(b=>b.textContent!==value).textContent];
    for (const s of list)hit(opts.find(b=>b.textContent===s)?.parentElement);
  }
  if(panel.querySelector('.padCommit'))hit(panel.querySelector('.padCommit'));
}'''
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome' if args.chrome else 'msedge',headless=True,args=['--mute-audio','--enable-unsafe-swiftshader']+([] if args.gpu else ['--disable-webgl']))
    p=b.new_page(accept_downloads=True,offline=True,has_touch=True,viewport={'width':1366,'height':768});errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)[:200]));p.on('console',lambda e:errors.append(e.text[:200]) if e.type=='error' else None)
    p.on('request',lambda r:errors.append(r.url[:88]) if r.url.startswith(('http:','https:')) else None)
    p.set_default_timeout(9000)
    p.add_init_script(clock+"\nlocalStorage.setItem('nova.sunchase4.light','"+json.dumps(not args.gpu)+"');")
    run=p.evaluate
    def open_game(src=args.html):
        p.goto(src.resolve().as_uri());run('document.fonts.ready.then(()=>advance(8))')
    def import_rows(data):
        run("ui('#bankBtn');ui('#modalActions .gold')")
        p.locator('#fileBank').set_input_files(data if isinstance(data,str) else dict(name='七种题型.json',mimeType='application/json',buffer=json.dumps(data,ensure_ascii=False).encode()))
        p.wait_for_function("!el('#modalActions .gold').disabled || el('#checkImport').textContent.includes('跳过')",polling=60)
        text=run("el('#checkImport').textContent");assert '跳过 0 行' in text and '可用 '+str(7 if isinstance(data,str) else len(data))+' 题' in text,text[:200]
    def shot(name):p.screenshot(path=out/(name+'.jpg'),quality=91,animations='disabled')
    def download(btn,ext):
        with p.expect_download() as dl:run(f"ui('#{btn}')")
        file=out/('课堂.'+ext);dl.value.save_as(str(file));assert file.stat().st_size>0;return file
    def check_visible(selector):
        result=run('''s=>[...document.querySelectorAll(s)].filter(e=>{
          const b=e.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
          return !b.width || !b.height || !e.contains(document.elementFromPoint(x,y));
        }).map(e=>e.textContent.slice(0,20)+'@'+Math.round(e.getBoundingClientRect().top))''',selector)
        assert not result,(selector,result)
    try:
        open_game();assert run("!!el('#world').getContext('webgl2')")==args.gpu
        run("ui('#bankBtn');ui('#modalActions .gold')")
        template=download('sevenTemplate','seven.csv')
        open_game();import_rows(str(template));open_game()
        import_rows(rows);run("ui('#importManage');advance()")
        assert run("document.querySelectorAll('.libItem').length")==7
        for i,k in enumerate(labels):
            run('i=>ui(\'[data-edit="\'+i+\'"]\')',i)
            assert run("el('#libKind').value")==k
            if k=='image':
                run("ui('#libClearPic')");p.locator('#libPicture').set_input_files(dict(name='示意图.png',mimeType='image/png',buffer=png))
                p.wait_for_function("el('#libThumb').naturalWidth===420 && !el('#libPicture').disabled",polling=60);shot('editor-image')
            run("ui('#modalActions .gold');advance()")
            assert run("!!el('#libRows')"),run("el('#libError')?.textContent")
        run("ui('#libExport')")
        course=json.loads(download('libJSON','json').read_text('utf8'));assert course['banks'][0]['rows']==rows
        csv_file=download('libCSV','csv');xls=download('libExcel','xlsx');html=download('libHTML','html')
        for file in [csv_file,xls]:
            open_game();import_rows(str(file));run("ui('#importManage');ui('#libExport')");result=json.loads(download('libJSON',file.suffix[1:]+'.json').read_text('utf8'))
            assert result['banks'][0]['rows']==rows,file.name
        open_game(html);assert run("el('#subjectTitle').textContent")== '我的题库'
        print('PASS seven-type JSON / CSV / XLSX / offline HTML, editor and multi-cell images',len(picture),flush=True)
        for i,kind in enumerate(labels):
            open_game();import_rows([rows[i]]);run("ui('#modalActions .gold');ui('#moreBtn');ui('#openVoyage');ui('[data-stage=\\\"1\\\"]');ui('[data-voyage=quiz]');ui('[data-answer-mode=fly]');ui('#starLaunch');until(()=>!el('#tactics').hidden,600);advance(5)")
            assert run("el('#tacticPrompt').textContent")==rows[i][0]
            assert run("el('#tactics').dataset.type")==kind
            if kind=='image':assert run("el('#tacticImage').decode().then(()=>el('#tacticImage').naturalWidth)")==420
            shot('solo-'+kind)
            run("ui('#pauseBtn');advance(20);ui('#modalActions .gold');advance()")
            if i<2:
                check_visible('#energyGates button');idx=run('v=>[...document.querySelectorAll("#energyGates button span")].findIndex(b=>b.textContent===v)',rows[i][1]);assert idx>=0
                if not i:
                    point=run("i=>{const b=el('[data-lane=\\\"'+i+'\\\"]').getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2]}",idx);p.touchscreen.tap(*point)
                else:run("n=>tap('Digit'+n)",idx+1)
                run('advance(9)')
            else:
                check_visible('#shieldAnswer button');run(answer,['#shieldAnswer',rows[i][1],False]);run('advance(2)')
            msg=run("el('#tacticFeedback').textContent");assert '穿门成功' in msg or '护盾击碎' in msg,(kind,msg,errors)
            assert run("el('#tactics').hidden")
            print('PASS voyage',kind,flush=True)
        for mode in ['duel','raid']:
            open_game(html);run(f"begin('{mode}');if(el('[data-duel-mode=same]'))ui('[data-duel-mode=same]');if(!el('#autoPatrol').checked)ui('#autoPatrol');el('#rounds').value='{8 if mode=='duel' else 3}';ui('#modalActions .gold');advance()")
            seen=set()
            for i in range(7):
                run('challengeNow();advance(3)');prompt=run("el('#task').textContent");kind=run("el('#challenge').dataset.kind");seen.add(kind)
                assert prompt in answers,(mode,prompt,kind)
                if kind=='image':run("el('#taskImage').decode()")
                shot(mode+'-'+kind)
                check_visible('#answerGrid .lock button')
                prior=run("el('#answerGrid .u1 button')?.getBoundingClientRect().top")
                run(answer,['#answerGrid .u0',answers[prompt],False]);run('advance()')
                if mode=='duel':
                    assert abs(run("el('#answerGrid .u1 button').getBoundingClientRect().top")-prior)<1,kind
                    assert '正解' not in run("el('#feedback').textContent")
                    run(answer,['#answerGrid .u1',answers[prompt],False]);run('advance()')
                assert run("el('#challenge').classList.contains('reveal') && el('#feedback').textContent.includes('正解')"),kind
                assert run("[...document.querySelectorAll('#answerGrid .lock b')].every(e=>e.textContent.includes('答对'))"),kind
            assert seen==set(labels),(mode,seen)
            print('PASS',mode,'seven types, targeting, reveal, simultaneous lanes',flush=True)
        open_game(html);run("ui('#teacherBtn');ui('[data-template=teach]')")
        run("const n=el('[data-rule=rounds]');n.value='2';n.dispatchEvent(new Event('input'));n.dispatchEvent(new Event('change'));ui('#modalActions .gold');advance()")
        seen=set()
        for i in range(8):
            run('challengeNow();advance()');kind=run("el('#challenge').dataset.kind");seen.add(kind)
            prompt=run("el('#task').textContent");assert prompt in answers
            run("ui('#deskDiscuss');advance(12)");assert run("[...document.querySelectorAll('#answerGrid button')].every(btn=>btn.disabled)")
            run("ui('#deskDiscuss');advance()")
            if not args.gpu:shot('teacher-'+kind)
            if kind in ['number','spell','order','multi']:
                check_visible('#answerGrid .lock button')
            run(answer,['#answerGrid .u0',answers[prompt],True]);run('advance()')
            assert run("el('#feedback').textContent==='' && el('#deskAdvance').textContent.includes('揭晓')"),kind
            run("ui('#deskAdvance');advance()")
            assert run("el('#feedback').textContent.includes('正解') && el('#answerGrid .lock b').textContent.includes('答错')"),kind
            if not i:
                run("ui('#deskPause');ui('[data-order=reissue]');advance()")
                run(answer,['#answerGrid .u0',answers[prompt],False]);run("ui('#deskAdvance');advance()")
                assert run("el('#feedback').textContent.includes('不计分')")
            run("ui('#deskAdvance');advance(2)")
        assert seen==set(labels)
        run("ui('#projectMissed')")
        for i in range(7):
            prompt=run("el('#boardCard h3').textContent")
            if run("!!el('#boardCard .answerPad')"):
                run(answer,['#boardCard .answerPad',answers[prompt],False])
            else:run("ui('#modalActions .gold')")
            assert run("el('.boardFeedback').textContent.includes('正解')"),prompt
            if i<6:run("ui('#modalActions button:nth-child(2)')")
        run("ui('#closeBtn');ui('#modalActions .gold')")
        mistakes=download('lessonMissed','missed.csv');redo=list(csv.reader(io.StringIO(mistakes.read_text('utf-8-sig'))));assert len(redo)==8
        assert {r[0] for r in redo[1:]}==set(answers) and any(r[7]==picture for r in redo[1:] if len(r)>=8)
        print('PASS teacher discussion, reissue, locked input, seven-type review and wrong-answer deck',flush=True)
        assert not errors,errors
    except Exception:
        print('Page errors',errors,run("[el('#title').textContent,el('#body').textContent.slice(0,180),el('#feedback').textContent.slice(0,90)]"),flush=True);shot('issue');raise
    finally:b.close()
