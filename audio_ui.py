"""Check real local Web Audio paths, preview, backgrounding and API refusal without recording media."""
import sys
from preview import sync_playwright,url
from ui_clock import clock

watch=r'''(() => {
  window.probe={contexts:0,decodes:0,volumes:[],sources:[],targets:[]};
  const Original=window.AudioContext, fn=AudioParam.prototype.setTargetAtTime;
  window.AudioContext=class extends Original {
    constructor(...args){super(...args);probe.contexts++}
    createGain(){const gain=super.createGain();probe.volumes.push(gain.gain);return gain}
    async decodeAudioData(bytes) {
      probe.decodes++;
      if (probe.reject) throw Error('unsupported');
      const data = await super.decodeAudioData(bytes);
      if (probe.gate) await probe.gate;
      probe.decoded = [data.duration,data.numberOfChannels,data.sampleRate];
      return data;
    }
    createBufferSource(){
      const source=super.createBufferSource(), connect=source.connect.bind(source);
      source.connect=dest=>{
        if(source.buffer?.duration>60) {
          probe.channel=dest.gain;
          probe.meter=this.createAnalyser();
          dest.connect(probe.meter);
          probe.song=source;
        }
        return connect(dest);
      };
      source.onended=()=>source.ended=true;
      probe.sources.push(source);return source;
    }
  };
  AudioParam.prototype.setTargetAtTime=function(v,t,a){
    const n=probe.volumes.indexOf(this);if(n!==-1) probe.targets[n]=v;
    return fn.call(this,v,t,a);
  };
  window.visibility=hidden=>{Object.defineProperty(document,'hidden',{configurable:true,value:hidden});document.dispatchEvent(new Event('visibilitychange'))};
  window.levels=()=>probe.targets.slice(0,6).map(t=>+t.toFixed(6));
  window.activeTracks=()=>probe.sources.filter(s=>s.loop && !s.ended && s.buffer?.duration>60).length;
  window.volume=()=>probe.targets[probe.volumes.indexOf(probe.channel)] ?? 0;
  window.signal=()=>{
    if(!probe.meter)return 0;
    const samples=new Float32Array(probe.meter.fftSize);
    probe.meter.getFloatTimeDomainData(samples);
    return Math.sqrt(samples.reduce((sum,x)=>sum+x*x,0)/samples.length);
  };
  window.loops=()=>probe.sources.filter(s=>s.loop).length;
})()'''

def exercise(browser,mode):
    page=browser.new_page(offline=True,viewport={'width':1100,'height':720},reduced_motion='reduce')
    errors=[];page.set_default_timeout(10000)
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.on('request',lambda r:errors.append(r.url[:48]) if r.url.startswith(('http:','https:')) else None)
    pre=clock.replace('sound:false','sound:true')+';'+watch
    if mode=='blocked':pre+=';window.AudioContext=class {constructor(){throw new Error("disabled")}}'
    if mode=='suspended':pre+=';Object.defineProperty(AudioContext.prototype,"state",{get(){return "suspended"}}); AudioContext.prototype.resume=()=>Promise.reject(Error("disabled"));'
    page.add_init_script(pre);page.goto(url)
    def run(cmd):return page.evaluate('()=>{'+cmd+'}')
    def tap(selector):run('ui("'+selector+'");advance(2,30)')
    def values():return page.evaluate('levels()')
    def silent():assert values()[:3]==[0,0,0],values()
    try:
        run('advance(2)');assert page.evaluate('probe.contexts')==0
        if mode=='on':
            # Start with a real activation, then use the deterministic clock to observe every transition.
            box=page.locator('#comfortBtn').bounding_box();page.mouse.click(box['x']+box['width']/2,box['y']+box['height']/2)
            box=page.locator('#listen').bounding_box();page.mouse.click(box['x']+box['width']/2,box['y']+box['height']/2)
            run('advance(2)');assert values()==[.68,.65,.85,.02665,1,.018],values()
            run('''for(const [i,val] of [32,43,54,0].entries()) {const input=document.querySelectorAll('[data-mix]')[i];input.value=val;input.dispatchEvent(new Event('input'))}advance(2)''')
            assert values()==[.32,.43,.54,.02665,1,.018],values()
            page.wait_for_function('probe.volumes.slice(0,3).every((x,i)=>Math.abs(x.value-[.32,.43,.54][i])<.001)',polling=25)
            tap('#masterSound');silent();tap('#listen');assert '先开启' in page.locator('#mixStatus').inner_text();tap('#masterSound')
            for _ in range(5):tap('#listen')
            assert run('return probe.contexts===1 && loops()===2')
            page.wait_for_function('el("#mixStatus").innerText.includes("试听结束")',polling=100);assert values()[3:]==[0,0,0]
            tap('#modalActions .gold');assert run('return probe.decodes===0')
            tap('#launchBtn');assert values()[3:]==[.02993,1,.018],values()
            run('questionNow();advance(2,30)');assert values()[3:]==[0,1,.0045],values()
            run('visibility(true);advance(2)');silent();assert page.locator('#title').inner_text()=='已暂停'
            run('visibility(false);advance(2)');assert values()==[.32,.43,.54,0,0,0],values()
            tap('#modalActions .gold');assert values()[-1]==.0045
            run('finishNow();homeNow();advance(2)');tap('#audio');silent();tap('#audio');assert values()[:3]==[.32,.43,.54]
            tap('#comfortBtn');tap('#modalActions button:nth-child(2)');silent();tap('#listen')
            assert '均为零' in page.locator('#mixStatus').inner_text();assert run('return loops()===2')
            page.reload();run('advance(2)');tap('#comfortBtn');assert run('return !el("#shake").checked && el("#contrast").checked')
            tap('#modalActions button');tap('#modalActions .gold')
        else:
            tap('#comfortBtn');tap('#listen')
            if mode=='blocked':assert '未能开启声音' in page.locator('#mixStatus').inner_text()
            tap('#modalActions .gold')
        tap('#launchBtn');run('questionNow();ui("#left");finishNow();homeNow();advance(2)')
        tap('#teacherBtn');tap('#modalActions .gold');run('challengeNow();tap("Digit1");advance(2)');assert '正解' in page.locator('#feedback').inner_text()
        assert not errors,errors;print('PASS audio',mode,'solo and class, no network',flush=True)
    except Exception:
        print(errors,run('return [probe.targets.slice(0,6),loops(),probe.contexts]'));raise
    finally:page.close()

