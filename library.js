import { labels, answerText, kindOf, questionTable, rawQuestionRows, maximumImage, imageType } from './questions.js';
import {createClasses} from './classes.js';
import {normalizeRows, sample, questionSheet, downloadCsv, spreadsheet} from './bank.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
const button = (id, text) => `<button type="button" class="plainKey" id="${id}">${text}</button>`;
const slot = /<script id="novaCourse" type="application\/json">([^<]*)<\/script>/;
const storageKey = 'nova.sunchase4.savedBanks.v1';
const portable = globalThis.starfighterBanks;
const tidy = name => String(name || '').replace(/[\u0000-\u001f]+/g,' ').trim().slice(0,48);
const baseName = name => tidy(name.replace(/\.[^.]+$/, '')) || '自选题库';
const pageSize = 20;

// Take the offline template before any names, scores, or edits reach the DOM.
// Keep it as a detached tree and serialize only on an explicit export.
const embedded = typeof document !== 'undefined' && $('novaCourse');
const pristine = embedded && $('sheetSource') ? document.documentElement.cloneNode(true) : null;
if (pristine) pristine.querySelector('#novaCourse').textContent = '';

export function parseBanks(raw) {
  const data = JSON.parse(raw.replace(/^\uFEFF/, ''));
  if (data?.format !== 'starfighter.banks' || data.version !== 1 || !Array.isArray(data.banks) || data.banks.length > 100)
    throw Error('请选择《星穹战机》导出的题库课件。');
  return data.banks.map(item => {
    if (typeof item?.name !== 'string' || !tidy(item.name) || !Array.isArray(item.rows) ||
        !item.rows.length || item.rows.length > 2499 ||
        item.rows.some(r => !Array.isArray(r) || r.length < 3 || r.length > 8 || r.some(c => typeof c !== 'string') || (r[5]?.length || 0)>500))
      throw Error('课件内有题库格式错误，未导入。');
    const {rows,warnings} = normalizeRows(item.rows);
    if (warnings.length || rows.length !== item.rows.length) throw Error('课件内含重复或无效题目，未导入。');
    return {name:tidy(item.name),rows};
  });
}

export function serializeBanks(banks, classes) {
  if (banks.length > 100) throw Error('最多保存 100 份题库，请先导出并整理。');
  const text = JSON.stringify({format:'starfighter.banks', version:1, classes, banks:banks.map(({name,rows})=>({name, rows}))});
  if (text.length > 16*1024*1024 || new Blob([text]).size > 32*1024*1024) throw Error('课件太大，请分开导出题库。');
  return text;
}

function download(name, data, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], {type}));
  a.download = name;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href), 60000);
}

const version = typeof document !== 'undefined' && document.querySelector('meta[name="nova-version"]')?.content;
async function courseHtml(json) {
  let source;
  if (pristine) source = '<!doctype html>\n' + pristine.outerHTML;
  else {
    const response = await fetch(`./星穹战机 3.0.html?v=${version}`,{cache:'no-cache'});
    if (!response.ok) throw Error('离线模板下载失败，请检查网络，或先导出 JSON。');
    source = await response.text();
  }
  if (!source.includes(`<meta name="nova-version" content="${version}">`))
    throw Error('离线文件与当前版本不一致，请刷新网页后再试。');
  if (!slot.test(source) || !source.includes('id="sheetSource"') || !source.includes('id="battleScore"'))
    throw Error('未找到完整的离线模板，请更新页面或先导出 JSON。');
  return source.replace(slot, () => '<script id="novaCourse" type="application/json">' +
    json.replaceAll('<','\\u003c') + '</script>');
}

// Export a clean game, never a snapshot of the open classroom or an attached deck.
export async function downloadOffline() {
  const html = await courseHtml('');
  download(`星穹战机-${version}-离线版.html`,html,'text/html;charset=utf-8');
}
async function courseData(file) {
  if (!file.size || file.size > 64*1024*1024) throw Error('课件不能为空或超过 64 MB。');
  const raw = await file.text();
  // Treat imported HTML as text. Never mount or execute it.
  const json = /\.html?$/i.test(file.name) ? raw.match(slot)?.[1] : raw;
  if (!json) throw Error('此 HTML 没有附带战机题库，请选择导出的课件。');
  return json.replace(/^\uFEFF/, '');
}

