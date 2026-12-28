"""Exercise built Windows ZIPs on this host using disposable profiles and synthetic data.

Run from the project directory after packaging. Only test copies in a new temporary
folder get a driver. Original ZIP files and installed user profiles remain untouched.
"""
from pathlib import Path
import tempfile,subprocess,os,sys,json,zipfile,shutil
if os.name!='nt':raise SystemExit('Windows required')
if any(arg not in ('windows','win7') for arg in sys.argv[1:]):raise SystemExit('Choose windows, win7 or both')
driver=r"""
const base=require('./check-base.cjs');
module.exports=async win=>{
 await base(win);
 await new Promise(resolve=>{win.webContents.once('did-finish-load',resolve);win.webContents.reload()});
 await new Promise(resolve=>setTimeout(resolve,330));
 const result=await win.webContents.executeJavaScript(`(()=>{
 const el=id=>document.getElementById(id);
 const hit=id=>el(id).click();
 const input=(id,s)=>{el(id).value=s;el(id).dispatchEvent(new Event('input',{bubbles:true}))};
 const ok=()=>document.querySelector('#modalActions .gold').click();
 const test=(condition,msg)=>{if(!condition)throw Error(msg+' '+el('body').innerText.slice(0,340))};
 const first=!window.starfighterBanks.read();
 hit('bankBtn');hit('bankLibrary');
 if(first){
   hit('libNew');hit('libRename');input('libName','桌面题库');ok();
   hit('libAdd');['试用题 A','正确','错误'].forEach((v,i)=>input('libField'+i,v));ok();
   document.querySelector('#modalActions button:nth-child(2)').click();
   test(el('libInfo').innerText.includes('已保存'),'save');
   document.querySelector('[data-edit="0"]').click();input('libField0','修订问题 B');ok();
 }else test(el('libRows').innerText.includes('修订问题 B'),'read bank');
 ok();
 test(el('subjectTitle').textContent==='我的题库','apply banks');
 hit('teacherBtn');hit('lessonRoster');
 if(first){
   input('classTitle','桌面演练班');input('deskPaste',['甲同学','乙同学','丙同学','丁同学'].map((n,i)=>n+String.fromCharCode(9)+'DT0'+(i+1)).join(String.fromCharCode(10)));
   hit('deskOrder');hit('classSave');
   test(el('classNotice').innerText.includes('已保存'),'save class');
   input('classTitle','新名称');hit('classSave');
 }else{
   test(el('classPicker').innerText.includes('新名称'),'read class');
   el('classPicker').value='0';el('classPicker').dispatchEvent(new Event('change'));
   test(el('groupPreview').innerText.includes('乙同学'),'recover class');
 }
 ok();test(el('lessonRoster').innerText.includes('4 人') && el('lessonBank').innerText.includes('1 题'),'apply class');
 const room=JSON.parse(window.starfighterClasses.read());
 const students=room.classes[0].hangar.pilots, lead=students.find(p=>p.no==='DT01');
 test(students.length===4 && lead.name==='甲同学','student binding');
 if(first){
  test(lead.owned.length===0 && !lead.craft,'basic starter');
  // A synthetic profile with earned items verifies the bridge, disk and restore.
  Object.assign(lead,{owned:[11,12,13,14,15],gear:[11,12,13,14,15],craft:2,played:2,wins:1,correct:5,total:8});
  test(window.starfighterClasses.save(JSON.stringify(room)),'save loadout');
 }else{
  test(lead.correct===5 && lead.gear.join(',')==='11,12,13,14,15' && lead.craft===2,'restore stats');
  document.querySelector('#modalActions button').click();hit('fleetBtn');
  el('studentPilot').value='DT01';el('studentPilot').dispatchEvent(new Event('change',{bubbles:true}));ok();
  test(el('refitShip').innerText.includes('白隼') && el('world').dataset.preview==='6','saved fighter preview');
 }
 return first?'CREATED':'RESTORED';
 })()`);
 console.log('PORTABLE_OK',result);
};
"""
for target in sys.argv[1:] or ['windows','win7']:
    z=Path('release')/('星穹战机-'+json.loads(Path('package.json').read_text('utf8'))['version']+'-'+('Windows-x64' if target=='windows' else 'Win7兼容版（32位）')+'.zip')
    assert z.is_file(), 'Create the package first: '+str(z)
    with tempfile.TemporaryDirectory(prefix='starflight-') as tmp:
        dest=Path(tmp)
        root=dest/'班级 甲'
        with zipfile.ZipFile(z) as bundle:
            assert bundle.testzip() is None
            assert not [e for e in bundle.namelist() if '课堂数据/' in e and not e.endswith('说明.txt')]
            assert bundle.read('星穹战机/游戏文件/程序/resources/app/index.html')==Path('星穹战机 3.0.html').read_bytes()
            bundle.extractall(root)
        folder=root/'星穹战机'
        app=folder/'游戏文件/程序/resources/app'
        shutil.copy2(app/'check.cjs',app/'check-base.cjs')
        (app/'check.cjs').write_text(driver,'utf8')
        for i in range(3):
            if i==2:
                folder=shutil.copytree(folder,dest/'乙 迁移'/'星穹战机')
            env=os.environ.copy()
            for key in ('APPDATA','LOCALAPPDATA','TEMP','TMP'):
                value=dest/(key+str(i))
                value.mkdir()
                env[key]=str(value)
            r=subprocess.run([str(folder/'启动星穹战机.exe'),'--nova-sunchase-check'],cwd=folder,env=env,creationflags=subprocess.CREATE_NO_WINDOW,capture_output=True,timeout=60)
            print(target,i,r.returncode,r.stdout.decode('utf8','replace')[-350:],r.stderr.decode('utf8','replace')[-550:],flush=True)
            assert not r.returncode and (b'PORTABLE_OK RESTORED' if i else b'PORTABLE_OK CREATED') in r.stdout
            data=folder/'游戏文件/课堂数据'
            def get(name):return json.loads((data/(name+'.json')).read_text('utf8'))
            assert get('随身题库')['banks'][0]['rows'][0][0]=='修订问题 B'
            assert get('随身题库.备份')['banks'][0]['rows'][0][0]=='试用题 A'
            assert get('随身班级')['classes'][0]['title']=='新名称'
            assert get('随身班级.备份')['classes'][0]['title']=='新名称'
            previous=get('随身班级.备份')['classes'][0]['hangar']
            hangar=get('随身班级')['classes'][0]['hangar']
            assert hangar['uid']==previous['uid'] and all(not p['owned'] for p in previous['pilots'])
            assert next(p for p in hangar['pilots'] if p['no']=='DT01')['gear']==[11,12,13,14,15]
    print(target,'PASS zero packaged classroom data, bank / 4 IDs / backup / restart / move to clean profile / 6th rank fighter')
