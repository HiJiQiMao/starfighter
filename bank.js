import schema from './desktop/question-schema.cjs';
import { rawQuestionRows } from './questions.js';
const val = (x) => String(x ?? '').trim();
const headerText = cell => val(cell).normalize('NFKC').replace(/\s+/g,'').replace(/\((?:可选|选填|必填)\)$/,'');
export function questionHeader(lines) {
  for (const [header, row] of lines.slice(0,3).entries()) {
    if (!Array.isArray(row)) continue;
    const labels = row.map(headerText);
    const prompt = labels.findIndex(s=>/^(题目|题干|问题)$/.test(s));
    const answer = labels.findIndex(s=>/^(正确答案|答案|正解)$/.test(s));
    if (prompt<0 || answer<0) continue;
    const options = ['A','B','C','D'].map(key=>labels.findIndex(s=>s.toUpperCase().replace(/^选项/,'')===key));
    if (options[0]<0 || options[1]<0) return {header};
    return {header, prompt, answer, options,
      explanation:labels.indexOf('解析'), type:labels.indexOf('题型'), image:labels.indexOf('配图')};
  }
  return null;
}

// Convert an A/B/C/D sheet into the same rows used by the built-in editor.
// The answer may be the option letter or the exact text in that column.
function optionRow(line, layout) {
  const options=layout.options.map(index=>val(line[index]));
  const answer=val(line[layout.answer]);
  const keys=answer.normalize('NFKC').toUpperCase().split(/[|、,，\s]+/);
  const selected=options.includes(answer) ? [answer] : keys.map(key=>{
    const index=['A','B','C','D'].indexOf(key);
    if (!options[index]) throw Error('答案与选项不匹配，请填写选项字母或完整答案');
    return options[index];
  });
  const wrong=options.filter(value=>value && !selected.includes(value));
  const kind=val(line[layout.type]) || (selected.length>1?'多选':'');
  return [line[layout.prompt],selected.join('|'),wrong[0],wrong[1],wrong[2],line[layout.explanation],kind,line[layout.image]];
}

function templateCells(line, layout) {
  const row=layout?.options ? optionRow(line,layout) : line;
  const cells=Array.from({length:8},(_,i)=>val(row[i]));
  const kind=schema.kindOf(cells);
  if ((kind==='multi' || kind==='order') && !/[|｜]/.test(cells[1])) {
    cells[1]=cells[1].split('、').map(val).join('|');
  }
  // Imported spelling exercises can carry extra letters for a letter bank.
  // The full keyboard provides these letters without narrowing the choices.
  if (kind==='spell' && cells[6].startsWith('单词拼写')) cells.fill('',2,5);
  return cells;
}

