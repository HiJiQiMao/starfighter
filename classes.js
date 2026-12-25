import { cleanName, validateTeams } from './lesson.js';

const key = 'nova.sunchase4.savedClasses.v1';
const bridge = globalThis.starfighterClasses;

function check(item) {
  const title = cleanName(item?.title, 32);
  const {names, groups} = item;
  if (!Array.isArray(groups) || groups.length<2 || groups.length>12 ||
      groups.some(g=> !Array.isArray(g) || g.length>240)) throw Error('班级需要 2 至 12 组。');
  validateTeams(names,groups,groups.length);
  if (names.some(n=>/[,，、]/.test(n))) throw Error('组名中不能有分隔符。');
  return { title, names:names.map(n=>n.trim()), groups:groups.map(g=>g.map(n=>n.trim())) };
}

export function parseClasses(data) {
  if (!['starfighter.classes','starfighter.banks'].includes(data?.format) || data.version!==1 ||
      !Array.isArray(data.classes) || data.classes.length>100) throw Error('请选择带有班级的战机 JSON 或 HTML。');
  const items=data.classes.map(check);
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
      if (previous) items=parseClasses(JSON.parse(previous));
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
  return {
    get items(){return items;},
    get note(){return error || (course?'独立课件仅保留本页修改，请导出班级或重新下载含名单的 HTML。':
      bridge?'保存到 游戏文件 / 课堂数据 / 随身班级.json，含姓名。':'保存班级会在此浏览器保留姓名。公共电脑请只点「使用分组」。');},
    save(current,data) {
      const item=check(data);
      if(items.some(c=>c!==current && c.title===item.title)) throw Error('已有同名班级，请换个名称或选中原班级。');
      commit(items.includes(current) ? items.map(c=>c===current?item:c) : [...items,item]);
      return item;
    },
    remove(current){commit(items.filter(c=>c!==current));},
    append(data) {
      const added=parseClasses(data);
      if (!added.length) throw Error('文件中没有已保存的班级。');
      const next=items.slice();
      for(const item of added) {
        const name=item.title;
        for(let n=2;next.some(c=>c.title===item.title);n++) item.title=name.slice(0,25)+' ('+n+')';
        next.push(item);
      }
      commit(next);
      return added;
    },
    serialize:()=>serialize(items),
    clear(){if(course) items=[];},
  };
}
