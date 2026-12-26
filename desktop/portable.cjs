'use strict';
const fs=require('node:fs'),path=require('node:path');
const schema=require('./question-schema.cjs');
const fleet=require('./hangar-schema.cjs');
const maxBytes=32*1024*1024;
function validateBanks(text) {
  if (typeof text!=='string' || Buffer.byteLength(text)>maxBytes) throw Error('题库过大');
  const data=JSON.parse(text);
  if(data?.format!=='starfighter.banks'||data.version!==1||!Array.isArray(data.banks)||data.banks.length>100||
      Object.keys(data).length!==3)throw Error('题库文件格式错误');
  for(const item of data.banks){
    if(typeof item?.name!=='string'||!item.name.trim()||item.name.length>48||Object.keys(item).length!==2||
       !Array.isArray(item.rows)||!item.rows.length||item.rows.length>2499)throw Error('题库无效');
    for(const row of item.rows){
      if(!schema.storedRow(row))throw Error('题目格式错误');
    }
  }
}
function validateClasses(text){
  if(typeof text!=='string'||Buffer.byteLength(text)>maxBytes)throw Error('班级文件过大');
  const data=JSON.parse(text);
  if(data?.format!=='starfighter.classes'||data.version!==1||Object.keys(data).length!==3||
     !Array.isArray(data.classes)||data.classes.length>100)throw Error('班级文件格式错误');
  const valid=(s,n)=>typeof s==='string'&&s.trim()&&s.length<=n&&!/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/.test(s);
  const classIds=new Set();
  for(const item of data.classes){
    if(!valid(item?.title,32)||Object.keys(item).length!==(Object.hasOwn(item,'hangar')?4:3)||!Array.isArray(item.names)||
       !Array.isArray(item.groups)||item.names.length!==item.groups.length||item.names.length<2||item.names.length>12||
       item.names.some(n=>!valid(n,12))||item.groups.some(g=>!Array.isArray(g)||!g.length||g.length>240||g.some(n=>!valid(n,32)))||
       item.groups.flat().length>240 || new Set(item.groups.flat()).size!==item.groups.flat().length)throw Error('分组无效');
    if(Object.hasOwn(item,'hangar')){
      if(!fleet.validHangar(item.hangar,item.groups)||classIds.has(item.hangar.uid))throw Error('学生机库无效');
      classIds.add(item.hangar.uid);
    }
  }
}
function createStore(folder,classes=false){
  const name=classes?'随身班级':'随身题库';
  const validate=classes?validateClasses:validateBanks;
  const file=path.join(folder,name+'.json');
  let previous=null;
  function readFile(){
    try{
      const info=fs.lstatSync(file);
      if(!info.isFile() || info.size>maxBytes)throw Error('题库文件无效');
    }catch(e){if(e.code==='ENOENT')return '';throw e;}
    const text=fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'');
    validate(text);
    return text;
  }
  function write(target,text){
    const temp=target+'.'+process.pid+'.tmp';
    const fd=fs.openSync(temp,'wx');
    try{
      try{fs.writeFileSync(fd,text,'utf8');fs.fsyncSync(fd);}
      finally{fs.closeSync(fd);}
      fs.renameSync(temp,target);
    }catch(e){try{fs.unlinkSync(temp);}catch{}throw e;}
  }
  return {
    read(){previous=null;previous=readFile();return previous;},
    save(text){
      validate(text);
      if(previous===null || previous!==readFile())return false;
      fs.mkdirSync(folder,{recursive:true});
      if(previous)write(path.join(folder,name+'.备份.json'),previous);
      write(file,text);
      previous=text;
      return true;
    }
  };
}
module.exports={createStore};
