"""Offline fixed-input rendering test. Optionally compare with an earlier, trusted HTML build."""
import argparse, base64, hashlib, json, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
CURRENT = next(ROOT.glob('星穹*.html'))
# Pause requestAnimationFrame in the test tab only. Reseed before each flight so
# Three.js UUID creation during resource setup cannot shift the gameplay sequence.
init=r'''(()=>{
 const opt={sound:false,stars:[3,3,3,3,3,3],pilot:0,bank:0,quality:'high',difficulty:0,quiz:false,light:LIGHT,pilotBook:{levels:[5,5,5,5]}};
 for(const [k,v] of Object.entries(opt))localStorage.setItem('nova.sunchase4.'+k, JSON.stringify(v));
 let time=0,jobs=new Map(),id=0,seed=44081;
 Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);window.reseed=()=>seed=200711;
 Object.defineProperty(performance,'now',{value:()=>time});
 window.requestAnimationFrame=f=>(jobs.set(++id,f),id);window.cancelAnimationFrame=i=>jobs.delete(i);
 window.el=x=>document.querySelector(x);window.ui=x=>{const e=el(x);if(!e||e.disabled||e.closest('[hidden]'))throw Error(x);e.click()};
 window.advance=(n=1,ms=50)=>{for(let i=0;i<n;i++){time+=ms;const cbs=jobs;jobs=new Map();for(const fn of cbs.values())fn(time)}};
 window.key=(code,type='keydown')=>window.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true,cancelable:true}));
 window.retire=()=>{key('Escape');key('Escape','keyup');ui('#modalActions button');ui('#modalActions button');advance(2)};
 window.clearStats=()=>window.s={bytes:0,uploads:0,media:0,properties:0,classes:0,hidden:0,fill:0,stroke:0,instanced:0,triCalls:0};clearStats();
 function watch(obj,k,counter){const fn=obj[k];obj[k]=function(...args){s[counter]++;return fn.apply(this,args)}}
 watch(window,'matchMedia','media');watch(CSSStyleDeclaration.prototype,'setProperty','properties');
 for(const k of ['toggle','add','remove'])watch(DOMTokenList.prototype,k,'classes');
 const hd=Object.getOwnPropertyDescriptor(HTMLElement.prototype,'hidden');
 Object.defineProperty(HTMLElement.prototype,'hidden',{...hd,set(v){s.hidden++;return hd.set.call(this,v)}});
 for(const k of ['fill','stroke'])watch(CanvasRenderingContext2D.prototype,k,k);
 const gl=WebGL2RenderingContext.prototype,sub=gl.bufferSubData,inst=gl.drawElementsInstanced;
 gl.bufferSubData=function(...a){s.uploads++;s.bytes+=(a[4]||a[2].length-(a[3]||0))*a[2].BYTES_PER_ELEMENT;return sub.apply(this,a)};
 gl.drawElementsInstanced=function(...a){s.instanced+=a[4];return inst.apply(this,a)};watch(gl,'drawElements','triCalls');
 window.take=()=>{const c=el('#world');return {png:c.toDataURL('image/png').split(',')[1],stats:{...s},
   hud:[...document.querySelectorAll('#flight,#flight [id],#flight .gate div,#battle [id]')].filter(e=>e.id!='avatar').map(e=>[e.id,e.className,e.hidden,e.style.cssText,e.childElementCount?'':e.textContent]),
   w:c.width,h:c.height,sky:el('#sky').style.cssText,view:el('#app').dataset.view,
   battle:el('#battle').innerText,choices:[...document.querySelectorAll('.lock button,.gate')].map(e=>[e.textContent,e.className,e.disabled])}};
})()'''


