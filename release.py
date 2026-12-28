"""Package only files required for development and play. Never include local saves or QA output."""
import base64, hashlib, re, json, zipfile, os
from pathlib import Path
from html.parser import HTMLParser
class OfflineAssets(HTMLParser):
 def handle_starttag(self,tag,attrs):
  if tag in ('script','link','img','audio','video','source','iframe'):
   for key,value in attrs:
    if key in ('src','href','poster') and value:assert value.startswith(('data:','#')), (tag,value[:48])
ROOT=Path(__file__).resolve().parent
NAME='星穹战机 3.0'
PAGE=NAME+'.html'
BUNDLE=NAME+'-完整项目.zip'
FILES=[PAGE,'实机预览.jpg','实机飞行演示.webp','README.md','课堂示例/分组示例.csv','课堂示例/题库示例.csv']
FILES+='package.json package-lock.json build.cjs layout.html style.css super.css game.js library.js classes.js bank.js flight.js lanes.js squad.js world.js light.js icons.js .gitignore'.split()
FILES+='test.mjs super-test.mjs regression.mjs performance.mjs flow.mjs stress.mjs watch.py browser_watch.py playtest.py preview.py sizes.py light_test.py verify.py classroom_test.py options_test.py test_import.py recovery_test.py campaign.py regression_ui.py ui_clock.py flow_ui.py performance_ui.py release.py'.split()
FILES+=['art/'+n for n in 'cloudport.svg origin.webp jade.webp dusk.webp orbit.webp MaShanZheng.txt nova00.webp nova03.webp nova08.webp pilots.json questions.json seven.json SheetJS.txt title.woff2 skybreak.mp3 xlsx.full.min.js'.split()]

FILES+='aurora.css motion.js sound.js interceptor.js valley.js orbit.js detail_test.py display_test.py workshop_test.py stability.py suite.py atmosphere.py stills.js stills.py lens.py look.py roundtrip.py touch_test.py motion_capture.py collage.py'.split()
FILES+='academy.css lesson.js classroom.js checkpoint.js session.js campaign.js replay.js lesson_test.mjs tour_test.mjs teacher_ui.py academy_ui.py checkpoint_ui.py tour_ui.py audio_ui.py'.split()
CLASS_PLANS=['课堂示例/'+name+'.json' for name in ('01-热身侦察-4组','02-科学讲解-4组','03-协作攻坚-8组')]
FILES+=CLASS_PLANS+['教师使用指南.html','guide_ui.py','bundle_test.py']
FILES+=['rendering.js','settings.js','timing.js','timing_ui.py','timing_test.mjs','frame_bench.py','input_ui.py','live_ui.py','camera_ui.py','reading_ui.py','guide_build.py','teacher-guide.htm.in']
FILES+=['bank_editor_ui.py','class_editor_ui.py','keyboard_ui.py','large_class_ui.py','import_edges_ui.py','teacher_bundle_test.py']
FILES+=['desktop/package.json','desktop/main.cjs','desktop/check.cjs','desktop/preload.cjs','desktop/portable.cjs','desktop/icon.png','desktop/LauncherWin7.c','desktop/windows-guide.txt','scripts/desktop-sunchase.py']
TEACHER_FILES=[PAGE,'教师使用指南.html',*CLASS_PLANS,'课堂示例/分组示例.csv','课堂示例/题库示例.csv']
MODELS=['art/'+f'{mode}{i}{k}.webp' for mode,n,ls in [('hero',3,[1]),('reverse',3,[1]),('boss',3,range(3)),('drone',4,[0]),('flight',3,range(1,7)),('angle',3,range(1,7))] for i in range(n) for k in ls]
FILES+=MODELS
FILES+=['desktop/question-schema.cjs','desktop/hangar-schema.cjs','desktop_portable_test.py','migration_ui.py','fleet.js','fleet-session.js','fleet-controls.js','fleet-rig.js','fleet-hangar.js','fleet_test.mjs','fleet_results.mjs','fleet_ui.py','questions.js','tactics.js','tactical-hud.js','answer-pad.js','patrol.js','question_test.mjs','question_ui.py','tactic_stress.mjs']
FILES+=['class-list.js','materials.css','materials_ui.py','reading.css','.github/build-pages.py','answer_modes_ui.py','pair_gates_ui.py','download_ui.py','bank_switch_ui.py']
FILES+='star.css deck.css formation.js multiplayer_ui.py renderer_swaps.py patrol_ui.py patrol_soak.py active_time_ui.py sectors.js sector-geometry.js star-flight.js star-map.js star-fx.js arsenal.js barrage.js sector_sky.py star_test.mjs star_ui.py UPGRADE-3.0-LOG.md'.split()
FILES+=['art/sector'+str(i)+'.webp' for i in range(2,10)]

FIELD_GUIDE=NAME+'-飞行手册.html'
FILES+=[FIELD_GUIDE,'field-guide.htm.in','field_guide.mjs','field_guide_ui.py']

