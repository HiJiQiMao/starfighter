import { downloadCsv, questionHeader, rosterHeader, splitRoster, worksheet } from './bank.js';
import { bindings, identity } from './fleet.js';
import { cleanName, teamLabels } from './lesson.js';

const byId = id => document.getElementById(id);

// Match the source sheet before applying any manual column changes.
// For files with no headings, accept both 姓名/学号 and 学号/姓名.
export function rosterColumns(rows) {
  const header = rosterHeader(rows);
  if (header) return { name:header.name, id:header.id, start:header.header+1 };
  const first = rows.find(row=>row.some(cell=>String(cell).trim())) || [];
  const idFirst = /^\d+$/.test(first[0]) && first[1] && !/^\d+$/.test(first[1]);
  return { name:idFirst ? 1 : 0, id:idFirst ? 0 : first.length>1 ? 1 : -1, start:0 };
}

export function prepareRoster(rows, { name, id, start, showNumbers = false }) {
  if (id===name) throw Error('姓名和学号需要选择不同的列。');
  if (questionHeader(rows)) {
    throw Error('这是题目表格，请在「题库」中导入。');
  }
  const people = [], numbers = new Set(), counts = new Map();
  let empty = 0;
  for (const [i,row] of rows.entries()) {
    if (i<start) continue;
    const value = String(row[name] ?? '').trim();
    const no = id<0 ? '' : String(row[id] ?? '').trim().normalize('NFKC');
    if (!value) {
      if (no) throw Error(`第 ${i+1} 行有学号，请补充姓名。`);
      empty++;
      continue;
    }
    try { cleanName(value,24); }
    catch { throw Error(`第 ${i+1} 行姓名无效，请检查控制字符和长度。`); }
    if (no && !identity(no)) throw Error(`第 ${i+1} 行学号无效，请检查学号列。`);
    if (numbers.has(no)) throw Error(`第 ${i+1} 行学号 ${no} 重复，请核对。`);
    if (no) numbers.add(no);
    counts.set(value,(counts.get(value) || 0)+1);
    people.push({ value, no });
    if (people.length>240) throw Error('每班最多 240 人，请拆分名单。');
  }
  if (people.length<2) throw Error('每班支持 2 至 240 人，请检查起始行和姓名列。');
  let generated = 0, next = 1;
  const used = new Set();
  const records = people.map(({value,no})=>{
    if (!no) {
      while (numbers.has(String(next).padStart(2,'0'))) next++;
      no = String(next++).padStart(2,'0');
      generated++;
    }
    const display = showNumbers || counts.get(value)>1 ? `${value}·${no}` : value;
    if (display.length>32) throw Error('姓名和学号合并后超过 32 字，请缩短姓名或学号。');
    if (used.has(display)) throw Error(`显示姓名「${display}」重复，请勾选显示学号。`);
    used.add(display);
    return [display,no];
  });
  // Reuse the existing round-robin grouping, keeping the preview in sheet order.
  const ids = records.map((_,i)=>[String(i)]);
  const result = splitRoster(ids,Math.min(4,records.length),null);
  const groups = result.groups.map(group=>group.map(index=>records[+index][0]));
  return {groups, numbers:records, names:teamLabels(groups.length), generated, empty};
}