def capture(browser, game, out, light, dpr, software=False):
    tag = 'flat' if light else 'webgl'
    errors, frames = [], {}
    page = browser.new_page(offline=True, viewport={'width':1280, 'height':720}, device_scale_factor=dpr)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text[:250]) if m.type=='error' or '3D 初始化失败' in m.text else None)
    page.on('request', lambda r: errors.append(r.url[:36]) if r.url.startswith(('http:', 'https:')) else None)
    page.add_init_script(init.replace('LIGHT', json.dumps(light)))
    page.goto(game.resolve().as_uri())
    page.evaluate('()=>document.fonts.ready')
    page.wait_for_timeout(250)
    def run(js):
        return page.evaluate('()=>{'+js+'}')
    is3d = run("return !!el('#world').getContext('webgl2')")
    assert is3d != light, (is3d, errors)
    if is3d:
        renderer = run("const gl=el('#world').getContext('webgl2'), ext=gl.getExtension('WEBGL_debug_renderer_info');return gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER)")
        print('Renderer', renderer, flush=True)
        if software:
            assert 'swiftshader' in renderer.lower(), renderer
    def shot(label, js):
        # Read WebGL in the same task as the draw, before the compositor can discard it.
        name = tag+'-'+label
        values = run(js+';return take()')
        png = base64.b64decode(values.pop('png'))
        assert len(png)>12000 and not errors, (name, errors)
        (out/(name+'.png')).write_bytes(png)
        frames[name] = values
    def resize(w, h):
        # At DPR 2 both 1920x1080 and 1280x720 use the same 2000x1125
        # 2D buffer. Its dimensions alone do not prove the resize has run.
        page.evaluate('''([w,h])=>{
          window.viewportReady = innerWidth===w && innerHeight===h;
          if (!viewportReady) {
            addEventListener('resize', function resized() {
              if (innerWidth!==w || innerHeight!==h) return;
              removeEventListener('resize', resized);
              window.viewportReady = true;
            });
          }
        }''', [w,h])
        page.set_viewport_size({'width':w, 'height':h})
        page.wait_for_function('''([w,h,dpr,flat])=>{
          if(!viewportReady || innerWidth!==w || innerHeight!==h || devicePixelRatio!==dpr) return false;
          const canvas=el('#world');
          const ratio=Math.min(2, dpr, flat ? Math.max(1,2000/w) : Math.sqrt(4000000/(w*h)));
          if (flat) {
            const t=canvas.getContext('2d').getTransform();
            if (Math.abs(t.a-ratio)>1e-6 || Math.abs(t.d-ratio)>1e-6) return false;
          }
          return canvas.width===Math.floor(w*ratio) && canvas.height===Math.floor(h*ratio);
        }''',arg=[w,h,dpr,light],polling=25,timeout=12000)
    shot('hangar', 'reseed();clearStats();advance(10)')
    for r in range(3):
        if r:
            run("retire();ui('#routeNext');advance(2)")
        run("reseed();ui('#launchBtn');advance(2);clearStats()")
        shot(f'route{r}-departure', 'advance(6)')
        shot(f'route{r}-play', "key('KeyD');advance(10);key('KeyD','keyup');advance(38)")
        shot(f'route{r}-fire', "key('KeyA');advance(14);key('KeyA','keyup');advance(26)")
        if r == 0:
            resize(393, 852)
            shot('portrait', 'advance(9)')
            resize(1920, 1080)
            shot('fullhd', 'advance(7)')
            resize(1280, 720)
        if r == 1:
            assert run("return el('#skill').classList.contains('ready')")
            shot('pulse', "ui('#skill');advance(8,16)")
            shot('boost', "key('KeyD');advance(40,16);key('KeyD','keyup');advance(12,16)")
            page.emulate_media(reduced_motion='reduce')
            page.wait_for_timeout(80)
            shot('reduced', 'advance(10,16)')
            page.emulate_media(reduced_motion='no-preference')
            page.wait_for_timeout(80)
            shot('resume', 'advance(35,16)')
    run("retire();reseed();ui('#moreBtn');ui('[data-mode=coop]');ui('#modalActions .gold');clearStats()")
    shot('team', 'advance(46)')
    shot('team-turn', "key('KeyD');key('ArrowLeft');advance(6);key('KeyD','keyup');key('ArrowLeft','keyup');advance(12)")
    shot('team-question', 'advance(20)')
    shot('team-locked', "ui('.lock button');advance(3)")
    assert run("return el('.lock button').disabled && !el('.lock:last-child button').disabled")
    run("retire();reseed();ui('#quizBtn');ui('#launchBtn');clearStats()")
    shot('question', 'advance(56,100)')
    assert run("return !el('#prompt').hidden")
    before = run("return el('#topic').textContent")
    shot('questionwait', 'clearStats();advance(30,100)')
    assert run("return el('#topic').textContent") != before
    resize(844, 390)
    shot('resize-question', 'advance(3)')
    resize(1280, 720)
    shot('answer', "ui('#left');advance(3)")
    assert run("return el('#prompt').hidden")
    assert not errors, errors
    page.close()
    return frames


