import { bindHangar, bindings, validHangar, newId, copyPilot } from './fleet.js';
import { cleanName, validateTeams } from './lesson.js';

const key = 'nova.sunchase4.savedClasses.v1';
const bridge = globalThis.starfighterClasses;

function check(item,privateData=false) {
  const title = cleanName(item?.title, 32);
  const {names, groups} = item;
  if (!Array.isArray(groups) || groups.length<2 || groups.length>12 ||
      groups.some(g=> !Array.isArray(g) || g.length>240)) throw Error('班级需要 2 至 12 组。');
  validateTeams(names,groups,groups.length);
  if (names.some(n=>/[,，、]/.test(n))) throw Error('组名中不能有分隔符。');
  const out={ title, names:names.map(n=>n.trim()), groups:groups.map(g=>g.map(n=>n.trim())) };
  if(privateData && Object.hasOwn(item,'hangar')){
    if(!validHangar(item.hangar,out.groups))throw Error('学生机库有误，请使用完整备份。');
    out.hangar={...item.hangar,pilots:item.hangar.pilots.map(copyPilot)};
  }
  return out;
}

export function parseClasses(data,privateData=false) {
  if (!['starfighter.classes','starfighter.banks'].includes(data?.format) || data.version!==1 ||
      !Array.isArray(data.classes) || data.classes.length>100) throw Error('请选择带有班级的战机 JSON 或 HTML。');
  const items=data.classes.map(c=>check(c,privateData));
  const ids=items.filter(c=>c.hangar).map(c=>c.hangar.uid);
  if(new Set(ids).size!==ids.length)throw Error('班级身份重复，未写入数据。');
  if (new Set(items.map(item=>item.title)).size!==items.length) throw Error('文件中存在重名班级。');
  return items;
}

export function createClasses(course) {
  let items=[], previous='', error='';
  const read=()=>bridge ? bridge.read() : localStorage.getItem(key) || '';
  try {
    if (course) {
      const data=JSON.parse(course);
      if ('classes' in data) items=parseClasses(data);
    } else {
      previous=read();
      if (typeof previous!=='string') throw Error();
      if (previous) items=parseClasses(JSON.parse(previous),true);
    }
  } catch {
    error='无法读取原班级，已暂停写入。可临时分组或导出分组表。';
  }
  function serialize(next) {
    return JSON.stringify({format:'starfighter.classes',version:1,classes:next});
  }
  function commit(next) {
    if (error) throw Error(error);
    if (next.length>100) throw Error('最多保存 100 个班级。');
    if (!course) {
      const text=serialize(next);
      try {
        if (bridge) {
          if (!bridge.save(text)) throw Error();
        } else {
          if (read()!==previous) throw Error('另一窗口已修改班级，请先导出分组表并刷新。');
          if (next.length) localStorage.setItem(key,text);
          else localStorage.removeItem(key);
        }
      } catch(e) {
        if(e.message?.startsWith('另一窗口')) throw e;
        throw Error('班级未保存，请检查空间、文件权限或其他窗口的修改。');
      }
      previous=bridge || next.length ? text : '';
    }
    items=next;
  }
  const shared=()=>items.map(({title,names,groups})=>({title,names,groups}));
  function insert(added){
    if(!added.length)throw Error('文件中没有已保存的班级。');
    const next=items.slice();
    for(const item of added){
      const name=item.title;
      for(let n=2;next.some(c=>c.title===item.title);n++)item.title=name.slice(0,25)+' ('+n+')';
      if(item.hangar)item.hangar.uid=newId(); // imported backups are always independent classes
      next.push(item);
    }
    commit(next);
    return added;
  }
  return {
    get items(){return items;},
    get privateItems(){return items.filter(c=>!!c.hangar);},
    get standalone(){return !!course;},
    shared,
    get note(){return error || (course?'独立课件仅保留本页修改，请导出班级或重新下载含名单的 HTML。':
      bridge?'保存到 游戏文件 / 课堂数据 / 随身班级.json，含姓名。':'保存班级会在此浏览器保留姓名。公共电脑请只点「使用分组」。');},
    save(current,data) {
      if(current&&!items.includes(current))throw Error('班级已变化，请重新选择班级。');
      const item=check(data);
      const present=new Set(item.groups.flat());
      const ids=data.numbers??bindings(current).filter(([name])=>present.has(name));
      const hangar=bindHangar(current?.hangar,item.groups,ids);
      if(hangar)item.hangar=hangar;
      if(items.some(c=>c!==current && c.title===item.title)) throw Error('已有同名班级，请换个名称或选中原班级。');
      commit(items.includes(current) ? items.map(c=>c===current?item:c) : [...items,item]);
      return item;
    },
    remove(current){commit(items.filter(c=>c!==current));},
    append(data){return insert(parseClasses(data));},
    serialize:()=>serialize(shared()),
    backup(){return JSON.stringify({format:'starfighter.private-fleet',version:1,classes:items.filter(c=>!!c.hangar)});},
    restore(data){
      if(data?.format!=='starfighter.private-fleet'||data.version!==1)throw Error('请选择学生机库备份。');
      const added=parseClasses({...data,format:'starfighter.classes'},true);
      if(!added.every(c=>c.hangar))throw Error('备份缺少学号或机库。');
      return insert(added);
    },
    // Copy-on-write transactions preserve the entire class, including dormant pilots.
    // The existing compare-on-save protects both desktop and local browser storage.
    update(refs,change){
      if(!refs?.length)return;
      const next=items.slice(), changed=new Map(), edits=[];
      for(const ref of refs){
        const i=items.findIndex(item=>ref?.uid && item.hangar?.uid===ref.uid);
        if(i<0)throw Error('找不到绑定的班级，请重新选择。');
        if(!changed.has(i)){
          const hangar=items[i].hangar;
          next[i]={...items[i],hangar:{...hangar,pilots:hangar.pilots.slice()}};
          changed.set(i,new Map());
        }
        const cache=changed.get(i);
        if(!cache.has(ref.no)){
          const group=next[i].hangar.pilots,j=group.findIndex(p=>p.no===ref.no);
          if(j<0)throw Error('找不到当前学号，请重新选择。');
          group[j]=copyPilot(group[j]);cache.set(ref.no,group[j]);
        }
        edits.push(cache.get(ref.no));
      }
      change(edits);
      for(const i of changed.keys())if(!validHangar(next[i].hangar,next[i].groups))throw Error('学生机库数据不完整，未保存。');
      commit(next);
    },
    clear(){if(course) items=[];},
  };
}
