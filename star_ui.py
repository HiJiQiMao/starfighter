"""Offline UI: locked routes, all 10 sectors and real combat, without debug hooks in the HTML."""
import argparse, json, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
from ui_clock import clock
root=Path(__file__).resolve().parent
args=argparse.ArgumentParser()
args.add_argument('--all', action='store_true', help='Fly every sector flagship on both renderers')
args.add_argument('--html', type=Path, default=root/'星穹战机 3.0.html')
args.add_argument('--chrome',action='store_true')
args=args.parse_args()
(root/'test-out').mkdir(exist_ok=True)
out=Path(tempfile.mkdtemp(dir=root/'test-out',prefix='star-'))
print('Evidence',out,flush=True)
pilot=r'''(first)=>{
  const shoot=()=>{if(el('#skill').classList.contains('ready'))ui('#skill')};
  for(let n=0;n<950;n++){
    if(!el('#modal').hidden)break;
    if(first && !el('#bossBar').hidden)break;
    if(!el('#escapeLane').hidden){
      const left=parseFloat(el('#escapeLane').style.left)<innerWidth/2;
      if(n%3===0)tap(left?'KeyA':'KeyD');
    }else if(!el('#gates').hidden && n%5===0)ui(n%60<30?'#right':'#left');
    else if(!el('#bossBar').hidden && n%8===0)tap(n%32<16?'KeyA':'KeyD');
    shoot();advance();
  }
  return {boss:el('#bossName').textContent, hp:el('#health').textContent, title:el('#title').textContent,
    screen:el('#modal').dataset.screen, seen:!el('#bossBar').hidden, report:!el('#modal').hidden};
}'''
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome' if args.chrome else 'msedge',headless=True,args=['--mute-audio','--enable-unsafe-swiftshader'])
    for light in (False,True):
        p=b.new_page(offline=True,has_touch=True,viewport={'width':1280,'height':720})
        tag='flat' if light else 'gpu'
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('console',lambda e:errors.append(e.text[:170]) if e.type=='error' else None)
        p.on('request',lambda r:errors.append(r.url[:72]) if r.url.startswith(('http:','https:')) else None)
        p.add_init_script(clock+"\nlocalStorage.setItem('nova.sunchase4.light','"+json.dumps(light)+"');")
        p.goto(args.html.resolve().as_uri())
        run=p.evaluate
        run('document.fonts.ready.then(()=>advance(8))')
        assert run("!!el('#world').getContext('webgl2')")!=light
        run("ui('#moreBtn');ui('#openVoyage');advance()")
        assert run("el('.starNode[aria-pressed=true]').dataset.stage")== '7'
        run("ui('[data-stage=\\\"8\\\"]')")
        assert run("el('#starLaunch').disabled")
        run("ui('#starFocus');ui('#closeBtn');advance();localStorage.setItem('nova.sunchase4.voyage.v1',JSON.stringify({version:1,stars:Array(99).fill(1)}))")
        p.reload()
        run('document.fonts.ready.then(()=>advance(6))')
        run("ui('#moreBtn');ui('#openVoyage');advance()")
        for width,height in ((390,844),(1024,600),(1366,768),(1280,720)):
            p.set_viewport_size(dict(width=width,height=height));run('advance(2)')
            bounds=run('''()=>{const b=el('#starLaunch').getBoundingClientRect();const nodes=[...document.querySelectorAll('.starNode')];return [b.bottom<=innerHeight,b.left>=0,el('#body').scrollWidth<=el('#body').clientWidth+2,nodes.length===10,nodes.every(e=>e.getBoundingClientRect().width>=43)]}''')
            assert all(bounds),(width,bounds)
            if not light:p.screenshot(path=out/f'map-{width}.jpg',quality=90)
        for i in range(10):
            run('''i=>{const s=el('#starSector');s.value=i;s.dispatchEvent(new Event('change'));advance();}''',i)
            assert run("el('.starNode[aria-pressed=true]').dataset.stage")==str(i*10+1)
            if not args.all and i not in (0,9):continue
            run('''n=>{ui('[data-stage="'+n+'"]');ui('[data-craft="'+(n%3)+'"]');if(el('[data-voyage=rush]'))ui('[data-voyage=rush]');ui('#starLaunch');advance(38)}''',(i+1)*10)
            assert run("el('#app').dataset.sector")==str(i)
            run("ui('#pauseBtn');advance()")
            before=run("el('#meters').textContent");run('advance(25)');assert before==run("el('#meters').textContent")
            run("ui('#modalActions .gold');advance(7)")
            if i in (0,9) or args.all:p.screenshot(path=out/f'{tag}-{i+1}-flight.jpg',quality=89)
            start=run(pilot,True)
            assert start['seen'] and not start['report'],(i,start,errors)
            run('advance(14)')
            p.screenshot(path=out/f'{tag}-{i+1}-boss.jpg',quality=89)
            end=run(pilot,False)
            assert end['report'] and end['screen']=='flight-report' and '★' in end['title'], (i,end,errors)
            print(tag,i+1,start['boss'],end['title'],flush=True)
            assert not errors,errors
            if not i:
                run("ui('#modalActions .gold');advance(6)")
                assert run("el('#app').dataset.sector")== '1'
                run("ui('#pauseBtn');ui('#modalActions button');advance()")
            run("[...el('#modalActions').children].find(b=>b.textContent==='星域地图').click();advance()")
            assert run("el('#app').dataset.sector===undefined")
        assert run("JSON.parse(localStorage['nova.sunchase4.voyage.v1']).stars[99]")>=1
        assert run("JSON.parse(localStorage['nova.sunchase4.stars'])")==[3]*6
        assert not errors,errors
        p.close()
    b.close()
print('PASS star route, launch, pause, clear, next, legacy stars and offline rendering')