export function normalizeRows(input) {
  const rows = [], seen = new Set(), warnings = [];
  if (!Array.isArray(input)) throw Error('题库应为表格行数组');
  if (input.length > 2500) throw Error('请把表格分成每份不超过 2,499 道题的文件。');
  const layout=questionHeader(input);
  for (const [n,line] of input.entries()) {
    try {
      if (!Array.isArray(line)) throw Error('题目格式不正确');
      if ((layout && n<=layout.header) || !line.some(cell=>val(cell))) continue;
      const cells = templateCells(line,layout);
      const [q] = cells;
      if (/^SFIMG1:\d+$/.test(cells[7])) {
        const chunks=Number(cells[7].slice(7));
        if (chunks<1 || chunks>18 || line.length<8+chunks) throw Error('配图续列不完整');
        cells[7]=line.slice(8,8+chunks).map(val).join('');
      }
      const row=schema.normalizeQuestion(cells);
      if(seen.has(q))throw Error('重复题目');
      seen.add(q); rows.push(row);
    } catch (e) {
      warnings.push(`第 ${n + 1} 行 · ${e.message}`);
    }
  }
  if (rows.length > 2499) throw Error('请把表格分成每份不超过 2,499 道题的文件。');
  return {rows,warnings};
}
// Quick import accepts the same JSON data as the editor. Multiple named decks
// belong in the editor so that no question bank is silently discarded.
export async function questionSheet(file) {
  if(!/\.json$/i.test(file?.name)) {
    const rows=await worksheet(file);
    if (rosterHeader(rows)) throw Error('这是班级名单，请在「导入班级」中选择此文件。');
    return rows;
  }
  if(!file.size || file.size>32*1024*1024)throw Error('JSON 不能为空或超过 32 MB');
  let data;
  try {data=JSON.parse((await file.text()).replace(/^\uFEFF/,''));}catch{throw Error('无法读取题库 JSON');}
  if(data?.format==='starfighter.banks'){
    if(data.version!==1 || !Array.isArray(data.banks) || data.banks.length!==1)throw Error('请通过题库管理导入含多份题库的完整课件。');
    data=data.banks[0];
  }
  return rawQuestionRows(data);
}
// Only the parser bundled by build.cjs is executable. Uploaded workbooks stay data.
export function spreadsheet() {
  if (globalThis.XLSX?.read) return globalThis.XLSX;
  const source = globalThis.document?.getElementById('sheetSource');
  if (source) {
    const script = document.createElement('script');
    try {
      script.text = JSON.parse(source.textContent);
      document.head.appendChild(script);
      if (globalThis.XLSX?.read) {
        source.remove();
        return globalThis.XLSX;
      }
    } finally {
      script.remove();
    }
  }
  throw Error('表格组件未成功加载，请重新打开游戏');
}
export async function worksheet(file) {
  if (!file || !file.size) throw Error('请选择有内容的文件');
  if (!/\.(xlsx|csv|xls|tsv|txt)$/i.test(file.name)) throw Error('请选择 Excel、CSV、TSV 或 TXT 表格');
  const textDeck=/\.(csv|tsv|txt)$/i.test(file.name);
  if (file.size > (textDeck ? 32 : 5) * 1024 * 1024) throw Error(textDeck?'含图表格过大，请拆分为每份不超过 32 MB 的文件':'文件不能超过 5 MB');
  const lib = spreadsheet();
  const data = await file.arrayBuffer();
  let book;
  try {
    const plain = textDeck;
    let content = data;
    if (plain) {
      try {
        content = new TextDecoder('utf-8', { fatal: true }).decode(data);
      } catch {
        content = new TextDecoder('gb18030').decode(data);
      }
    }
    book = lib.read(content, {
      type: plain ? 'string' : 'array',
      sheets: 0,
      cellFormula: false,
      cellHTML: false,
      sheetRows: 2501,
      raw: true,
    });
    const sheet = book.Sheets[book.SheetNames[0]];
    if (!sheet?.['!ref']) throw Error();
    let range = lib.utils.decode_range(sheet['!ref']);
    range.s.r = range.s.c = 0;
    range.e.c = Math.min(25, range.e.c); // Eight ordinary columns, plus optional XLSX image chunks.
    // Do not silently drop names or questions after a large block of empty cells.
    if (range.e.r > 2499 || (sheet['!fullref'] && lib.utils.decode_range(sheet['!fullref']).e.r > 2499))
      throw new RangeError('首张工作表超过 2,500 行，请删除空白行或拆分后导入。');
    return lib.utils.sheet_to_json(sheet, { header: 1, range, raw: false, defval: '', blankrows: true });
  } catch (e) {
    if (e instanceof RangeError && e.message.startsWith('首张工作表')) throw e;
    throw Error('无法读取首张工作表。请确认格式正确，或另存为 UTF-8 CSV。');
  }
}
export function downloadCsv(name, lines) {
  const encode = (x) => {
    let value = String(x ?? '');
    // Signed decimals are valid answers. Keep escaping everything that could be a formula.
    if (!/^[+-](?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) value = value.replace(/^(\s*[=+@-])/, "'$1");
    return '"' + value.replaceAll('"', '""') + '"';
  };
  const data = '\ufeff' + lines.map((line) => line.map(encode).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export const sample = [
  ['题目', '正确答案', '干扰项1', '干扰项2', '干扰项3', '解析', '题型'],
  ['6 × 7 = ?', '42', '36', '48', '49', '六七四十二。', '单选题'],
  ['地球绕太阳公转。', '正确', '错误', '', '', '地球公转一圈约一年。', '判断题'],
  [
    '小荷才露尖尖角，下一句是什么？',
    '早有蜻蜓立上头',
    '映日荷花别样红',
    '飞入菜花无处寻',
    '',
    '出自杨万里《小池》。',
    '单选题',
  ],
];
// A roster may have an extra title row or columns before the student name.
// Never guess an ID from a labelled class, seat, or telephone column.
export function rosterHeader(lines) {
  for (let i=0;i<Math.min(3,lines.length);i++) {
    const cells = lines[i].map(headerText);
    const name = cells.findIndex(v=>/^(?:学生姓名|学生名字|姓名|昵称|学生)$/.test(v));
    const id = cells.findIndex(v=>/^(?:学生学号|学号|学生编号|学生ID)$/i.test(v));
    if (/^(?:题目|题干|问题)$/.test(cells[0]) && /^(?:答案|正确答案|正解)$/.test(cells[1])) return null;
    const extra=cells.some(v=>/^(?:序号|班级|组名|年级|投屏组号|组内编号|性别|电话|手机|联系电话)$/.test(v));
    if (name<0 || (name>0 && id<0 && !extra)) continue;
    if (id<0 && cells.some(v=>/^(?:答案|正解|题型)$/.test(v))) return null;
    return {header:i,name,id:id<0 && name===0 && !cells.slice(1).some(Boolean) ? 1 : id};
  }
  return null;
}
export function splitRoster(lines, n = 4, random = Math.random) {
  const names = [], studentIds=[];
  let seen = new Set(),
    duplicate = 0,
    skipped = 0, empty = 0, invalid = 0;
  if (!Number.isInteger(n) || n < 2 || n > 12) throw Error('分组数量需要在 2 至 12 组之间');
  const layout = rosterHeader(lines);
  if (!layout && questionHeader(lines))
    throw Error('这是题目表格，请在「导入题库」中选择此文件。');
  for (const [i, line] of lines.entries()) {
    if (layout && i<=layout.header) continue;
    const name = val(line[layout?.name ?? 0]),
      id = val(line[layout?.id ?? 1]);
    if (!name) { empty++; continue; }
    if (/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/u.test(name)) { invalid++; skipped++; continue; }
    if (name.length > 24) {
      skipped++;
      continue;
    }
    let key = name + '\n' + id;
    if (seen.has(key)) {
      duplicate++;
      continue;
    }
    names.push(name);studentIds.push(id);
    seen.add(key);
  }
  if (names.length < n) throw Error(`识别出 ${names.length} 位学生，请减少分组数量或检查表格。`);
  if (names.length > 240) throw Error('本次最多导入 240 人，请按班级拆分。');
  const disambiguate = new Map(),
    used = new Set(names);
  for (let i = 0; i < names.length; i++) {
    const v = names[i],
      idx = (disambiguate.get(v) || 0) + 1;
    let suffix = idx;
    if (idx > 1) {
      while (used.has(v + '·' + suffix)) suffix++;
      names[i] = v + '·' + suffix;
      used.add(names[i]);
    }
    disambiguate.set(v, suffix);
  }
  const numbers=names.flatMap((name,i)=>studentIds[i]?[[name,studentIds[i]]]:[]);
  for (let i = names.length - 1; random && i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [names[i], names[j]] = [names[j], names[i]];
  }
  const groups = Array.from({ length: n }, () => []);
  names.forEach((name, i) => groups[i % n].push(name));
  return { groups, duplicate, skipped, empty, invalid, numbers };
}
