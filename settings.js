// Bind one editor to one explicit scope. Classroom data stays with its plan.
import { answerLimit, timingDefaults, timingFields, timingFor, validSeconds } from './timing.js';
const byId = id => document.getElementById(id);
const modes = { solo: '单人', pair: '双人', team: '分组', lesson: '教师课堂' };
export function restoreTimings(stored, legacyDelay) {
  const initial = answerLimit(legacyDelay);
  const result = {};
  for (const scope of Object.keys(modes)) {
    const saved = stored?.[scope];
    const timing = timingFor(scope, saved);
    if (scope !== 'lesson') timing.delay = answerLimit(saved?.delay, initial);
    else if (saved?.useDefault === true) Object.assign(timing, { useDefault:true,
      delay:answerLimit(saved.delay), lecture:saved.lecture === true, original:saved.original !== false });
    result[scope] = timing;
  }
  return result;
}
// Keep transient text out of both the lesson and device preferences. An IME may
// produce several input events before the last character has been committed.
export function numberDraft(raw, decimal = false) {
  const text = raw.trim().replace(/[０-９]/g, c => String(c.charCodeAt(0)-0xff10)).replace(/[。．，,]/g,'.');
  const pattern = decimal ? /^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/ : /^\d+$/;
  return text.length <= 20 && pattern.test(text) ? Number(text) : NaN;
}
export function numericEditor(input, { current, valid, preview, apply, decimal = false }) {
  let dirty = false, composing = false, firstClick = false;
  const read = () => numberDraft(input.value, decimal);
  function check() {
    dirty = true;
    const n = read(), ok = valid(n);
    const partial = !input.value.trim() || (decimal && /^[.。．，,]$/.test(input.value.trim()));
    input.setAttribute('aria-invalid',String(!ok && !partial));
    preview(ok ? n : null, partial);
  }
  function finish(undo = false) {
    if (!dirty) return;
    const n = read(), before = current(), ok = !undo && valid(n);
    dirty = false;
    input.value = String(ok ? n : before);
    input.removeAttribute('aria-invalid');
    if (ok && n !== before) apply(n);
    else preview(before, false, !ok && !undo);
  }
  input.addEventListener('pointerdown', e => {
    firstClick = e.button === 0 && document.activeElement !== input && !e.shiftKey;
  });
  input.addEventListener('click', () => {
    if (firstClick && input.selectionStart === input.selectionEnd) input.select();
    firstClick = false;
  });
  input.onfocus = () => { if (!firstClick) input.select(); };
  input.addEventListener('compositionstart', () => { composing = true; });
  input.addEventListener('compositionend', () => {
    composing = false;
    if (document.activeElement === input) check();
  });
  input.oninput = e => { if (!e.isComposing && !composing) check(); };
  input.onblur = () => {
    firstClick = false;
    if (composing) dirty = true;
    composing = false;
    finish();
  };
  input.onkeydown = e => {
    if (e.isComposing || composing || e.keyCode === 229) { e.stopPropagation(); return; }
    if (e.key !== 'Enter' && !(dirty && e.key === 'Escape')) return;
    e.preventDefault(); e.stopPropagation();
    finish(e.key === 'Escape');
  };
}
function seconds(key, value) {
  const [title,min,max] = timingFields[key];
  return `<label class="paceField" data-time-row="${key}"><span>${title}</span><small id="hint-${key}">${min}–${max}${key==='delay'?' 整秒':' 秒'}</small><span class="seconds"><input type="text" autocomplete="off" spellcheck="false" enterkeyhint="done" data-seconds="${key}" id="pace-${key}" value="${value}" data-min="${min}" data-max="${max}" inputmode="${key==='delay'?'numeric':'decimal'}" aria-label="${title}（秒）" aria-describedby="hint-${key} paceError"><i>秒</i></span></label>`;
}
const flag = (id,title,enabled) => `<label class="switch"><input type="checkbox" id="${id}" ${enabled?'checked':''}>${title}</label>`;
// A shared board colour, independent solo/pair controls and no saved classroom data.
export function readingDefaults(read) {
  const options = scope => {
    const mode=read(scope+'Answer.v1') === 'fly' ? 'fly' : 'choice';
    const saved=read(scope+'ReadPause.v1');
    return {mode, pause:typeof saved==='boolean' ? saved : mode!=='fly', explicitPause:typeof saved==='boolean'};
  };
  const tone=read('boardTone.v1');
  return { solo:options('solo'), pair:options('pair'), tone:['light','night'].includes(tone) ? tone : 'glass' };
}
export function answerSelector(reading,scope='solo',inFlight=false) {
  const prefs = reading[scope];
  const choices = (attr,values,selected) => `<div class="choiceSwitch">${values.map(([k,name])=>`<button type="button" ${attr}="${k}" aria-pressed="${k===selected}">${name}</button>`).join('')}</div>`;
  return `<div class="readPrefs" data-scope="${scope}" data-mode="${prefs?.mode || 'choice'}">
    ${prefs && !inFlight?`<div class="answerSetting" role="group" aria-label="${modes[scope]}答题方式"><strong>答题方式</strong>
    ${choices('data-answer-mode',[['choice','直接点选'],['fly','战机穿门']],prefs.mode)}</div>`:''}
    ${prefs?`<label class="readToggle"><input id="readPause" type="checkbox" ${prefs.pause?'checked':''}><span>读题时暂停飞行<small id="readHint"></small></span></label>`:''}
    <div class="answerSetting boardTone" role="group" aria-label="题板背景"><strong>题板背景</strong>
    ${choices('data-board-tone',[['glass','透明'],['light','浅色'],['night','深色']],reading.tone)}</div>
    </div>`;
}
export function bindAnswerSelector(set) {
  const root=document.querySelector('.readPrefs');
  if (!root) return;
  const scope=root.dataset.scope;
  const pause=root.querySelector('#readPause');
  const describe=()=>{
    if (!pause) return;
    const fly=root.dataset.mode==='fly';
    const hint=root.querySelector('#readHint');
    if (pause.checked) hint.textContent=fly ? '门固定，拖动后松手穿门' : '停飞读题，倒计时照常';
    else hint.textContent=fly ? '慢速飞行，滑动选道，到点自动穿门' : '慢速巡航，倒计时照常';
  };
  for(const key of ['answer-mode','board-tone']) {
    const buttons=root.querySelectorAll(`[data-${key}]`);
    for (const button of buttons) button.onclick=()=>{
      for (const node of buttons) node.setAttribute('aria-pressed',String(node===button));
      if (key==='answer-mode') root.dataset.mode=button.dataset.answerMode;
      set(scope, key==='answer-mode'?'mode':'tone',button.getAttribute('data-'+key));
      describe();
    };
  }
  if (pause) pause.onchange=()=>{set(scope,'pause',pause.checked);describe();};
  describe();
}
export function timingPanel({ scope, model, reading, setReading, persist, select, remember, hasDefault }) {
  const lesson = scope === 'lesson', solo = scope === 'solo';
  const node = byId('paceEditor');
  const fields = solo ? ['first','gap','delay'] : ['first','gap','delay','reveal'];
  node.innerHTML = `<div class="modeSelector" role="group" aria-label="调整哪种玩法">${Object.entries(modes).map(([k,v])=>`<button data-pace="${k}" aria-pressed="${scope===k}">${v}</button>`).join('')}</div>
    <div class="paceRail" aria-hidden="true"><span>起飞</span><i></i><span>作答</span><i></i><span>${solo?'获得反馈':'揭晓'}</span><i></i><span>下一题</span></div>
    <div class="timeFields">${fields.map(k=>seconds(k,model[k])).join('')}${solo?'<div class="paceNote">经典出击<br>星域远征</div>':''}</div>
    ${answerSelector(reading,scope)}
    <div class="paceActions">${lesson ? flag('paceManual','老师发题',model.manual) : ''}${!solo?flag('paceLecture',lesson?'老师揭晓':'手动继续',model.lecture):''}${!solo?flag('paceOriginal','保留原题选项',model.original):''}</div>
    <div class="paceStatus"><div class="paceReadout" id="paceReadout" role="status"></div><div id="paceError" role="alert"></div></div>
    <div class="paceOptions"><button class="plainKey" id="paceFast">${solo?'开局即答':'连续答题'}</button><button class="textKey" id="paceReset">恢复本模式节奏</button>${lesson?`<button class="textKey" id="defaultPace">设为新课默认</button><button class="textKey" id="clearDefaultPace" ${hasDefault?'':'hidden'}>取消新课默认</button>`:''}</div>
    <small class="scopeInfo">${lesson?'当前备课已同步。设为新课默认后，本机会记住时间和开关。导出配置也能带走这些设置。':reading[scope]?'滑动选道，点门或点答案可提前穿过。长题、图片和复杂题使用固定题板。':'本模式时间单独保存。手动继续和保留原题选项由双人、分组共用。'}</small>`;
  bindAnswerSelector(setReading);
  const error = byId('paceError');
  const controls = [...node.querySelectorAll('[data-seconds]')];
  function refresh(value = model) {
    const {first, gap, delay, reveal, lecture, manual} = value;
    if (!solo) {
      byId('pace-reveal').disabled = lecture;
      node.querySelector('[data-time-row=reveal]').classList.toggle('manualRow',lecture);
    }
    const start = first ? `先飞 ${first} 秒` : '起飞即出题';
    const between = gap ? `再飞 ${gap} 秒出下一题` : '直接出下一题';
    const ending = solo ? '' : lecture ? lesson ? '老师揭晓并点按继续，' : '点按继续，' : `揭晓 ${reveal} 秒，`;
    if (manual) {
      const wait = first || gap ? `首题前最多飞 ${first} 秒，题间最多飞 ${gap} 秒，之后停表等老师。` : '起飞和换题时直接停表等老师。';
      byId('paceReadout').textContent = `${wait}按回车或点「立即出题」，每题 ${delay} 秒。${lecture?'答案也由老师揭晓。':`自动揭晓 ${reveal} 秒。`}`;
    } else byId('paceReadout').textContent = `${start}，每题最多 ${delay} 秒。${ending}${between}。`;
  }
  function commit() {
    error.textContent = persist(model) === false ? '浏览器未能保存偏好，本页仍然生效。' : '';
    refresh();
  }
  for (const input of controls) {
    const key = input.dataset.seconds;
    const [title,min,max] = timingFields[key];
    numericEditor(input, {
      current:() => model[key], decimal:key !== 'delay', valid:n => validSeconds(key,n),
      preview(n,partial,restored) {
        const hint = `${title}请填 ${min} 至 ${max} 秒，${key==='delay'?'只用整数':'最多两位小数'}。`;
        error.textContent = restored ? `已恢复为 ${model[key]} 秒。${hint}` : n == null && !partial ? hint : '';
        refresh(n == null ? model : {...model,[key]:n});
      },
      apply(n) { model[key] = n; commit(); },
    });
  }
  for (const [id,key] of [['paceManual','manual'],['paceLecture','lecture'],['paceOriginal','original']]) {
    const input = byId(id);
    if (input) input.onchange = () => { model[key] = input.checked; commit(); };
  }
  function replace(values) {
    Object.assign(model,values);
    for (const input of controls) {
      input.value = model[input.dataset.seconds];
      input.removeAttribute('aria-invalid');
    }
    if (lesson) byId('paceManual').checked = model.manual;
    commit();
  }
  if (lesson) {
    const clear = byId('clearDefaultPace');
    function rememberDefault(value) {
      const ok = remember(value);
      clear.hidden = !value;
      if (!value) byId('defaultPace').focus({preventScroll:true});
      error.textContent = !ok ? '浏览器未能保存，仅本页有效。' : value ? '已记住本机新课的时间和开关。' : '已取消，新建课堂将恢复初始设置。当前备课不变。';
      if (error.getBoundingClientRect().top < byId('body').getBoundingClientRect().top) error.scrollIntoView({block:'nearest'});
    }
    byId('defaultPace').onclick = () => rememberDefault(model);
    clear.onclick = () => rememberDefault(null);
  }
  byId('paceFast').onclick = () => replace({ first:0, gap:solo?model.gap:0, ...(lesson?{manual:false}:{}) });
  byId('paceReset').onclick = () => replace({ ...timingDefaults[scope], delay:model.defaultDelay });
  for (const button of node.querySelectorAll('[data-pace]')) button.onclick = () => {
    select(button.dataset.pace);
    node.querySelector('[aria-pressed=true]').focus({preventScroll:true});
  };
  refresh();
}
