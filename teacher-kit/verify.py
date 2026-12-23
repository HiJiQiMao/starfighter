from build import *
from playwright.sync_api import sync_playwright
from urllib.parse import unquote
from PIL import Image
from pathlib import Path
import shutil
SIZES=[(1366,768),(1920,1080),(1024,600),(800,600),(768,1024),(390,844),(320,568),(568,320),(844,390),(1280,720),(1024,768),(960,540),(2560,1080),(640,480),(360,640),(1280,960),(414,896),(432,600),(500,500),(725,416),(1120,803),(3840,2160),(720,960),(896,414)]

def watch(pg):
    alerts=[];pg.set_default_timeout(11500)
    pg.on('request',lambda r:alerts.append(r.url[:50]) if r.url.startswith(('http:','https:')) else None)
    pg.on('pageerror',lambda e:alerts.append(str(e)[:215]))
    pg.on('console',lambda m:alerts.append(m.text[:210]) if m.type=='error' else None)
    return alerts

def testing(browser,folder,channel):
    run=folder.parent;page=folder/ENTRY;result={};layout=[];errors=[]
    p=browser.new_page(offline=True,accept_downloads=True,viewport={'width':1366,'height':768});log=watch(p)
    p.goto(page.as_uri());p.evaluate('document.fonts.ready');p.evaluate('Promise.all(Array.from(document.images,x=>x.decode()))')
    a=p.locator;press=p.keyboard.press
    def click(q):a(q).click()
    assert p.evaluate('document.fonts.check("36px Ink")') and p.evaluate('document.images.length')==3
    assert a('.mark polygon').count()==5 and a('.mark svg').get_attribute('aria-label')=='中国国旗'
    for test in [False,True]:
        if test:click('#check');assert a('#test').is_visible()
        for w,h in SIZES:
            p.set_viewport_size(dict(width=w,height=h))
            # Viewport layout can precede delivery of the resize event on a busy GPU.
            p.wait_for_function("([w,h,checking])=>innerWidth===w && innerHeight===h && "
                                "(!checking || document.querySelector('#screenSize').textContent==='当前窗口 '+w+' × '+h)",
                                arg=[w,h,test],timeout=3000)
            dims=p.evaluate('''()=>{const e=document.querySelector('#test[open]')||document.documentElement;const controls=[...e.querySelectorAll('a,button')].filter(n=>n.clientWidth>0);let issues=[];
               for(const el of controls){let {x,y,width:wid,height:hei,bottom,right}=el.getBoundingClientRect();if(x<-.3||right>innerWidth+.5||wid+3<el.scrollWidth||y<-.5)issues.push([el.id,x,right,y]);if(bottom<=innerHeight&& !el.contains(document.elementFromPoint(x+.5*wid,y+.5*hei)))issues.push([el.id,'hidden']);}
               const bottom=document.querySelector(e.id==='test'?'#done':'#math').getBoundingClientRect().bottom;
               return [issues,e.scrollWidth,e.scrollHeight,bottom,window.innerWidth,window.innerHeight];}''')
            assert not dims[0] and dims[1]<=w+1 and dims[3]<=h+1,(test,w,h,dims)
            if test:
                assert dims[2]<=h+1 and a('.corner').count()==4 and str(w)+' × '+str(h) in a('#screenSize').inner_text(),(w,h,dims)
            layout.append([test,w,h,dims[2],round(dims[3],2)])
            if (w,h) in ((1920,1080),(1366,768),(390,844),(568,320)):
                p.screenshot(path=run/f'{channel}-{int(test)}-{w}.jpg',quality=95,type='jpeg',animations='disabled')
    result['layouts']=layout;p.set_viewport_size(dict(width=1366,height=768));press('Escape');assert p.evaluate('document.activeElement.id')=='check'
    click('#check');click('#fullscreen');p.wait_for_function('!!document.fullscreenElement');assert '退出全屏' in a('#fullscreen').text_content()
    click('#done');p.wait_for_function('!document.fullscreenElement');assert a('#test').is_hidden()
    click('#check');click('#fullscreen');p.wait_for_function('!!document.fullscreenElement');click('#fullscreen');p.wait_for_function('!document.fullscreenElement');click('#dismiss');result['full']=True
    # Inspect actual nodes, not output from the loudspeakers.
    p.evaluate('''()=>{const AC=AudioContext;window.notes=[];window.opened=0;window.ended=0;window.AudioContext=class extends AC{constructor(...a){super(...a);opened++}createOscillator(){const osc=super.createOscillator();const begin=osc.start.bind(osc);osc.start=(at)=>{notes.push([osc.frequency.value,at]);begin(at)};return osc}close(){ended++;return super.close()}}}''')
    click('#check');assert not p.evaluate('window.opened');click('#tone');p.wait_for_function('!document.querySelector("#tone").disabled');values=p.evaluate('[notes,opened,ended]');assert values[1:]==[1,1] and [round(z[0],1) for z in values[0]]==[523.2,659.2],values
    click('#tone');click('#dismiss');assert p.evaluate('window.opened===2&&window.ended===2')
    p.evaluate('''()=>{window.AudioContext=class{constructor(){throw Error('blocked')}}}''');click('#check');click('#tone');assert '未能播放' in a('#audioMsg').text_content() and a('#tone').is_enabled();press('Escape')
    p.evaluate('''()=>{window.AudioContext=class{state='suspended';resume(){return new Promise(()=>{})}close(){return Promise.resolve()}}}''');click('#check');click('#tone');p.wait_for_function('!document.querySelector("#tone").disabled');assert '未能播放' in a('#audioMsg').text_content();click('#done');result['audio']={'notes':values[0],'cleaned':True,'denied':True,'suspended':True}
    print('PASS',channel,'24 windows, keyboard, four markers, fullscreen, chimes, blocked and suspended audio',flush=True)
    def downloaded(q):
        with p.expect_download() as f:click(q)
        return {'name':f.value.suggested_filename,'mimeType':'application/octet-stream','buffer':Path(f.value.path()).read_bytes()}
    downloads=[];links=[]
    for name,sub,hash_ in [('help',BOOK,''),('planLink',BOOK,'#plan'),('bankLink',BOOK,'#roster'),('resumeLink',BOOK,'#save'),('quickLink',QUICK,''),('printLink','数学示范课/'+SHEET,''),('math','数学示范课/'+MATH,'')]:
        if not a('#'+name).count():p.goto(page.as_uri())
        click('#'+name);p.wait_for_load_state();expect=unquote((folder/sub).as_uri())+hash_;assert unquote(p.url)==expect,(name,p.url,expect)
        if hash_:
            p.wait_for_timeout(175);assert a(hash_).bounding_box()['y']<700
        if name=='help':assert a('figure img').count()==14
        if name=='planLink':
            click('[data-minutes="5"]');click('#arrange');plan=downloaded('form button');assert json.loads(plan['buffer'])['plan']['rounds']==4
        if name=='bankLink':
            downloads=[downloaded(f'[data-file="{n}"]') for n in [3,4]]
            for d in downloads:assert d['buffer']==(folder/'课堂示例'/d['name']).read_bytes()
        if name=='quickLink':assert p.evaluate('document.images[0].naturalWidth===1560')
        if name=='printLink':assert a('article').count()==4 and not a('details section').first.is_visible()
        if name=='math':
            a('#airStart').wait_for();click('#airNormal');assert a('#teacherBtn').is_visible();pilots=[]
            for i in (1,2,0):
                a('.pilot').nth(i).click();click('#teacherBtn');p.evaluate('document.querySelector("#airJet").decode()');assert p.evaluate('document.querySelector("#airJet").naturalWidth')==1680
                v=p.eval_on_selector('#airJet','e=>e.src.length');pilots.append(v);click('#airNormal')
            assert len(set(pilots))==3;result['pilots']=pilots
        links.append(name)
        p.go_back();a('#check').wait_for()
    click('#general');a('#teacherBtn').wait_for();assert unquote(p.url)==unquote((folder/GAME).as_uri());links.append('general');click('#teacherBtn');click('#modalActions button:nth-child(2)')
    a('#readPlan').set_input_files(plan);click('#applyPlan');assert '4分31秒' in a('#planPreview').inner_text()
    click('#lessonRoster');a('#rosterFile').set_input_files(downloads[0]);p.wait_for_function('document.querySelector("#rosterStats").textContent.includes("12 人")');click('#modalActions .gold')
    click('#lessonBank');a('#courseFile').set_input_files(downloads[1]);p.wait_for_function('document.querySelector("#coursePreview").textContent.includes("地球")');click('#modalActions .gold')
    click('#modalActions .gold');a('.lock button:enabled').first.wait_for();assert '号' in a('.lock b').inner_text();press('1');a('#challenge.reveal').wait_for();press('t');click('#endClass');click('#modalActions .gold');a('#studentView').wait_for();click('#modalActions .gold');scores=downloaded('#lessonScore');assert '匿名编号' in scores['buffer'].decode('utf-8-sig')
    click('#modalActions button:nth-child(2)');click('#clearLesson');click('#modalActions .gold');assert not a('#lastLesson').count()
    result.update(links=links,downloads=[f['name'] for f in downloads],planDirect=True,anonymous=True,cleared=True)
    p.close();errors.extend(log);assert not errors,errors;result['errors']=errors
    print('PASS',channel,'all links, 3 pilots, 5 min config, two tables, answer, interrupt, anonymous score, reset',flush=True)
    return dict(browser=channel,version=browser.version,archive=sha(run/(TITLE+'.zip')),entry=sha(page),result=result)

