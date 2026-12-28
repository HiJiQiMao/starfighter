"""Repeated classroom games without a reload. Uses a synthetic 8-seat class and the actual bundled app."""
from pathlib import Path
import argparse, hashlib, json, tempfile
from playwright.sync_api import sync_playwright
from ui_clock import clock,answers
root=Path(__file__).resolve().parent
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--html',type=Path,default=root/'星穹战机 3.0.html')
parser.add_argument('--cycles',type=int,default=4)
parser.add_argument('--gpu',action='store_true');parser.add_argument('--chrome',action='store_true')
args=parser.parse_args();assert 2<=args.cycles<=100
src=args.html.resolve();sha=hashlib.sha256(src.read_bytes()).hexdigest()
(root/'test-out').mkdir(exist_ok=True)
out=Path(tempfile.mkdtemp(dir=root/'test-out',prefix='class-soak-'))
print('Evidence',out,sha[:12],flush=True)
setup=r'''
const field=(s,v)=>{let e=el(s);if(!e)throw Error('missing '+s);e.value=v;if(e.value!==v)throw Error('no option '+s+' '+v);e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}));};
const gold=()=>ui('#modalActions .gold');
const student=(i,n)=>{ui('[data-seat="'+i+'"]');field('#studentPilot','S'+n);gold()};
const expect=(yes,msg)=>{if(!yes)throw Error(msg)};
const pilots=()=>JSON.parse(localStorage.getItem('nova.sunchase4.savedClasses.v1')).classes[0].hangar.pilots;
window.enrol=()=>{
 ui('#teacherBtn');ui('#lessonRoster');field('#deskCount','4');
 field('#deskPaste',Array.from({length:8},(_,i)=>`回归生${i+1}\tS${i+1}`).join('\n'));
 ui('#deskOrder');field('#classTitle','耐久班');ui('#classSave');gold();ui('#modalActions button');advance(4);
 expect(pilots().length===8,'bad roster');
};
const play=(mode,good)=>{
 const pair=mode==='duel'||mode==='coop';
 ui(pair?'#quickDuel':'#quickTeam');ui('[data-quick-mode="'+mode+'"]');
 if(pair){student(0,1);student(1,2)}else field('#hallClass','0');
 field('#rounds',pair?'4':'2');gold();advance(2);
 let refits=0;
 for(let i=0;i<good.length;i++){
  challengeNow();advance(1,18);
  for(const [j,pad] of Array.from(document.querySelectorAll('#answerGrid .lock')).entries()){
   const right=correct[(pad.querySelector('.sideQuestion') || el('#task')).textContent];expect(right,'unknown answer');
   const btn=[...pad.querySelectorAll('button')].find(e=>(e.querySelector('span').textContent===right)===!!(good[i]&(1<<j)));
   expect(btn&&!btn.disabled,mode+' missing input');btn.click();
  }
  advance(2);expect(el('#challenge').classList.contains('reveal'),'no reveal for '+mode);
  if(!el('#skipCut').hidden)ui('#skipCut');
 }
 until(()=>!!el('#refit')||!el('#modal').hidden,90);
 while(el('#refit')){
  expect(++refits<3,'endless crate');ui('#wearCrate');advance(2);
 }
 expect(!el('#modal').hidden&&!!el('.missionRibbon'),'bad '+mode+' report');
 expect(!/回归生|NaN|undefined/.test(el('#body').innerText),'invalid public report');
 if(mode==='relay')expect([...document.querySelectorAll('.record.tally i')].map(e=>e.innerText).join('/')==='01/01/03/03','partial tie');
 homeNow();advance(3);
 expect(!el('#home').hidden&&el('#modal').hidden&&!el('#refit')&&!el('#crateFlash')&&!el('#formationStrip').childElementCount,'uncleared UI');
 expect(document.querySelectorAll('#world').length===1&&!el('#app').inert,'world count');
 return refits;
};
window.rounds=()=>{
 const before=pilots();let crates=0;
 crates+=play('relay',[1,1,1,1,1,1,0,0]);
 const after=pilots();
 for(let i=0;i<8;i++){
  const expected=Math.min(15,before[i].owned.length+Number([1,2,5,6].includes(+before[i].no.slice(1))));
  expect(after[i].owned.length===expected,'wrong award '+before[i].no+' '+expected+' '+after[i].owned.length);
  expect(after[i].wins===before[i].wins,'counted a tie as a win');
 }
 crates+=play('duel',[1,1,1,1]);crates+=play('coop',[3,3,3]);crates+=play('raid',[1,1,1,1,1,1,1,1]);
 for(const [i,p] of pilots().entries()){
  const first=p.no==='S1'||p.no==='S2';
  expect(p.played===before[i].played+(first?4:2),'round total '+p.no);
  expect(p.total===before[i].total+(first?9:2),'answer total '+p.no);
  expect(p.wins===before[i].wins+(p.no==='S1'?3:p.no==='S2'?2:1),'win total '+p.no);
  expect(!p.pending&&p.owned.length<=15&&new Set(p.owned).size===p.owned.length,'inventory '+p.no);
  expect(p.gear.every((n,i)=>n===0||(p.owned.includes(n)&&(n-1)%5===i)),'kit');
 }
 return {crates,parts:pilots().map(p=>p.owned.length),ui:document.getElementsByTagName('*').length};
};'''
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome' if args.chrome else 'msedge',headless=True,args=['--mute-audio','--enable-unsafe-swiftshader' if args.gpu else '--disable-webgl'])
    p=b.new_page(offline=True,viewport={'width':1280,'height':720},has_touch=True)
    p.set_default_timeout(9000);errors=[];states=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:errors.append(m.text[:180]) if m.type=='error' else None)
    p.on('request',lambda r:errors.append(r.url[:90]) if r.url.startswith(('http:','https:')) else None)
    p.add_init_script(clock+';window.correct='+json.dumps(answers)+';'+setup)
    cd=p.context.new_cdp_session(p);run=p.evaluate
    try:
        p.goto(src.as_uri());run('document.fonts.ready.then(()=>advance(6))')
        assert run("!!el('#world').getContext('webgl2')")==args.gpu
        run('enrol()')
        for i in range(args.cycles):
            sample=run('rounds()');p.wait_for_timeout(140)
            for n in range(2):cd.send('HeapProfiler.collectGarbage');p.wait_for_timeout(70)
            sample.update(cd.send('Memory.getDOMCounters'));sample['heap']=cd.send('Runtime.getHeapUsage')['usedSize'];states.append(sample)
            print(i+1,json.dumps(sample),flush=True);assert not errors,errors
        last=states[-1];warm=states[min(2,len(states)-2)]
        assert last['heap']<warm['heap']+3*1024*1024
        assert last['jsEventListeners']<=warm['jsEventListeners']+15
        assert last['nodes']<=warm['nodes']+80 and last['ui']<=warm['ui']+8
        assert sha==hashlib.sha256(src.read_bytes()).hexdigest()
        print('PASS',4*args.cycles,'games,',30*args.cycles,'individual answers, correct tied rewards, no reload, bounded resources',flush=True)
    except Exception:
        print('ERRORS',errors,run("el('#body').innerText.slice(0,250)"),flush=True);p.screenshot(path=out/'issue.jpg');raise
    finally:
        (out/'result.json').write_text(json.dumps(dict(build=sha,browser=b.version,webgl=args.gpu,metrics=states,errors=errors),indent=2),'utf8');b.close()
