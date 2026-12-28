import { bindings, seatMap, policyFor } from './fleet.js';
import { editNumbers, rewardEditor } from './fleet-controls.js';
import { createAnswerPad } from './answer-pad.js';
import { answerText, studentText, questionTable, requiresInput, labels as questionLabels } from './questions.js';
import { numericEditor } from './settings.js';
import { timingFor, timingSummary } from './timing.js';
import { checkpoint, checkpointFormat, resumeCheckpoint } from './checkpoint.js';
import { splitRoster, worksheet, questionSheet, normalizeRows, sample, downloadCsv } from './bank.js';
import {
  blueprints, objectives, ranges, defaults, teamLabels, validateTeams, cleanName, estimate, fitLesson, maxRounds,
  checkPlan, newSeed, packLesson, unpackLesson, analyze, rate, mean, duration, missionText, bossSeconds, bossTime,
  skipReasons, outcomes, reviewCards, reviewProfile, reportLines, classHonors, attendance, LiveProgress,
} from './lesson.js';
const $ = id => document.getElementById(id),
  all = selector => [...document.querySelectorAll(selector)],
  esc = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;'),
  list = (entries, active) => entries.map(([key, label]) => `<option value="${esc(key)}" ${String(key) === String(active) ? 'selected' : ''}>${esc(label)}</option>`).join(''),
  heading = (n, text) => `<h3 class="courseTitle"><i>${n}</i>${text}</h3>`,
  chip = (id, name, extra = '') => `<button id="${id}" class="plainKey" ${extra}>${name}</button>`,
  number = (key, title, plan) => `<label>${title}<input type="text" inputmode="numeric" autocomplete="off" spellcheck="false" enterkeyhint="done" data-rule="${key}" aria-describedby="deskError" value="${plan[key]}"></label>`,
  toggle = (key, title, plan) => `<label class="switch"><input data-rule="${key}" type="checkbox" ${plan[key] ? 'checked' : ''}>${title}</label>`,
  selector = (key, title, options, plan) => `<label>${title}<select data-rule="${key}">${list(options, plan[key])}</select></label>`,
  statsLine = values => `<div class="courseStats">${values.map(([title, value]) => `<div><small>${esc(title)}</small><b>${esc(value)}</b></div>`).join('')}</div>`,
  table = (columns, rows) => `<div class="classTable" tabindex="0"><table><thead><tr>${columns.map(c => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`,
  fileButton = (id, title, accept = '.csv,.tsv,.txt,.xlsx,.xls') => `<label class="plainKey fileKey">${title}<input type="file" id="${id}" accept="${accept}" aria-label="${title}"></label>`,
  showError = message => { const el = $('deskError'); if (el) { el.hidden = !message; el.textContent = message; if (message) el.scrollIntoView({block:'nearest'}); } },
  taskSummary = (v, text = '') => `<div class="lessonGoal"><div><b>${esc(v.text)}</b><span>${esc(v.caption)}${esc(text)}</span></div><div class="goalRail"><i style="width:${v.fraction * 100}%"></i></div></div>`;
