"""Release verification. Use a fresh extraction and the local npm cache, never the working node_modules."""
from pathlib import Path
import datetime as dt,hashlib,json,shutil,subprocess,sys,tempfile,zipfile
from release import ROOT,BUNDLE,NAME,PAGE,FILES,FIELD_GUIDE


def signature(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def verify_release():
    target=ROOT/BUNDLE;dst=ROOT/'test-out';dst.mkdir(exist_ok=True)
    folder=Path(tempfile.mkdtemp(dir=dst,prefix='rebuild-'))
    with zipfile.ZipFile(target) as z:
        names=z.namelist()
        assert z.testzip() is None and len(names)==len(FILES)
        assert set(names)=={NAME+'/'+name for name in FILES}
        assert all((folder/item).resolve().is_relative_to(folder.resolve()) for item in names)
        z.extractall(folder)
    work=folder/NAME
    assert all((work/name).read_bytes()==(ROOT/name).read_bytes() for name in FILES)
    results={'folder':folder.name,'files':len(FILES),'zip':signature(target),'html':signature(work/PAGE),'tests':[]}
    print('Verified CRC and',len(FILES),'files in',work.name,folder.name,flush=True)
    npm=shutil.which('npm.cmd') or shutil.which('npm')
    assert npm and not (work/'node_modules').exists()
    def call(title,args,timeout=300):
        print(title,flush=True)
        command=subprocess.run(args,cwd=work,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=timeout,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        (folder/(title+'.log')).write_bytes(command.stdout)
        output=command.stdout.decode('utf-8','replace')
        if command.returncode:raise RuntimeError(title+'\n'+output[-2000:])
        results['tests'].append(title);print(output[-240:].strip(),flush=True)
    call('clean-dependencies',[npm,'ci','--offline','--no-audit','--no-fund'])
    call('build',[npm,'run','build'])
    assert (work/PAGE).read_bytes()==(ROOT/PAGE).read_bytes() and results['html']==signature(work/PAGE)
    call('guide-rebuild',[sys.executable,'-X','utf8','-u','guide_build.py'])
    assert (work/'教师使用指南.html').read_bytes()==(ROOT/'教师使用指南.html').read_bytes()
    call('field-guide-rebuild',[shutil.which('node'),'field_guide.mjs'])
    assert (work/FIELD_GUIDE).read_bytes()==(ROOT/FIELD_GUIDE).read_bytes()
    call('rules',[npm,'test'])
    call('package',[sys.executable,'-X','utf8','-u','release.py'])
    # ZIP timestamps can change after extraction. Compare every payload rather than headers.
    from release import TEACHER_BUNDLE
    for archive in (BUNDLE,TEACHER_BUNDLE):
        with zipfile.ZipFile(ROOT/archive) as master,zipfile.ZipFile(work/archive) as new:
            assert new.testzip() is None and master.namelist()==new.namelist()
            assert all(master.read(k)==new.read(k) for k in master.namelist())
    results['teacher_zip']=signature(ROOT/TEACHER_BUNDLE)
    for case in ['teacher_ui.py','guide_ui.py','field_guide_ui.py','tour_ui.py','checkpoint_ui.py','keyboard_ui.py','large_class_ui.py','import_edges_ui.py','input_ui.py','timing_ui.py','live_ui.py','camera_ui.py','reading_ui.py']:
        call(case,[sys.executable,'-X','utf8','-u',case])
    if '--quick' not in sys.argv:
        stop=(dt.datetime.now().astimezone()+dt.timedelta(minutes=15)).isoformat()
        call('eight-modes',[sys.executable,'-X','utf8','-u','stability.py',stop,'--quick'],timeout=900)
        log=work/'test-out/stability/runs.jsonl'
        turns=[json.loads(line) for line in log.read_text('utf8').splitlines()]
        assert len(turns)==len({v['mode'] for v in turns})==8 and all(v['pass'] for v in turns)
        assert len({v['generation'] for v in turns})==1 and {v['engine'] for v in turns}=={'2D','3D'}
        results['modes']=[v['mode'] for v in turns]
    assert all((work/name).read_bytes()==(ROOT/name).read_bytes() for name in FILES)
    assert results['zip']==signature(target) and results['html']==signature(ROOT/PAGE)
    assert results['teacher_zip']==signature(ROOT/TEACHER_BUNDLE)
    (folder/'audit.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),'utf8')
    print('PASS release',results,flush=True)

if __name__=='__main__':verify_release()
