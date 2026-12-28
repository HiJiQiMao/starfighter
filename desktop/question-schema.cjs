'use strict';
// Browser and portable desktop storage share the exact same row schema. This file
// is bundled into the offline HTML by esbuild. It never accesses the DOM or disk.
const labels = Object.freeze({single:'单选题', judge:'判断题', number:'数字填空', multi:'多选题', order:'排序题', spell:'拼写题', image:'配图题'});
const aliases = new Map([
  ['single',/^(?:|单选题?|选择题?|单项选择题?|single)$/i],
  ['judge',/^(?:判断题?|判断正误|judge|boolean)$/i],
  ['number',/^(?:数字填空题?|数值填空题?|填空题?|数字题?|number|numeric)$/i],
  ['multi',/^(?:多选题?|多项选择题?|multi|multiple)$/i],
  ['order',/^(?:排序题?|顺序题?|order|sort)$/i],
  ['spell',/^(?:拼写题?|单词拼写题?|spell|spelling)$/i],
  ['image',/^(?:配图题?|图片题?|看图选择题?|image|picture)$/i],
]);
const booleans = [['是','否'],['正确','错误'],['对','错'],['√','×'],['✔','✘'],['✓','✗'],['TRUE','FALSE'],['true','false'],['True','False']];
const maximumImage = 512 * 1024;
function kindOf(row){
  const raw = row[6] || '';
  if (!raw && row[7]) return 'image';
  if (!raw) return 'single';
  for (const [kind, regex] of aliases) if (regex.test(raw)) return kind;
  return null;
}
function decimal(text) {
  // Work as decimal text. Long exact integers must not collapse to the same double.
  if(typeof text!=='string' || text.length>48) return null;
  const value=text.trim().normalize('NFKC').replace(/^−/,'-');
  if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) return null;
  const parts=value.replace(/^[+-]/,'').split('.');
  const integer=parts[0].replace(/^0+/,'') || '0';
  const fraction=(parts[1]||'').replace(/0+$/,'');
  const result=(value[0]==='-' && (integer!=='0' || fraction)?'-':'')+integer+(fraction?'.'+fraction:'');
  return result.length<=48?result:null;
}
function word(text){
  if(typeof text!=='string' || text.length>48) return null;
  const answer=text.trim().normalize('NFKC').replace(/’/g,"'").replace(/ +/g,' ').toLocaleLowerCase('en-US');
  return answer && answer.length<=48 && !/[\x00-\x1f\x7f]/.test(answer) ? answer : null;
}
const parts = text => text.split(/[|｜]/).map(x=>x.trim());
const check = (c, msg) => {if (!c) throw Error(msg);};
function imageType(src){
  if(typeof src!=='string' || src.length>maximumImage || src.length<42)return null;
  const header=/^data:image\/(png|jpeg|webp);base64,/.exec(src);
  if (!header) return null;
  const body=src.slice(header[0].length);
  if (body.length%4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(body)) return null;
  // Restrict classroom attachments to embedded raster images, including the file signature.
  let raw;
  try {raw=atob(body);} catch {return null;}
  const bytes=i=>raw.charCodeAt(i);
  const le=i=>bytes(i)+256*bytes(i+1)+65536*bytes(i+2);
  const be=i=>bytes(i)*256+bytes(i+1);
  let w=0,h=0;
  if(header[1]==='png' && raw.startsWith('\x89PNG\r\n\x1a\n') && raw.slice(12,16)==='IHDR' && raw.slice(-8,-4)==='IEND'){
    w=be(16)*65536+be(18);h=be(20)*65536+be(22);
  }else if(header[1]==='jpeg' && raw.startsWith('\xff\xd8\xff') && raw.endsWith('\xff\xd9')){
    for(let i=2;i+9<raw.length && bytes(i)===255;){
      const marker=bytes(i+1), size=be(i+2);
      if(marker===255){i++;continue;}
      if(size<2 || marker===0xda || marker===0xd9)break;
      if([0xc0,0xc1,0xc2,0xc3,0xc9,0xca].includes(marker)){h=be(i+5);w=be(i+7);break;}
      i+=2+size;
    }
  }else if(header[1]==='webp' && raw.startsWith('RIFF') && raw.slice(8,12)==='WEBP'){
    const codec=raw.slice(12,16);
    if(codec==='VP8X' && !(bytes(20)&2)){ w=le(24)+1;h=le(27)+1; }
    if(codec==='VP8 '){w=le(26)&16383;h=le(28)&16383;}
    if(codec==='VP8L' && bytes(20)===47){w=(le(21)&16383)+1;h=((le(22)>>6)&16383)+1;}
  }
  return w>0 && h>0 && w<=8192 && h<=8192 && w*h<=16777216 ? header[1] : null;
}
function normalizeQuestion(cells) {
  let [q,answer,b,c,d,ex,tag,src]=Array.from({length:8},(_,i)=>String(cells[i]??'').trim());
  const kind=kindOf([null,null,null,null,null,null,tag,src]);
  check(kind,'不认识这个题型，请使用单选、判断、数字填空、多选、排序、拼写或配图');
  check(q && answer,'缺少题干或正确答案');
  check(q.length<=120,'题干限 120 字');
  check(!src || imageType(src),'配图须为离线 PNG、JPEG 或 WebP，编码后不超过 512 KiB，最多 1600 万像素');
  check(kind!=='image' || src,'请附上题目图片');
  let wrong=[...new Set([b,c,d].filter(x=>x && x!==answer))];
  if(kind==='multi' || kind==='order'){
    const items=parts(answer);
    const max=kind==='multi'?4:6;
    const distinct=new Set(items).size;
    check(items.length>=2 && items.length<=max && items.every(x=>x && x.length<=48),
      `请用 | 隔开 2 至 ${max} 个答案，每项最多 48 字`);
    check(kind==='order' ? distinct>=2 : distinct===items.length,
      kind==='order'?'排序题至少需要两种不同的选项':'多选题答案不能重复');
    if(kind==='multi'){
      check(wrong.length>0 && wrong.length+items.length<=6,'多选题要有干扰项，合计不超过 6 项');
      check(wrong.every(x=>!items.includes(x) && !/[|｜]/.test(x)),'干扰项不能包含答案或分隔符');
    }else check(!b && !c && !d,'排序题按正确顺序填写答案，无需干扰项');
    answer=items.join('|');
  }else{
    check(answer.length<=48,'答案限 48 字');
    if(kind==='number' || kind==='spell'){
      check(!b && !c && !d,'数字填空与拼写题无需干扰项');
      check(kind==='number'?decimal(answer)!==null:!!word(answer),kind==='number'?'数字答案应为整数或小数，可带正负号':'拼写答案格式不正确');
    }else {
      if(kind==='judge'){
        const pair=booleans.find(p=>p.includes(answer));
        if(!wrong.length && pair)wrong=[pair.find(x=>x!==answer)];
        check(wrong.length===1,'判断题请使用正确 / 错误等一对答案');
      }
      check(wrong.length,'请至少填写一个不同的干扰项');
    }
  }
  check(wrong.every(x=>x.length<=48),'每个选项限 48 字');
  const row=[q,answer,wrong[0]||'',wrong[1]||'',wrong[2]||'',ex.slice(0,500)];
  if(kind!=='single' || src)row.push(labels[kind]);
  if(src)row.push(src);
  return row;
}
function storedRow(row){
  if(!Array.isArray(row) || row.length<3 || row.length>8 || row.some(v=>typeof v!=='string') || (row[5]?.length||0)>500)return false;
  try{normalizeQuestion(row);return true;}catch{return false;}
}
module.exports={labels, maximumImage, kindOf, decimal, word, parts, imageType, normalizeQuestion, storedRow};