export function showClassList({ show, library, active, back, use, advanced }) {
  const shelf = library.classes;
  const reopen = () => showClassList({show,library,active,back,use,advanced});
  function screen(title, content, actions, exit) {
    show('NOVA  /  ROSTER',title,`<div class="desk classList">${content}<div id="classAlert" role="alert"></div></div>`,actions,exit);
    byId('panel').className='academy materialPanel rosterPanel';
  }
  function error(message) {
    const alert=byId('classAlert');
    alert.textContent=message;
    if (message) alert.scrollIntoView({block:'nearest'});
  }
  function preview(rows,title) {
    const columns=rosterColumns(rows);
    const width=Math.min(26,rows.reduce((max,row)=>Math.max(max,row.length),1));
    const example=rows[columns.start] || [];
    screen('预览名单',`
      <label>班级名称<input id="className" maxlength="32" autocomplete="off" placeholder="填写班级名"></label>
      <div class="columnPicker">
        <label>姓名列<select id="nameColumn"></select></label>
        <label>学号列<select id="numberColumn"><option value="-1">自动编号</option></select></label>
        <label>起始行<input id="firstRow" type="number" min="1" max="${rows.length}" value="${columns.start+1}"></label>
      </div>
      <div class="listTools"><b id="rosterStats" role="status"></b>
        <label class="switch"><input type="checkbox" id="showNumbers">姓名后附学号</label>
      </div>
      <div class="seatGrid" id="previewSeats"></div>
      <small id="saveHint"></small>`,[['返回',reopen],['保存并选用',save,true]],reopen);
    const confirm=byId('modalActions').lastElementChild;
    const field=byId('className');
    field.value=title;
    byId('saveHint').textContent=library.standalone ? '班级保存在当前课件页。' : '姓名和学号将保存在本机。同名学生会自动附上学号。';
    for (const [selector,index] of [['nameColumn',columns.name],['numberColumn',columns.id]]) {
      const input=byId(selector);
      for (let i=0;i<width;i++) {
        const cell=String(example[i] || '').slice(0,14);
        input.add(new Option(`${String.fromCharCode(65+i)} 列　${cell}`,String(i)));
      }
      input.value = index<width ? String(index) : '-1';
      input.onchange=update;
    }
    function update(){
      const stats=byId('rosterStats');
      const seats=byId('previewSeats');
      seats.replaceChildren();
      confirm.disabled=true;
      stats.textContent='';
      try {
        const start=byId('firstRow').valueAsNumber-1;
        if (!Number.isInteger(start) || start<0 || start>=rows.length) throw Error('请选择有效的起始行。');
        const result=prepareRoster(rows,{
          start, name:Number(byId('nameColumn').value), id:Number(byId('numberColumn').value),
          showNumbers:byId('showNumbers').checked,
        });
        displaySeats(seats,result.numbers);
        stats.textContent=`共 ${result.numbers.length} 人`+
          (result.generated ? ` · 自动编号 ${result.generated} 人` : '')+
          (result.empty ? ` · 跳过 ${result.empty} 空行` : '');
        error('');
        confirm.disabled=false;
        return result;
      } catch (e) { error(e.message); }
    }
    function save(){
      const result=update();
      if (!result) return;
      if (!field.value.trim()) { field.focus();return error('请填写班级名称。'); }
      try { use(shelf.save(null,{title:field.value.trim(),...result})); }
      catch(e) { error(e.message); }
    }
    byId('firstRow').oninput=byId('showNumbers').onchange=update;
    update();
  }
  function displaySeats(target,records) {
    target.replaceChildren();
    for (const [name,number] of records) {
      const item=document.createElement('span');
      const label=document.createElement('small');
      label.textContent=name.endsWith('·'+number) || name===number+' 号' ? '' : number;
      item.append(label,name);
      target.append(item);
    }
  }
  function paste() {
    screen('粘贴名单',`<label>姓名和学号<textarea id="pasteRoster" rows="8" maxlength="48000" autocomplete="off"
      placeholder="从 Excel 复制，或每行填写一位学生姓名"></textarea></label>`,
      [['返回',reopen],['预览名单',()=>{
        const raw=byId('pasteRoster').value.replace(/^\r?\n|\r?\n$/g,'');
        if (!raw.trim()) return error('请先粘贴名单。');
        preview(raw.split(/\r?\n/).map(line=>line.split(/[\t,，]/)),'');
      },true]],reopen);
    byId('pasteRoster').focus();
  }
  function byNumber() {
    screen('通用学号',`<div class="columnPicker">
      <label>起始学号<input type="number" min="1" value="1" id="firstNumber"></label>
      <label>结束学号<input type="number" min="2" value="40" id="lastNumber"></label></div>
      <label>缺席学号（选填）<input id="absentIds" placeholder="用空格或逗号分隔"></label>`,
      [['返回',reopen],['预览名单',()=>{
        const first=byId('firstNumber').valueAsNumber,last=byId('lastNumber').valueAsNumber;
        if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last) || first<1 || last<=first || last-first>=240) {
          return error('请输入连续的正整数，人数在 2 至 240 之间。');
        }
        const absent=byId('absentIds').value.split(/[\s,，、]+/).filter(Boolean).map(Number);
        if (absent.some(no=>!Number.isInteger(no) || no<first || no>last)) return error('请检查缺席学号是否在范围内。');
        const rows=Array.from({length:last-first+1},(_,i)=>first+i).filter(no=>!absent.includes(no));
        if (rows.length<2) return error('至少需要两名学生。');
        preview(rows.map(no=>[`${no} 号`,String(no)]),`通用学号 ${first}–${last}`);
      },true]],reopen);
  }
  let selected=shelf.items.includes(active) ? active : shelf.items[0];
  screen('班级名单',`
    <section id="savedClass" ${selected?'':'hidden'}>
      <div class="listTools"><select aria-label="切换班级" id="classListPicker"></select>
        <button class="plainKey" id="editClass">编辑班级</button><button class="plainKey dangerKey" id="deleteClass">删除班级</button>
      </div>
      <div class="seatGrid" id="savedSeats"></div>
    </section>
    <label class="sheetDrop" id="classDrop">
      <input type="file" id="classSheet" accept=".xlsx,.xls,.csv,.txt,.tsv">
      <b>拖入学生名单，或点击选择文件</b><small>Excel、CSV、TXT、TSV</small>
    </label>
    <div class="listTools importShortcuts">
      <button class="plainKey" id="classPaste">粘贴名单</button>
      <button class="plainKey" id="classNumbersQuick">通用学号</button>
      <button class="plainKey" id="classSample">下载模板 ↓</button>
    </div>`,[['返回',back],['分组与备份',()=>advanced(selected)],['选用本班',()=>use(selected),true]],back);
  const confirm=byId('modalActions').lastElementChild;
  confirm.hidden=!selected;
  const picker=byId('classListPicker');
  shelf.items.forEach((item,i)=>{
    picker.add(new Option(`${item.title} · ${item.groups.flat().length} 人${active===item?' · 使用中':''}`,String(i)));
  });
  picker.value=String(shelf.items.indexOf(selected));
  function displayClass() {
    selected=shelf.items[picker.value];
    const numbers=bindings(selected);
    const bound=new Set(numbers.map(([name])=>name));
    displaySeats(byId('savedSeats'),numbers.concat(selected.groups.flat().filter(name=>!bound.has(name)).map(name=>[name,''])));
  }
  if (selected) displayClass();
  picker.onchange=displayClass;
  byId('classPaste').onclick=paste;
  byId('classNumbersQuick').onclick=byNumber;
  byId('classSample').onclick=()=>downloadCsv('学生名单模板.csv',[['姓名','学号（选填）'],['星星','01'],['云朵','02'],['小宇','03'],['云朵','04']]);
  byId('editClass').onclick=()=>advanced(selected);
  byId('deleteClass').onclick=()=>{
    if (!window.confirm(`确认删除「${selected.title}」及本班学生的个人机库吗？`)) return;
    try { shelf.remove(selected);reopen(); } catch (e) { error(e.message); }
  };
  const input=byId('classSheet');
  let revision=0;
  async function load(file) {
    if (!file) return;
    const ticket=++revision;
    confirm.disabled=true;
    error('正在读取名单…');
    try {
      const rows=await worksheet(file);
      if (ticket===revision && input.isConnected) preview(rows,library.baseName(file.name).slice(0,32));
    } catch (e) {
      if (ticket===revision && input.isConnected) { error(e.message);confirm.disabled=false; }
    }
  }
  input.onchange=()=>{load(input.files[0]);input.value='';};
  byId('classDrop').ondragover=e=>e.preventDefault();
  byId('classDrop').ondrop=e=>{e.preventDefault();load(e.dataTransfer.files[0]);};
}
