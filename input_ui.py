"""Real typing on local HTML. Check caret, draft persistence and projector layout per key."""
from pathlib import Path
import hashlib, json, sys
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parent
page_path = root / '星穹战机 3.0.html'
size_list = [(1920,925),(1756,809),(1366,768),(1280,720),(1024,600),(390,844),(320,568),(568,320)]
script = r'''(() => {
  const opt={light:true,sound:false,comfort:{contrast:true,shake:false,music:0,engine:0,effects:0}};
  for (const [key,value] of Object.entries(opt)) localStorage.setItem('nova.sunchase4.'+key,JSON.stringify(value));
  const save = Storage.prototype.setItem;
  window.writes=0;
  Storage.prototype.setItem=function(key,value) {
    if(key==='nova.sunchase4.timings')writes++;
    return save.apply(this,arguments);
  };
  window.timing=()=>JSON.parse(localStorage.getItem('nova.sunchase4.timings'))?.solo.first;
  window.positionOf=el=>{
    const r=el.getBoundingClientRect();
    return [r.x,r.y,document.querySelector('#body').scrollTop,el===document.activeElement];
  };
})()'''

def check(browser):
    p=browser.new_page(offline=True,has_touch=True,viewport={'width':1920,'height':925})
    errors=[]; p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('request',lambda r:errors.append(r.url[:56]) if r.url.startswith(('https:', 'http:')) else None)
    p.add_init_script(script);p.set_default_timeout(6800);p.goto(page_path.as_uri());p.evaluate('document.fonts.ready')
    at=p.locator; press=p.keyboard.press
    def hit(sel):at(sel).first.evaluate('el=>el.click()')
    def spot(el):return el.evaluate('e=>positionOf(e)')
    def type_at(el,keys):
        pts=[spot(el)]
        for k in keys:
            press(k); pts.append(spot(el))
        move=max(max(dim)-min(dim) for dim in list(zip(*pts))[:3]);assert move<.05 and all(pt[3] for pt in pts),(w,h,el,pts)
        return move
    def replace(el,value):
        el.focus();press('ControlOrMeta+a');p.keyboard.insert_text(value);press('Enter')
    out=[]
    try:
        at('#comfortBtn').click();at('#modalActions button:nth-child(2)').click()
        for w,h in size_list:
            p.set_viewport_size(dict(width=w,height=h));p.wait_for_timeout(100)
            hit('#paceReset');field=at('#pace-first');field.click()
            assert field.evaluate('e=>e.selectionStart===0&&e.selectionEnd===e.value.length'),(w,field.input_value())
            start=p.evaluate('writes');delta=type_at(field,['Backspace','1','2','.','5','ArrowLeft','ArrowRight'])
            assert field.input_value()=='12.5' and p.evaluate('timing()')==3.25 and p.evaluate('writes')==start
            press('Enter');assert field.input_value()=='12.5' and p.evaluate('timing()')==12.5 and p.evaluate('writes')==start+1
            type_at(field,['ControlOrMeta+a','6','1']);assert '60' in at('#paceError').inner_text();press('Tab')
            assert p.evaluate("document.activeElement.id==='pace-gap' && timing()===12.5") and field.input_value()=='12.5'
            assert p.evaluate('writes')==start+1
            if w in (1920,1366,390,568):
                field.tap();assert field.evaluate('e=>e.selectionEnd-e.selectionStart===4'),(w,h,'touch selection')
                type_at(field,['7','Escape']);assert field.input_value()=='12.5' and at('#modal').is_visible()
                for value in ['1e1','-1','9.999','NaN',' ','.','3,5,0','60.01','<b>12</b>']:
                    replace(field,value);assert field.input_value()=='12.5' and p.evaluate('writes')==start+1,value
                replace(field,'３．７５');assert p.evaluate('timing()')==3.75
                replace(field,'０，５');assert p.evaluate('timing()')==.5
                field.evaluate('''e=>{e.dispatchEvent(new CompositionEvent('compositionstart'));e.value='４。２５';
                  e.dispatchEvent(new InputEvent('input',{isComposing:true}));e.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',code:'Enter',isComposing:true,bubbles:true}));}''')
                assert p.evaluate('timing()')==.5
                field.evaluate("e=>e.dispatchEvent(new CompositionEvent('compositionend'))");press('Enter');assert p.evaluate('timing()')==4.25
                field.fill('6');hit('[data-pace=lesson]');assert p.evaluate('timing()')==6
                hit('#paceManual');hit('#paceLecture');assert at('#pace-reveal').is_disabled()
                lesson=at('#pace-first');lesson.click();type_at(lesson,['ControlOrMeta+a','0','.','4','9','Enter']);assert lesson.input_value()=='0.49'
                hit('#paceManual');hit('#paceLecture');hit('[data-pace=solo]')
            out.append({'width':w,'height':h,'max_shift':delta,'invalid_61':12.5,'draft_writes':0})
            print('PASS',w,h,'key, blur, selection and draft',delta,'px',flush=True)
        press('Escape');assert at('#modal').is_hidden()
        hit('#teacherBtn');p.set_viewport_size(dict(width=1366,height=768));p.wait_for_timeout(250)
        assert '0.49 秒' in at('#timingLabel').inner_text();hit('#newLesson')
        hit('[data-budget="5"]');assert '4分31秒' in at('#planPreview').inner_text() and '29秒' in at('#budgetHint').inner_text()
        for w,h in [(1920,925),(1366,768),(1280,720),(1024,600),(390,844),(320,568),(568,320)]:
            p.set_viewport_size(dict(width=w,height=h));p.wait_for_timeout(100)
            if w>=1024:
                assert at('#body').evaluate('e=>e.scrollHeight<=e.clientHeight+1'),(w,h,'plan overflow')
            rounds=at('[data-rule=rounds]');rounds.click();type_at(rounds,['ControlOrMeta+a','Backspace','1','2','1','Enter'])
            assert rounds.input_value()=='4' and '恢复' in at('#deskError').inner_text() and not at('#undoBudget').is_disabled()
            type_at(rounds,['ControlOrMeta+a','7','Escape']);assert at('[data-budget="5"]').get_attribute('aria-pressed')=='true'
            assert rounds.input_value()=='4'
        hit('#undoBudget');assert rounds.input_value()=='1';hit('#planMore')
        el=at('[data-rule=score]');el.click();type_at(el,['ControlOrMeta+a','5','0','0','1','Enter']);assert el.input_value()=='600'
        replace(el,'１２３');hit('#modalActions .gold');assert '+123' in at('#planNotes').inner_text()
        assert not errors,errors
        print('PASS full-width input, IME, invalid paste, undo, lesson rules and budgets',flush=True)
        return out
    except Exception:
        print('Context',p.evaluate('document.activeElement.outerHTML.slice(0,175)'),errors,p.locator('body').inner_text()[-280:]);raise
    finally:p.close()

def main():
    output=root/'test-out';output.mkdir(exist_ok=True)
    results={'sha256':hashlib.sha256(page_path.read_bytes()).hexdigest()}
    with sync_playwright() as pw:
        for name in (['msedge','chrome'] if '--chrome' in sys.argv else ['msedge']):
            b=pw.chromium.launch(channel=name,headless=True,args=['--disable-webgl','--mute-audio'])
            try:results[name]={'version':b.version,'sizes':check(b)}
            finally:b.close()
    (output/'numeric-editing.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),'utf8')
if __name__=='__main__':main()
