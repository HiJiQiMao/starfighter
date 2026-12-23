"""Bounded, low-duty randomized verification. No network, installation or changes to game files."""
import os,time,sys,subprocess,hashlib,datetime as dt,json,pathlib,collections
root=pathlib.Path(__file__).resolve().parent
os.chdir(root)
zone=dt.timezone(dt.timedelta(hours=8))
def now():return dt.datetime.now(zone)
stop=dt.datetime.fromisoformat(sys.argv[1]).astimezone(zone)
if not (0<(stop-now()).total_seconds()<=5*3600):raise SystemExit('Pass an absolute end time within five hours.')
folder=root/'test-out'/'watch';folder.mkdir(parents=True,exist_ok=True)
status=folder/'status.json';history=folder/'batches.jsonl';log=folder/'failures.jsonl'
start=now();n=0;success=0;failures=0;frames=0;bosses=0;qs=0;modecounts=collections.Counter();revs=collections.Counter();started=time.monotonic();maxsecs=(stop-start).total_seconds()
print('Beijing start',start.isoformat(timespec='seconds'),'deadline',stop.isoformat(timespec='seconds'),flush=True)
def write(path,o):
 with path.open('a',encoding='utf-8') as f:f.write(json.dumps(o,ensure_ascii=False)+'\n')
def report(finished=False):
 data=dict(start=start.isoformat(timespec='seconds'),checked=now().isoformat(timespec='seconds'),deadline=stop.isoformat(),complete=finished,batches=n,runs=success,errors=failures,frames=frames,bosses=bosses,answers=qs,per_mode=modecounts,rule_revisions=revs)
 tmp=folder/'latest.tmp';tmp.write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8');os.replace(tmp,status)
 if finished or n==1 or n%40==0:print(json.dumps(data,ensure_ascii=False),flush=True)
def left():return min((stop-now()).total_seconds(),maxsecs-(time.monotonic()-started))
while left()>4:
 t=time.monotonic();seed=412220000+n*977;rounds=[80,104,128,152][n%4];n+=1
 version=hashlib.sha256(b''.join((root/f).read_bytes() for f in ('flight.js','squad.js','stress.mjs'))).hexdigest()[:10]
 try:
  p=subprocess.run(['node','stress.mjs',str(seed),str(rounds)],capture_output=True,encoding='utf-8',errors='replace',timeout=min(22,left()-1),creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
  if p.returncode:raise ValueError((p.stderr or p.stdout)[-1500:])
  r=json.loads(p.stdout);assert r['count']==rounds
  r.update(version=version,checked=now().isoformat(timespec='seconds'));write(history,r)
  success+=r['count'];frames+=r['frames'];bosses+=r['boss'];qs+=r['answer'];modecounts.update(r['modes']);revs[version]+=r['count']
 except Exception as e:
  failures+=1;entry=dict(time=now().isoformat(timespec='seconds'),seed=seed,rounds=rounds,error=str(e)[:1800],version=version);write(log,entry);print('CHECK',str(entry)[:400],flush=True)
 report();time.sleep(max(0,min(left(),max(68, min(120, (time.monotonic()-t)*35)))))
if left()>0:time.sleep(left())
report(True)
