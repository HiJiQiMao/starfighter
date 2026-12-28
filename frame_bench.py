"""Measure the offline game's native render cadence and WebGL workload. No fake clock."""
import argparse, json, math, hashlib, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent
init=r'''(()=>{
 const opt=OPTS,correct=BUILTIN_ANSWERS;
 for (const [k,v] of Object.entries(opt)) localStorage.setItem('nova.sunchase4.'+k, JSON.stringify(v));
 let seed=44081; Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const frames=[],longTasks=[],events=[],native=requestAnimationFrame.bind(window),now=performance.now.bind(performance);
 new PerformanceObserver(l=>{for(const e of l.getEntries())longTasks.push([e.startTime,e.duration])}).observe({type:'longtask',buffered:true});
 let calls=0,tris=0,sub=0,compiles=0,rendered=0,begin=0,prevState='';
 const gl=WebGL2RenderingContext.prototype,ctx=CanvasRenderingContext2D.prototype;
 for(const [ty,proto] of [['clear',gl],['clearRect',ctx]]){const f=proto[ty];proto[ty]=function(...a){if(this.canvas.id==='world')rendered++;return f.apply(this,a)}}
 if(DETAIL){
 for(const ty of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
    const f=gl[ty],pos=ty.includes('Elements')?1:2,inst=ty.endsWith('Instanced');gl[ty]=function(...a){
     calls++; if(a[0]===4)tris+=a[pos]*(inst?a[a.length-1]:1)/3;
     return f.apply(this,a)}
 }
 const subF=gl.bufferSubData;gl.bufferSubData=function(...a){sub+=(a[4]||a[2].length-(a[3]||0))*a[2].BYTES_PER_ELEMENT;return subF.apply(this,a)};
 const sh=gl.compileShader;gl.compileShader=function(...a){compiles++;return sh.apply(this,a)};
 }
 const el=x=>document.querySelector(x),state=()=>!el('#modal').hidden?'dialog':!el('#home').hidden?'home':!el('#prompt').hidden?'question':el('#flight').dataset.tactic||(!el('#challenge').hidden&&!el('#battle').hidden?el('#challenge').classList.contains('reveal')?'reveal':'teamQ':!el('#bossBar').hidden&&!el('#flight').hidden?'boss':'flight');
 const key=(code,type='keydown')=>window.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true,cancelable:true}));
 const click=x=>{const o=el(x);if(!o||o.disabled||o.closest('[hidden]'))throw Error('Not clickable '+x);o.click();events.push([now(),x])};
 window.requestAnimationFrame=fn=>native(t=>{
   const st=now();calls=tris=sub=compiles=rendered=0;
   fn(t);const end=now();if(rendered||fn===main){
    if(!main)main=fn;
    const phase=state(); const cv=el('#world');if(phase!==prevState){events.push([st,phase]);prevState=phase}
    frames.push([t,st,+(end-st).toFixed(2),rendered,calls,Math.round(tris),sub,compiles,phase,cv.width,cv.height]);
   }
 });let main=null;
 window.bench=async (kind,length,homeMs)=>{
  await document.fonts.ready;
  let start=now();await new Promise(ok=>{const spin=t=>{if(now()-start>=homeMs&&frames.length)ok();else native(spin)};native(spin)});
  const cv=el('#world'),g=opt.light?null:cv.getContext('webgl2'),ext=g?.getExtension('WEBGL_debug_renderer_info');
  const renderer=g?g.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:g.RENDERER):'canvas2d';if(!!opt.light===!!g)throw Error('Unexpected renderer');
  if(kind==='teacher')click('#teacherBtn');if(kind==='coop'){click('#moreBtn');click('[data-mode=coop]')}
  const patrol=['duel','sync','raid','race'].includes(kind);
  const star=kind==='voyage'||kind==='gates';
  if(patrol){
    click(kind==='duel'||kind==='sync'?'#quickDuel':'#quickTeam');
    if(kind==='sync')click('[data-quick-mode=coop]');
    if(opt.flyPair)click('[data-answer-mode=fly]');
    if(kind==='race'){click('[data-quick-mode=relay]');if(el('[data-groups="4"]')?.ariaPressed!=='true')click('[data-groups="4"]')}
    await new Promise(ok=>native(()=>native(ok)));
  }
  if(star){
    click('#moreBtn');click('#openVoyage');
    const sector=el('#starSector');sector.value=String([0,6,9][opt.route]);sector.dispatchEvent(new Event('change'));
    click('[data-stage="'+[10,70,100][opt.route]+'"]');click('[data-craft="'+opt.route+'"]');
    click(kind==='gates'?'[data-voyage=quiz]':'[data-voyage=rush]');
    if(kind==='gates' && el('[data-answer-mode=fly]'))click('[data-answer-mode=fly]');
    await new Promise(ok=>native(()=>native(ok)));
  }
  seed=200711;begin=now();click(star?'#starLaunch':patrol||['teacher','coop'].includes(kind)?'#modalActions .gold':'#launchBtn');
  const steps=[[1150,'KeyD'],[1600,'KeyD','keyup'],[3100,'KeyA'],[3780,'KeyA','keyup'],[6100,'KeyD'],[6620,'KeyD','keyup']];let cast=false,entered=0,answered=false;
  await new Promise(ok=>{const spin=t=>{const elapsed=now()-begin;
    if(!el('#modal').hidden)return ok();
    const lane=kind==='gates'&&!el('#energyGates').hidden;
    const team=patrol&&!el('#challenge').hidden&&!el('#challenge').classList.contains('reveal');
    if(lane||team){
      if(!entered)entered=now();
      if(!answered&&now()-entered>=1200){
        const rows=lane?[el('#energyGates')]:document.querySelectorAll('.lock');
        for(const row of rows){
          const answer=correct[(row.querySelector('.sideQuestion') || el(lane?'#tacticPrompt':'#task')).textContent];
          const button=[...row.querySelectorAll('button')].find(e=>e.querySelector('span')?.textContent===answer||e.textContent.endsWith(answer));
          if(!button||button.disabled)throw Error('missed classroom input '+answer);
          button.click();events.push([now(),lane?'gate':'answer']);
        }
        answered=true;
      }
    }else if(kind==='solo'||star){
      answered=false;entered=0;
      while(steps.length&&steps[0][0]<=elapsed){const [,k,v]=steps.shift();key(k,v)}
      if(elapsed>5000&&!cast&&el('#skill').classList.contains('ready')){click('#skill');cast=true}
    }else if((kind==='quiz'&&!el('#prompt').hidden)||(kind==='teacher'&&!el('#challenge').hidden)||(kind==='coop'&&!el('#challenge').hidden)){
      if(!entered)entered=now();
      if(!answered&&now()-entered>=2200){click(kind==='quiz'?'#left':'.lock button');if(kind==='coop')click('.lock:last-child button');answered=true}
    }else{answered=false;entered=0}
    if(elapsed>=length)ok();else native(spin);
  };native(spin)});
  const stop=now();return {frames,events,longTasks,renderer,start,begin,stop};
 };
})()'''


