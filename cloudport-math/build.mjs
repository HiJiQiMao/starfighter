// Build a self-contained classroom edition. All substitutions are in memory.
// The shipping game, its source, and the two original release archives stay untouched.
import {readFileSync,writeFileSync,renameSync,readdirSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {strict as assert} from 'node:assert';
import {build} from 'esbuild';
import {stages} from './questions.mjs';
import {buildData,docs,destination,page,files,title} from './course.mjs';
const here=path.dirname(fileURLToPath(import.meta.url));const root=path.dirname(here);
const read=f=>readFileSync(path.join(root,f),'utf8');
const extra=f=>readFileSync(path.join(here,f),'utf8');
const sub=(text,anchor,replacement)=>{assert.equal(text.split(anchor).length,2,anchor);return text.replace(anchor,()=>replacement)};
const art=f=>`data:${f.endsWith('woff2')?'font/woff2':f.endsWith('.svg')?'image/svg+xml':'image/webp'};base64,${readFileSync(path.join(root,'art',f)).toString('base64')}`;
buildData();
const atlas=Object.fromEntries(readdirSync(path.join(root,'art')).filter(n=>/^(?:angle|reverse|hero|flight|boss|drone)\d\d\.webp$/.test(n)).sort().map(n=>[n.split('.')[0],art(n)]));
assert.equal(Object.keys(atlas).length,55);
const menuData=JSON.stringify({docs,files,stages:stages.map(({name,focus,hint,action})=>({name,focus,hint,action})),title});
const air=extra('briefing.js').replace('/*DATA*/',()=>menuData).replace('/*BRIEFING*/',()=>JSON.stringify(extra('briefing.htm').replace('<!--ILLUSTRATION-->',()=>extra('harbor.svg'))));
const source=read('game.js')+'\n;'+air;
const bundle=await build({absWorkingDir:root,stdin:{contents:source,sourcefile:'game-plus-briefing.js',resolveDir:root,loader:'js'},bundle:true,write:false,minify:true,charset:'utf8',target:'es2020',legalComments:'inline',plugins:[{
 name:'local-course',setup(builder){builder.onLoad({filter:/[\\/]classroom\.js$/},()=>{
  let s="import { stageLabel,isCargo,addSummary } from './cloudport-math/review.js';\n"+read('classroom.js');
  s=sub(s,"name: data.previous ? '错题巩固' : '自选题库'", "name: data.previous ? '错题巩固' : stageLabel(row)");
  s=sub(s,"profile.previous ? '本课错题' : '自选题库'", "profile.previous ? '本课错题' : isCargo(profile.rows) ? '云港补给行动' : '自选题库'");
  s=sub(s,"$('studentView').onclick =","addSummary(data,$('studentView'),()=>studentReport(data),{screen,projection,downloadCsv});\n    $('studentView').onclick =");
  s=sub(s,"$('lessonScore').onclick =","addSummary(data,$('lessonScore'),reopen,{screen,projection,downloadCsv});\n    $('lessonScore').onclick =");
  s=sub(s,'return {prepare,defaultRewards,rosterEditor,fromHall,live,attach,command,report,hud,focusStage,currentPlan:()=>profile.plan};',`function openExample(source,edit){
    const plan = unpackLesson(source,banks.length);
    active=-1;previousReport=null;use(plan);
    if(edit) prepare('已载入云港补给行动。保持四组、每组四题和原题序，可按四站顺序飞行。');
    else launch();
  }
  return {prepare,defaultRewards,rosterEditor,fromHall,live,attach,command,report,hud,focusStage,currentPlan:()=>profile.plan,openExample,hasDraft};`);
  return {contents:s,loader:'js',resolveDir:root};
 })}
}]});
const script=('const vehicleAssets='+JSON.stringify(atlas)+';\n'+bundle.outputFiles[0].text).replace(/<\/script/gi,'<\\/script');
const sheet=JSON.stringify(read('art/xlsx.full.min.js')).replaceAll('<','\\u003c');
let html=read('layout.html');
html=sub(html,'<title>星穹战机 3.0</title>','<title>云港补给行动 · 星穹战机 3.0 · 小学数学</title>');
html=sub(html,'/*CSS*/',['style.css','super.css','aurora.css','academy.css','star.css','deck.css'].map(read).join('\n')+'\n'+extra('briefing.css')+'\n'+extra('review.css')).replace(/\{art:([\w.]+)\}/g,(_,f)=>art(f));
html=sub(html,'/*BATTLE_MP3*/',readFileSync(path.join(root,'art','skybreak.mp3')).toString('base64'));
html=sub(html,'/*SHEETJS*/',sheet);html=sub(html,'/*JS*/',script);
html=sub(html,'<!--LICENSES-->',`<!--\n${['node_modules/three/LICENSE','art/MaShanZheng.txt','art/SheetJS.txt'].map(read).join('\n').replaceAll('--','—')}\n-->`);
assert(!/\{art:|\/\*(JS|CSS|DATA|SHEETJS|BATTLE_MP3|BRIEFING)\*\/|<!--ILLUSTRATION-->/.test(html));
const output=path.join(destination,page);writeFileSync(output+'.tmp',html);renameSync(output+'.tmp',output);console.log('Standalone offline activity',page,Buffer.byteLength(html));
import {worksheet} from './worksheet.mjs';
worksheet(destination,page);
