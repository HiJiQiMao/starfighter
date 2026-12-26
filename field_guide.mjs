// Build the offline field guide from the same records used by the map and the combat engine.
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {sectors,patterns,objectives,formations,doctrine,starChart} from './sectors.js';
import {starCodes} from './campaign.js';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const page='星穹战机 3.0-飞行手册.html';
const raw=s=>readFileSync(s,'utf8');
const media=new Set();
const data=s=>{media.add(s);return 'data:image/webp;base64,'+readFileSync('art/'+s+'.webp').toString('base64')};
const digit=n=>String(n).padStart(2,'0');
const attacks=s=>[...s].map(x=>patterns[x]).join(' → ');
assert.equal(starChart.length,100);
const body=sectors.map(s=>{
 const img=data(['jade','dusk'][s.index]||'sector'+s.index);
 const rows=s.levels.map(l=>{
   const type=l.flagship?'flagship':l.elite?'elite':'normal';
   const enemy=[...new Set(l.roster)].map(role=>starCodes[role][0]).join('、')||'侦察编队';
   const fire=Array.from(new Set(l.order)).map(code=>patterns[code]).join('、');
   return `<tr data-id="${l.id}" data-kind="${type}"><td><b>${digit(l.id)}</b></td>
    <th scope="row">${l.title}${type==='normal'?'':'<small>'+(l.elite?'双精英':'旗舰')+'</small>'}</th>
    <td data-label="初始编队">${formations[l.path]}</td><td data-label="特种机">${enemy}</td>
    <td data-label="主要预警">${fire}</td><td data-label="纯空战目标">${objectives[l.goal][0]}</td></tr>`;
 }).join('\n');
 return `<article data-zone="${s.index}" id="sector${s.index}" style="--tint:${s.tone}">
   <header><img loading="lazy" alt="" src="${img}"><div><div class="zone">第 ${digit(s.index*10+1)}–${s.index*10+10} 关</div><h3>${s.name}</h3><p>${s.hint}</p></div><div class="carrier"><span>三阶段旗舰 · ${s.boss}</span><strong>${attacks(s.phases)}</strong></div></header>
   <table aria-label="${s.name}关卡"><thead><tr><th>关卡</th><th>任务</th><th>初始编队</th><th>特种机</th><th>主要预警</th><th>纯空战额外目标</th></tr></thead><tbody>${rows}</tbody></table>
 </article>`;
}).join('\n');
const notes=[['赤霄','烈焰重炮','正面对准成列敌机，穿甲弹能连续命中。到四阶后，命中还会波及邻机。'],['流萤','极光电弧','高射速适合追击。三阶开始，电弧能继续击中相邻目标。'],['白隼','冰晶浮游','扩散冰棱拦截两侧。三阶开始有僚机协同，冰封可争取调整位置的时间。']];
const kit=notes.map(([name,style,tip],i)=>`<section class="ship" style="--tint:${['#ff9d76','#c6a4ff','#7de2ff'][i]}"><img loading="lazy" src="${data('angle'+i+'6')}" alt="六阶${name}"><h3>${name}<small>${style}</small></h3><p>${tip}</p><ol>${doctrine[i].map((s,n)=>`<li><b>${n+1}</b>${s}</li>`).join('')}</ol></section>`).join('');
const roles=Object.values(starCodes).map(([name,color,note])=>`<div><dt style="color:${color}">${name}</dt><dd>${note}</dd></div>`).join('');
const html=raw('field-guide.htm.in').replace('{{ZONES}}',()=>body).replace('{{SHIPS}}',()=>kit).replace('{{ROLES}}',()=>roles).replace('{{FILTER}}',()=>sectors.map(s=>`<option value="${s.index}">${digit(10*s.index+1)}–${10*s.index+10}　${s.name}</option>`).join(''));
assert.equal(media.size,13);assert.equal((html.match(/<tr data-id=/g)||[]).length,100);
assert(!/\{\{|https?:\/\/|undefined|file:\/\/|[a-zA-Z]:\\Users\\/.test(html));
if(process.argv.includes('--check'))assert.equal(raw(page)===html,true,'Rebuild the field guide after changing combat records');
else{writeFileSync(page+'.tmp',html);renameSync(page+'.tmp',page);}
console.log(process.argv.includes('--check')?'Verified':'Built',page,Buffer.byteLength(html),createHash('sha256').update(html).digest('hex'));
