"""Project the fighter meshes submitted to WebGL. No test code is shipped in the game."""
from pathlib import Path
import argparse,json,tempfile
from playwright.sync_api import sync_playwright
from ui_clock import clock, answers
root=Path(__file__).resolve().parent
args=argparse.ArgumentParser()
args.add_argument('--chrome',action='store_true')
args.add_argument('--html',type=Path,default=root/'星穹战机 3.0.html')
opts=args.parse_args()
(root/'test-out').mkdir(exist_ok=True)
out=Path(tempfile.mkdtemp(dir=root/'test-out',prefix='patrol-'))
print('Evidence',out,flush=True)
probe=r'''(()=>{
 const gl=WebGL2RenderingContext.prototype,locs=new WeakMap(), programs=new WeakMap(), buffers=new WeakMap(),vaos=new WeakMap();
 let current,vao,array,draws=[];
 function watch(key,tap){const f=gl[key];gl[key]=function(...args){const result=f.apply(this,args);tap(args,result);return result}}
 function info(p){if(p && !programs.has(p))programs.set(p,{});return programs.get(p)}
 watch('useProgram',([p])=>current=info(p));
 watch('getUniformLocation',([p,n],l)=>{if(!l)return;const u=info(p);if(n==='markings')u.fighter=true;locs.set(l,[u,n])});
 watch('getAttribLocation',([p,n],i)=>{if(n==='position')info(p).position=i});
 watch('uniformMatrix4fv',([l,t,data])=>{if(locs.has(l)){const [u,n]=locs.get(l);u[n]=new DOMMatrix(data)}});
 watch('bindVertexArray',([v])=>{if(v&&!vaos.has(v))vaos.set(v,[]);vao=vaos.get(v)});
 watch('bindBuffer',([kind,b])=>{if(kind===34962)array=b});
 watch('bufferData',([kind,v])=>{if(kind===34962 && array && v instanceof Float32Array)buffers.set(array,v)});
 watch('vertexAttribPointer',([i,size,type,norm,stride,offset])=>{if(vao&&type===5126&&size===3&&(stride===12 || stride===0)&&!offset)vao[i]=buffers.get(array)});
 watch('drawElements',([mode,count])=>{
   if(!current?.fighter || !vao || mode!==4 || !window.measurePatrol)return;
   const pos=vao[current.position];if(!pos)return;
   const m=current.projectionMatrix.multiply(current.viewMatrix).multiply(current.modelMatrix);
   let l=1,t=1,r=0,b=0;
   for(let k=0;k<pos.length;k+=3){
     const x=pos[k],y=pos[k+1],z=pos[k+2],s=.5/(x*m.m14+y*m.m24+z*m.m34+m.m44);
     const a=.5+(x*m.m11+y*m.m21+z*m.m31+m.m41)*s,c=.5-(x*m.m12+y*m.m22+z*m.m32+m.m42)*s;
     l=Math.min(a,l);t=Math.min(c,t);r=Math.max(a,r);b=Math.max(c,b);
   }
   draws.push({l,t,r,b,count});
 });
 window.bounds=(n=1,step=16)=>{
  if(n>1)advance(n-1,step);
  window.measurePatrol=true;draws=[];advance(1,step);window.measurePatrol=false;
  let rect=sel=>{let e=el(sel);if(!e||!e.offsetWidth)return null;let r=e.getBoundingClientRect();return [r.left/innerWidth,r.top/innerHeight,r.right/innerWidth,r.bottom/innerHeight]};
  return {draws,question:rect('#challenge'),bar:rect('#formationStrip')};
 };
 window.change=(q,v)=>{const obj=el(q);obj.value=v;obj.dispatchEvent(new Event('change',{bubbles:true}))};
 const pilots=Array.from({length:4},(_,i)=>({name:'合成'+i,no:'Q'+i,craft:i%3,gear:[11,12,13,14,15],owned:[11,12,13,14,15],played:1,total:3,correct:2,wins:1,pending:null}));
 const room={title:'飞行测试',groups:pilots.map(p=>[p.name]),names:['一组','二组','三组','四组'],hangar:{version:1,uid:'e'.repeat(32),pilots}};
 localStorage.setItem('nova.sunchase4.savedClasses.v1',JSON.stringify({format:'starfighter.classes',version:1,classes:[room]}));
})()'''
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome' if opts.chrome else 'msedge',headless=True,args=['--mute-audio','--enable-unsafe-swiftshader']);p=b.new_page(offline=True,viewport=dict(width=1366,height=768))
 p.set_default_timeout(7000);errors=[];records=[];p.add_init_script(clock+';window.correct='+json.dumps(answers)+';'+probe)
 p.on('pageerror',lambda e:errors.append(str(e)));p.on('console',lambda e:errors.append(e.text[:190]) if e.type=='error' else None)
 p.on('request',lambda e:errors.append(e.url[:60]) if e.url.startswith(('http:','https:')) else None)
 try:
  for equipped in (False,True):
   for mode in ('duel','coop','relay','raid'):
    for w,h in [(1366,768),(1024,768),(844,801),(390,844)]:
     p.set_viewport_size(dict(width=w,height=h));p.goto(opts.html.resolve().as_uri());p.evaluate('document.fonts.ready.then(()=>advance(4))')
     pair=mode in ('duel','coop')
     p.evaluate('ui("#quick'+('Duel' if pair else 'Team')+'");ui(\'[data-quick-mode="'+mode+'"]\')')
     if equipped:
      if pair:p.evaluate('''for(let i=0;i<2;i++){ui('[data-seat="'+i+'"]');change('#studentPilot','Q'+i);ui('#modalActions .gold')}''')
      else:p.evaluate("change('#hallClass','0')")
     p.evaluate('ui("#modalActions .gold");challengeNow()')
     for stage,action in [('launch','bounds()'),('entry','bounds(4,60)'),('patrol','bounds(14,80)'),('approach','twoAnswers(true);bounds(2,58)'),('bank','bounds(2,43)'),('strike','bounds(3,54)'),('reverse','bounds(2,58)'),('return','bounds(2,49)'),('recover','bounds(4,60)')]:
      sample=p.evaluate(action);sample.update(mode=mode,w=w,h=h,equipped=equipped,stage=stage);records.append(sample)
      if not sample['draws']:raise RuntimeError(['No fighter mesh',sample,errors]);
      if stage in ('launch','strike') and w in (1366,390):p.screenshot(path=out/f'{mode}-{stage}-{int(equipped)}-{w}.jpg',quality=92)
     print(mode,w,equipped,len(records[-1]['draws']),flush=True)
  assert len(records)==288 and not errors,(len(records),errors)
  # The production atlas uses indexed geometry. Check each hull and the outer
  # tips independently, including transitions when both wings are vertical.
  # The central turbine is the visual hit point of both shared opponents.
  for r in records:
   hulls=[t for t in r['draws'] if t['count']>30000]
   tips=[t for t in r['draws'] if t['count']==6240]
   cores=[t for t in r['draws'] if t['count']==3600]
   assert len(hulls)==(2 if r['mode'] in ('duel','coop') else 1),r
   if r['equipped']:assert len(tips)==len(hulls),r
   if r['mode'] in ('coop','raid'):assert len(cores)==1,r
   q=r['question'];bar=r['bar']
   assert q is not None,r
   for t in hulls+tips:
    assert min(t['l'],t['t'],1-t['r'],1-t['b'])>=0,r
    assert max(t['t']-q[3],t['l']-q[2])>0,r
    if bar:assert t['b']<bar[1],r
   for t in cores:
    assert max((t['t']+t['b'])/2-q[3],(t['l']+t['r'])/2-q[2])>0,r
  print('PASS 288 real WebGL projections, launch to recovery, standard and fully equipped aircraft, reactor visibility',flush=True)
 finally:
  (out/'samples.json').write_text(json.dumps(records),'utf8');b.close()