def percentile(values, q):
    if not values:
        return None
    return round(sorted(values)[max(0, math.ceil(q * len(values)) - 1)], 2)


def analyze(data):
    # Only join adjacent painted frames in the same phase. Do not charge a
    # question or a held lecture against the next period of live flight.
    begin = data['begin']
    drawn = [f for f in data['frames'] if f[3]]
    phases = {
        'home': lambda f: data['start'] + 500 < f[1] < begin,
        'launch': lambda f: begin <= f[1] < begin + 1200,
        'cruise': lambda f: f[1] >= begin + 1200 and f[8] == 'flight',
        'boss': lambda f: f[8] == 'boss',
        'gates': lambda f: f[8] == 'lane',
        'question': lambda f: f[8] in ('question', 'teamQ'),
        'reveal': lambda f: f[8] == 'reveal',
    }
    result = {}
    for phase, valid in phases.items():
        frames = [f for f in drawn if valid(f)]
        if not frames:
            continue
        gaps = [v[0]-u[0] for u, v in zip(drawn, drawn[1:]) if valid(u) and valid(v) and v[0] > u[0]]
        result[phase] = dict(
            draws=len(frames), fps=round(len(gaps)*1000/sum(gaps), 2) if gaps else None,
            p50=percentile(gaps, .5), p95=percentile(gaps, .95), p99=percentile(gaps, .99),
            worst=percentile(gaps, 1), over25=sum(t > 25 for t in gaps), over50=sum(t > 50.5 for t in gaps),
            cpu95=percentile([f[2] for f in frames], .95), cpuMax=max(f[2] for f in frames),
            triangles=percentile([f[5] for f in frames], .5), compiles=sum(f[7] for f in frames),
            canvas=frames[0][9:11],
        )
    return result