def record(browser, game, folder, dpr, software=False):
    folder.mkdir(parents=True)
    digest = hashlib.sha256(game.read_bytes()).hexdigest()
    frames = {}
    for light in (True, False):
        frames.update(capture(browser, game, folder, light, dpr, software))
    assert digest == hashlib.sha256(game.read_bytes()).hexdigest()
    data = dict(sha256=digest, dpr=dpr, frames=frames)
    (folder/'frames.json').write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding='utf-8')
    print(folder.name, digest[:16], len(frames), 'frames', flush=True)
    return frames


def compare(folder, original, current):
    from PIL import Image, ImageChops
    assert original.keys() == current.keys()
    results = {}
    for name, frame in current.items():
        ref = original[name]
        ui = [key for key in ref if key != 'stats' and ref[key] != frame[key]]
        old, new = [Image.open(folder/k/(name+'.png')).convert('RGBA') for k in ['before', 'after']]
        assert old.size == new.size, (name, old.size, new.size)
        diff = ImageChops.difference(old, new)
        red, green, blue, alpha = diff.split()
        delta = ImageChops.lighter(ImageChops.lighter(red, green), ImageChops.lighter(blue, alpha))
        changed = old.width * old.height - delta.histogram()[0]
        if changed:
            delta.point(lambda v: min(v * 6, 255)).save(folder/(name+'-diff.png'))
        a, b = ref['stats'], frame['stats']
        results[name] = dict(pixels=changed, ui=ui, instancesSame=a['instanced']==b['instanced'], before=a, after=b)
        print(name, 'pixel differences', changed, 'UI differences', ui, flush=True)
    (folder/'comparison.json').write_text(json.dumps(results, indent=1), encoding='utf-8')
    assert all(not v['pixels'] and not v['ui'] and v['instancesSame'] for v in results.values())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--reference', type=Path, help='Earlier local build for exact image and HUD comparison')
    parser.add_argument('--dpr', type=float, choices=[1, 1.5, 2], default=1)
    parser.add_argument('--software', action='store_true', help='Use SwiftShader to repeat the same strict checks independently of the graphics driver')
    args = parser.parse_args()
    if args.reference:
        assert args.reference.is_file() and args.reference.suffix.lower() == '.html'
    base = ROOT/'test-out'
    base.mkdir(exist_ok=True)
    folder = Path(tempfile.mkdtemp(dir=base, prefix='frames-'))
    print('Results', folder, flush=True)
    with sync_playwright() as pw:
        flags = ['--mute-audio', '--enable-unsafe-swiftshader']
        if args.software:
            flags.append('--use-angle=swiftshader')
        b = pw.chromium.launch(channel='msedge', headless=True, args=flags)
        if args.reference:
            original = record(b, args.reference, folder/'before', args.dpr, args.software)
        current = record(b, CURRENT, folder/'after', args.dpr, args.software)
        b.close()
    if args.reference:
        compare(folder, original, current)
    sky = current['webgl-hangar']['stats']
    assert sky['media'] == 0 and sky['properties'] <= 2
    fire = current['webgl-route0-fire']['stats']
    assert fire['instanced'] > 0 and 0 < fire['bytes'] < 2000000
    for tag in ['webgl', 'flat']:
        stats = current[tag+'-questionwait']['stats']
        assert not any(stats[k] for k in ['hidden','classes','properties','media'])
    idle = current['flat-questionwait']['stats']
    assert idle['fill']==idle['stroke']==0
    print('PASS', len(current), 'render samples, motion preferences, HUD and buffer uploads')


if __name__ == '__main__':
    main()
