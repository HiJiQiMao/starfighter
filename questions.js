import schema from './desktop/question-schema.cjs';
export const {labels, kindOf, parts, imageType, maximumImage} = schema;
const keyboardKinds = new Set(['number','spell']);
const tokenKinds = new Set(['multi','order']);
export const requiresInput = row => keyboardKinds.has(kindOf(row)) || tokenKinds.has(kindOf(row));
export const answerText = row => tokenKinds.has(kindOf(row)) ? schema.parts(row[1]).join(kindOf(row)==='order'?' → ':'、') : row[1];
export const studentText = (row,raw) => raw==null ? null : tokenKinds.has(kindOf(row)) ? String(raw).split('|').join(kindOf(row)==='order'?' → ':'、') : String(raw);
// Project the simple numeric expressions used by the mixed worksheet as plain
// text. The editor, saved data and exported questions keep the source notation.
export function promptText(value) {
  return value.replace(/\\sqrt\{(\d+(?:\.\d+)?)\}/g,'√$1')
    .replace(/\\frac\{(\d+)\}\{(\d+)\}/g,'$1⁄$2');
}
// Formatting differences do not make two prompts distinct for a redraw or a duel.
export const promptKey = item => promptText(item.row[0]).normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
export function canFly(row){
  return !row[7] && !requiresInput(row) && !/[\r\n]/.test(row[0]) && row[0].length<=38 && row.slice(1,5).every(v=>!v || (v.length<=12 && !/[\r\n]/.test(v)));
}
function shuffled(list,random){
  for(let i=list.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [list[i],list[j]]=[list[j],list[i]];
  }
  return list;
}
// The first six fields, legacy shuffle order and option numbers stay unchanged.
// Typed answers are canonical strings. A null response always means no submission.
export function makeQuestion(q,full=true,random=Math.random){
  const r=q.row,kind=kindOf(r);
  const question={q,kind,list:[],right:null,typed:false};
  if(keyboardKinds.has(kind)){
    question.typed=true;
    question.right=kind==='number'?schema.decimal(r[1]):schema.word(r[1]);
  }else if(tokenKinds.has(kind)){
    const answers=schema.parts(r[1]), pool=answers.concat(r.slice(2,5).filter(Boolean));
    question.typed=true;
    question.list=shuffled(pool,random);
    if(kind==='order' && pool.join('|')===r[1])pool.push(pool.shift());
    question.right=(kind==='multi'?answers.sort():answers).join('|');
  }else{
    const bad=shuffled([...new Set(r.slice(2,5).filter(v=>v && v!==r[1]))],random);
    if(!bad.length)throw Error('题目缺少干扰项');
    question.list=shuffled([r[1],...bad.slice(0,full?3:1)],random);
    question.right=question.list.indexOf(r[1]);
  }
  return question;
}
export function canonical(question,value){
  if(!question || value==null)return null;
  if(!question.typed)return Number.isInteger(value) && value>=0 && value<question.list.length ? value : null;
  if(question.kind==='number')return schema.decimal(value);
  if(question.kind==='spell')return schema.word(value);
  const list=question.list;
  const items=Array.isArray(value)?value.map(i=>Number.isInteger(i)?list[i]:null):typeof value==='string' && value.length<=293?value.split('|'):[];
  if(!items.length || (Array.isArray(value) && new Set(value).size!==value.length))return null;
  if(question.kind==='order' && items.length!==list.length)return null;
  // Equal numbers on different tiles are distinct choices. Consume each tile once.
  const remaining=list.slice();
  for(const item of items){
    const index=remaining.indexOf(item);
    if(index<0)return null;
    remaining.splice(index,1);
  }
  return (question.kind==='multi'?items.sort():items).join('|');
}
export function selectedValue(q,answer){
  if(answer==null)return null;
  if(!q.typed)return q.list[answer]??null;
  // Correct values are reported with the teacher's spelling and original token order.
  return answer===q.right ? q.q.row[1] : answer;
}
export function validRecordedWrong(row,value){
  if(typeof value!=='string' || !value)return false;
  if(!requiresInput(row))return row.slice(2,5).includes(value);
  const q=makeQuestion({row},true,()=>0);
  return canonical(q,value)===value && value!==q.right;
}
export function questionTable(rows,excel=false){
  const typed=rows.some(row=>row[6] || row[7]);
  const images=rows.some(row=>row[7]);
  const header=['题目','正确答案','干扰项1','干扰项2','干扰项3','解析'];
  if(typed)header.push('题型');
  if(images)header.push('离线配图');
  const result=[header];
  for(const row of rows){
    const out=Array.from({length:6},(_,i)=>row[i]||'');
    if(typed)out.push(labels[kindOf(row)]);
    if(images){
      const src=row[7]||'';
      if(excel && src.length>30000){
        // XLSX cells max out at 32,767 characters. Preserve the original image bytes.
        const chunks=Math.ceil(src.length/30000);
        out.push(`SFIMG1:${chunks}`);
        for(let j=0;j<chunks;j++)out.push(src.slice(j*30000,(j+1)*30000));
        while(header.length<out.length) header.push('配图续列 '+(header.length-7));
      }else out.push(src);
    }
    result.push(out);
  }
  return result;
}
export function rawQuestionRows(data){
  const src=Array.isArray(data)?data:data?.rows ?? data?.questions;
  if(!Array.isArray(src) || !src.length || src.length>2499)throw Error('请使用题库课件或含 1 至 2,499 道题的数组');
  return src.map((row,i)=>{
    if(Array.isArray(row))return row;
    if(!row || typeof row!=='object')throw Error('第 '+(i+1)+' 题格式有误');
    const prompt=row.question??row.prompt??row.题干??row.题目;
    const answer=row.answer??row.正确答案??row.答案;
    const correct=Array.isArray(answer)?answer.map(String):[String(answer??'')];
    const options=row.distractors??row.wrong??row.options??row.干扰项??[];
    if(!Array.isArray(options))throw Error('第 '+(i+1)+' 题的选项请使用数组');
    const distractors=options.map(String).filter(x=>!correct.includes(x));
    if(distractors.length>3)throw Error('每题最多 3 个干扰项');
    return [prompt,correct.join('|'),distractors[0],distractors[1],distractors[2],row.explanation??row.解析,row.type??row.题型,row.image??row.配图];
  });
}