def measure(browser, args, file, name, dest):
    kind = name[:-1]
    light = kind.startswith('flat')
    if light:
        kind = kind[4:] or 'solo'
    if kind not in ('solo', 'quiz', 'coop', 'teacher', 'voyage', 'gates', 'duel', 'sync', 'raid', 'race') or name[-1:] not in ('0','1','2'):
        raise ValueError(name)
    options = dict(sound=True, stars=[3]*6, pilot=0, bank=0, quality=args.quality, difficulty=0,
                   quiz=kind=='quiz', light=light, route=int(name[-1]), pilotBook=dict(levels=[5]*4))
    if args.fly_pair and kind in ('duel','sync'): options['flyPair']=True
    if kind in ('voyage','gates'): options['voyage.v1']=dict(version=1,stars=[3]*99)
    digest = hashlib.sha256(file.read_bytes()).hexdigest()
    page = browser.new_page(offline=True, viewport={'width':args.width, 'height':args.height}, device_scale_factor=args.dpr)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: errors.append(r.url[:50]) if r.url.startswith(('http:', 'https:')) else None)
    page.on('console', lambda m: errors.append(m.text[:180]) if m.type=='error' else None)
    from ui_clock import answers
    page.add_init_script(init.replace('BUILTIN_ANSWERS', json.dumps(answers)).replace('OPTS', json.dumps(options)).replace('DETAIL', json.dumps(not args.simple)))
    page.goto(file.resolve().as_uri())
    info = page.evaluate('p=>bench(...p)', [kind, args.duration, args.home])
    page.close()
    assert digest == hashlib.sha256(file.read_bytes()).hexdigest()
    summary = analyze(info)
    paint = next((f for f in info['frames'] if f[3] and f[1]>=info['begin']),None)
    info['firstFlightMs'] = round(paint[1]+paint[2]-info['begin'],1) if paint else None
    result = dict(sha=digest, options=options, browser=browser.version, viewport=[args.width,args.height,args.dpr],
                  errors=errors, summary=summary, **info)
    dest.write_text(json.dumps(result, ensure_ascii=False), encoding='utf-8')
    print(dest.stem, digest[:12], info['renderer'], flush=True)
    for phase, values in summary.items():
        print(' ',phase,values['fps'],'fps | p95/worst',values['p95'],values['worst'],'ms | triangles',values['triangles'],flush=True)
    if errors:
        print('Errors:', errors, flush=True)
    if kind in ('duel','sync','raid','race'):
        assert 'launch' in summary and 'question' in summary and 'reveal' in summary and any(e[1]=='answer' for e in info['events']),info['events']
    else:
        assert 'launch' in summary and 'cruise' in summary, info['events']
        if kind=='gates':assert 'gates' in summary and any(e[1]=='gate' for e in info['events']),info['events']
    return errors


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--browser', choices=['msedge','chrome'], default='msedge')
    p.add_argument('--reference', type=Path, help='Trusted earlier local HTML for an interleaved before/after run')
    p.add_argument('--width', type=int, default=1366)
    p.add_argument('--height', type=int, default=768)
    p.add_argument('--dpr', type=float, default=1)
    p.add_argument('--quality', choices=['high','auto','medium'], default='high')
    p.add_argument('--cases', default='solo0,solo1,solo2,quiz0,coop0,teacher0,flat0,flatteacher0')
    p.add_argument('--duration', type=int, default=9400, help='Milliseconds per flight')
    p.add_argument('--home', type=int, default=2200)
    p.add_argument('--repeat', type=int, default=1)
    p.add_argument('--fly-pair', action='store_true', help='Use physical answer gates for duel and co-op tests')
    p.add_argument('--simple', action='store_true', help='Omit WebGL workload probes')
    args = p.parse_args()
    if args.duration < 2500 or args.home < 600 or args.repeat < 1:
        p.error('Use at least 2,500 ms of flight, 600 ms at home and one repeat')
    versions = [('after', root/'星穹战机 3.0.html')]
    if args.reference:
        assert args.reference.is_file() and args.reference.suffix == '.html'
        versions.insert(0, ('before', args.reference))
    out = root/'test-out'
    out.mkdir(exist_ok=True)
    dest = Path(tempfile.mkdtemp(dir=out, prefix='cadence-'))
    print('Results',dest,flush=True)
    errors = []
    with sync_playwright() as pw:
        for repeat in range(args.repeat):
            for version, file in versions[::(-1 if repeat % 2 else 1)]:
                # The first case always gets a new browser for measuring initial shader setup.
                browser = pw.chromium.launch(channel=args.browser, headless=True, args=['--mute-audio','--enable-unsafe-swiftshader'])
                try:
                    for name in args.cases.split(','):
                        problems = measure(browser,args,file,name,dest/f'{version}-{repeat}-{name}.json')
                        if version=='after': errors.extend(problems)
                finally:
                    browser.close()
    assert not errors,errors


if __name__=='__main__':
    main()
