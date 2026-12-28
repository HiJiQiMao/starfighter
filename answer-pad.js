import { canonical, selectedValue, studentText } from './questions.js';
const keys={
  number:[['1','2','3','4','5','6'],['7','8','9','0','.','−']],
  spell:['QWERTYUIOP','ASDFGHJKL',"ZXCVBNM'-"],
};
const hints={number:'输入数字，可带负号和小数点',spell:'拼出单词或短语，忽略大小写',multi:'选择所有正确项，再确认',order:'按顺序点选全部选项，再确认'};
function add(root,name,cls='',text=''){
  const node=document.createElement(name);
  if(cls)node.className=cls;
  if(text)node.textContent=text;
  root.append(node);
  return node;
}
const connect=(node,fn)=>{node.onclick=fn;};
export function createAnswerPad(root,question,{submit,bind=connect,side=0,name='',readOnly=false,numbered=false}={}) {
  const {list,kind,typed}=question, row=question.q.row;
  let disabled=readOnly, showing=false, locked=false;
  const tokens=[], options=[];
  const shortcut=i=>numbered?String(i+1):String.fromCharCode(65+i);
  const controls=[];
  let entry, preview, confirm, undo, reset, warning;
  const write=(parent,label,action,cls='')=>{
    const b=add(parent,'button',cls,label);
    b.type='button';controls.push(b);
    bind(b,()=>{if(!disabled && !b.disabled && b.isConnected)action();});
    return b;
  };
  root.replaceChildren();root.classList.add('answerPad');
  root.dataset.kind=kind;root.dataset.pad=side;
  root.setAttribute('role','group');
  root.setAttribute('aria-label',name+'作答区');
  function token(index){
    if(disabled || !Number.isInteger(index) || index<0 || index>=list.length)return;
    if(!typed){submit(index);return;}
    const i=tokens.indexOf(index);
    if(i>=0)tokens.splice(i,1);else tokens.push(index);
    refresh();
  }
  function insert(value){
    if(disabled || !entry)return;
    const start=entry.selectionStart??entry.value.length, end=entry.selectionEnd??start;
    if(entry.value.length+value.length-(end-start)>48)return;
    entry.setRangeText(value,start,end,'end');refresh();
  }
  function backspace(){
    if(disabled)return;
    if(entry){
      const i=entry.selectionStart,j=entry.selectionEnd;
      const n=entry.value.codePointAt(i-2)>65535?2:1;
      entry.setRangeText('',i===j?Math.max(0,i-n):i,j,'end');
    }else tokens.pop();
    refresh();
  }
  const current=()=>canonical(question,entry?entry.value:tokens);
  function commit(){
    if(disabled || !typed)return;
    const answer=current();
    if(answer===null){warning.textContent=kind==='order'?'请排完所有选项':kind==='number'?'请输入有效数字':'请先完成作答';return;}
    submit(answer);
  }
  function refresh(){
    if(!typed)return;
    warning.textContent='';
    if(preview){
      preview.textContent=tokens.length?tokens.map(i=>list[i]).join(kind==='order'?' → ':'、'):hints[kind];
      preview.classList.toggle('hasTokens',!!tokens.length);
      preview.scrollTop=preview.scrollHeight;
      for(let i=0;i<options.length;i++){
        const pos=tokens.indexOf(i);
        options[i].setAttribute('aria-pressed',String(pos>=0));
        options[i].firstElementChild.textContent=pos<0?shortcut(i):kind==='order'?String(pos+1):'✓';
      }
    }
    const empty=entry?!entry.value:!tokens.length;
    undo.disabled=reset.disabled=disabled||empty;
    confirm.disabled=disabled || current()===null;
    if(entry?.value && !current() && kind==='number')warning.textContent='请填写整数或小数';
  }
  if(keys[kind]){
    entry=add(root,'input','padField');entry.type='text';entry.maxLength=48;
    entry.placeholder=hints[kind];entry.autocomplete='off';entry.spellcheck=false;
    entry.setAttribute('aria-label',name+' '+hints[kind]);
    entry.setAttribute('autocorrect','off');entry.setAttribute('autocapitalize','none');
    entry.inputMode=kind==='spell' && /[^a-z '’\-]/i.test(row[1])?'text':'none';
    entry.addEventListener('input',refresh);
    entry.addEventListener('keydown',e=>{
      if(e.key==='Escape')return;
      e.stopPropagation();
      if(e.key==='Enter' && !e.isComposing){e.preventDefault();if(!e.repeat)commit();}
    });
    controls.push(entry);
    const keyboard=add(root,'div','padKeyboard');
    for(const codes of keys[kind]){
      const line=add(keyboard,'div','padRow');
      for(const key of codes){
        const ch=key==='−'?'-':key;
        const b=write(line,key,()=>insert(ch));b.dataset.letter=ch;
      }
    }
  }else{
    if(typed){
      preview=add(root,'output','padPreview');preview.setAttribute('aria-live','polite');
    }
    const zone=add(root,'div','padOptions');
    for(const [i,value] of list.entries()){
      const b=write(zone,'',()=>token(i));
      b.dataset.token=i;
      add(b,'kbd','',shortcut(i));add(b,'span','',value);
      b.setAttribute('aria-label',name+' '+(i+1)+' '+value);
      options.push(b);
    }
  }
  if(typed){
    const actions=add(root,'div','padActions');
    if(kind==='spell')write(actions,'空格',()=>insert(' ')).dataset.letter=' ';
    undo=write(actions,entry?'退格':'撤回',backspace);undo.dataset.undo='';
    reset=write(actions,'清空',()=>{if(entry)entry.value='';tokens.length=0;refresh();});reset.dataset.reset='';
    confirm=write(actions,'确认',commit,'padCommit');confirm.dataset.submit=String(side);
    warning=add(root,'small','padWarning');warning.setAttribute('role','status');
    refresh();
  }
  function lock(blocked,answer=null,reveal=false){
    if(readOnly)blocked=true;
    if(showing===reveal && locked===(answer!==null) && disabled===blocked && root.dataset.ready)return;
    disabled=blocked;showing=reveal;locked=answer!==null;root.dataset.ready='true';
    root.classList.toggle('submitted',locked && !reveal);
    for(const node of controls)node.disabled=disabled;
    if(!blocked)refresh();
    if(!locked && !reveal)root.querySelector('.padResult')?.remove();
    if(locked || reveal){
      let display=root.querySelector('.padResult') || add(root,'div','padResult');
      const choice=studentText(row,selectedValue(question,answer));
      display.textContent=!reveal?'已提交　·　等待揭晓':choice?`作答　${choice}`:'未提交';
      display.classList.toggle('pass',reveal && answer===question.right);
      display.classList.toggle('miss',reveal && answer!==question.right);
    }
  }
  function key(e){
    if(disabled || e.altKey || e.ctrlKey || e.metaKey || e.isComposing || e.code==='Escape')return false;
    if(e.key==='Enter' || e.code==='NumpadEnter'){if(!e.repeat)commit();}
    else if(e.key==='Backspace')backspace();
    else if(entry && e.key?.length===1 && (kind==='spell'||/^[0-9.\-+]$/.test(e.key))){if(!e.repeat)insert(e.key);}
    else if(!entry && (/^[1-6]$/.test(e.key) || /^(Digit|Numpad)[1-6]$/.test(e.code))){if(!e.repeat)token(Number(e.code?.at(-1)||e.key)-1);}
    else return false;
    e.preventDefault();return true;
  }
  lock(disabled);
  function rename(next){
    name=next;
    root.setAttribute('aria-label',name+'作答区');
    if(entry)entry.setAttribute('aria-label',name+' '+hints[kind]);
    for(let i=0;i<options.length;i++)options[i].setAttribute('aria-label',name+' '+(i+1)+' '+list[i]);
  }
  return {lock,key,token,commit,root,rename};
}
export function setFigure(node,src) {
  if(!src){if(!node.hidden)node.src='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';node.hidden=true;return;}
  node.hidden=false;
  node.src=src;
}