def main():
    paths=build();folder=save(paths);run=folder.parent
    with sync_playwright() as pw:
        for channel in [v for v in sys.argv if v in ['msedge','chrome']] or ['msedge','chrome']:
            b=pw.chromium.launch(headless=True,channel=channel,args=['--mute-audio','--enable-unsafe-swiftshader']);result=testing(b,folder,channel);b.close();(run/(channel+'.json')).write_text(json.dumps(result,ensure_ascii=False,indent=2),'utf8')
    if '--publish' in sys.argv:
        name=TITLE+'.zip';bundle=run/name
        for channel in ('msedge','chrome'):
            info=json.loads((run/(channel+'.json')).read_text('utf8'));z=info['result'];assert info['archive']==sha(bundle) and info['entry']==sha(paths[ENTRY]) and len(z['layouts'])==48 and z['cleared'] and z['anonymous'] and not z['errors'] and len(z['links'])==8
        assert all((folder/f).read_bytes()==d for f,d in paths.items());tmp=ROOT/(name+'.tmp');shutil.copyfile(bundle,tmp);assert sha(tmp)==sha(bundle);os.replace(tmp,ROOT/name)
        for suffix,filename in [('0-1366','教师合集-上课入口.jpg'),('1-1366','教师合集-投影自检.jpg')]:
            source=run/('msedge-'+suffix+'.jpg');Image.open(source).verify();shutil.copyfile(source,ROOT/filename);assert sha(ROOT/filename)==sha(source)
        print('PUBLISHED',name,sha(bundle),run)
if __name__=='__main__':main()
