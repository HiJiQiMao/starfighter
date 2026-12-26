from preview import sync_playwright, url, out
import sys

def dual_input(pw,w,h,gpu=False):
    b=pw.chromium.launch(channel='msedge',headless=True,args=['--mute-audio','--enable-unsafe-swiftshader' if gpu else '--disable-webgl'])
    p=b.new_page(viewport={'width':w,'height':h},has_touch=True,offline=True)
    p.set_default_timeout(17000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(url)
    c=p.context.new_cdp_session(p)
    c.send('Emulation.setTouchEmulationEnabled',{'enabled':True,'maxTouchPoints':5})
    def touch(event,pts):
        c.send('Input.dispatchTouchEvent',dict(type='touch'+event,touchPoints=[dict(id=i+1,x=x,y=y,radiusX=3,radiusY=3,force=1) for i,(x,y) in enumerate(pts)]))
    def center(el):
        r=el.bounding_box()
        return (r['x']+r['width']/2,r['y']+r['height']/2)
    def hit(x):p.locator(x).first.click()
    try:
        hit('#moreBtn');hit('[data-mode="coop"]');hit('#matchImport')
        p.locator('#fileBank').set_input_files({'name':'dual.csv','mimeType':'text/csv','buffer':'题目,正确答案,干扰项1\n1+1,2,3'.encode()})
        hit('#modalActions .gold');p.locator('#explain').check();hit('#modalActions .gold')
        p.evaluate('''()=>{window.actions=[];for(const key of ['pointerdown','pointerup','pointercancel','click'])document.addEventListener(key,e=>actions.push([key,e.pointerId,e.target.closest('button')?.dataset.side??e.target.nodeName]),true)}''')
        p.wait_for_function("()=>document.querySelectorAll('#arenaTargets i.danger').length===2")
        touch('Start',[(w*.39,h*.56),(w*.61,h*.56)])
        touch('Move',[(w*.22,h*.57),(w*.78,h*.57)])
        p.wait_for_timeout(650)
        touch('End',[])
        p.locator('#challenge').wait_for()
        assert all('耐久 100' in t for t in p.locator('.side small').all_inner_texts()),p.locator('.side small').all_inner_texts()
        buttons=[p.locator(f'button[data-side="{i}"][data-answer="{i}"]') for i in range(2)]
        x,y=center(buttons[0]);touch('Start',[(x,y)]);touch('Move',[(x+38,y)]);touch('End',[])
        p.wait_for_timeout(100)
        assert all('请选择' in v for v in p.locator('.lock b').all_text_contents()), 'swipe incorrectly registered'
        touch('Start',list(map(center,buttons)));p.wait_for_timeout(75);touch('End',[]);p.wait_for_timeout(280)
        print('touch',w,h,gpu,p.evaluate('actions'),p.locator('.lock b').all_text_contents(),flush=True)
        assert p.locator('#explainNext').is_visible(), 'two simultaneous touch releases must lock both answers'
        assert p.locator('button.yes').count()==2
        assert sum('答对' in value for value in p.locator('.lock b').all_text_contents())==1
        for _ in range(2):
            hit('#explainNext');p.locator('#challenge').wait_for()
            both=[card.locator('button').filter(has=p.get_by_text('2',exact=True)) for card in p.locator('.lock').all()]
            touch('Start',list(map(center,both)));touch('End',[])
            p.locator('#explainNext').wait_for()
            assert all('答对' in t for t in p.locator('.lock b').all_inner_texts())
        hit('#explainNext');p.locator('button.ready').first.wait_for()
        assert p.locator('button.ready').count()==2
        touch('Start',list(map(center,p.locator('[data-cast]').all())));touch('End',[])
        p.wait_for_function("()=>document.querySelector('#midNote').textContent.includes('双星共鸣')")
        assert not p.locator('button.ready').count()
        assert p.evaluate('''()=>[...document.querySelectorAll('[data-cast]')].every(b=>{
          const r=b.getBoundingClientRect(), s=document.querySelector('#skipCut').getBoundingClientRect();
          return !s.width || s.left>=r.right || s.right<=r.left || s.top>=r.bottom || s.bottom<=r.top;
        })'''),'skip animation must not intercept either player'
        print('co-op sync verified',w,h,gpu,flush=True)
        assert not errors,errors
    except Exception:
        p.screenshot(path=out/('touch-failed-'+str(w)+'.jpg'));raise
    finally:b.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        for w,h in [(1366,768),(768,1024),(393,852)]:dual_input(pw,w,h,'--gpu' in sys.argv)
