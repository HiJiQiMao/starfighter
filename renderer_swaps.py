"""Exercise real 3D/2D swaps offline. Inspect context lifetime and retained canvases, not VRAM estimates."""
import argparse, json, hashlib, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
from ui_clock import clock, answers

ROOT=Path(__file__).resolve().parent
ap=argparse.ArgumentParser(description=__doc__)
ap.add_argument('--cycles',type=int,default=8)
ap.add_argument('--chrome',action='store_true')
ap.add_argument('--html',type=Path,default=ROOT/'星穹战机 3.0.html')
args=ap.parse_args()
assert 2<=args.cycles<=100
src=args.html.resolve(); digest=hashlib.sha256(src.read_bytes()).hexdigest()
(ROOT/'test-out').mkdir(exist_ok=True);out=Path(tempfile.mkdtemp(dir=ROOT/'test-out',prefix='swaps-'))
print('Evidence',out,digest[:12],flush=True)
probe=r'''(()=>{
  const states=new WeakMap(), old=[], tracked=[];
  const proto=WebGL2RenderingContext.prototype;
  const state=ctx=>{
    if(ctx.canvas.id!=='world')return;
    if(!states.has(ctx)){
      const item={created:{},freed:{},lost:false};
      states.set(ctx,item);tracked.push(item);
      ctx.canvas.addEventListener('webglcontextlost',()=>item.lost=true,{once:true});
    }
    return states.get(ctx);
  };
  for(const kind of ['Texture','Buffer','VertexArray','Program','Shader','Framebuffer','Renderbuffer','Query','Sync']){
    for(const [method,key] of [['create'+kind,'created'],['delete'+kind,'freed']]){
      const actual=proto[method];if(!actual)continue;
      proto[method]=function(...args){
        const obj=actual.apply(this,args),info=state(this);
        if(info && (key==='created'?obj:args[0]))info[key][kind]=(info[key][kind]||0)+1;
        return obj;
      };
    }
  }
  window.checkEngine=()=>!!el('#world').getContext('webgl2');
  window.switchOnce=()=>{
    const canvas=el('#world'); old.push(new WeakRef(canvas));
    ui('#guide');ui('#changeRenderer');advance(3,16);
    if(canvas===el('#world')||document.querySelectorAll('#world').length!==1)throw Error('canvas replacement');
    if(!el('#modal').hidden)throw Error('dialog stayed open');
    return checkEngine();
  };
  window.resources=()=>({canvases:old.reduce((n,c)=>n+!!c.deref(),0),tracked});
  window.exercise=(step)=>{
    advance(4,16);
    if(step%3===0){
      ui('#quickVoyage');ui('[data-voyage=rush]');ui('#starLaunch');advance(48,100);
    }else if(step%3===1){
      ui('#quickDuel');ui('[data-quick-mode=coop]');ui('#modalActions .gold');challengeNow();twoAnswers(true);advance(5,100);
    }else{
      ui('#quickTeam');ui('#modalActions .gold');challengeNow();twoAnswers(true);advance(5,100);
    }
    if(!el('#modal').hidden)throw Error('unexpected dialog');
    finishNow();advance(3);homeNow();advance(5,16);
    if(el('#home').hidden || !el('#modal').hidden)throw Error('home not restored');
  };
})();'''
errors=[];results=[]
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome' if args.chrome else 'msedge',headless=True,args=['--mute-audio','--enable-unsafe-swiftshader'])
    p=b.new_page(viewport={'width':1280,'height':720},offline=True,has_touch=True)
    p.set_default_timeout(8000)
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.on('request',lambda r:errors.append(r.url[:64]) if r.url.startswith(('http:','https:')) else None)
    p.on('console',lambda e:errors.append(e.text[:140]) if e.type=='error' or 'Too many active WebGL' in e.text else None)
    p.add_init_script(clock+';window.correct='+json.dumps(answers)+';'+probe)
    c=p.context.new_cdp_session(p);run=p.evaluate
    def collect():
        c.send('HeapProfiler.collectGarbage');p.wait_for_timeout(90)
        c.send('HeapProfiler.collectGarbage');p.wait_for_timeout(40)
        state=run('resources()'); state['heap']=c.send('Runtime.getHeapUsage')['usedSize'];state.update(c.send('Memory.getDOMCounters'))
        results.append(state);return state
    try:
        p.goto(src.as_uri());run('advance(4);document.fonts.ready');assert run('checkEngine()')
        for i in range(args.cycles):
            run('exercise(%d)'%i);assert not run('switchOnce()')
            p.wait_for_function('resources().tracked.every(x=>x.lost)',polling=50)
            run('exercise(%d)'%(i+1));m=collect();last=m['tracked'][-1]
            print('swap',i+1,'retained',m['canvases'],'heap',round(m['heap']/1048576,2),'MiB','listeners',m['jsEventListeners'],'freed',last['freed'] if i<2 else len(last['freed']),flush=True)
            assert len(m['tracked'])==i+1 and last['created'].get('Buffer',0)>0 and last['freed'].get('Buffer',0)>0
            for kind in ('Buffer','VertexArray','Program'):
                assert last['created'].get(kind)==last['freed'].get(kind),(kind,last)
            assert not errors,errors
            if i+1<args.cycles:assert run('switchOnce()')
        # Multiple GC rounds allow pending image decodes to finish. Detached WebGL
        # canvases must not be retained by event listeners or the renderer cache.
        p.wait_for_timeout(350);final=collect()
        assert final['canvases']==0,final['canvases']
        assert final['jsEventListeners']<=results[0]['jsEventListeners']+10
        assert digest==hashlib.sha256(src.read_bytes()).hexdigest()
        print('PASS all contexts lost, zero superseded canvases retained, offline, no errors',flush=True)
    except Exception:
        print('errors',errors,run("[el('#title').textContent,el('#modal').hidden,el('#home').hidden,el('#body').textContent.slice(0,150)]"),flush=True)
        p.screenshot(path=out/'issue.jpg');raise
    finally:
        (out/'swaps.json').write_text(json.dumps(dict(sha=digest,results=results,errors=errors),indent=2),encoding='utf8');b.close()