// Symbols have the same stroke weight as the flight instruments. They are decorative.
const insignia = {
  warm:'<circle cx="16" cy="16" r="12"/><circle cx="16" cy="16" r="7"/><path d="M16 16 27 5M3 16h4m18 0h4M16 3v4m0 18v4"/><circle cx="16" cy="16" r="2" fill="currentColor"/>',
  race:'<path d="M3 27 10 5m-1 3q5-6 10-2t10 0l-4 13q-4 4-10 0t-10 0m4-7 18 1m-11-8-4 12m11-9-4 12"/>',
  raid:'<path d="M16 3 27 7v9q-1 8-11 13Q6 24 5 16V7Z"/><path d="m10 18 6-9 6 9-6-2Zm6-2v6"/>',
  review:'<path d="M5 14a11 11 0 1 1 2 9M4 6v9h8m0 2 3 3 6-7"/>',
  teach:'<path d="M3 5h26v17H17l-8 6v-6H3ZM9 11h14M9 16h8"/>',
  quest:'<path d="M9 4h14v7q0 8-7 10-7-2-7-10ZM9 8H3q0 9 8 9m12-9h6q0 9-8 9m-5 4v7m-6 0h12M16 9v5m-2.5-2.5h5"/>',
};
function missionIcon(key) {
  return `<svg class="missionIcon" viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.85">${insignia[key]}</svg>`;
}
function editRule(el, p, preview) {
  const key = el.dataset.rule, [min,max] = ranges[key], title = el.parentNode.firstChild.textContent;
  numericEditor(el, {
    current:() => p[key], valid:n => Number.isInteger(n) && n >= min && n <= max,
    preview(n,partial,restored) {
      const hint = `${title}请填 ${min} 至 ${max} 的整数`;
      preview(n == null || n === p[key] ? p : {...p,[key]:n}, n == null ? hint : '', restored ? `${hint}，已恢复为 ${p[key]}。` : '');
    },
    apply(n) { p[key] = n; preview(p,'','',true); },
  });
}
const timed = () => new Date().toLocaleTimeString('zh-CN', {hour:'2-digit', minute:'2-digit',hour12:false});
function downloadPlan(json, title) {
  const link = document.createElement('a');
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  if(blob.size>10*1024*1024)throw Error('配图或记录使课堂文件超过 10 MB，请减少配图或分批保存。');
  link.href = URL.createObjectURL(blob);
  link.download = `星穹战机-${title}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
export function createClassroom(host) {
  const { banks, show, hide } = host;
  const summaryCount = (s, n) => n + (s.groups ? ' 人' : ' 组');
  let initialDraft, followsHall;
  // A bank automatically shared with the hall is not an unsaved lesson edit.
  const draftKey = data => JSON.stringify({...data, rows:null,plan:{...data.plan,subject:0}});
  function fresh() {
    followsHall=true;
    const data = { plan: { ...defaults(), ...host.newLessonTiming(), rewards:policyFor(host.getRewards?.()), seed: newSeed() }, names: teamLabels(4), groups: null, rows: null, previous: null };
    initialDraft = draftKey(data);
    return data;
  }
  let profile = fresh(), profiles = [], serial = 0, previousReport = null, active = -1;
  // A teacher can prepare a lesson using only built-in questions and no names.
  const hasDraft = () => !!(previousReport || active >= 0 || !followsHall || profile.groups || draftKey(profile) !== initialDraft);
  // A loaded course, checkpoint or review owns its question bank. Ordinary
  // preparation follows the hall without losing lesson settings or groups.
  const use = data => { profile = data; followsHall=false; };
  const collect = (data = profile) => data.rows ? data.rows.map((row, i) => ({ name: data.previous ? '错题巩固' : '自选题库', row, previous: data.previous?.[i] }))
    : banks.flatMap(([name, rows], i) => !data.plan.subject || data.plan.subject === i + 1 ? rows.map(row => ({ name: name.split(' ')[0], row })) : []);
  function screen(tag, title, body, buttons, close, narrow = false) {
    show('CLASSROOM   /   ' + tag, title, `<div class="desk">${body}<div role="alert" id="deskError"></div></div>`, buttons, close);
    $('panel').className = 'academy' + (narrow ? ' compactDesk' : '');
    $('title').tabIndex = -1;
    $('title').focus({ preventScroll:true });
    $('body').scrollTop = 0;
  }
  function verify(plan = profile.plan) {
    const p = checkPlan(plan, banks.length);
    validateTeams(profile.names, profile.groups, p.teams);
    if (profile.needsBank) throw Error('此配置还需要题库，请导入原题库或选择内置题库');
    const summary = estimate(p, profile.groups);
    if (p.goal === 'coverage' && summary.all > maxRounds(p.teams)) throw Error('最大组人数超过每组题数上限，请在“名单与分组”里重新均分。');
    if (p.goal === 'coverage' && summary.covered < summary.roster) throw Error('当前轮数不能覆盖全员，请点“每人一轮”或更换目标');
    if (!(profile.rows ? profile.rows.length : p.subject ? banks[p.subject - 1][1].length : banks.some(b => b[1].length))) throw Error('还没有可用题目');
    return p;
  }
  function launch() {
    try {
      const lesson = verify();
      const bank = collect();
      const active=library.classes.items.find(c=>profile.classUid && c.hangar?.uid===profile.classUid);
      if(profile.classUid && (!active || JSON.stringify(profile.groups)!==JSON.stringify(active.groups)))throw Error('名单或分组已变更。请重新选择已保存班级，防止奖励发错人。');
      host.start({ mode: lesson.mode, auto:true, rounds: lesson.rounds, original: lesson.original,
        names: profile.names.map(n => n.trim()), groups: profile.groups, lesson, bank, refs:seatMap(active,profile.groups) });
    } catch (e) { showError(e.message); }
  }
  function fromHall({mode,names,groups,rows,rounds,subject,delay,original,lecture,timing,classUid=null}) {
    validateTeams(names,groups,names.length);
    const plan = { ...defaults(mode==='raid'?'raid':'race'), teams:names.length, mode, rounds, subject, delay,
      original, lecture, rewards:policyFor(host.getRewards?.()), timing:timingFor('lesson', timing), speed:0, assist:false, seed:newSeed(), concealed:true };
    checkPlan(plan,banks.length);
    const enter = () => {
      profile={plan,classUid,names:names.slice(),groups:groups?.map(g=>g.slice()) || null,rows,previous:null};
      active=-1; previousReport=null; followsHall=true;
      prepare('已带入大厅的分组、题库和轮数。默认用编号投屏。');
    };
    if (hasDraft()) {
      screen('HANDOVER','从大厅带入本次备课？','<p>将替换当前未保存的设置和上次复盘。已存到本页的课堂档案会保留。</p>',
        [['保留原备课',prepare],['带入大厅设置',enter,true]],prepare,true);
    } else enter();
  }
  function startOver() { profile = fresh(); active = -1; previousReport = null; prepare('',true); }
  function reset() {
    screen('RESET', '清场换班', `<p>将清空本页的班级、队名、自选题库、课堂档案和作答明细，包括旧版入口导入的名单。已下载的文件、明确保存的题库、班级和个人战机成长保留。</p><p>如需备份，请先返回导出。</p>`,
      [['取消', prepare], ['确认清场', () => {
        profiles = []; previousReport = null; serial = 0;
        host.clear(); startOver();
      }, true]], prepare, true);
  }
  const library = host.library;
  library.replaceLesson=(before,after)=>{
    if(profile.rows===before && !profile.previous){
      if (!after && followsHall && active<0) {
        const {rows,subject}=host.sources();
        profile.rows=rows;
        profile.plan.subject=rows ? 0 : subject;
        delete profile.needsBank;
      } else {
        profile.rows=after;
        profile.needsBank=!after;
      }
    }
  };
  function defaultRewards(value){
    if(hasDraft())return;
    profile.plan.rewards=policyFor(value,true);initialDraft=draftKey(profile);
  }
  function prepare(message = '', fromHome=false) {
    if (fromHome) {
      const {rows,subject} = host.sources();
      const changed = rows!==profile.rows || (!rows && profile.plan.subject!==subject);
      if (followsHall && active<0 && !profile.previous) {
        profile.rows=rows;
        profile.plan.subject=rows ? 0 : subject;
        if(rows || !profile.needsBank) delete profile.needsBank;
        if (changed && rows) message=`已同步大厅题库「${library.find(rows)?.name || '我的题库'}」，共 ${rows.length} 题。`;
        else if(changed && !profile.needsBank) message='已同步大厅选择的内置题库。';
      } else if(changed) {
        message='当前备课保留了原题库。如需更换，请在「课堂题库」中选择。';
      }
    }
    if (message instanceof Event) message = '';
    const p = profile.plan, { groups, names } = profile;
    const leader = host.leader();
    const { total, roster, seconds } = estimate(p, groups);
    const count = profile.needsBank ? 0 : profile.rows ? profile.rows.length : p.subject ? banks[p.subject - 1][1].length : banks.reduce((n, b) => n + b[1].length, 0);
    const bankTitle = profile.needsBank ? '待选择题库' : profile.rows ? library.find(profile.rows)?.name || (profile.previous ? '本课错题' : '自选题库') : p.subject ? banks[p.subject - 1][0].split(' ')[0] : '全科挑战';
    const btns = [['返回首页', hide], ['课堂档案', files], ['开始上课', launch, true]];
    screen('BRIEFING', '教师中心', `
      <div class="pilotNav setupNav">
        <strong>${active >= 0 ? esc(profiles[active]?.title) : '本次课堂'}</strong>
        ${chip('newLesson','新建')}${chip('clearLesson','清场换班')}${chip('deskComfort','游戏设置')}${chip('quickBudget','排题 ↓','aria-label="按时间排题"')}
        ${previousReport ? chip('lastLesson','上次复盘') : ''}
      </div>
      <div class="prepGrid"><section>
        ${heading('01','选一个课堂任务')}
        <div class="presetGrid">${Object.entries(blueprints).map(([k, [name, text]]) => `<button data-template="${k}" aria-pressed="${p.type === k}">${missionIcon(k)}<b>${name}</b><small>${text}</small></button>`).join('')}</div>
        ${heading('02','安排轮换与题目')}
        <div class="deskRows"><button id="lessonRoster"><span>${esc(matchingClass(groups,profile.names)?.title || "参赛分组")}</span><b>${p.teams} 组 · ${groups ? roster + ' 人' : '按组作答'}</b><i>班级管理与分组 ›</i></button>
        <button id="lessonBank"><span>课堂题库</span><b>${esc(bankTitle)} · ${count} 题</b><i>选择或导入 ›</i></button></div>
        <div class="deskFields topPlan">
        ${number('rounds','每组题数',p)}${number('delay','每题秒数',p)}
        ${selector('level','难度', [['gentle','轻松'],['standard','标准'],['expert','进阶']],p)}
        </div>
        <button id="deskTiming" class="timeLink"><b>出题节奏</b><span id="timingLabel"></span><i>调整 ›</i></button>
        <div class="switchRow"><label class="switch"><input type="checkbox" id="planManual" ${p.timing.manual?'checked':''}>老师发题</label>${toggle('lecture','老师揭晓',p)}${toggle('concealed','投屏用编号',p)}${toggle('original','原题选项',p)}</div>
      </section><aside class="flightCard">
        <div class="flightGraphic ${p.mode==='raid'?'motherShip':''}">
          <img src="${vehicleAssets[p.mode === 'raid' ? 'boss10' : 'angle'+leader.index+'6']}" alt="">
          <span>${p.mode==='raid' ? '全班协作' : leader.name+' · '+leader.ship}</span>
          <h3>${blueprints[p.type][0]}</h3><strong id="briefGoal">${esc(missionText(p))}</strong>
        </div>
        <div id="planPreview" aria-live="polite">${statsLine([['全场题数',total],['预计用时',duration(seconds)]])}</div>
        <div class="planBudget">
          <div><b>按剩余时间排题</b><button class="textKey" id="undoBudget" disabled>撤销</button></div>
          <div role="group" aria-label="按剩余时间排题">${[3,5,10,15].map(n=>`<button data-budget="${n}" class="plainKey" aria-pressed="false">${n} 分钟</button>`).join('')}</div>
          <small id="budgetHint" role="status"></small>
        </div>
        <p id="planNotes"></p>
        <div class="deskRow">${groups ? chip('oneTurn','每人一轮') : ''}${chip('planMore','目标与计分 ›')}${chip('rewardRules','改装奖励')}${chip('leagueBtn','双榜')}</div>

      </aside></div><div id="deskMessage" role="status">${esc(typeof message === 'string' ? message : '')}</div>`, btns, hide);
    const go = $('modalActions').lastElementChild;
    $('title').textContent = '教师中心';
    $('rewardRules').onclick=()=>rewardEditor(show,p.rewards,prepare,r=>{
      p.rewards=r;host.saveRewards(r);prepare('本课与大厅已采用新的改装奖励设置。');
    });
    $('leagueBtn').onclick=()=>host.league(prepare,profile.classUid);
    // A reserved status area stays beside Start. Invalid drafts cannot move the input.
    const footer = document.createElement('div');
    footer.className = 'planError';
    footer.append($('deskError'), $('deskMessage'));
    $('body').after(footer);
    const budgets = all('[data-budget]'), rounds = document.querySelector('[data-rule=rounds]');
    const undo = $('undoBudget');
    const notification = $('deskMessage').textContent;
    let previous = null, selected = 0, modified = false;
    function preview(p = profile.plan, invalid = '', note = '') {
      const e = estimate(p, groups);
      let warning = invalid;
      if (!warning) try { verify(p); } catch (error) { warning = error.message; }
      go.disabled = !!warning;
      go.title = warning;
      const [total, time] = $('planPreview').querySelectorAll('b');
      total.textContent = e.total;
      time.textContent = duration(e.seconds);
      $('planNotes').textContent = [
        groups ? `预计覆盖 ${e.covered}/${e.roster} 人` : `${names.length} 组轮流作答`,
        e.total > count && count ? '题库会循环' : '',
        `答对 +${p.score} 分${p.speed ? `，速度最高 +${p.speed}` : ''}${p.streakBonus ? `，连对每档 +${p.streakBonus}` : ''}`,
        p.lecture ? '每题按讲解 12 秒估算' : '按用满答题时间估算',
        p.assist && p.rounds > 1 && p.delay < 120 ? '已预留追赶加时' : '',
        p.timing.manual ? '不含等老师发题的时间' : '',
      ].filter(Boolean).join(' · ');
      $('briefGoal').textContent = missionText(p);
      $('timingLabel').textContent = timingSummary(p.timing, p.lecture);
      const issue = warning || note;
      $('deskError').textContent = issue;
      $('deskError').hidden = !issue;
      $('deskMessage').textContent = !modified && notification ||
        (groups ? `覆盖 ${e.covered}/${e.roster} 人` : `${names.length} 组`) + ` · 共 ${e.total} 题 · 约 ${duration(e.seconds)}`;
      const fit = p === profile.plan && selected;
      $('budgetHint').textContent = fit ? `每组 ${p.rounds} 题，预计余 ${duration(Math.max(0, selected*60-e.seconds))}` : '按整轮安排，点名和加时请另留时间。';
      for (const b of budgets) b.setAttribute('aria-pressed',String(+b.dataset.budget === fit));
      undo.disabled = previous === null;
    };
    $('quickBudget').onclick = () => {
      document.querySelector('.planBudget').scrollIntoView({block:'center'});
      budgets[0].focus({preventScroll:true});
    };
    for (const b of budgets) b.onclick = () => {
      const minutes = +b.dataset.budget;
      try {
        const fitted = fitLesson(p,groups,minutes);
        if (p.rounds !== fitted.rounds) previous = p.rounds;
        selected = minutes; modified = true;
        rounds.value = p.rounds = fitted.rounds;
        preview();
      } catch (err) {
        preview(p,'',err.message);
        $('budgetHint').textContent = `${minutes} 分钟放不下，已保留原题数。`;
      }
    };
    undo.onclick = () => {
      if (previous === null) return;
      rounds.value = p.rounds = previous;
      selected = 0; previous = null; preview();
    };
    $('planManual').onchange = () => { p.timing.manual = $('planManual').checked; modified = true; preview(); };
    for (const el of all('[data-rule][inputmode]')) editRule(el, p, (plan,invalid,note,changed) => {
      if (changed) { selected = 0; modified = true; previous = null; }
      preview(plan,invalid,note);
    });
    for (const el of all('[data-rule]:not([inputmode])')) el.oninput = () => {
      const k = el.dataset.rule;
      modified = true;
      if (k === 'level' || k === 'lecture') { selected = 0; previous = null; }
      if (k === 'level') {
        p.level = el.value;
        p.delay = { gentle: 30, standard: 12, expert: 8 }[p.level];
        p.original = p.level !== 'gentle';
        document.querySelector('[data-rule=delay]').value = p.delay;
        document.querySelector('[data-rule=original]').checked = p.original;
      } else p[k] = el.type === 'checkbox' ? el.checked : +el.value;
      preview();
    };
    for (const el of all('[data-template]')) el.onclick = () => {
      const type = el.dataset.template;
      if (type === 'review' && previousReport?.stats.missed.length && !profile.previous) return chooseReview(previousReport, prepare);
      const n = defaults(type);
      profile.plan = { ...n, seed: p.seed, teams: p.teams, subject: p.subject, concealed: p.concealed, rewards:policyFor(p.rewards), timing: { ...p.timing } };
      if (type === 'warm' && groups) {
        const {all} = estimate(p,groups);
        profile.plan.rounds = all <= maxRounds(p.teams) ? all : p.rounds;
      }
      prepare(type === 'review' && !profile.previous ? '可在课堂题库中导入以前导出的错题，也可指定复习内容。' : '');
    };
    $('newLesson').onclick = startOver;
    $('clearLesson').onclick = reset;
    $('deskTiming').onclick = $('deskComfort').onclick = () => host.comfort(prepare, 'lesson');
    $('lessonRoster').onclick = () => rosterEditor();
    $('lessonBank').onclick = bankPicker;
    $('planMore').onclick = more;
    if ($('oneTurn')) $('oneTurn').onclick = () => {
      const {all} = estimate(p,groups);
      if (all > maxRounds(p.teams)) return preview(p,'',`最大组有 ${all} 人，每组最多 ${maxRounds(p.teams)} 题。请先均分名单。`);
      p.rounds = all;
      prepare('已按最大组人数安排，人数较少的组会循环。');
    };
    if ($('lastLesson')) $('lastLesson').onclick = () => teacherReport(previousReport, prepare);
    preview();
  }
  function more() {
    const p = { ...profile.plan };
    screen('RULES','目标与计分', `<div class="deskFields duo">
      ${selector('mode','战场', [['relay','分组对抗'],['raid','母舰协作']], p)}
      ${selector('goal','课堂目标',Object.entries(objectives), p)}
      ${number('target','目标正确率 %',p)}${number('timeLimit','击破时限（秒）',p)}${number('chain','连续答对题数',p)}
      ${number('score','答对基础分',p)}${number('speed','速度加分上限',p)}${number('streakBonus','连对每档加分',p)}
      </div><div class="switchRow">${toggle('assist','追赶机会 · 落后组多 5 秒',p)}</div>
      <p>速度加分按原始答题时间的剩余比例计算。连续答对从第二题开始加分，最多三档。延时、重发不额外奖励。击破时限计算飞行与答题时间，暂停、补答和讲解不计时。</p>
      <div class="deskRow">${chip('changeSeed','换一套题序')}<small id="seedView">题序编号 ${p.seed}</small></div>`,
      [['取消',prepare],['应用设置',() => {
        try { profile.plan = checkPlan(p, banks.length); prepare(); } catch (e) { showError(e.message); }
      },true]], prepare,true);
    function fields() {
      for (const key of ['chain','target','timeLimit']) document.querySelector(`[data-rule=${key}]`).parentElement.hidden = key !== ({ accuracy:'target',boss:'timeLimit',streak:'chain' })[p.goal];
      for (const key of ['mode','goal']) document.querySelector(`[data-rule=${key}]`).value = p[key];
    }
    fields();
    for (const el of all('[data-rule][inputmode]')) editRule(el, p, (_,invalid,note) => {
      $('deskError').hidden = false;
      $('deskError').textContent = invalid || note || '';
      $('modalActions').lastElementChild.disabled = !!invalid;
    });
    for (const el of all('[data-rule]:not([inputmode])')) el.oninput = () => {
      const k = el.dataset.rule;
      p[k] = el.type === 'checkbox' ? el.checked : el.value;
      if (k === 'goal' && p.goal === 'boss') p.mode = 'raid';
      if (k === 'mode' && p.mode === 'relay' && p.goal === 'boss') p.goal = 'accuracy';
      fields();
    };
    $('changeSeed').onclick = () => { p.seed = newSeed(); $('seedView').textContent = '题序编号 ' + p.seed; };
  }
  function fileInput(id, read, use, invalidate = () => {}) {
    const input = $(id);
    let revision = 0;
    input.onchange = async () => {
      if (!input.files?.length) return;
      const file = input.files[0];
      input.value = '';
      const ticket = ++revision;
      invalidate();
      try {
        const data = await read(file);
        if (ticket !== revision || !input.isConnected) return;
        showError(''); use(data);
      } catch (e) { if (ticket === revision && input.isConnected) showError(e.message); }
    };
    return () => { revision++; };
  }
  function matchingClass(groups,names) {
    if (!groups) return null;
    const match=JSON.stringify([groups,names]);
    const same=library.classes.items.filter(c=>JSON.stringify([c.groups,c.names])===match);
    return same.find(c=>profile.classUid && c.hangar?.uid===profile.classUid) || (same.length===1 && !same[0].hangar ? same[0]:null);
  }
  function rosterEditor(context) {
    const fromGame=!!context?.back, back=fromGame?context.back:prepare;
    const old = host.sources();
    const saved = profiles.filter(x=>x.data.groups);
    const shelf=library.classes;
    const initial=fromGame ? context.initial : profile;
    let selected=fromGame ? null : matchingClass(profile.groups,profile.names);
    let count=initial?.groups?.length || initial?.names?.length || 4;
    let groups=initial?.groups?.map(g=>[...g]) || null, names=initial?.names?.slice() || teamLabels(count), raw=null, pending=false;
    let numbers=bindings(selected);
    screen('ROSTER','班级管理 · 名单与分组', `
      <div id="classEditor" hidden></div>
      <div id="classForm">
      <div class="classBar">
        <select id="classPicker" aria-label="切换班级"></select>
        <input id="classTitle" placeholder="填写班级名" aria-label="班级名称" maxlength="32" autocomplete="off">
        ${chip('classNew','新建班级')}${chip('classSave','保存班级')}${chip('classRemove','删除班级')}
      </div>
      <div id="classNotice" role="status"></div>
      <div class="editSplit"><section>
      <div class="deskFields duo"><label>分几组<select id="deskCount">${list(Array.from({length:11},(_,i)=>[i+2,`${i+2} 组`]),count)}</select></label>
      ${fileButton('rosterFile','导入 Excel / CSV / TSV')}</div>
      ${saved.length ? `<label>沿用本页其他班级的分组<select id="borrowRoster">${list([['','选择一份已存的分组'],...saved.map((v,i)=>[i,`${v.title} · ${v.data.groups.flat().length} 人`])],'')}</select></label>`:''}
      <label>粘贴名单<textarea rows="5" id="deskPaste" spellcheck="false" autocomplete="off" placeholder="每行一人，可从表格复制姓名和学号"></textarea></label>
      <div class="deskRow">${chip('deskShuffle','打乱并预览')}${chip('deskOrder','按顺序轮分')}${chip('deskBlank','只用组名')}${old.groups ? chip('hallNames','使用大厅分组') : ''}</div>
      <p>有表头时按姓名、学号识别列，无表头时按前两列读取。支持 2 至 12 组，共 240 人。保存班级后，学号关联个人机库，普通课件不含学号或成长记录。</p>
      <button class="textKey" id="rosterSample">下载名单模板 ↓</button>
      <div class="deskRow">${fileButton('classFile','导入班级 / 课件','.json,.html,.htm')}${chip('classExport','导出全部班级 · 含姓名') }${library.portable?chip('classFolder','打开文件夹'):''}</div>
      <div class="deskRow">${fileButton('restoreFleet','恢复机库备份','.json')}${chip('backupFleet','备份机库 · 含姓名学号')}</div>
      </section><section><label>自定义组名 · 用逗号分隔<textarea id="groupNames" autocomplete="off" rows="2" maxlength="400">${esc(names.join('，'))}</textarea></label>
      <div id="rosterStats" role="status"></div><div id="groupPreview" tabindex="0"></div><div class="deskRow">${chip('classAdjust','编辑名单与换组','hidden')}${chip('classNumbers','绑定学号','hidden')}${chip('seatDownload','导出分组 CSV · 含姓名 ↓','hidden')}</div></section></div></div>`,
      [['取消', back], [context?.pick ? '选用本班' : '使用分组', () => {
        if(context?.pick) {
          if (!selected) return showError('请先选择或保存一个班级。');
          if (pending || baseline!==snapshot()) return showError('请先保存班级。要绑定学号，可以点「绑定学号」自动编号。');
          return context.pick(selected);
        }
        try {
          if (pending) throw Error('请先预览新分组，或选择只用组名');
          names = $('groupNames').value.split(/[\n,，、]/).map(v => v.trim());
          validateTeams(names,groups,count);
          const same=selected && JSON.stringify(groups)===JSON.stringify(selected.groups) && JSON.stringify(numbers)===JSON.stringify(bindings(selected));
          if (fromGame) return context.apply({names,groups,item:same ? selected : null});
          profile.names = names; profile.groups = groups; profile.plan.teams = count;
          profile.classUid=same && selected.hangar ? selected.hangar.uid : null;
          if (groups) {
            const longest = Math.max(...groups.map(g => g.length));
            if (longest > maxRounds(count)) return prepare('分组已保留。最大组人数超过每组题数上限，请先均分名单。');
            profile.plan.rounds = longest;
          }
          prepare(groups ? '已按人数安排每组题量，人数较少的组会循环。' : '已使用组名，按组统计表现。');
        } catch (e) { showError(e.message); }
      }, true]],back);
    const go = $('modalActions').lastElementChild;
    const resetNames = () => { $('groupNames').value = teamLabels(count).join('，'); };
    function preview(summary = '') {
      $('rosterStats').textContent = groups ? `${groups.flat().length} 人 · ${count} 组 ${summary}` : '按组作答，不显示个人姓名';
      $('classNumbers').hidden=$('classAdjust').hidden = $('seatDownload').hidden = !groups;
      if(groups){
        $('classNumbers').textContent=numbers.length?`编辑学号 · ${numbers.length} 人`:'绑定学号';
        if(numbers.length)$('rosterStats').textContent+=' · '+numbers.length+' 个学号';
      }
      $('groupPreview').innerHTML = groups ? groups.map((g,i)=>`<div><b>${i+1} 组 · ${g.length} 人</b> ${g.map((n,j)=>`${j+1}. ${esc(n)}`).join('　')}</div>`).join('') : '';
      go.disabled = pending = false; showError('');
    }
    function invalidate() {
      go.disabled = pending = true;
      $('classNumbers').hidden=$('classAdjust').hidden = $('seatDownload').hidden = true;
      $('groupPreview').replaceChildren();
      $('rosterStats').textContent = '名单已更改，请选择打乱或按顺序轮分。';
    }
    // A confirmed group may have 32-character display names and literal header words.
    // Reassign by unique seat IDs to avoid sending these names through the sheet parser.
    const groupedRows=()=>({seats:groups.flat()});
    let rosterTitle='', suggestedTitle='';
    function shuffle(ordered = false) {
      invalidate();
      try {
        const data = raw || $('deskPaste').value.trim().split(/\r?\n/).map(line => line.split(/[\t，,]/));
        const lines=data.seats ? data.seats.map((_,i)=>[String(i)]) : data;
        const result = splitRoster(lines,count,ordered ? null : Math.random);
        if (raw && !data.seats && rosterTitle && !selected && (!classTitle.value.trim() || classTitle.value===suggestedTitle)) {
          classTitle.value=suggestedTitle=rosterTitle;
        }
        if(!data.seats)numbers=result.numbers;
        groups = data.seats ? result.groups.map(g=>g.map(id=>data.seats[+id])) : result.groups;
        preview(`· 重复 ${result.duplicate} · 空行 ${result.empty} · 超长或异常 ${result.skipped}`);
      } catch (e) { showError(e.message); }
    }
    const cancel = fileInput('rosterFile',async file=>({data:await worksheet(file),title:library.baseName(file.name).slice(0,32)}),({data,title})=>{
      raw = data; rosterTitle=title; $('deskPaste').value = '';
      shuffle();
    }, () => { raw = null; invalidate(); });
    $('deskPaste').oninput = () => { cancel(); raw = null; rosterTitle=''; invalidate(); };
    $('deskCount').onchange = () => {
      count = +$('deskCount').value; resetNames();
      if (groups && !raw && !$('deskPaste').value) raw = groupedRows();
      if (raw || $('deskPaste').value.trim()) shuffle(); else { groups = null; preview(); }
    };
    $('deskShuffle').onclick = () => {
      if (!raw && !$('deskPaste').value.trim() && groups && !pending) raw = groupedRows();
      cancel(); shuffle();
    };
    $('deskOrder').onclick = () => {
      if (!raw && !$('deskPaste').value.trim() && groups && !pending) raw = {seats:groups.flatMap((_,i)=>groups[i].map((v,j)=>[v,j*groups.length+i])).sort((a,b)=>a[1]-b[1]).map(pair=>pair[0])};
      cancel(); shuffle(true);
    };
    if ($('borrowRoster')) $('borrowRoster').onchange = () => {
      const selector = $('borrowRoster');
      if (!selector.value) return;
      const d = saved[+selector.value].data;
      cancel(); raw=null; $('deskPaste').value = '';
      numbers=[];groups = d.groups.map(g=>[...g]); count=groups.length;
      $('deskCount').value=count; $('groupNames').value=d.names.join('，'); selector.value=''; preview('· 已沿用分组，当前题库保持不变');
    };
    $('seatDownload').onclick=()=>{
      try {
        const actual=$('groupNames').value.split(/[\n,，、]/).map(v=>v.trim());
        validateTeams(actual,groups,count);
        if (!pending && groups) downloadCsv('星穹战机-本节分组-含姓名.csv',[['投屏组号','组名','组内编号','学生姓名'],...groups.flatMap((g,i)=>g.map((v,j)=>[i+1,actual[i],j+1,v]))]);
      } catch (e) { showError(e.message); }
    };
    $('deskBlank').onclick = () => { cancel(); numbers=[];raw = groups = null; $('deskPaste').value = ''; preview(); };
    $('rosterSample').onclick = () => downloadCsv('星穹战机-班级名单.csv', [['姓名','学号（可选）'],...['一','二','三','四'].map((n,i)=>['飞行员'+n,i+1])]);
    if ($('hallNames')) $('hallNames').onclick = () => {
      cancel(); raw = null; numbers=[];$('deskPaste').value = ''; groups = old.groups.map(g => [...g]); count = groups.length;
      $('deskCount').value = count; resetNames(); preview();
    };
    const classTitle=$('classTitle'), picker=$('classPicker');
    const status=msg=>{ $('classNotice').textContent=msg || shelf.note; };
    const snapshot=()=>JSON.stringify([classTitle.value,$('groupNames').value,groups,numbers,count,pending,$('deskPaste').value]);
    let baseline;
    const canReplace=()=>baseline===snapshot() || confirm('切换后会放弃当前未保存的分组和班级名。继续吗？');
    function refreshClasses(message='') {
      const index=shelf.items.indexOf(selected);
      picker.innerHTML=list([['','本次分组'],...shelf.items.map((c,i)=>[i,c.title+' · '+c.groups.flat().length+' 人'])],index<0?'':index);
      classTitle.value=selected?.title || '';
      $('classRemove').disabled=index<0;
      $('classExport').disabled=!shelf.items.length;
      $('backupFleet').disabled=!shelf.privateItems.length;
      status(message);
      baseline=snapshot();
    }
    function loadClass(item,message) {
      selected=item; numbers=bindings(item);
      rosterTitle=suggestedTitle='';
      cancel(); raw=null; $('deskPaste').value='';
      groups=item?.groups.map(g=>g.slice()) || null;
      count=groups?.length || (fromGame ? initial?.names?.length || 4 : profile.plan.teams);
      $('deskCount').value=count;
      $('groupNames').value=(item?.names || teamLabels(count)).join('，');
      preview();
      refreshClasses(message);
    }
    function currentData() {
      if (pending) throw Error('请先预览新分组。');
      const names=$('groupNames').value.split(/[\n,，、]/).map(n=>n.trim());
      validateTeams(names,groups,count);
      return {title:classTitle.value,names,groups,numbers};
    }
    picker.onchange=()=>{
      const next=picker.value;
      if(canReplace())loadClass(shelf.items[next]);
      else picker.value=selected?String(shelf.items.indexOf(selected)):'';
    };
    $('classNew').onclick=()=>{if(canReplace()){loadClass(null);classTitle.focus();}};
    $('classSave').onclick=()=>{
      try {
        if(!groups || pending) throw Error('请先导入或粘贴学生名单，预览分组后再保存。');
        if(!classTitle.value.trim()) {classTitle.focus();throw Error('请填写班级名称。');}
        if(selected?.hangar){
          const named=new Map(numbers.map(([name,no])=>[no,name]));
          const removed=selected.hangar.pilots.filter(p=>!named.has(p.no)).length;
          const renamed=selected.hangar.pilots.filter(p=>named.has(p.no)&&named.get(p.no)!==p.name).length;
          if((removed||renamed)&&!confirm(`有 ${removed} 名学生的原机库将移除，${renamed} 名学生更名并沿用原学号的成长。建议先备份机库。确定保存吗？`))return;
        }
        selected=shelf.save(selected,currentData());
        numbers=bindings(selected);
        showError('');
        refreshClasses('已保存「'+selected.title+'」 · '+groups.flat().length+' 人。'+shelf.note);
      } catch(e){showError(e.message);}
    };
    $('classRemove').onclick=()=>{
      if(!selected || !confirm('从已保存班级中删除「'+selected.title+'」？本班已保存的个人机库和未保存的编辑将删除。请先备份机库。已导出文件不受影响。'))return;
      try{shelf.remove(selected);if(profile.classUid===selected.hangar?.uid)profile.classUid=null;loadClass(null,'已删除该班。要清除本节名单，请使用「清场换班」。');}
      catch(e){showError(e.message);}
    };
    $('classNumbers').onclick=()=>{
      if(!groups||pending)return;
      editNumbers({groups,numbers,error:showError,apply:value=>{
        numbers=value;
        raw=groupedRows();$('deskPaste').value='';preview('· 请保存班级以启用机库');
      }});
    };
    $('backupFleet').onclick=()=>{
      try{downloadPlan(shelf.backup(),'私人机库备份-含姓名学号');}catch(e){showError(e.message);}
    };
    fileInput('restoreFleet',async f=>JSON.parse(await library.courseData(f)),data=>{
      if(data?.format!=='starfighter.private-fleet')throw Error('请选择私人机库备份文件。');
      if(!confirm('备份将导入为独立的新班级，含姓名、学号及成长记录。原班级保持不变，继续吗？'))return;
      const added=shelf.restore(data);loadClass(added[0],`已恢复 ${added.length} 个班级的学生机库。`);
    });
    $('classExport').onclick=()=>downloadPlan(shelf.serialize(),'全部已存班级-含姓名');
    fileInput('classFile',async f=>JSON.parse(await library.courseData(f)),data=>{
      if(data?.format==='starfighter.private-fleet')throw Error('含学号的文件请用「恢复机库备份」。');
      const n=data?.classes?.length;
      if(!n) throw Error('请选择已导出的班级文件或含名单的课件。');
      if(!confirm('追加 '+n+' 个班级，重名自动编号。'+shelf.note+' 当前未保存的编辑将被替换，继续吗？'))return;
      const added=shelf.append(data);
      loadClass(added[0],'已追加 '+added.length+' 个班级，原有班级保留。');
    });
    if($('classFolder'))$('classFolder').onclick=()=>{if(!window.starfighterClasses.open())showError('无法打开课堂数据文件夹。');};
    $('classAdjust').onclick=()=>{
      try {
        const data=currentData();
        if(!groups)return;
        const ids=new Map(numbers);
        const editor=$('classEditor');
        editor.hidden=false;
        editor.innerHTML='<p>每行一人。带学号的学生格式为「姓名，学号」。更名时请保留学号。选中连续几行可批量换组。</p>'+
          '<div class="deskRow"><label for="classTarget">移到</label><select id="classTarget">'+list(data.names.map((name,i)=>[i,name]),0)+'</select>'+
          chip('classMove','移动选中')+'</div><div class="classGrid">'+groups.map((g,i)=>
          '<label>'+esc(data.names[i])+'<textarea rows="5" autocomplete="off" spellcheck="false" data-group="'+i+'">'+esc(g.map(name=>ids.has(name)?name+'，'+ids.get(name):name).join('\n'))+'</textarea></label>').join('')+
          '</div><div class="deskRow">'+chip('classCancel','取消调整')+chip('classApply','应用调整')+'</div>';
        const inputs=all('#classEditor textarea');
        let focus;
        for(const el of inputs)el.onfocus=()=>{focus=el;};
        const lines=s=>s.split('\n').map(v=>v.trim()).filter(Boolean);
        $('classMove').onclick=()=>{
          const to=inputs[+$('classTarget').value];
          if(!focus || focus.selectionStart===focus.selectionEnd || focus===to) return showError('请选择要移动的姓名，并选择不同的目标组。');
          const start=focus.value.lastIndexOf('\n',focus.selectionStart-1)+1;
          const end=focus.value.indexOf('\n',focus.selectionEnd-1);
          const names=lines(focus.value.slice(start,end<0?undefined:end));
          to.value=[...lines(to.value),...names].join('\n');
          focus.value=lines(focus.value.slice(0,start)+(end<0?'':focus.value.slice(end+1))).join('\n');
          showError('');
        };
        const form=$('classForm');
        form.hidden=true;go.disabled=true;showError('');
        function done(){form.hidden=false;editor.hidden=true;editor.replaceChildren();go.disabled=false;showError('');}
        $('classCancel').onclick=done;
        $('classApply').onclick=()=>{
          try {
            const assigned=[];
            const next=inputs.map(el=>lines(el.value).map(line=>{
              if(data.groups.some(group=>group.includes(line))&&!ids.has(line))return line;
              const m=/^(.+)[，,\t]([^，,\t]+)$/.exec(line);
              if(!m){if(ids.has(line))assigned.push([line,ids.get(line)]);return line;}
              assigned.push([m[1].trim(),m[2].trim()]);return m[1].trim();
            }));
            validateTeams(data.names,next,count);
            numbers=assigned;
            groups=next;raw=null;$('deskPaste').value='';
            done(); preview('· 已调整，点「保存班级」可留到下次使用。');
          } catch(e){showError(e.message);}
        };
        $('body').scrollTop=0;
      } catch(e){showError(e.message);}
    };
    preview();
    refreshClasses();
    if (context?.selected && shelf.items.includes(context.selected)) loadClass(context.selected);
  }
  function bankPicker(resume,message='') {
    if (resume instanceof Event) resume=null;
    const old = host.sources();
    let picked = null;
    const saved = profiles.filter(x => x.data.rows);
    const mine = library.items.filter(item=>item.rows!==old.rows).reverse();
    const options = library.onlyMine ? [] : [['0','全科挑战',banks.reduce((n,b)=>n+b[1].length,0)], ...banks.map(([name,rows],i)=>[i+1,name,rows.length])];
    if (old.rows) options.unshift(['hall','大厅 · '+(library.find(old.rows)?.name || '我的题库'),old.rows.length]);
    mine.forEach((item,i)=>options.splice(i+Number(!!old.rows),0,['mine'+i,item.name,item.rows.length]));
    saved.forEach((v,i) => options.push(['bank'+i,v.title,v.data.rows.length]));
    const forKey = id=>id==='hall' ? library.find(old.rows) : String(id).startsWith('mine') ? mine[+id.slice(4)] : null;
    const buttons = options.map(([id,title,n])=>{
      const pick=`<button data-subject="${id}" aria-pressed="false"><b>${esc(title)}</b><small>${n} 题</small></button>`;
      const item=forKey(id);
      return item ? `<div class="bankLine">${pick}${library.deleteButton(item,id)}</div>` : pick;
    }).join('');
    screen('BANK','选择课堂题库',`<div class="editSplit"><section>${message?`<p class="bankNote" role="status">${esc(message)}</p>`:''}${library.count?library.filterControl():''}<div class="presetGrid bankShelf">${buttons}</div></section>
      <section><div class="deskRow">${fileButton('courseFile','导入题库','.csv,.tsv,.xls,.xlsx,.json')}${chip('bankSample','下载模板 ↓')}</div>
      <p>支持 Excel、CSV、TSV 和 JSON。题型可填单选、判断、数字填空、多选、排序、拼写或配图。多选和排序的答案用 | 分隔。</p>
      <button class="plainKey" id="courseManage">题库管理 · 导入课件</button>
      <div id="coursePreview" role="status"></div>
      <div id="keepCourse" hidden>${esc(library.usageNote())}</div></section></div>`,
      [['取消',prepare],['使用题库',()=>apply(picked),true]],prepare);
    function apply(choice, pin=false) {
      if (!choice) return;
      let {rows,previous,subject,name}=choice;
      if (!previous) {
        try {if(rows)rows=library.accept(rows,name,pin);}
        catch(e){showError(e.message + ($('useOnce') && !$('useOnce').hidden?' 也可选「仅本页使用」。':''));return;}
        host.useInHall(rows,subject);
      }
      followsHall=!previous && active<0;
      profile.plan.subject=subject;profile.rows=rows;profile.previous=previous || null;
      delete profile.needsBank;
      prepare(rows && !previous?'题库已更新，大厅也可使用。':'题库已更新');
    }
    const go = $('modalActions').lastElementChild;
    const updateUse = library.bindUse(pin=>apply(picked,pin));
    if ($('mineOnly')) $('mineOnly').onchange=e=>{
      library.filterMine(e.target.checked);
      if (library.onlyMine && !old.rows) host.useInHall(mine[0].rows);
      bankPicker(picked);
    };
    function select(rows, subject = 0, warnings = [], previous = null, name = "") {
      const data = rows || banks.flatMap((b,i)=> !subject || i + 1 === subject ? b[1] : []);
      picked = data.length ? { rows, subject, previous, warnings, name } : null;
      $('keepCourse').hidden=!rows || !data.length || !!previous || !!library.find(rows)?.saved;
      updateUse(previous ? null : rows);
      for (const b of all('[data-subject]')) {
        const key=b.dataset.subject;
        const selected = rows ? key==='hall' ? rows===old.rows : key.startsWith('mine') ? rows===mine[+key.slice(4)].rows
          : key.startsWith('bank') && rows===saved[+key.slice(4)].data.rows : +key===subject;
        b.setAttribute('aria-pressed',String(!!selected));
      }
      $('courseManage').textContent=rows && data.length ? '查看全部 '+data.length+' 题 · 编辑与导出　›' : '题库管理 · 导入课件　›';
      go.disabled = !picked;
      const title = name || library.find(rows)?.name;
      $('coursePreview').innerHTML = `<strong>${title ? esc(title)+'　·　' : ''}可用 ${data.length} 题 · 跳过 ${warnings.length} 行</strong>` + warnings.slice(0,8).map(w=>`<p>${esc(w)}</p>`).join('') +
        data.slice(0,3).map((r,i)=>`<p>${i+1}. ${esc(r[0])}</p>`).join('');
    }
    function unselect() { updateUse(null);$('keepCourse').hidden=true; $('courseManage').textContent='题库管理 · 导入课件　›'; picked = null; go.disabled = true; $('coursePreview').replaceChildren(); for (const b of all('[data-subject]')) b.setAttribute('aria-pressed','false'); }
    const cancel = fileInput('courseFile', async file=>({name:library.baseName(file.name),data:await questionSheet(file)}), ({name,data}) => {
      const {rows, warnings} = normalizeRows(data); select(rows,0,warnings,null,name);
    }, unselect);
    for (const button of all('[data-delete-bank]')) button.onclick=()=>{
      cancel();
      const item=forKey(button.dataset.deleteBank);
      library.confirmRemove(item,()=>bankPicker(picked),(_,message)=>bankPicker(picked?.rows===item.rows ? null : picked,message));
    };
    for (const button of all('[data-subject]')) button.onclick = () => {
      cancel(); unselect(); button.setAttribute('aria-pressed','true'); showError('');
      const key = button.dataset.subject;
      if (key === 'hall') select(old.rows);
      else if (key.startsWith('mine')) select(mine[+key.slice(4)].rows);
      else if (key.startsWith('bank')) { const d = saved[+key.slice(4)].data; select(d.rows,0,[],d.previous); }
      else select(null, +key);
    };
    $('bankSample').onclick = () => downloadCsv('星穹战机-课堂题库模板.csv',sample);
    $('courseManage').onclick=()=>{
      cancel();
      const initial=picked;
      library.open({
        rows:initial?.rows, name:initial?.name, subject:initial?.subject, warnings:initial?.warnings,
        back:(updated=initial)=>bankPicker(updated),
        apply:(rows,builtin,index)=>apply({rows:builtin?null:rows,subject:index||0,
          previous:rows===initial?.rows?initial.previous:null}),
      });
    };
    if (library.onlyMine && !resume?.rows && (resume || (!profile.rows && !profile.needsBank))) {
      select(old.rows || mine[0].rows);
    }else if(resume){
      select(resume.rows,resume.subject,resume.warnings,resume.previous,resume.name);
    }else if (profile.needsBank) unselect(); else select(profile.rows,profile.plan.subject,[],profile.previous);
  }
  function files() {
    let candidate = null;
    screen('LIBRARY','课堂档案',`<div class="editSplit"><section>
      ${heading('01','本页班级')}
      <div class="deskRow"><input id="planName" maxlength="24" autocomplete="off" aria-label="课堂档案名称" placeholder="档案名称，如周一复习" value="${esc(profiles[active]?.title || '')}">${chip('stash','另存一份')}</div>
      ${active >= 0 ? chip('updatePlan','更新当前档案') : ''}
      <p>切换时只载入最后保存的版本。档案在当前窗口暂存，刷新或清场后移除。</p>
      <div class="archives">${profiles.map(({title,data},i)=>`<div><button data-open-plan="${i}"><b>${esc(title)}</b><small>${data.plan.teams} 组 · ${blueprints[data.plan.type][0]} · ${data.groups?.flat().length || 0} 人</small></button><button data-drop-plan="${i}" aria-label="移除档案 ${esc(title)}">移除</button></div>`).join('') || '<small>还没有档案。保存后可以快速切班。</small>'}</div></section>
      <section>${heading('02','带到下一节课')}
      <div class="flowChecks"><label class="switch"><input id="packRoster" type="checkbox">附带组名和名单</label>${profile.rows ? '<label class="switch"><input id="packRows" type="checkbox">附带自选题库和错题分布</label>' : ''}</div>
      <p id="packNotice">默认仅导出课堂设置和题序。文件为明文 JSON，请保管好含学生数据的文件。</p>
      <div class="deskRow">${chip('packPlan','导出配置 ↓')}${fileButton('readPlan','导入配置或进度', '.json')}</div>
      <div id="planFields" role="status"></div>${chip('applyPlan','确认载入','disabled hidden')}</section></div>`,
      [['新建课堂', startOver],['返回备课',prepare,true]],prepare);
    function saveProfile(index) {
      try {
        verify();
        const title = cleanName($('planName').value.trim() || `课堂 ${++serial}`);
        if (index < 0 && profiles.length >= 24) throw Error('当前页面最多暂存 24 份，请先移除不用的档案');
        if (profiles.some((v,i)=>v.title===title && i!==index)) throw Error('已有同名档案，请换个名称或更新当前档案');
        active = index < 0 ? profiles.length : index;
        profiles[active] = { title, data: JSON.parse(JSON.stringify(profile)) };
        prepare('已保存到本页，换班可从课堂档案载入。');
      } catch (e) { showError(e.message); }
    }
    $('stash').onclick = () => saveProfile(-1);
    if ($('updatePlan')) $('updatePlan').onclick = () => saveProfile(active);
    for (const b of all('[data-open-plan]')) b.onclick = () => {
      active = +b.dataset.openPlan;
      use(JSON.parse(JSON.stringify(profiles[active].data)));
      previousReport = null; prepare('档案已载入');
    };
    for (const b of all('[data-drop-plan]')) b.onclick = () => {
      const i = +b.dataset.dropPlan;
      if (!b.dataset.confirm) { b.dataset.confirm='1'; b.textContent='确认移除'; return; }
      profiles.splice(i,1);
      if (i === active) { active = -1; profile = fresh(); } else if (i < active) active--;
      previousReport = null; files();
    };
    $('packPlan').onclick = () => {
      try {
        verify();
        const roster = $('packRoster').checked, rows = !!$('packRows')?.checked;
        downloadPlan(packLesson(profile,rows,roster), roster ? '私有课堂档案' : '课堂配置');
        $('packNotice').textContent = `已生成文件 · ${roster ? '含组名及已有名单' : '无名单'} · ${rows ? '附自选题库' : '仅保存内置科目或自选题库标记'}。`;
      } catch (e) { showError(e.message); }
    };
    fileInput('readPlan', async f => {
      if (!/\.json$/i.test(f.name) || !f.size || f.size > 10*1024*1024) throw Error('请选择 10 MB 以内的课堂配置 JSON');
      const source = (await f.text()).replace(/^\ufeff/, '');
      let content;
      try { content = JSON.parse(source); } catch { throw Error('文件无法读取，请使用课堂配置或进度 JSON'); }
      if (content?.format === checkpointFormat) return resumeCheckpoint(content,banks,collect);
      return unpackLesson(source, banks.length);
    }, data => {
      candidate = data;
      $('applyPlan').textContent = data.s ? '恢复课堂并暂停' : '确认载入';
      if (data.s) {
        const session = data.s;
        $('planFields').textContent = `课堂进度 · ${blueprints[session.lesson.type][0]} · ${session.members.length} 组 · 已计分 ${session.answered} 题 / 共 ${session.total} 轮。含作答记录、题序和剩余时间${data.profile.rows?'、自选题库':''}，${data.named ? '含组名和已有名单' : '使用匿名编号'}。确认后替换当前设置，恢复到暂停状态。`;
        $('applyPlan').hidden = $('applyPlan').disabled = false;
        return;
      }
      const p = data.plan;
      $('planFields').textContent = `${blueprints[p.type][0]} · ${p.teams} 组 · 每组 ${p.rounds} 题 · 每题 ${p.delay} 秒 · ${timingSummary(p.timing, p.lecture)}。${data.groups ? '含名单 '+ data.groups.flat().length + ' 人' : '不含名单'}，${data.names.some((name,i)=>name!==`第${i+1}组`) ? '含自定义组名，' : ''}${data.needsBank ? '需要另选题库' : data.rows ? '含题库 '+data.rows.length+' 题' : '使用内置题库'}${data.previous ? '，含上次错题统计' : ''}。载入将替换当前未保存的设置。`;
      $('applyPlan').hidden = $('applyPlan').disabled = false;
    }, () => { candidate = null; $('planFields').textContent = ''; $('applyPlan').hidden = $('applyPlan').disabled = true; });
    $('applyPlan').onclick = () => {
      if (!candidate) return;
      active = -1; previousReport = null;
      if (candidate.s) {
        use(candidate.profile);
        host.start({ mode:profile.plan.mode,lesson:profile.plan,restored:candidate.s });
      } else { use(candidate); prepare('已载入配置，检查分组后即可上课。'); }
    };
  }
  let hudKey = '', hudStats = null, cueTimer, cueText = '', lastSecond = -1, lastBossSecond = -1;
  const put = (id, value) => { const el = $(id); if (el.textContent !== value) el.textContent = value; };
  function acknowledge(s, message) {
    clearTimeout(cueTimer); cueText = message;
    $('deskLive').textContent = cueText;
    cueTimer = setTimeout(() => { cueText = ''; hudKey = ''; if (!s.finished) hud(s); }, 1550);
  }
  function hud(s) {
    if (!s.lesson) return;
    const flying = s.state === 'run', sending = flying && s.timing.manual;
    const reveal = s.state === 'reveal', asking = s.state === 'question', wait = s.awaiting;
    const pending = asking && !wait;
    const advance = flying || wait || (reveal && s.lecture);
    const clock = flying ? Math.max(0, Math.ceil(s.wait)) : 0;
    const bossClock = s.lesson.goal === 'boss' && s.defeatedAt == null ? bossSeconds(s) : -1;
    const key = s.turn+'|'+s.state+'|'+Number(wait)+Number(s.lecture)+Number(s.concealed)+Number(s.practice)+Number(s.discussing)+Number(s.timing.manual)+'|'+s.records.length;
    if (key === hudKey && lastSecond === clock && lastBossSecond === bossClock && (!pending || $('deskAdd').disabled === (s.left >= 120))) return false;
    lastSecond = clock; lastBossSecond = bossClock;
    if (key !== hudKey) {
      hudKey = key;
      const focused = document.activeElement;
      if ((focused?.matches('[data-answer]') && (!pending || s.discussing)) ||
          (focused === $('deskAdd') && !pending) || (focused === $('deskAdvance') && !advance) ||
          (focused === $('deskDiscuss') && !s.canDiscuss) || (focused === $('deskRepair') && !reveal)) focusStage();
      if (cueText && (!pending || s.discussing)) {clearTimeout(cueTimer);cueText='';}
      $('deskAdd').hidden = !pending;
      $('deskAdvance').hidden = !advance;
      put('deskAdvance', flying ? '立即出题 ↵' : wait ? '揭晓答案 ↵' : s.turn >= s.total ? '结课 ↵' : '下一题 ↵');
      $('deskRepair').hidden = !reveal || s.practice || !['timeout','wrong'].includes(s.judgment);
      $('deskDiscuss').hidden = !s.canDiscuss;
      $('deskDiscuss').setAttribute('aria-pressed',String(s.discussing));
      put('deskDiscuss', s.discussing ? reveal ? '继续计时 ↵' : '继续作答 ↵' : reveal ? '暂停讲解' : '先讨论');
      $('challenge').classList.toggle('discussing',s.discussing);
      $('challenge').classList.toggle('locked',wait);
      const current = s.activeName, next = s.nextName;
      $('briefTurn').hidden = !flying;
      put('turnName', flying ? current : '');
      put('turnGoal', flying ? missionText(s.lesson) : '');
      put('nextLabel', next ? '下一棒' : '最后一棒');
      put('nextName', next || '准备结课');
      const reading = pending ? `${current}，第${s.turn}题，${s.q.q.row[0]}。${s.q.list.map((a,i)=>(s.original || s.q.typed || s.q.list.length>2 ? i+1 : ['左','右'][i])+'，'+a).join('。')}${s.discussing ? '。讨论中，已停表。' : ''}` :
        wait ? `${current}，${s.lead.answer == null?'时间到':'已锁定'}，等待老师揭晓` : reveal ? $('feedback').textContent + (next ? `。下一棒 ${next}` : '') : `${current}准备，${sending ? '等待老师发题，按回车出题' : missionText(s.lesson)}`;
      put('lessonReader',reading);
      if (!hudStats) hudStats = new LiveProgress(s);
      hudStats.task = hudStats.update(s);
      $('deskLive').title = hudStats.task.text;
    }
    if (pending) $('deskAdd').disabled = s.left >= 120;
    if (flying) {
      put('turnCount', s.waitingToAsk ? 'Ⅱ' : String(clock || 1));
      put('turnCall', s.waitingToAsk ? '已停表 · 等待老师发题' : sending ? '准备作答 · 老师发题' : '准备作答 · 倒计时');
      const span = s.turn ? s.timing.gap : s.timing.first;
      $('turnDial').style.setProperty('--arc', s.waitingToAsk ? '1turn' : (span ? Math.min(1, clock / span) : 1) + 'turn');
    }
    const remaining = bossClock >= 0 ? bossTime(s) : hudStats.task.caption;
    const cue = s.discussing ? reveal ? '讲解中 · 已停表' : '讨论中 · 已停表' : sending ? s.waitingToAsk ? '等老师发题 · 已停表' : `可提前发题 · ${clock} 秒后停表` : wait ? '等待老师揭晓' : s.practice ? reveal && s.judgment==='right' ? '补答成功 ✓' : '补答 · 不计分' : pending && s.assisted ? `追赶 +${s.extraTime} 秒` : remaining;
    put('deskLive',cueText || cue);
    return true;
  }
  function command(s, key, reason = '') {
    if (s.finished) return;
    const wasOpen = !$('modal').hidden;
    if (wasOpen) hide();
    const ok = s.control(key, key === 'skip' ? reason : '');
    if (ok && key === 'discuss') { clearTimeout(cueTimer); cueText = ''; focusStage(); }
    if (s.finished) return;
    if (!ok && wasOpen) { live(s); showError('当前阶段无法执行这项操作，请继续上课。'); return; }
    if (key === 'lecture' || key === 'conceal' || key === 'manual') {
      host.draw(); live(s); return;
    }
    hudKey = '';
    host.draw();
    const feedback = {plus:'还剩 '+Math.ceil(s.left)+' 秒',minus:'还剩 '+Math.ceil(s.left)+' 秒',reissue:s.practice?'补答 · 不计分':'已重发本题',skip:'已跳过 · 不计分'};
    if (ok && feedback[key]) acknowledge(s,feedback[key]);
    if (!ok && !wasOpen) acknowledge(s,'已到时间边界');
  }
  // The dialog follows the battle in DOM order. Returning to a neutral heading keeps the
  // next Tab on the current question and prevents Enter from pressing the pause button.
  function focusStage() {
    if ($('modal').hidden && !$('battle').hidden && !$('teacherStrip').hidden)
      $('matchMode').focus({ preventScroll:true });
  }
  function attach(s) {
    clearTimeout(cueTimer); cueText = '';
    $('challenge').setAttribute('aria-live', s?.lesson ? 'off' : 'polite');
    $('onDeck')?.remove();
    $('briefTurn')?.remove();
    if (!s?.lesson) {
      $('deskLive').textContent = $('lessonReader').textContent = '';
      $('challenge').classList.remove('locked','discussing');
      $('deskDiscuss').hidden = true;
      $('deskLive').removeAttribute('title');
      $('challenge').removeAttribute('tabindex');
      $('matchMode').removeAttribute('tabindex');
    } else {
      $('challenge').tabIndex = 0;
      // Only the two live controls are removed at the end of class. Keep
      // formatting whitespace inside the template across repeated lessons.
      $('sides').after(...$('liveCall').content.cloneNode(true).children);
      $('onDeck').hidden = false;
      $('matchMode').tabIndex = -1;
    }
    hudKey = ''; hudStats = null;
    const tools = $('teacherStrip');
    tools.hidden = !s?.lesson;
    $('app').classList.toggle('inLesson',!!s?.lesson);
    $('deskDiscuss').onclick = $('deskRepair').onclick = $('deskAdd').onclick = $('deskPause').onclick = $('deskAdvance').onclick = null;
    if (!s?.lesson) return;
    $('deskDiscuss').onclick = () => { if (s.canDiscuss && $('modal').hidden) command(s,'discuss'); };
    $('deskAdd').onclick = () => { command(s,'plus'); focusStage(); };
    $('deskRepair').onclick = () => command(s,'reissue');
    $('deskPause').onclick = () => live(s);
    $('deskAdvance').onclick = () => {
      if (!tools.hidden && $('modal').hidden && !$('deskAdvance').hidden) command(s,s.state === 'run' ? 'ask' : s.awaiting ? 'reveal' : 'next');
    };
    hud(s);
  }
  function live(s) {
    if (!s.lesson || s.finished) return;
    const stats = analyze(s), p = s.lesson;
    const asking = s.state === 'question', reveal = s.state === 'reveal', pending = asking && !s.awaiting;
    const previous = (asking || reveal) && stats.missed.find(q=>q.row[0]===s.q.q.row[0]) || stats.missed[0];
    const action = (key,label,enabled = true) => `<button class="plainKey" data-order="${key}" ${enabled?'':'disabled'}>${label}</button>`;
    const title = s.discussing ? reveal ? '讲解已停表' : `讨论中 · 暂停在 ${Math.ceil(s.left)} 秒` : asking ? s.awaiting ? '等待揭晓' : '还剩 '+Math.ceil(s.left)+' 秒' : reveal ? '讲解中' : s.waitingToAsk ? '等老师发题' : '飞行中';
    screen('CONTROL','课堂已暂停', `<div class="editSplit"><section>
      ${taskSummary(stats.task)}<p>${esc(s.activeName)} · ${title} · ${duration(s.lessonTime)}</p>
      <div class="orderGrid">
      ${action('minus','缩短 5 秒',pending && s.left > 1)}${action('plus','延长 5 秒',pending && s.left < 120)}
      ${reveal ? action('next','继续下一题') : asking ? action('reveal',s.awaiting ? '揭晓答案' : '展示答案 · 不计分') : action('ask','立即出题')}
      ${action('reissue',reveal ? '补答 · 不计分' : '重新发题',asking || reveal)}
      ${action('lecture','老师揭晓　'+(s.lecture?'开':'关'))}${action('conceal','编号投屏　'+(s.concealed?'开':'关'))}
      ${action('manual','老师发题　'+(s.timing.manual?'开':'关'))}
      </div>
      ${pending ? `<div class="deskRow"><select id="skipWhy" aria-label="跳过原因">${list(skipReasons.map(v=>[v,v]),skipReasons[0])}</select>${action('skip','跳过本题')}</div>` : ''}
      <div class="deskRow">${chip('liveComfort','画面与声音')}${chip('backupLesson','备份进度')}${chip('endClass','提前结课')}</div>
      <small>按 B 可停表讨论，按回车恢复。重发保留已用时间。跳题保留原因并轮换，展示和补答均不计分。锁定后需先揭晓。</small>
      </section><section>${statsLine([['正确率',rate(stats.correct,stats.n,s.lesson)],['待参与',summaryCount(s,stats.players.length-stats.participated)],['最高连对',stats.peak]])}
      ${table(['组别','进度','正确率','连对','待参与'],stats.teams.map((t,i)=>[s.concealed ? `${i+1}组` : t.name,`${t.moved}/${p.rounds}`,rate(t.correct,t.n),s.members[i].streak,t.members.filter(v=>!v.submitted).length]))}
      ${previous ? `<details><summary>${(asking || reveal) && previous.row[0]===s.q.q.row[0]?'本题先前误选':'展开易错点'} · 投屏时注意遮挡答案</summary><p>${esc(previous.row[0])}</p><p>${esc(previous.wrong.map(([v,n])=>`${studentText(previous.row,v)} ×${n}`).join(' · '))}　超时 ${previous.timeout} 次</p></details>` : '<small>尚未出现错题</small>'}
      </section></div>`, [['继续上课', hide, true]],hide);
    $('liveComfort').onclick = () => host.comfort(() => live(s));
    $('backupLesson').onclick = () => {
      const back=()=>live(s);
      screen('BACKUP','备份本节课',`<p>已完成 ${stats.moved} / ${s.total} 轮。下载的明文文件会包含本节作答、剩余时间、分组人数、题序${profile.rows?'和自选题库':''}。默认用编号替代姓名和组名。</p>
        <label class="switch"><input type="checkbox" id="backupNames">同时保留真实组名和已有名单</label>
        <p>在另一台电脑打开同版本游戏，点「教师中心 → 课堂档案 → 导入配置或进度」。确认后从暂停状态继续，背景飞行重新布置。请妥善保管文件。</p><div id="backupStatus" role="status"></div>`,
        [['返回控制台',back],['下载进度',()=>{
          try {
            const named=$('backupNames').checked;
            const content=checkpoint(s,profile,named);
            if (new Blob([content]).size>10*1024*1024) throw Error('进度超过 10 MB，请先导出成绩，分节上课。');
            downloadPlan(content,named?'课堂进度-含组名及名单':'课堂进度-编号');
            $('backupStatus').textContent = '已生成进度文件，请确认下载成功后再退出。';
          } catch(e) {showError(e.message);}
        },true]],back,true);
    };
    $('endClass').onclick = () => screen('LAND','提前结束这节课？',`<p>已完成 ${stats.moved} / ${s.total} 轮。当前未揭晓的答案不会计分，结课后可以导出明细。</p>`,
      [['返回控制台',()=>live(s)],['确认结课',()=>s.conclude(true),true]],()=>live(s),true);
    for (const button of all('[data-order]')) button.onclick = () => command(s,button.dataset.order,$('skipWhy')?.value);
  }
  function studentReport(data) {
    const {s,stats} = data;
    const summary = s.aborted ? '本课提前结束' : stats.task.met ? '任务达成' : '再接再厉';
    const flight = s.shared ? s.boss.hp ? '母舰剩余 '+s.boss.hp+' 耐久' : '母舰已击破' : '分组任务';
    const honors = classHonors(stats), rank = Math.max(...s.members.map(m=>m.rank));
    const contribution = t => s.shared ? t.damage : t.points;
    const max = Math.max(1, ...stats.teams.map(contribution));
    const teams = stats.teams.slice().sort((a,b)=>contribution(b)-contribution(a));
    screen('HONORS',summary,`<div class="classResult"><div class="resultHero"><img src="${vehicleAssets['angle'+s.pilot+rank]}" alt="领航战机"><div><strong class="sortieStars" aria-label="课堂 ${honors.stars} 星">${'★'.repeat(honors.stars)+'☆'.repeat(3-honors.stars)}</strong><b>${honors.title} · Lv.${rank}</b><small>${esc(flight)} · 连对 ${stats.peak} 题</small></div></div>
      <section>${taskSummary(stats.task)}${statsLine([['答对 / 计分题',`${stats.correct} / ${stats.n}`],['参与',`${stats.participated} / ${summaryCount(s,stats.players.length)}`],['全班正确率', rate(stats.correct,stats.n,s.lesson)]])}</section></div>
      <div class="honorGoals">${honors.goals.map(([name,met])=>`<span class="${met?'earned':''}">${met?'★':'☆'} ${name}</span>`).join('')}</div>
      <div class="teamResults">${teams.map(t=>`<div><i style="width:${100*contribution(t)/max}%"></i><span>第${t.index+1}组　${t.points === max && !s.aborted && !s.shared ? '★' : ''}</span><b>${s.shared? t.damage+' 伤害' : t.points+' 分'}</b><small>答对 ${t.correct}/${t.n} · Lv.${s.members[t.index].rank}</small></div>`).join('')}</div>
      <div class="deskRow">${chip('studentView',s.groups ? '按编号看我的贡献' : '查看本组贡献')}${stats.missed.length ? chip('projectMissed','投屏讲评') : ''}${chip('flightReview','复习易错题',stats.missed.length ? '' : 'disabled')}</div>
      <p>${stats.missed.length ? `有 ${stats.missed.length} 道题值得再练，老师可在复盘中生成下一节课。` : stats.n ? '已完成的题全部答对！' : '本次暂无计分题。'}${s.aborted?' 已保留完成的轮次。':''}</p>`,
      [['首页',host.lobby],['返回备课',()=>{host.lobby();prepare();}],['教师复盘',()=>teacherReport(data,()=>studentReport(data)),true]], null);
    if ($('projectMissed')) $('projectMissed').onclick = () => projection(data,()=>studentReport(data));
    $('flightReview').onclick = () => chooseReview(data,()=>studentReport(data));
    $('studentView').onclick = () => personal(data);
  }
  function projection(data, back, initial = 0) {
    const cards = reviewCards(data.s.records,data.stats);
    if (!cards.length) return;
    // The class can try once more before opening the explanation. This cue
    // never leaves this card, even when moving back through the deck.
    let index = Math.min(initial, cards.length - 1), revealed = false, vote = -1, attempt=null;
    screen('DEBRIEF','投屏讲评',`
      <div class="pilotNav boardNav"><strong id="boardIndex"></strong>
      <small>只看计分题 · 隐藏名单</small>${chip('boardBack','‹ 上一题')}</div>
      <section id="boardCard" tabindex="-1" aria-live="polite" aria-atomic="true"></section>
      <small class="boardTip">← → 切题　·　空格揭晓或收起　·　选项按本课展示合并</small>`,
      [['返回',back],['下一题 ›',()=>move(1)],['揭晓讲解',()=>toggle(),true]],back);
    const card = $('boardCard'), previous = $('boardBack'), next = $('modalActions').children[1], reveal = $('modalActions').lastElementChild;
    const showCard = () => {
      const q = cards[index];
      previous.disabled = index === 0;
      next.disabled = index + 1 >= cards.length;
      $('boardIndex').textContent = `第 ${index+1} / ${cards.length} 题`;
      reveal.textContent = revealed ? '收起讲解' : '揭晓讲解';
      reveal.setAttribute('aria-expanded',String(revealed));
      reveal.setAttribute('aria-controls','boardCard');
      card.classList.toggle('shortCard',q.prompt.length<=26 && q.options.every(o=>o.text.length<=14));
      const illustration=q.image?`<img alt="本题配图" class="boardFigure" src="${esc(q.image)}">`:'';
      card.innerHTML = `<h3>${esc(q.prompt)}</h3>${illustration}<div class="boardChoices">${q.options.map(({text,count},i)=>{
        const right = revealed && text === q.answer;
        const tag = revealed ? 'div' : 'button';
        const attr = revealed ? '' : ` data-vote="${i}" aria-pressed="${i===vote}"`;
        return `<${tag} class="boardOption${right?' boardRight':''}"${attr}><kbd>${i+1}</kbd><span>${esc(text)}</span>${revealed ? `<strong>${right?'✓ ':''}${count} 次</strong><i aria-hidden="true" style="width:${100*count/q.total}%"></i>` : ''}</${tag}>`;
      }).join('')}</div>` + (revealed ? `<div class="boardFeedback"><small>${attempt!==null?`刚才试答 · ${attempt?'答对了':'再想想'}　｜　`:vote<0?'':`刚才选了 ${vote+1} · ${q.options[vote].text===q.answer?'答对了':'再想想'}　｜　`}答对 ${q.correct} / ${q.total} 次　·　超时 ${q.timeout} 次　·　补答不计入</small><b>正解　${esc(q.answer)}</b>${q.explanation ? `<p>${esc(q.explanation)}</p>` : ''}</div>` : '<p class="boardPrompt" id="boardCue"></p>');
      if (!revealed && q.exercise){
        const host=card.querySelector('.boardChoices');
        const pad=createAnswerPad(host,q.exercise,{submit:value=>{
          attempt=value===q.exercise.right;pad.lock(true,value);toggle();
        }});
        $('boardCue').textContent=questionLabels[q.exercise.kind]+'　·　试答不计分';
      }else if (!revealed) updateCue();
      card.focus({preventScroll:true});
      $('body').scrollTop = 0;
      if (revealed) {
        const answer = card.querySelector('.boardFeedback');
        if (answer.getBoundingClientRect().top > $('body').getBoundingClientRect().bottom - 76)
          $('body').scrollTop = answer.getBoundingClientRect().top - $('body').getBoundingClientRect().top - 52;
      }
    };
    function updateCue() {
      const size = cards[index].options.length;
      $('boardCue').textContent = vote < 0 ? `再试一次，点选或按 1 到 ${size}。这次不计分。` : `这次选了 ${vote+1}，说说你的理由。再点一次可取消。`;
    }
    function selectOption(i) {
      if (revealed || i<0 || i>=cards[index].options.length) return;
      vote = vote===i ? -1 : i;
      for (const option of card.querySelectorAll('[data-vote]')) option.setAttribute('aria-pressed',String(+option.dataset.vote===vote));
      updateCue();
      card.focus({preventScroll:true});
    }
    card.onclick = e => {
      const option = e.target.closest('[data-vote]');
      if (option) selectOption(+option.dataset.vote);
    };
    function move(by) {
      if (index+by<0 || index+by>=cards.length) return;
      index+=by; revealed=false; vote=-1; attempt=null;showCard();
    }
    function toggle() { revealed=!revealed; if (!revealed) {vote=-1;attempt=null;} showCard(); }
    previous.onclick = () => move(-1);
    card.onkeydown = e => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing || e.target.closest('.answerPad')) return;
      if (/^(Digit|Numpad)[1-4]$/.test(e.code)) {
        e.preventDefault();
        if (!e.repeat) selectOption(Number(e.code.at(-1))-1);
        return;
      }
      if (!['ArrowLeft','ArrowRight','Space','Enter','NumpadEnter'].includes(e.code)) return;
      if (e.target.closest('[data-vote]') && !e.code.startsWith('Arrow')) {
        if (e.repeat) e.preventDefault();
        return;
      }
      e.preventDefault();
      if (e.repeat) return;
      if (e.code==='ArrowRight' || e.code==='ArrowLeft') move(e.code==='ArrowRight'?1:-1);
      else toggle();
    };
    showCard();
  }
  function personal(data) {
    const {s,stats} = data;
    screen('MY TURN','我的飞行记录',`<label>选择自己的${s.groups ? '组别和编号' : '小组'}<select id="seatView">${list([['','请选择'],...stats.teams.flatMap(t=>t.members.map(m=>[t.index+'-'+m.index,`第${t.index+1}组${s.groups ? ` · ${m.index+1}号` : ''}`]))],'')}</select></label><div id="mySteps" aria-live="polite"></div>`,[['返回全班',()=>studentReport(data),true]],()=>studentReport(data),true);
    $('seatView').onchange = () => {
      if (!$('seatView').value) { $('mySteps').replaceChildren(); return; }
      const [i,j] = $('seatView').value.split('-').map(Number), m = stats.teams[i].members[j];
      const misses = s.records.filter(e=>e.team===i && e.student===j && e.graded && e.status!=='right');
      $('mySteps').innerHTML = statsLine([[s.groups?'我的贡献':'本组贡献',`${m.points} 分`],['答对',`${m.correct}/${m.n}`],['补答成功',`${m.recovery}/${m.extra}`],['小组总分',stats.teams[i].points]]) +
        `<p>${m.recovery ? '补答成功，继续保持！' : ''}${m.topics.size ? '下次重点练习 · '+esc([...m.topics].join('、')) : m.n ? '下一步 · 帮同组伙伴讲一题' : '下轮可以从热身侦察开始。'}</p>` +
        (misses.length ? misses.map(r=>`<p>${esc(r.row[0])}<br>我的选择　${esc(studentText(r.row,r.choice) ?? '未提交')}<br><b>正解　${esc(answerText(r.row))}</b><br>${esc(r.row[5])}</p>`).join('') : `<p>${m.n ? '本次计分题全部答对！' : '这次还没有计分题。'}</p>`);
    };
  }
  function teacherReport(data, back, returnItem = -1) {
    const {s,stats} = data;
    const reopen = () => teacherReport(data,back);
    const opts = [['teams','各组表现'],['people','参与情况'],['items','逐题分析'],['timeline','作答回放']];
    const pending = stats.players.length - stats.participated;
    const focus = stats.missed[0];
    const message = focus ? `待讲评 ${stats.missed.length} 题　·　这题共 ${focus.n} 次计分，${focus.misses} 次未答对${focus.timeout ? `，其中 ${focus.timeout} 次超时` : ''}` :
      stats.n ? '计分题全部答对，可让各组轮流讲解思路。' : '这节课还没有计分题。';
    screen('ANALYTICS','教师复盘',`
      <div class="pilotNav"><b>${esc(blueprints[s.lesson.type][0])} · ${esc(data.time)}</b><span>${s.aborted?'提前结课':'已完成'} · 计时 ${duration(s.lessonTime)}</span>
      <label class="switch"><input id="realNames" type="checkbox">显示并导出姓名</label></div>
      ${statsLine([['全班正确率',rate(stats.correct,stats.n,s.lesson)],['平均提交',mean(stats)],['未参与',summaryCount(s,stats.players.length-stats.participated)],['超时',stats.timeout],['跳题 / 展示',`${stats.skipped} / ${stats.shown}`],['补答正确',`${stats.recovery}/${stats.extra}`]])}
      <div class="reviewAction"><div><b>${esc(message)}</b>${focus ? `<span>${esc(focus.row[0])}</span>` : ''}</div>
      ${pending ? chip('pendingFirst',`${summaryCount(s,pending)}未提交 ›`) : ''}${focus ? chip('reviewBoard','投屏讲评 ›') : ''}</div>
      <div class="reportBar"><nav class="deskTabs" aria-label="复盘内容">${opts.map(([key,title])=>`<button data-report="${key}">${title}</button>`).join('')}</nav>
      <div class="deskRow">${chip('lessonScore','导出匿名成绩 CSV ↓')}${chip('lessonMissed','导出错题 CSV ↓',stats.missed.length?'':'disabled')}${chip('sameLesson','同题序再来')}</div></div>
      <div id="reportContent"></div>
      <small id="exportWarning">成绩表包含题目和作答详情，默认使用编号。请妥善保存。</small>`,
      [['返回',back],['备课',()=>{host.lobby();prepare();}],['生成巩固课',()=>chooseReview(data,reopen),true]],back);
    if (!stats.missed.length) $('modalActions').lastElementChild.disabled = true;
    let tab = 'teams';
    const named = () => $('realNames').checked;
    const tn = i => named() ? stats.teams[i].name : `第${i+1}组`;
    const sn = (i,j) => named() ? stats.teams[i].members[j].name : `${j+1}号`;
    function render(k = tab) {
      tab = k;
      for (const b of all('[data-report]')) b.setAttribute('aria-pressed', k === b.dataset.report);
      const root = $('reportContent');
      if (k === 'teams') root.innerHTML = table(['小组','贡献分','正确率','进度','均时','超时','待参与','母舰伤害'],stats.teams.map(t=>[tn(t.index),t.points,rate(t.correct,t.n),`${t.moved}/${s.lesson.rounds}`,mean(t),t.timeout,t.members.filter(m=>!m.submitted).length,t.damage])) +
        `<small>平均用时只统计实际提交。超时算一次未答对，跳过、展示、中途结束和补答不计分。${s.aborted ? `中途结束 ${stats.interrupted} 题，未开始 ${s.total-stats.moved-stats.interrupted} 题。` : ''}</small>`;
      if (k === 'people') {
        root.innerHTML = `<label class="switch"><input id="onlyPending" type="checkbox">只看还没提交过的${s.groups?'学生':'队伍'}</label><div id="rollCall"></div>`;
        const fill = () => { $('rollCall').innerHTML = table(['组别',s.groups?'成员':'参赛方','提交','答对 / 计分','平均用时','贡献','状态','错题主题'],stats.teams.flatMap(t=>t.members.filter(m=>!$('onlyPending').checked || !m.submitted).map(m=>[tn(t.index),s.groups ? sn(t.index,m.index) : tn(t.index),m.submitted,`${m.correct}/${m.n}`,mean(m),m.points,attendance(m),[...m.topics].join('、') || '—']))); };
        $('onlyPending').onchange = fill; fill();
      }
      if (k === 'items') {
        root.innerHTML = `<small>按错误次数排序。区分度比较其余题成绩上、下各三分之一的答对率，至少 6 人且各有 2 道其他记录才估算。仅供教师参考。</small>` +
        (stats.items.map((q,i) => `<details class="itemRow" ${i===0?'open':''}><summary>${esc(q.row[0])}　<b>${rate(q.correct,q.n)} · ${q.difficulty}</b></summary>
        <p>正解　${esc(answerText(q.row))}　${esc(q.row[5])}</p><p>错误 ${q.misses} / ${q.n}，其中超时 ${q.timeout} 次。${q.wrong.length ? '误选 '+esc(q.wrong.map(([v,n])=>`${studentText(q.row,v)} ×${n}`).join('、')) : ''}</p>
        <div class="reviewRow"><small>区分度 ${q.discrimination ?? '样本不足'} · 平均 ${mean(q)}</small>${q.misses ? `<button class="plainKey" data-project="${i}">投屏讲这题 ›</button>` : ''}</div></details>`).join('') || '<p>还没有计分题。</p>');
      }
      if (k === 'timeline') {
        if (!s.records.length) { root.innerHTML='<p>本次还没有作答记录。</p>'; return; }
        root.innerHTML = `<div class="pilotNav">${chip('prevStep','‹ 上一条')}<label><input id="replayIndex" aria-label="回放位置" type="range" min="0" max="${s.records.length-1}" value="0"></label>${chip('nextStep','下一条 ›')}</div><div id="playback"></div>`;
        const slider = $('replayIndex');
        const seek = i => {
          slider.value = i; const r = s.records[+slider.value];
          $('prevStep').disabled = +slider.value===0; $('nextStep').disabled = +slider.value===s.records.length-1;
          $('playback').innerHTML = `<b>第 ${r.turn} 轮 · ${esc(tn(r.team))} ${s.groups?esc(sn(r.team,r.student)):''}　${duration(r.at)}</b><p>${esc(r.row[0])}</p>
            ${r.row[7]?`<img class="boardFigure" src="${esc(r.row[7])}" alt="本题配图">`:''}
            ${requiresInput(r.row)?`<p>作答　${esc(studentText(r.row,r.choice)??'未提交')}<br>正解　${esc(answerText(r.row))}</p>`:''}
            <div class="traceAnswers">${r.choices.map((v,j)=>`<span class="${v===r.choice?'picked':''}">${j+1}. ${esc(v)} ${v===r.row[1]?'✓':''}</span>`).join('')}</div>
            <p>${r.practice?'补答　':''}${outcomes[r.status]} · ${esc(r.reason)} ${r.seconds.toFixed(1)} 秒　+${r.points} 分　${esc(r.row[5])}</p><small>按原选项顺序回放作答 · 题序编号 ${s.lesson.seed}</small>`;
        };
        slider.oninput=()=>seek(+slider.value); $('prevStep').onclick=()=>seek(+slider.value-1); $('nextStep').onclick=()=>seek(+slider.value+1); seek(0);
      }
    }
    // Missed items are the first block in the sorted item list. On return
    // restore just the item, never the teacher's earlier name visibility.
    $('reportContent').onclick = e => {
      const item = e.target.closest('[data-project]');
      if (!item) return;
      const i = +item.dataset.project;
      projection(data, () => teacherReport(data,back,i), i);
    };
    for(const b of all('[data-report]')) b.onclick=()=>render(b.dataset.report);
    if (focus) $('reviewBoard').onclick = () => projection(data,reopen);
    if (pending) $('pendingFirst').onclick = () => {
      render('people');
      $('onlyPending').click();
      $('onlyPending').focus({preventScroll:true});
      $('onlyPending').scrollIntoView({block:'nearest'});
    };
    $('realNames').onchange=()=>{
      $('lessonScore').textContent = named() ? '导出含姓名的成绩 CSV ↓' : '导出匿名成绩 CSV ↓';
      $('exportWarning').textContent = named() ? '当前显示真实组名和姓名。请先停止投屏，下载后妥善保存。' : '导出仅用编号替代组名和姓名，仍会含题目和作答详情。';
      render();
    };
    $('lessonScore').onclick = () => downloadCsv('星穹战机-课堂成绩'+(named()?'-含姓名':'-编号')+'.csv',reportLines(s,stats,named()));
    $('lessonMissed').onclick = () => downloadCsv('星穹战机-课堂错题.csv',questionTable(stats.missed.map(q=>q.row)));
    $('sameLesson').onclick = () => {
      host.lobby(); active = -1;
      use({ ...data.snapshot,plan:{...s.lesson} });
      launch();
    };
    if (returnItem >= 0) {
      render('items');
      const rows = all('.itemRow');
      for (let i = 0; i < rows.length; i++) rows[i].open = i===returnItem;
      const q = rows[returnItem];
      q?.querySelector('[data-project]')?.focus({preventScroll:true});
      q?.scrollIntoView({block:'nearest'});
    } else render();
  }
  function chooseReview(data, back) {
    const { s,stats } = data;
    const others = s.bank.filter(v=>!stats.missed.some(q=>q.row[0]===v.row[0]));
    screen('REVISION','错题巩固课',`<p>${stats.missed.length} 道错题，附上次答对率和误选分布。配置文件含题目和解析，不附名单及个人明细。</p>
      <div class="revisionList">${stats.missed.map(q=>`<p><b>${q.misses} 次未答对</b>　${esc(q.row[0])}</p>`).join('')}</div>
      <details><summary>从原题库补充题目（${others.length}）</summary><div class="revisionList">${others.map((q,i)=>`<label class="switch"><input data-extra="${i}" type="checkbox">${esc(q.row[0])}</label>`).join('')}</div></details>
      <label class="switch"><input type="checkbox" id="retainTeams" checked>本页继续沿用刚才的分组</label><small>导出的巩固课可在另一台电脑的“教师中心 → 课堂档案”导入。</small><p id="reviewMessage" role="status"></p>`,
      [['返回',back],['下载巩固课',()=>{
        const plan = create(); if (!plan) return; downloadPlan(packLesson(plan,true,false),'下次巩固课');
        $('reviewMessage').textContent = `已生成 ${plan.rows.length} 题的巩固课配置。`;
      }],['带入备课',()=>{
        const plan = create(); if (!plan) return;
        if ($('retainTeams').checked) { plan.groups=s.groups; plan.names=s.members.map(m=>m.name); plan.plan.concealed=s.concealed; }
        active=-1; host.lobby(); use(plan); prepare('已带入错题与上次分布，揭晓时显示对照。');
      },true]],back,true);
    function create() {
      const chosen = all('[data-extra]:checked');
      const cap = s.members.length * maxRounds(s.members.length);
      if (stats.missed.length + chosen.length > cap) { showError(`本次最多安排 ${cap} 题，请减少补充题。`); return null; }
      return reviewProfile(s,stats,chosen.map(el=>others[+el.dataset.extra].row));
    }
  }
  function report(s) {
    const data = {s, time:timed(), stats:analyze(s), snapshot:JSON.parse(JSON.stringify(profile))};
    previousReport = data;
    studentReport(data);
  }
  return {prepare,defaultRewards,rosterEditor,fromHall,live,attach,command,report,hud,focusStage,currentPlan:()=>profile.plan};
}