async function readCourse(file) {
  const json=await courseData(file);
  const data=JSON.parse(json);
  if(!data?.format && /\.json$/i.test(file.name)){
    const {rows,warnings}=normalizeRows(rawQuestionRows(data));
    if(warnings.length || !rows.length)throw Error(warnings[0] || '题库里没有可用题目。');
    return {items:[{name:tidy(data.name)||baseName(file.name),rows}],hasClasses:false};
  }
  const items = parseBanks(json);
  if (!items.length) throw Error('课件中没有题目。');
  return {items, hasClasses:!!data.classes?.length};
}

export function createBankDesk({show, banks, replaceActive, activeBank, rememberedBank, onlyMine=false, rememberFilter}) {
  let savedText = '', error = '', decks = [];
  const unique = (name, list=decks) => {
    name = tidy(name) || '新题库';
    let value = name;
    for(let i=2;list.some(d=>d.name===value);i++) value = name.slice(0,41)+' ('+i+')';
    return value;
  };
  const find = rows => decks.find(d=>d.rows===rows);
  const read = () => portable ? portable.read() : localStorage.getItem(storageKey) || '';
  let writable = false;
  function restore() {
    try {
      const raw = read();
      if (typeof raw !== 'string') throw Error();
      const stored = raw ? parseBanks(raw) : [];
      savedText = raw;
      writable = true;
      decks = stored.map(d=>({...d,saved:true}));
    } catch {
      error = '无法读取已存题库，已停止写入。可临时使用并导出课件。';
    }
  }
  let first = null;
  const attached = embedded?.textContent.trim();
  const classes=createClasses(attached);
  // Opening a shared lesson must not merge in another teacher's local banks.
  if (attached) {
    try {
      decks = parseBanks(attached);
      first = decks[0]?.rows;
      if (!first) throw Error();
    } catch { error = '随附题库损坏，请重新导出课件。'; }
  } else restore();
  // A shared course and temporary imports must not change another teacher's preferences.
  if (attached || !decks.length) onlyMine = false;
  function filterMine(value) {
    onlyMine = !!(value && decks.length);
    if (!attached && writable && (!onlyMine || decks.some(d=>d.saved))) rememberFilter?.(onlyMine);
  }
  function filterControl() {
    return `<label class="mineFilter"><input id="mineOnly" type="checkbox" ${onlyMine?'checked':''}>只显示我的题库</label>`;
  }
  // Saving and a one-session import are distinct actions, including on a public PC.
  // Reading a file or opening an edit preview never writes it to browser storage.
  function bindUse(use) {
    const main = document.querySelector('#modalActions .gold');
    const once = document.createElement('button');
    once.id = 'useOnce';
    once.textContent = '仅本页使用';
    once.onclick = () => use(false);
    main.before(once);
    return rows => {
      const pending = rows?.length && !find(rows)?.saved;
      const canStore = !!(pending && writable);
      once.hidden = !canStore || !!portable;
      main.textContent = canStore ? '保存并使用' : pending && !portable ? '仅本页使用' : '使用题库';
      main.onclick = () => use(canStore);
    };
  }
  function usageNote() {
    if (attached) return '独立课件请下载新 HTML 保存。';
    if (!writable) return error;
    return portable ? '使用后自动保存到游戏文件 / 课堂数据。' : '保存后下次自动选用这份题库。公共电脑可选「仅本页使用」。';
  }

  function commit(next) {
    if (next.length>100) throw Error('本页最多保留 100 份题库，请先整理。');
    const saved = next.filter(d=>d.saved);
    const before = decks.filter(d=>d.saved);
    if (saved.length!==before.length || saved.some((d,i)=>d!==before[i])) {
      if (!writable) throw Error(error || '独立课件请用「下载新 HTML」保存。');
      const text = serializeBanks(saved);
      try {
        if (portable) {
          if (!portable.save(text)) throw Error();
        } else {
          if ((localStorage.getItem(storageKey)||'') !== savedText)
            throw Error('另一窗口已修改题库，请先导出课件，刷新后再试。');
          if (saved.length) localStorage.setItem(storageKey,text);
          else localStorage.removeItem(storageKey);
        }
      } catch (e) {
        if (e.message?.startsWith('另一窗口')) throw e;
        throw Error('题库未保存，请检查空间与写入权限，或先导出课件。');
      }
      savedText = saved.length || portable ? text : '';
    }
    decks = next;
    if (!decks.length && onlyMine) filterMine(false);
    else if (onlyMine && !before.length && saved.length) filterMine(true);
    else if (onlyMine && before.length && !saved.length && !attached) rememberFilter?.(false);
  }
  function deleteButton(item, id) {
    return `<button class="deleteBank" type="button" data-delete-bank="${id}" aria-label="删除题库 ${esc(item.name)}">删除</button>`;
  }
  function confirmRemove(item, cancel, done, dirty=false) {
    const others = decks.filter(d=>d!==item).reverse();
    const next = others.find(d=>d.saved && d.name===rememberedBank?.()) || others.find(d=>d.saved) || others[0];
    const current = activeBank?.()===item.rows;
    const effect = current ? next ? `删除后改用「${next.name}」${next.saved?'':'（仅本页）'}。`
      : '这是最后一份自选题库，删除后将恢复内置的全科挑战。' : '当前使用的题库保持不变。';
    const detail = `将删除「${item.name}」的 ${item.rows.length} 道题${dirty?'及未保存的修改':''}。`;
    const note = attached ? '只移除本页副本，原课件和班级不受影响。' : '原文件、已存课堂档案、班级和学生机库不受影响。';
    const remove = () => {
      try {
        if (!decks.includes(item)) throw Error('这份题库已经变更，请返回重新选择。');
        commit(decks.filter(d=>d!==item));
      } catch (e) { $('deleteError').textContent=e.message; return; }
      replaceActive(item.rows,null,item,next);
      done(next,'已删除「'+item.name+'」。'+effect);
    };
    show('NOVA  /  BANKS','删除题库？',`<div class="desk bankDesk removeNotice"><p>${esc(detail)}</p><p>${esc(effect)}</p><small>${note}</small><div id="deleteError" class="libAlert" role="alert"></div></div>`,
      [['取消',cancel],['确认删除',remove,true]],cancel);
    $('panel').className='academy libraryPanel compactDesk';
    $('modalActions').firstElementChild.focus({preventScroll:true});
  }
  function accept(rows, name, pin=false) {
    const existing = find(rows);
    const saved = !!(pin || (portable && writable));
    if (!existing && saved) {
      const base = tidy(name) || '新题库';
      const prefix = base.slice(0,41);
      let encoded;
      for (const deck of decks) {
        if (!deck.saved || deck.rows.length !== rows.length) continue;
        const copy = deck.name.startsWith(prefix) && /^ \([0-9]+\)$/.test(deck.name.slice(prefix.length));
        if (deck.name !== base && !copy) continue;
        encoded ??= JSON.stringify(rows);
        if (JSON.stringify(deck.rows) === encoded) return deck.rows;
      }
    }
    if (!existing) commit([...decks,{name:unique(name),rows,saved}]);
    else if (saved && !existing.saved) commit(decks.map(d=>d===existing ? {...d,saved} : d));
    return rows;
  }
  function open({rows, name, apply, back, warnings=[], subject=0, allSubjects=false, create=false}) {
    const built = banks.map(([title,questions])=>({name:title.split(' ')[0],rows:questions,builtin:true}));
    if (allSubjects) built.push({name:'全科挑战',rows:banks.flatMap(bank=>bank[1]),builtin:true});
    let pending = rows && !find(rows) ? {rows,name:unique(name || '当前课堂'),pending:true} : null;
    // Keep the outer import preview in sync after saving, renaming or deleting its bank.
    let previewRows=rows, previewChanged=false;
    function returnToPreview() {
      if (!previewChanged) return back();
      const item=find(previewRows);
      back(item ? {rows:item.rows,name:item.name,subject:0,warnings:[]} : null);
    }
    let selected = pending || find(rows) || (allSubjects ? built.at(-1) : built[subject-1]) || decks[0] || built[0];
    let working, draftName, dirty, page, query, checked, notices;
    // A batch lives only in this editor. Pinning it is explicit on shared computers.
    // Match by object identity so that an old bank with the same title can never be included.
    let batch=null;
    function begin(item, alert='', warningsForFile=null, imported=false) {
      selected=item;
      working=item.rows.slice();
      draftName=item.builtin ? unique(item.name+' 副本') : item.name;
      dirty=imported; page=0; query='';checked=new Set();
      notices=warningsForFile || (item===pending ? warnings : []);
      list(alert);
    }
    function screen(title, body, actions, close, compact=false) {
      show('NOVA  /  BANKS',title,`<div class="desk bankDesk">${body}<div class="libAlert" id="libError" role="alert"></div></div>`, actions,close);
      $('panel').className='academy libraryPanel'+(compact?' compactDesk':'');
      $('title').tabIndex=-1;
      $('title').focus({preventScroll:true});
    }
    function alert(msg) {
      const box=$('libError');
      if (!box) return;
      box.textContent=msg;
      box.scrollIntoView({block:'nearest'});
    }
    function confirmAction(title, detail, ok, yes, no) {
      screen(title,`<p>${esc(detail)}</p>`,[['取消',no],[ok,yes,true]],no,true);
    }
    function leave(fn) {
      if (dirty) confirmAction('放弃本次修改？','尚未保存的题目和名称将丢失。','放弃修改',fn,()=>list());
      else fn();
    }
    function save(use, shouldSave) {
      if (!working.length) return alert('请先添加题目。');
      if (use && !dirty && !selected.builtin && find(selected.rows) && (!shouldSave || selected.saved)) return apply(selected.rows);
      try {
        if (selected.builtin && !dirty && use) {
          const index=built.indexOf(selected);
          return apply(selected.rows,true,index===banks.length ? 0 : index+1);
        }
        if (decks.some(d=>d!==selected && d.name===draftName)) return alert('题库已重名，请先改名。');
        const current = decks.includes(selected);
        const item={name:draftName,rows:dirty ? working.slice() : selected.rows,saved:shouldSave};
        commit(current ? decks.map(d=>d===selected? item:d) : [...decks,item]);
        if (selected.rows===previewRows) {previewRows=item.rows;previewChanged=true;}
        if (selected===pending) pending=null;
        if (current && (item.rows!==selected.rows || item.saved!==selected.saved || item.name!==selected.name)) replaceActive(selected.rows,item.rows,selected);
        if (use) return apply(item.rows);
        begin(item,shouldSave?'已保存「'+item.name+'」。点「使用题库」切换到这份题库。':'已存到本页，离开前请导出课件。');
      } catch(e) {alert(e.message);}
    }
    function useLabel() {
      if (!dirty && (selected.saved || selected.builtin)) return '使用题库';
      return writable ? '保存并使用' : '仅本页使用';
    }
    const filePicker = label => `<label class="fileKey plainKey">${label}<input type="file" id="libFile" accept=".xlsx,.xls,.csv,.tsv,.txt,.json,.html,.htm"></label>`;
    function list(message='') {
      const options=[...decks,...(pending && !decks.some(d=>d.rows===pending.rows) ? [pending] : []),...(onlyMine?[]:built)];
      if (!options.includes(selected)) options.unshift(selected);
      const selectedIndex = options.indexOf(selected);
      const choose = options.map((d,i)=>`<option value="${i}" ${i===selectedIndex?'selected':''}>${d.builtin?'内置':d.saved?(portable?'随身':'本机'):'本页'} · ${esc(i===selectedIndex && !d.builtin ? draftName : d.name)}（${i===selectedIndex?working.length:d.rows.length}）</option>`).join('');
      const deleting = decks.includes(selected);
      const canUseOnce = !portable && writable && !selected.saved && (dirty || !selected.builtin);
      const canPin=canUseOnce && !dirty && deleting;
      const pinItems=canPin&&batch?.has(selected)?decks.filter(d=>batch.has(d)&&!d.saved):[];
      const pinNote=canPin?' 仅本页可用，刷新前点「保存到本机」保留当前题库。':'';
      screen('题库管理',`
        <div class="libTop">
          <select id="libPicker" aria-label="切换题库">${choose}</select>
          ${button('libNew','新建')}${button('libRename','改名')}
          ${deleting?button('libRemove','删除题库'):''}
          ${filePicker('导入题库 / 课件')}
        </div>
        <div class="libNote">${esc(error || (attached ? '独立课件 · 修改后请下载新 HTML，原文件保持不变。' :
          portable ? '保存位置　游戏文件 / 课堂数据 / 随身题库.json' : '本机题库会保留在此浏览器，清场不删除。公共电脑请仅在本页使用。'))}
          ${portable?button('libFolder','打开文件夹'):''}</div>
        <div class="libTools">
          <input id="libSearch" type="search" aria-label="搜索题目" autocomplete="off" placeholder="搜索题干、选项或解析" value="${esc(query)}">
          ${button('libAdd','＋ 添加题目')}${button('libBatch','批量删除')}${button('libExport','导出课件')}
        </div>
        <div id="libInfo" role="status">${esc(message || (selected.builtin?'内置题库可查看，修改后另存为副本。':'查看答案前请暂停投屏。'))}${pinNote}</div>
        ${canUseOnce?button('libUseOnce','仅本页使用'):''}
        ${pinItems.length>1?button('libPinBatch',`把这批 ${pinItems.length} 份题库保存到本机`):''}
        ${notices.length?`<details><summary>导入时跳过 ${notices.length} 行，查看原因</summary>${notices.map(n=>`<div>${esc(n)}</div>`).join('')}</details>`:''}
        <div class="libPages"><label class="switch"><input type="checkbox" id="libAll">全选本页</label>
        <span id="libCount" role="status"></span>${button('libPrev','上一页')}${button('libNext','下一页')}</div>
        <div id="libRows"></div>`,
        [['返回',()=>leave(returnToPreview)],[!writable?'保存到本页':portable?'保存到文件夹':'保存到本机',()=>save(false,writable)],[useLabel(),()=>save(true,writable),true]],()=>leave(returnToPreview));
      if (canUseOnce) $('libUseOnce').onclick=()=>save(true,false);
      if($('libPinBatch'))$('libPinBatch').onclick=()=>{
        try {
          const pins=new Map(pinItems.map(d=>[d,{...d,saved:true}]));
          commit(decks.map(d=>pins.get(d)||d));
          for (const d of pins.keys()) replaceActive(d.rows,d.rows);
          batch=null;
          begin(pins.get(selected),`已保存这批 ${pins.size} 份题库到本机。`);
        } catch(e){alert(e.message);}
      };
      $('libPicker').onchange=e=>{
        const next=options[+e.target.value]; e.target.value=selectedIndex;
        leave(()=>begin(next));
      };
      $('libNew').onclick=()=>leave(()=>begin({name:unique('新题库'),rows:[]}));
      $('libRename').onclick=rename;
      $('libAdd').onclick=()=>edit(-1);
      $('libExport').onclick=exportDialog;
      $('libBatch').onclick=()=>remove([...checked]);
      if ($('libFolder')) $('libFolder').onclick=()=>{if(!portable.open())alert('无法打开课堂数据文件夹。');};
      if ($('libRemove')) $('libRemove').onclick=()=>confirmRemove(selected,()=>list(),(next,message)=>{
        if (selected.rows===previewRows) {previewRows=null;previewChanged=true;}
        begin(find(activeBank?.()) || next || built[0],message);
      },dirty);
      $('libFile').onchange=e=>{
        const file=e.target.files[0];
        e.target.value='';
        if (file) leave(()=>importFile(file));
      };
      $('libSearch').oninput=e=>{query=e.target.value;page=0;checked.clear();render();};
      $('libPrev').onclick=()=>{page--;render();};
      $('libNext').onclick=()=>{page++;render();};
      render();
    }
    function render() {
      const search=query.trim().toLowerCase();
      const ids=[];
      working.forEach((r,i)=>{if (!search || r.slice(0,7).some(s=>s.toLowerCase().includes(search))) ids.push(i);});
      const pages=Math.max(1,Math.ceil(ids.length/pageSize));
      page=Math.max(0,Math.min(page,pages-1));
      const visible=ids.slice(page*pageSize,(page+1)*pageSize);
      $('libCount').textContent=`${ids.length} 题　${page+1} / ${pages}`;
      $('libPrev').disabled=!page;
      $('libNext').disabled=page+1===pages;
      const target=$('libRows');
      target.innerHTML=visible.map(i=>{
        const [q,a,b,c,d,reason]=working[i];
        return `<article class="libItem">
          <label><input type="checkbox" data-check="${i}" aria-label="选择第 ${i+1} 题" ${checked.has(i)?'checked':''}>${i+1}</label>
          <div><strong>${esc(q)}</strong>${working[i][7]?`<img class="libFigure" src="${esc(working[i][7])}" alt="本题配图">`:''}<div class="libAnswer">${labels[kindOf(working[i])]}　·　正确答案　${esc(answerText(working[i]))}</div>
          ${b?`<div>干扰项　${[b,c,d].filter(Boolean).map(esc).join('　/　')}</div>`:''}
          ${reason?`<div class="libReason">解析　${esc(reason)}</div>`:''}</div>
          <div class="libOps"><button class="plainKey" data-edit="${i}">编辑</button>
          <button class="plainKey" data-remove="${i}">删除</button></div>
        </article>`;
      }).join('') || `<div class="libEmpty">${search?'没有匹配的题目':'点击「添加题目」或导入 Excel、CSV、JSON、HTML 课件。'}</div>`;
      const mark=(i,yes)=>yes ? checked.add(i) : checked.delete(i);
      function count() {
        const n=visible.filter(i=>checked.has(i)).length;
        $('libAll').checked=n>0 && n===visible.length;
        $('libAll').indeterminate=n>0 && n<visible.length;
        $('libAll').disabled=!visible.length;
        $('libBatch').disabled=!checked.size;
        $('libBatch').textContent=checked.size ? '删除所选 ('+checked.size+')':'批量删除';
      }
      count();
      $('libAll').onchange=e=>{for(const i of visible) mark(i,e.target.checked);render();};
      target.onchange=e=>{if(e.target.dataset.check!==undefined){mark(+e.target.dataset.check,e.target.checked);count();}};
      target.onclick=e=>{
        const {edit:id,remove:index}=e.target.dataset;
        if(id!==undefined)edit(+id);
        if(index!==undefined)remove([+index]);
      };
    }
    function changed(message) {
      dirty=true;
      checked.clear();
      list(message+'　点「'+useLabel()+'」开始使用。');
    }
    function remove(ids) {
      if (!ids.length) return;
      confirmAction('删除 '+ids.length+' 道题？','确认后从本次编辑中移除所选题目。','确认删除',()=>{
        const set=new Set(ids);
        working=working.filter((_,i)=>!set.has(i));
        changed('已移除 '+ids.length+' 题。');
      },()=>list());
    }
    function rename() {
      const cancel=()=>list();
      screen('题库名称','<label>名称<input id="libName" maxlength="48" autocomplete="off"></label>',[
        ['取消',cancel],['确定',()=>{
          const name=tidy($('libName').value);
          if (!name) return alert('请填写题库名称。');
          if(decks.some(d=>d!==selected && d.name===name))return alert('已有同名题库。');
          draftName=name;changed('已修改名称。');
        },true]],cancel,true);
      $('libName').value=draftName;
      $('libName').select();
    }
    function edit(i) {
      const adding=i<0;
      if (adding && working.length>=2499) return alert('每份题库最多 2,499 题，请新建另一份。');
      const values=adding?['','','','','','']:working[i];
      let image=values[7]||'', reading=false;
      const fields=['题干','正确答案','干扰项 1','干扰项 2（可选）','干扰项 3（可选）','解析（可选）'];
      function cancel(){list();}
      function submit(){
        if(reading)return alert('请等配图读取完成再保存。');
        const r=fields.map((_,n)=>$('libField'+n).closest('label').hidden?'':$('libField'+n).value.trim());
        r.push(labels[$('libKind').value],image);
        if (!r[0]||!r[1])return alert('请填写题干和正确答案。');
        if (working.some((row,j)=>i!==j && row[0]===r[0]))return alert('题干重复，请修改后再保存。');
        const opts=r.slice(1,5).filter(Boolean);
        if (new Set(opts).size!==opts.length) return alert('选项不能重复，干扰项不能与答案相同。');
        const {rows,warnings}=normalizeRows([r]);
        if (!rows.length) return alert(warnings[0] || '请使用具体题干和答案。');
        const pos=adding ? working.length : i;
        working[pos]=rows[0];query='';page=Math.floor(pos/pageSize);
        changed('已更新第 '+(pos+1)+' 题。');
        $('libRows').querySelector('[data-edit="'+pos+'"]').scrollIntoView({block:'nearest'});
      }
      screen(adding?'添加题目':'编辑第 '+(i+1)+' 题',
        `<div class="libTypeRow"><label>题型<select id="libKind">${Object.entries(labels).map(([key,name])=>`<option value="${key}">${name}</option>`).join('')}</select></label>
          <label class="plainKey fileKey">上传配图<input type="file" id="libPicture" accept="image/png,image/webp,image/jpeg"></label>
          <button type="button" class="plainKey" id="libClearPic" hidden>移除图片</button>
          <img id="libThumb" class="libFigure" alt="配图预览" hidden></div>
          <small id="libHint"></small>
          <div class="libForm">${fields.map((f,n)=>`<label><span>${f}</span><textarea id="libField${n}" rows="${n===0||n===5?2:1}" maxlength="${n===0?120:n===5?500:48}" autocomplete="off"></textarea></label>`).join('')}</div>`,
        [['取消',cancel],[adding?'添加题目':'保存修改',submit,true]],cancel,true);
      fields.forEach((_,n)=>{$('libField'+n).value=values[n]||'';});
      const kind=$('libKind'),thumb=$('libThumb'),upload=$('libPicture');
      const hints={single:'填 1 个正确答案、1 至 3 个干扰项。',judge:'填写“正确”或“错误”即可自动补全另一项。',
        number:'直接填写整数或小数，允许负数。例如 −2.5 和 −2.50 判定相同。',multi:'正确答案用 | 分隔，例如 2|3|5。再填干扰项，合计最多 6 项。',
        order:'按正确顺序写 2 至 6 项，用 | 分隔。例如 春|夏|秋|冬。',spell:'填写要拼出的单词或短语。忽略大小写，保留词间空格。',
        image:'上传题图，填写 1 个正确答案和 1 至 3 个干扰项。图片会随课件离线保存。'};
      function refresh(){
        const k=kind.value, tokens=k==='order'||k==='multi';
        $('libHint').textContent=hints[k];
        $('libField1').maxLength=tokens?293:48;
        $('libField1').previousElementSibling.textContent=tokens?'正确答案（用 | 分隔）':'正确答案';
        for(let n=2;n<=4;n++)$('libField'+n).closest('label').hidden=['number','order','spell'].includes(k) || k==='judge' && n>2;
        thumb.hidden=$('libClearPic').hidden=!image;
        if(image)thumb.src=image;else thumb.removeAttribute('src');
      }
      kind.value=kindOf(values)||'single';kind.onchange=refresh;refresh();
      $('libClearPic').onclick=()=>{image='';refresh();};
      upload.onchange=async()=>{
        const file=upload.files[0];upload.value='';
        if(!file || reading)return;
        reading=upload.disabled=true;
        try {
          if(file.size>8*1024*1024 || !/^image\/(jpeg|png|webp)$/.test(file.type))throw Error('请选择不超过 8 MB 的 PNG、JPEG 或 WebP 图片。');
          const src=await new Promise((ok,no)=>{
            const reader=new FileReader();reader.onload=()=>ok(reader.result);
            reader.onerror=()=>no(Error('图片读取失败。'));reader.readAsDataURL(file);
          });
          const img=new Image();img.src=src;await img.decode();
          if(!img.naturalWidth || img.naturalWidth*img.naturalHeight>32000000)throw Error('图片尺寸过大，请裁剪后导入。');
          let out=src;
          if(src.length>maximumImage || !imageType(src)){
            const surface=document.createElement('canvas');
            for(let width=1600;width>=400;width=Math.floor(width*.8)){
              const scale=Math.min(1,width/Math.max(img.naturalWidth,img.naturalHeight));
              surface.width=Math.max(1,Math.round(img.naturalWidth*scale));surface.height=Math.max(1,Math.round(img.naturalHeight*scale));
              surface.getContext('2d').drawImage(img,0,0,surface.width,surface.height);
              out=surface.toDataURL('image/webp',.94);
              if(out.length<=maximumImage)break;
            }
          }
          if(!imageType(out))throw Error('配图无法离线保存，请裁剪后重试。');
          if(!upload.isConnected)return;
          if(out!==src)$('libError').textContent='大图已生成离线副本。请检查预览中的文字是否清楚。';
          image=out;if(kind.value==='single')kind.value='image';refresh();
        } catch(e){if(upload.isConnected)alert(e.message||'图片格式无效。');}
        finally{reading=upload.disabled=false;}
      };
      $('libField0').focus({preventScroll:true});
    }
    async function importFile(file) {
      // Replacing this screen cancels the previous read, even when its result arrives last.
      const cancel=()=>list();
      screen('导入题库',`
        <div id="libInfo" role="status">正在读取「${esc(file.name)}」…</div>
        <div class="libTop">${filePicker('重新选择文件')}</div>
        <div class="libNote">返回后继续查看「${esc(selected.builtin ? selected.name : draftName)}」。</div>`,
        [['返回题库',cancel]],cancel,true);
      const token=$('libFile');
      token.onchange=()=>{
        if (token.files[0]) importFile(token.files[0]);
      };
      try {
        if (/\.(html?|json)$/i.test(file.name)) {
          const {items:imported,hasClasses}=await readCourse(file);
          if (!token.isConnected) return;
          const next=decks.slice();
          const items=imported.map(d=>{
            const entry={...d,name:unique(d.name,next),saved:!!(portable && writable)};
            next.push(entry);return entry;
          });
          commit(next);
          batch=items.length>1&&!portable&&writable?new Set(items):null;
          begin(items[0],'已追加 '+items.length+' 份课件题库。'+(hasClasses?'如需附带班级，在「班级管理」中导入同一文件。':''));
        } else {
          const sheet=await questionSheet(file);
          if (!token.isConnected) return;
          const {rows,warnings}=normalizeRows(sheet);
          if (!rows.length) throw Error(warnings[0] || '未找到可用题目。');
          const item={name:unique(baseName(file.name)),rows};
          begin(item,'可用 '+rows.length+' 题 · 跳过 '+warnings.length+' 行，使用或保存后可切换题库。',warnings,true);
        }
      } catch(e) {
        if (!token.isConnected) return;
        $('libInfo').textContent=`「${file.name}」导入失败`;
        alert(e.message);
      }
    }
    function exportDialog() {
      if (!working.length) return alert('请先选择有题目的题库。');
      const cancel=()=>list();
      const fileName=draftName.replace(/[\\/:*?"<>|]/g,'_').slice(0,48);
      const all=[{name:draftName,rows:working},...decks.filter(d=>d!==selected)];
      screen('导出课件',`<h3 class="courseTitle">${esc(draftName)} · ${working.length} 题</h3>
        <label>课件范围<select id="libScope"><option value="one">当前题库</option><option value="all">当前及其他自选题库（共 ${all.length} 份）</option></select></label>
        <p>含答案和解析，默认不附名单，不含战报。HTML 可直接打开，JSON 可导回题库管理。原文件不变。</p>
        ${classes.items.length?'<label class="switch"><input type="checkbox" id="libIncludeClasses">附带全部已存班级（'+classes.items.length+' 班，含姓名，请勿公开）</label>':''}
        <div class="deskRow">${button('libHTML','下载新 HTML')}${button('libJSON','导出 JSON')}</div>
        <h3 class="courseTitle">当前题库表格</h3>
        <div class="deskRow">${button('libExcel','导出 Excel')}${button('libCSV','导出 CSV')}</div>
        <div id="libProgress" role="status"></div>`,[['返回题库',cancel]],cancel,true);
      const table=excel=>questionTable(working,excel);
      const bind=(id,fn)=>{
        const node=$(id);
        node.onclick=async()=>{
          node.disabled=true;$('libError').textContent='';$('libProgress').textContent='正在准备文件…';
          try {
            const files=$('libScope').value==='all' ? all : all.slice(0,1);
            const named=(id==='libJSON'||id==='libHTML') && $('libIncludeClasses')?.checked;
            const output=await fn(files,(files.length===1?fileName:'全部题库')+(named?'-含姓名':''),named?classes.shared():undefined);
            if (node.isConnected) { output();$('libProgress').textContent='已请求下载，请确认文件已保存。'; }
          } catch(e) {if(node.isConnected){$('libProgress').textContent='';alert(e.message);}}
          finally{node.disabled=false;}
        };
      };
      bind('libHTML',async (files,title,rosters)=>{
        const html=await courseHtml(serializeBanks(files,rosters));
        return ()=>download('星穹战机 3.0-'+title+'.html',html,'text/html;charset=utf-8');
      });
      bind('libJSON',(files,title,rosters)=>{
        const json=serializeBanks(files,rosters);
        return ()=>download('星穹战机-'+title+'.json',json,'application/json;charset=utf-8');
      });
      bind('libCSV',()=>()=>downloadCsv(fileName+'.csv',table()));
      bind('libExcel',async()=>{
        const x=await spreadsheet();
        const workbook=x.utils.book_new();
        x.utils.book_append_sheet(workbook,x.utils.aoa_to_sheet(table(true)),'题库');
        const data=x.write(workbook,{type:'array',bookType:'xlsx',compression:true});
        if(data.byteLength>5*1024*1024)throw Error('配图使 Excel 超过 5 MB 导入上限，请改用 JSON 课件或分批导出。');
        return ()=>download(fileName+'.xlsx',data,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      });
    }
    begin(create ? {name:unique('新题库'),rows:[]} : selected);
  }
  return {open, accept, first, baseName, find, bindUse, usageNote, filterMine, filterControl, deleteButton, confirmRemove,
    get items(){return decks.slice();},
    get onlyMine(){return onlyMine;},
    byName: name => decks.find(d => d.saved && d.name === name), classes, courseData,
    get error(){return error;},
    get count(){return decks.length;},
    get portable(){return !!portable;},
    get standalone(){return !!attached;},
    clear(){classes.clear();decks=decks.filter(d=>d.saved);if(!decks.length)onlyMine=false;},
  };
}