def battle_music(browser):
    page=browser.new_page(offline=True,viewport={'width':1100,'height':720},reduced_motion='reduce')
    errors=[]
    page.set_default_timeout(10000)
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.on('request',lambda r:errors.append(r.url[:48]) if r.url.startswith(('http:','https:')) else None)
    page.add_init_script(clock.replace('sound:false','sound:true')+';'+watch)
    ev=page.evaluate
    def wait(expr):page.wait_for_function(expr,polling=25)
    def tap(selector):ev('s=>{ui(s);advance(2,30)}',selector)
    def level(target):
        actual=ev('volume()')
        assert abs(actual-target)<1e-5,(actual,target)
        if target:assert ev('levels()[5]===0 && activeTracks()===1')
    def activate():
        box=page.locator('#musicBtn').bounding_box()
        page.mouse.click(box['x']+box['width']/2,box['y']+box['height']/2)
        ev('advance(2)')
    try:
        page.goto(url);ev('advance(2)')
        assert ev('probe.contexts===0 && probe.decodes===0')
        activate()
        wait('signal()>.001')
        duration,channels,rate=ev('probe.decoded')
        assert abs(duration-160*60/138)<.06 and channels==2 and ev('probe.song.loop')
        assert ev('el("#musicBtn").getAttribute("aria-pressed")==="true"')
        level(.248)
        ev('for(let i=0;i<12;i++){ui("#musicBtn");advance()}')
        level(.248);assert ev('probe.decodes===1 && loops()===3')
        tap('#musicBtn');level(0);wait('activeTracks()===0')
        assert ev('levels()[5]>0 && el("#musicBtn").getAttribute("aria-pressed")==="false"')
        tap('#musicBtn');level(.248);tap('#launchBtn');level(.4)
        ev('questionNow();advance(2)');level(.1)
        ev('visibility(true);advance(2)');level(0);wait('activeTracks()===0')
        ev('visibility(false);advance(2)');level(0)
        tap('#modalActions .gold');level(.1)
        ev('finishNow();homeNow();advance(2)');tap('#audio');level(0);tap('#audio');level(.248)
        tap('#comfortBtn');tap('#listen');level(.4)
        assert '破云追击' in page.locator('#mixStatus').inner_text()
        ev("""()=>{const knob=el('[data-mix=music]');knob.value=0;knob.dispatchEvent(new Event('input'))}""")
        level(0)
        ev("""()=>{const knob=el('[data-mix=music]');knob.value=68;knob.dispatchEvent(new Event('input'))}""")
        level(.4)
        assert ev('probe.decodes===1')
        page.reload();ev('advance(2)')
        assert ev('el("#musicBtn").getAttribute("aria-pressed")==="true" && !probe.decodes')
        # Closing the mode while decode is pending must not cause a late burst.
        ev('probe.gate=new Promise(resolve=>probe.release=resolve);void 0')
        tap('#launchBtn');assert ev('probe.decodes===1')
        ev('finishNow();homeNow();advance(2)')
        tap('#musicBtn');ev('probe.release()')
        wait('probe.decoded && !el("#battleScore")')
        assert ev('loops()===2 && levels()[5]>0')
        # Retain ordinary music on decoder refusal and allow a manual retry.
        page.reload();ev('advance(2);probe.reject=true');activate()
        wait('el("#fallbackMsg") && el("#fallbackMsg").textContent.includes("破云追击")')
        ev('advance(20)');assert ev('probe.decodes===1 && levels()[5]>0')
        tap('#musicBtn');ev('probe.reject=false;Uint8Array.fromBase64=undefined')
        tap('#musicBtn');wait('signal()>.001');level(.248)
        tap('#teacherBtn');tap('#modalActions .gold');ev('challengeNow();advance(2)');level(.1)
        assert ev('probe.decodes===2') and not errors,errors
        print('PASS stereo music, signal, fades, reuse, late decode, fallback, classroom',duration,rate,flush=True)
    finally:page.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch(channel='chrome' if '--chrome' in sys.argv else 'msedge',headless=True,args=['--mute-audio','--disable-webgl'])
        try:
            battle_music(b)
            for mode in ['on','blocked','suspended']:exercise(b,mode)
        finally:b.close()
