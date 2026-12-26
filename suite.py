"""Run the offline regression matrix. Log measurements locally and continue after independent failures."""
import sys,os,shutil,subprocess,time,hashlib,json,datetime as dt
from pathlib import Path
root=Path(__file__).resolve().parent;os.chdir(root)
tz=dt.timezone(dt.timedelta(hours=8))
def stamp():return dt.datetime.now(tz).isoformat(timespec='seconds')
file=(root/'星穹战机 3.0.html')
def build():return hashlib.sha256(file.read_bytes()).hexdigest()[:12]
checks=['npm test','node stress.mjs 4221122 512','display_test.py','workshop_test.py','recovery_test.py','light_test.py','detail_test.py','detail_test.py --gpu','test_import.py','regression_ui.py','flow_ui.py','classroom_test.py','options_test.py','roundtrip.py','touch_test.py','touch_test.py --gpu','sizes.py','verify.py --light','verify.py','campaign.py','campaign.py --gpu','playtest.py']
checks+=['teacher_ui.py','teacher_ui.py --gpu','academy_ui.py','academy_ui.py --gpu','checkpoint_ui.py','checkpoint_ui.py --gpu','tour_ui.py','tour_ui.py --gpu','audio_ui.py','performance_ui.py --dpr 1']
checks+=['guide_ui.py','keyboard_ui.py','large_class_ui.py','import_edges_ui.py','timing_ui.py','timing_ui.py --gpu']
checks+=['input_ui.py','live_ui.py','live_ui.py --gpu','camera_ui.py','guide_build.py --check','reading_ui.py']
checks+=['node tactic_stress.mjs','question_ui.py','question_ui.py --gpu','bank_editor_ui.py','class_editor_ui.py','star_ui.py','fleet_ui.py','fleet_ui.py --gpu']
checks+=['multiplayer_ui.py','multiplayer_ui.py --gpu','renderer_swaps.py','patrol_ui.py','active_time_ui.py','active_time_ui.py --gpu']
checks+=['patrol_soak.py --cycles 3','patrol_soak.py --gpu --cycles 3']
checks+=['field_guide_ui.py']
if len(sys.argv)>1: checks=sys.argv[1:]
out=root/'test-out'/'suites'/dt.datetime.now(tz).strftime('%H%M%S');out.mkdir(exist_ok=True,parents=True)
print('Starting',stamp(),out.name,build(),len(checks),flush=True)
reports=[]
for i,c in enumerate(checks):
 args=c.split();name=args[0]
 if name=='npm':args[0]=shutil.which('npm.cmd') or shutil.which('npm')
 elif name=='node':args[0]=shutil.which('node')
 elif name.endswith('.py') and Path(name).name==name and (root/name).is_file():args=[sys.executable,'-X','utf8','-u',*args]
 else:raise ValueError(c)
 rec=dict(test=c,build=build(),start=stamp());begin=time.monotonic();log=out/f'{i:02d}.log'
 print('Running',c,log.name,flush=True)
 with log.open('wb') as sink:
  try:
   run=subprocess.run(args,cwd=root,stdout=sink,stderr=subprocess.STDOUT,timeout=540 if c=='campaign.py --gpu' else 280,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
   rec['pass']=run.returncode==0
  except Exception as e:
   sink.write(('\n'+str(e)+'\n').encode('utf8'));rec['pass']=False
 if build()!=rec['build']:
  rec['pass']=False
  with log.open('a',encoding='utf-8') as stream:stream.write('\nHTML changed during the test.\n')
 rec.update(end=stamp(),seconds=round(time.monotonic()-begin,1));reports.append(rec)
 (out/'matrix.json').write_text(json.dumps(reports,indent=1,ensure_ascii=False),'utf8')
 print(rec['end'],c,rec['seconds'],'OK' if rec['pass'] else 'FAIL '+log.read_text('utf8',errors='replace')[-400:],flush=True)
failed=[rec['test'] for rec in reports if not rec['pass']];print('Finished',stamp(),len(reports)-len(failed),'/',len(reports),failed,flush=True)
sys.exit(1 if failed else 0)