def verify():
 import subprocess
 from guide_build import build
 subprocess.run(['node','field_guide.mjs','--check'],cwd=ROOT,check=True)
 field=(ROOT/FIELD_GUIDE).read_text('utf8')
 assert field.count('data:image/webp;base64,')==13 and field.count('<tr data-id=')==100
 assets=OfflineAssets();assets.feed(field);assets.close()
 build(check=True)
 guide=(ROOT/'教师使用指南.html').read_text('utf8')
 assert '<title>星穹战机 3.0 · 教师使用指南</title>' in guide and guide.count('data:image/jpeg;base64,')==14
 assert all(term in guide for term in ('打印一页课堂操作卡','按时间安排每组题数','讲解课堂','清场换班','保留姓名'))
 assert not any(key in guide for key in ['http://','https://','wxid_','__FILES__','C:\\Users\\'])
 assets=OfflineAssets();assets.feed(guide);assets.close()
 for name in CLASS_PLANS:
  info=json.loads((ROOT/name).read_text('utf8'))
  assert set(info)=={'format','plan','version'} and info['format']=='nova.lesson' and info['version']==1
  assert info['plan']['type'] in ('warm','teach','raid') and info['plan']['concealed'] is True
 assert all(not any(k in n.lower() for k in ('..','test-out/','node_modules/','.mp4','.zip','.tmp','__pycache__','wxid_')) for n in FILES)
 assert len(MODELS)==55
 for file in MODELS:
  raw=(ROOT/file).read_bytes();assert raw[:4]==b'RIFF' and raw[8:12]==b'WEBP' and int.from_bytes(raw[4:8],'little')+8==len(raw),file
 assert len(FILES)==len(set(FILES))
 assert len(TEACHER_FILES)==len(set(TEACHER_FILES))==7 and set(TEACHER_FILES).issubset(FILES)
 for name in FILES:
  f=ROOT/name
  if not f.is_file() or not f.stat().st_size or not f.resolve().is_relative_to(ROOT) or f.is_symlink():raise FileNotFoundError(f)
 data=(ROOT/PAGE).read_text(encoding='utf-8-sig')
 assert '<title>星穹战机 3.0</title>' in data
 # The browser may accept a TrueType file mislabeled as WOFF2. Check both
 # the source container and the actual embedded face in the offline game.
 font=(ROOT/'art/title.woff2').read_bytes()
 assert font[:4]==b'wOF2' and int.from_bytes(font[8:12],'big')==len(font), 'Invalid title.woff2'
 assert 'data:font/woff2;base64,'+base64.b64encode(font).decode('ascii') in data, 'Outdated embedded title font'
 assert all(key in data for key in ['教师中心','课堂档案','课堂已暂停','教师复盘','错题巩固','备份进度','勋章与称号','回看本局飞行','视听设置','游戏设置','首题前飞行','题间飞行','立即出题','老师发题','nova.sunchase4.'])
 meta=json.loads((ROOT/'package.json').read_text('utf8'))
 lock=json.loads((ROOT/'package-lock.json').read_text('utf8'))
 assert all(item['name']=='nova-sunchase-1' and item['version']=='3.0.2' for item in [meta,lock,lock['packages']['']])
 assert f'<meta name="nova-version" content="{meta["version"]}">' in data
 assert json.loads((ROOT/'desktop/package.json').read_text('utf8'))['version']==meta['version']
 for entry in ('index.html','pages/index.html'):
  if (ROOT/entry).is_file():assert (ROOT/entry).read_bytes()==(ROOT/PAGE).read_bytes(),entry
 assets=OfflineAssets();assets.feed(data);assets.close()
 assert not re.search(r'url\(["\']?https?://',data,re.I)
 score=base64.b64encode((ROOT/'art/skybreak.mp3').read_bytes()).decode('ascii')
 assert data.count(f'<script id="battleScore" type="application/octet-stream">{score}</script>')==1
 sheet=re.findall(r'<script id="sheetSource" type="application/json">([^<]+)</script>',data)
 assert len(sheet)==1 and json.loads(sheet[0]).encode('utf-8')==(ROOT/'art/xlsx.full.min.js').read_bytes()
 assert data.count('xlsx.js (C) 2013-present SheetJS')==1
 assert not any(key in data for key in ['{art:','/*JS*/','/*SHEETJS*/','/*BATTLE_MP3*/','/*CSS*/','wxid_','C:\\Users\\','test-ID-','示例甲'])
 assert all(key in data for key in ['中国国旗','双人空战','世界母舰','极限生存','轻量 2D','导入题库','名单分组'])
 assert sum(len(rows) for key,rows in json.loads((ROOT/'art/questions.json').read_text('utf8')))==96

def prepare_zip(name, folder, files):
 target=ROOT/name
 temp=target.with_suffix('.zip.tmp')
 prefix=folder+'/'
 with zipfile.ZipFile(temp,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
  for file in files:z.write(ROOT/file,prefix+file)
 with zipfile.ZipFile(temp) as z:
  assert z.testzip() is None and z.namelist()==[prefix+f for f in files]
  for file in files:assert z.read(prefix+file)==(ROOT/file).read_bytes()
 return temp

def package():
 verify()
 full=prepare_zip(BUNDLE,NAME,FILES)
 os.replace(full,ROOT/BUNDLE)
 print('Verified full project',len(FILES),'files')
 for name in [PAGE,FIELD_GUIDE,BUNDLE]:
  payload=(ROOT/name).read_bytes();print(name,len(payload),'bytes',hashlib.sha256(payload).hexdigest())
if __name__=='__main__':package()
