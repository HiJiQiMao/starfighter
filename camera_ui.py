"""Read camera transforms from WebGL during real controls and frozen quiz frames."""
import hashlib, json, sys
from performance_ui import CURRENT, ROOT, init, sync_playwright

# Read-only taps on the two uniforms uploaded by Three. No application test hooks.
probe = r'''(()=>{
  const gl = WebGL2RenderingContext.prototype, locations = new WeakMap(), get = gl.getUniformLocation;
  let position, roll, uploads = 0;
  gl.getUniformLocation = function (program, name) {
    const loc = get.call(this, program, name);
    if (loc && (name === 'cameraPosition' || name === 'viewMatrix')) locations.set(loc, name);
    return loc;
  };
  for (const key of ['uniform3fv', 'uniform3f', 'uniformMatrix4fv']) {
    const fn = gl[key];
    gl[key] = function (loc, ...args) {
      const name = locations.get(loc);
      if (name === 'cameraPosition') { position = key === 'uniform3f' ? args : Array.from(args[0]); uploads++; }
      if (name === 'viewMatrix') roll = args[1][1];
      return fn.call(this, loc, ...args);
    };
  }
  window.sample = (n=1, ms=16) => {
    // WebGLUniforms skips identical vectors. Reuse the previous value only if a new scene was drawn.
    const prev = s.triCalls;
    advance(n,ms);
    if (s.triCalls === prev || !Number.isFinite(roll) || !uploads) throw Error('Missing WebGL scene or camera');
    return {pos:Array.from(position), roll, question:!el('#prompt').hidden, ready:el('#skill').classList.contains('ready')};
  };
  window.series = n => Array.from({length:n}, () => sample());
})()'''


def check(browser, case):
    page = browser.new_page(offline=True, viewport={'width': 840, 'height': 480})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text[:160]) if m.type == 'error' else None)
    page.on('request', lambda r: errors.append(r.url[:40]) if r.url.startswith(('http:', 'https:')) else None)
    first = 5.01 if case == 'pulse-question' else 12.21 if case == 'hit-question' else 30
    script = init.replace('LIGHT', 'false').replace('quiz:false', 'quiz:true,timings:{solo:{first:%s,gap:4,delay:12}}' % first)
    page.add_init_script(script+';'+probe)
    page.goto(CURRENT.resolve().as_uri())
    page.evaluate('()=>document.fonts.ready')
    page.wait_for_timeout(150)
    def run(js): return page.evaluate('()=>{'+js+'}')
    run('advance(9)')
    if case in ('steady','off'):
        run('ui("#comfortBtn");ui("#shake")')
        if case=='steady': run('ui("#levelHorizon")')
        run('ui("#modalActions .gold");advance(3)')
        if case == 'steady':
            page.reload()
            run('advance(9);ui("#comfortBtn")')
            assert run('return !el("#shake").checked && el("#levelHorizon").checked')
            run('ui("#modalActions button");ui("#modalActions button:nth-child(2)")')
            assert run('return !el("#shake").checked && el("#levelHorizon").checked && el("#contrast").checked')
            run('ui("#modalActions .gold");advance(3)')
    run('reseed();ui("#launchBtn")')
    base = run('return sample(100,50)')
    origin = [0,6,10.5]
    assert base['pos']==origin and not base['question'] and base['ready'], (case,base,errors)
    if case == 'hit-question':
        initial = run('const h=sample(144,50);return [h,el("#notice").textContent]')
        assert '机体受损' in initial[1] and not initial[0]['question'] and initial[0]['pos']!=origin, initial
    else:
        if case == 'reduce':
            page.emulate_media(reduced_motion='reduce')
            page.wait_for_timeout(80)
        run('ui("#skill")')
    samples = run('return series(52)')
    displaced = [i for i,x in enumerate(samples) if x['pos']!=origin]
    if case.endswith('-question'):
        assert all(x['question'] for x in samples) and not displaced, (case, samples[:3],len(displaced))
        resume = run('ui("#left");return series(4)')
        assert all(x['pos']==origin and not x['question'] for x in resume)
    elif case == 'normal':
        assert displaced == [0,1], displaced
    else:
        assert not displaced, (case,displaced)
    if case=='reduce':
        page.emulate_media(reduced_motion='no-preference')
        page.wait_for_timeout(80)
        assert run('return sample().pos')==origin
    turn = run('key("KeyD");const s=sample(12,16);key("KeyD","keyup");return s')
    assert (abs(turn['roll'])<1e-9) == (case == 'steady'), (case,turn)
    assert not errors, errors
    page.close()
    out=dict(case=case,frames=len(samples),displaced=displaced,roll=turn['roll'],errors=errors)
    print('PASS',out,flush=True)
    return out


def main():
    digest = hashlib.sha256(CURRENT.read_bytes()).hexdigest()
    results = dict(sha256=digest, browsers={})
    folder=ROOT/'test-out'/'camera';folder.mkdir(exist_ok=True,parents=True)
    with sync_playwright() as p:
        for channel in (['msedge','chrome'] if '--chrome' in sys.argv else ['msedge']):
            b=p.chromium.launch(channel=channel,headless=True,args=['--mute-audio','--enable-unsafe-swiftshader'])
            print(channel,b.version,flush=True)
            try:
                cases=[check(b,case) for case in ['pulse-question','hit-question','normal','off','reduce','steady']]
                results['browsers'][channel]=dict(version=b.version,cases=cases)
            finally:
                b.close()
    assert digest == hashlib.sha256(CURRENT.read_bytes()).hexdigest()
    (folder/('dual.json' if '--chrome' in sys.argv else 'edge.json')).write_text(json.dumps(results,indent=2),'utf-8')


if __name__=='__main__':
    main()
