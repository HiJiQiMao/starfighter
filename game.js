import { timingFor, timingSummary, answerLimit } from './timing.js';
import { restoreTimings, timingPanel } from './settings.js';
import { FlightTrace } from './replay.js';
import { tours, branches, missions, codes, migrateLog, ranks, contractText, settle, nextObjective } from './campaign.js';
import { createBankDesk } from './library.js';
import { createClassroom } from './classroom.js';
import { blueprints, rate } from './lesson.js';
import { comfort, preferences, restoreOptions, flashGain, transition, commonSignal } from './session.js';
import { motor, backgroundMusic, createMixer, prepareMusic, createSfx } from './sound.js';
let turbine, musicTrack, mixer, sfx, previewTimer, orbStreak = 0, lastOrbAt = 0;
import { airframes, flag } from './interceptor.js';
import { Squad, modes, teamNames } from './squad.js';
import { forms, combos, stages, difficulties } from './flight.js';
import { normalizeRows, splitRoster, spreadsheet, worksheet, downloadCsv, sample } from './bank.js';
import { FrameWindow } from './rendering.js';
import { createWorld } from './world.js';
import pilots from './art/pilots.json';
import banks from './art/questions.json';
const $ = (id) => document.getElementById(id),
  all = (s) => [...document.querySelectorAll(s)],
  clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const read = (key, def) => {
  try {
    return JSON.parse(localStorage.getItem('nova.sunchase4.' + key)) ?? def;
  } catch {
    return def;
  }
};
const save = (key, v) => {
  try {
    localStorage.setItem('nova.sunchase4.' + key, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
};
const names = ['焰尾 · 逐日', '折光 · 幻羽', '霜脊 · 凛冬'],
  powers = ['烈焰清场', '分裂射击', '冻结敌群'];
const subjects = ['全科挑战', ...banks.map((b) => b[0].split(' ')[0])];
let difficulty = clamp(read('difficulty', 1) | 0, 0, 2),
  originalOptions = read('originalOptions', false) === true,
  lectureMode = read('lectureMode', false) === true,
  artAnimation = null,
  custom = null,
  retryRows = null,
  retrySource = null,
  timings = restoreTimings(read('timings', null), read('delay')),
  stars = Array.from({ length: 6 }, (_, i) => clamp(read('stars', [])[i] | 0, 0, 3)),
  runMode = 'normal',
  mission = 0,
  currentSquad = null,
  setup = null,
  superTimer = 0,
  showcase = 0,
  quality = ['medium', 'high'].includes(read('quality')) ? read('quality') : 'auto',
  dirs = [0, 0],
  gallery = 0;
let pilot = clamp(read('pilot', 0) | 0, 0, 2),
  quiz = read('quiz', true) !== false,
  subject = clamp(read('bank', 0) | 0, 0, banks.length),
  sound = read('sound', true) !== false,
  musicMode = read('musicMode', false) === true,
  ac,
  game = null,
  phase = 'home',
  dialog = false;
let trace = null, playback = null;
const frameHistory = new FrameWindow();
let tour = 0, branch = 0, logbook = migrateLog(read('campaign',{}),stars);
if (!ranks(logbook)[logbook.title][2]) logbook.title = 0;
Object.assign(comfort,restoreOptions(read('comfort', {})));
$('app').classList.toggle('highContrast', comfort.contrast);
function changePhase(next) { phase = transition(phase, next); }
const explaining = s => s?.lesson ? s.lecture : lectureMode;
const bestKey = () => (difficulty === 1 ? '' : 'd' + difficulty + ':') + bestMode() + (runMode === 'expedition' && tour ? `:t${tour}:b${branch}` : '');
const bestMode = () =>
  retryRows
    ? 'mistakes'
    : custom && quiz && runMode === 'normal'
      ? 'custom'
      : runMode !== 'normal'
        ? runMode + (runMode === 'expedition' ? mission : '')
        : quiz
          ? 'quiz' + subject
          : 'rush';
function tone(freq, duration = 0.08, end = freq, volume = 0.035, type = 'sine', delay = 0) {
  if (!sound || !ac || !mixer || !comfort.effects) return;
  let time = ac.currentTime + delay,
    osc = ac.createOscillator(),
    v = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, time);
  osc.frequency.exponentialRampToValueAtTime(end, time + duration);
  v.gain.setValueAtTime(0.0001, time);
  v.gain.exponentialRampToValueAtTime(volume, time + 0.008);
  v.gain.exponentialRampToValueAtTime(0.0001, time + duration);
  osc.connect(v).connect(mixer.effects);
  osc.start(time);
  osc.stop(time + duration + 0.02);
}
function enableAudio() {
  if (!sound) return;
  try {
    ac ??= new AudioContext();
    if (!mixer) {
      mixer = createMixer(ac);
      mixer.update(sound,comfort);
    }
    turbine ??= motor(ac, mixer.engine, mixer.effects);
    sfx ??= createSfx(ac, mixer.effects);
    musicTrack ??= backgroundMusic(ac, mixer.music, () => {
      displayStatus('《破云追击》加载失败，已保留普通配乐。关闭再开启劲爆模式可重试。');
    });
    if (ac.state === 'suspended') ac.resume().catch(() => {});
  } catch {}
}
function music(value, classroomFocus = false) {
  const level = classroomFocus ? value * 0.45 : value;
  musicTrack?.adjust(sound && comfort.music && !document.hidden ? level : 0, musicMode);
}
function tick() {
  enableAudio();
  tone(540, 0.085, 880);
}
import { Flight, safeLane, mods, price, zones, workshop, carriers } from './flight.js';
import { svg } from './icons.js';
let closeAction,
  elapsedNotice = 0,
  flashTime = 0,
  pressed = null,
  drag = null,
  dirty = true,
  locked = false;
const numberFormat = new Intl.NumberFormat('en-US');
const fmt = (n) => numberFormat.format(Math.round(n));
const num = (v) => (Number.isSafeInteger(v) && v >= 0 ? v : 0);
let route = clamp(read('route', 0) | 0, 0, 2),
  profile = read('pilotBook', {}) || {};
const book = {
  cash: num(profile.cash),
  levels: [0, 1, 2, 3].map((i) => Math.min(5, num(profile.levels?.[i]))),
  runs: Array.isArray(profile.runs)
    ? profile.runs
        .filter(
          (r) =>
            r &&
            typeof r === 'object' &&
            typeof r.mode === 'string' &&
            typeof r.pilot === 'string' &&
            typeof r.date === 'string' &&
            Number.isSafeInteger(r.score) &&
            r.score >= 0,
        )
        .slice(0, 10)
    : [],
  best: profile.best && !Array.isArray(profile.best) && typeof profile.best === 'object' ? profile.best : {},
};
const bankName = () => (retryRows ? '错题练习' : custom ? '我的题库' : subjects[subject]);
const modeName = () => (runMode === 'normal' ? (retryRows || quiz ? bankName() : '无尽飞行') : modes[runMode][0]);
let canSave = true;
function store() {
  try {
    localStorage.setItem('nova.sunchase4.pilotBook', JSON.stringify(book));
    canSave = true;
  } catch {
    canSave = false;
  }
}
function paint(area, home) {
  const app = $('app');
  app.dataset.area = area;
  app.dataset.art = String(home && area === 0 && !pilot);
  app.dataset.view = home ? 'home' : 'flight';
  dirty = true;
}
function menu() {
  const p = pilots[pilot];
  all('.pilot').forEach((b, i) => b.setAttribute('aria-pressed', i === pilot));
  $('quizBtn').setAttribute('aria-pressed', quiz);
  $('rushBtn').setAttribute('aria-pressed', !quiz);
  $('bankBtn').hidden = !quiz;
  text('subjectTitle', bankName());
  text('difficulty', difficulties[difficulty][0] + ' ▾');
  text('best', fmt(num(book.best[bestKey()])));
  if (phase === 'home' && !quiz && custom) text('subjectTitle', '我的题库');
  text('tip', isLight ? '轻量 2D 模式' : quiz ? '每关六题，答对强化' : '飞过强化门，挑战下一关');
  text('specialName', p.spell + ' · ' + powers[pilot]);
  text('wallet', fmt(book.cash));
  $('hangar').querySelector('i').hidden = !book.levels.some((l, i) => l < 5 && price(i, l) <= book.cash);
  $('routeNow').innerHTML = `<small>起飞航线　0${route + 1} / 03</small><strong>${zones[route]}</strong>`;
  $('audio')
    .querySelector('use')
    .setAttribute('href', sound ? '#sound' : '#mute');
  $('audio').setAttribute('aria-label', sound ? '关闭音效和背景音乐' : '开启音效和背景音乐');
  $('audio').setAttribute('aria-pressed', String(sound));
  $('musicBtn').setAttribute('aria-label', musicMode ? '关闭劲爆模式' : '开启劲爆模式');
  $('musicBtn').setAttribute('title', musicMode ? '《破云追击》 · 切回普通配乐' : '劲爆模式 · 播放《破云追击》');
  $('musicBtn').setAttribute('aria-pressed', String(musicMode));
  if (phase === 'home') {
    paint(route, true);
    $('app').dataset.hero = pilot;
    const model = airframes[pilot];
    $('brand').querySelector('b').textContent = logbook.title ? ranks(logbook)[logbook.title][0] : 'NOVA';
    text('serial', model[1]);
    text('shipTitle', model[0]);
    text('classTag', model[3]);
  }
}
flag($('national').getContext('2d'), 0, 0, 150);
$('coinIcon').innerHTML = svg('coin');
$('hangar').querySelector('span').innerHTML = svg('tool');
$('logs').querySelector('span').innerHTML = svg('cup');
for (const [id, step] of [
  ['routePrev', -1],
  ['routeNext', 1],
])
  $(id).onclick = () => {
    route = (route + step + 3) % 3;
    save('route', route);
    tick();
    menu();
  };
all('.pilot').forEach(
  (b, i) =>
    (b.onclick = () => {
      pairPick = null;
      pilot = i;
      save('pilot', i);
      tick();
      menu();
    }),
);
for (const [id, mode] of [
  ['quizBtn', true],
  ['rushBtn', false],
])
  $(id).onclick = () => {
    quiz = mode;
    save('quiz', quiz);
    tick();
    menu();
  };
$('audio').onclick = () => {
  sound = !sound;
  turbine?.adjust(0, sound);
  music(0);
  mixer?.update(sound,comfort);
  save('sound', sound);
  tick();
  menu();
};
$('musicBtn').onclick = () => {
  musicMode = !musicMode;
  if (musicMode && !sound) {
    sound = true;
    save('sound', sound);
  }
  save('musicMode', musicMode);
  tick();
  mixer?.update(sound, comfort);
  dirty = true;
  if (musicMode && !musicTrack) displayStatus('浏览器未能开启声音，请检查音频权限。');
  else if (musicMode && !comfort.music) displayStatus('音乐音量为零，请在「游戏设置」中调高音乐音量。');
  menu();
};
$('fullBtn').hidden = !document.fullscreenEnabled;
$('fullBtn').onclick = () => {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else document.documentElement.requestFullscreen().catch(() => {});
};
import { createFlat } from './light.js';
let world,
  isLight = false,
  lightChoice = read('light', false) === true;
function loadWorld() {
  const canvas = $('world');
  let support = false;
  if (!lightChoice) {
    try {
      support = !!canvas.getContext('webgl2', {
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {}
  }
  if (support) {
    try {
      world = createWorld(canvas, quality, () => frameHistory.reset());
      return;
    } catch (e) {
      console.warn('3D 初始化失败，切换到 2D', e);
      const other = canvas.cloneNode(false);
      canvas.replaceWith(other);
      $('planet')?.remove();
    }
  }
  world = createFlat($('world'), () => { dirty = true; });
  isLight = true;
}
loadWorld();
function html(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}
function text(id, value) {
  const e = $(id);
  if (e.textContent !== String(value)) e.textContent = value;
}
function stopServiceView() {
  $('serviceView')?.remove();
  delete $('world').dataset.part;
}
// Only movement keydowns enter this map. Answer keys must not steer the next round.
const heldDirections = new Map(), pairPointers = new Map();
function pressDirection(code, side, dir) {
  heldDirections.delete(code);
  heldDirections.set(code, { side, dir });
  if (side === -1) pressed = dir;
  else dirs[side] = dir;
}
function resetControls() {
  heldDirections.clear();
  pairPointers.clear();
  dirs = [0, 0];
  pressed = drag = null;
}
function resetEffects() {
  artAnimation?.cancel();
  artAnimation = null;
  $('superArt').hidden = $('evolveFx').hidden = true;
  superTimer = 0;
}
function show(k, title, body, actions, close) {
  frameHistory.stop();
  document.querySelector('.planError')?.remove();
  stopPreview();
  music(0);
  stopServiceView();
  const screen = k.split('/').at(-1).trim().toLowerCase().replaceAll(' ', '-');
  $('modal').dataset.screen = screen;
  $('modal').classList.toggle('report', k.startsWith('REPORT') || screen === 'flight-report');
  $('app').dataset.panel = screen;
  dialog = true;
  turbine?.adjust(0, false);
  resetControls();
  if (phase === 'result') resetEffects();
  $('battle').inert = true;
  $('replayStrip').inert = true;
  $('teacherStrip').inert = true;
  $('panel').className = '';
  $('home').inert = $('flight').inert = $('tools').inert = true;
  closeAction = close;
  $('modal').hidden = false;
  $('closeBtn').hidden = !close;
  text('kicker', k);
  text('title', title);
  $('body').innerHTML = body;
  $('modalActions').replaceChildren();
  $('panel').scrollTop = $('body').scrollTop = 0;
  for (const [name, fn, gold] of actions) {
    let b = document.createElement('button');
    b.textContent = name;
    if (gold) b.className = 'gold';
    b.onclick = fn;
    $('modalActions').append(b);
  }
}
function hide() {
  document.querySelector('.planError')?.remove();
  stopPreview();
  stopServiceView();
  last = performance.now();
  dialog = false;
  $('app').dataset.panel = '';
  $('battle').inert = false;
  $('replayStrip').inert = false;
  $('teacherStrip').inert = false;
  $('home').inert = $('tools').inert = false;
  $('flight').inert = phase === 'replay';
  document.activeElement?.blur();
  closeAction = null;
  $('modal').hidden = true;
  // Dispose of file inputs, reports and callbacks when leaving a dialog.
  $('body').replaceChildren();
  $('modalActions').replaceChildren();
  text('title', '');
  if (phase === 'squad' && currentSquad?.lesson) classroom.focusStage();
  dirty = true;
}
// Touch browsers and scripted button activation need not move focus before click.
// Finish the current draft while its editor is still attached to the dialog.
$('modal').addEventListener('click', e => {
  const input = document.activeElement;
  if (input?.matches('input[data-seconds],input[data-rule][inputmode]') &&
      (e.target === $('modal') || e.target.closest('button,select,input[type=checkbox]'))) input.blur();
}, true);
$('closeBtn').onclick = () => closeAction?.();
$('modal').onclick = (e) => {
  if (e.target === $('modal')) closeAction?.();
};
$('bankBtn').onclick = () => selectBank(hide);
function selectBank(done) {
  tick();
  show(
    'NOVA   /   QUIZ',
    '选择题库',
    `<div><button id="bankLibrary" class="bankEntry"><span>题库管理</span><small>${custom ? '查看全部 '+custom.length+' 题 · 编辑' : '我的题库 '+library.count+' 份'}　›</small></button></div>
      ${custom ? '<p>当前已导入 '+custom.length+' 题 · '+html(library.find(custom)?.name || '我的题库')+'</p>' : ''}
      ${library.error ? '<p>'+html(library.error)+'</p>' : ''}` +
      subjects
        .map(
          (n, i) =>
            `<button class="bank ${!custom && i === subject ? 'on' : ''}"><span>${i ? banks[i - 1][0] : n}</span><small>${i ? banks[i - 1][1].length : banks.reduce((a, b) => a + b[1].length, 0)} 题 ${!custom && i === subject ? ' ✓' : ''}</small></button>`,
        )
        .join('') +
      timerHTML(),
    [
      ['导入 Excel / CSV', () => importDialog(() => selectBank(done), done), true],
      ['完成', done],
    ],
    done,
  );
  $('bankLibrary').onclick = () => library.open({
    rows:custom, subject, back:()=>selectBank(done),
    apply(rows,builtin,index) {
      if (builtin) {subject=index;save('bank',subject);}
      useInHall(builtin ? null : rows);
      done();
    },
  });
  bindTimer('solo', () => selectBank(done));
  all('.bank').forEach(
    (el, i) =>
      (el.onclick = () => {
        custom = retryRows = null;
        subject = i;
        save('bank', i);
        tick();
        menu();
        done();
      }),
  );
}
function lobby() {
  trace = null; playback = null;
  $('replayStrip').hidden = true;
  $('app').classList.remove('replaying');
  classroom.attach(null);
  // Drop student names, private questions and their event callbacks after the report.
  if (currentSquad) {
    $('explainNext').onclick = null;
    if (currentSquad.team || custom) {
      for (const id of ['sides', 'answerGrid', 'pairActions', 'midNote', 'teamGuide', 'task', 'feedback', 'roundLabel', 'deskLive'])
        $(id).replaceChildren();
    }
  }
  if (game && custom) {
    lastGate = null;
    text('question', '');
    for (const button of gateButtons) { button.querySelector('span').textContent = ''; button.removeAttribute('aria-label'); }
  }
  $('app').classList.remove('answering');
  runMode = 'normal';
  currentSquad = null;
  retryRows = retrySource = null;
  resetControls();
  resetEffects();
  $('battle').hidden = true;
  $('app').dataset.squad = '';
  $('app').dataset.mission = '';
  $('world').dataset.preview = '';
  $('world').dataset.orbit = '';
  setup = null;
  world.effect('reset');
  game = null;
  changePhase('home');
  hide();
  $('app').dataset.view = 'home';
  $('app').dataset.mission = '';
  $('home').hidden = false;
  $('flight').hidden = true;
  $('hit').style.opacity = 0;
  menu();
}

menu();
function coin(n) {
  return `<span class="coin">${svg('coin')} ${fmt(n)}</span>`;
}
function stats(list) {
  return `<div class="totals">${list.map(([k, n]) => `<div><strong>${n}</strong><small>${k}</small></div>`).join('')}</div>`;
}
$('guide').onclick = () => {
  tick();
  show(
    'NOVA  /  FLIGHT SCHOOL',
    '飞行指南',
    `<p class="rendererRow">${isLight ? '轻量 2D 模式' : 'Three.js 3D 模式'} ${isLight && !lightChoice ? '（自动选择）' : ''}<button id="changeRenderer">${isLight ? '尝试切换到 3D' : '切换到轻量 2D'}</button></p><p><b>左右飞行</b>　拖动或点按航道，也可以按 A / D 或左右键。自动开火，飞出红区，接住星币能量球。</p><p><b>答题突袭</b>　每关六题，${timingSummary(timings.solo)}，每题最多 ${timings.solo.delay} 秒。点选答案、按方向键或拖到一侧等待倒计时结束。答对解锁题目下方的改装。</p><p><b>无尽飞行</b>　保持开火，穿过七道强化门。点选或移到想要的一侧，主机经过时生效。</p><p><b>对准母舰</b>　与发亮核心横向对齐，命中伤害变成 1.8 倍。大招充满后按空格或点右下角。焰尾清场，折光散射，霜脊冻结并修复。</p><p><b>改装与结算</b>　每关结束三选一，也可按 1 / 2 / 3 选卡。按 Esc 或 P 暂停，返航结算后可用星币在机库升级。直接关闭不会结算。</p>`,
    [['明白了', hide, true]],
    hide,
  );
  $('body').insertAdjacentHTML(
    'afterbegin',
    `<div class="guideStrip"><button id="quickModes">六种新玩法</button><button id="quickBank">教师导题</button></div>${isLight ? '' : `<label class="field">3D 画质<select id="quality"><option value="auto">自动</option><option value="medium">流畅</option><option value="high">精细</option></select></label>`}`,
  );
  $('quickModes').onclick = modeHub;
  $('quickBank').onclick = () => importDialog(() => $('guide').onclick(), hide, true);
  if ($('quality')) {
    $('quality').value = quality;
    $('quality').onchange = (e) => {
      setDetail(e.target.value);
    };
  }
  const button = $('changeRenderer');
  if (button)
    button.onclick = () => {
      const next = !isLight;
      switchRenderer(next);
      hide();
      menu();
      if (!next && isLight) displayStatus('当前设备未能启动 3D，已保留轻量模式。');
    };
};
function performanceLine(i, l) {
  const value = (n) => [100 + 10 * n + '%', 100 + 15 * n + ' 点', 15 + 15 * n + '%', n + ' 架'][i];
  return (
    ['开局威力', '开局耐久', '开局能量', '开局僚机'][i] +
    '　' +
    value(l) +
    (l < 5 ? ' → ' + value(l + 1) : ' · 已满级')
  );
}
function hangar(active = 0) {
  show(
    'SUNCHASE  /  HANGAR',
    '机库改装',
    `<p>可用星币　${coin(book.cash)}</p>` +
      workshop
        .map(([k, title], i) => {
          let l = book.levels[i],
            cost = price(i, l);
          return `<div class="shopRow">${svg(k)}<div><strong>${title}　Lv.${l}</strong><small>${performanceLine(i, l)}</small><span class="tuneLevel" aria-hidden="true">${[1, 2, 3, 4, 5].map((n) => `<i class="${n <= l ? 'lit' : ''}"></i>`).join('')}</span></div><button data-buy="${i}" aria-label="升级${title}" ${l >= 5 || cost > book.cash ? 'disabled' : ''}>${l >= 5 ? '满级' : svg('coin') + ' ' + cost}</button></div>`;
        })
        .join('') +
      `<small>${canSave ? '每项最高 5 级，下次出击生效。' : '本机存储不可用，升级仅在本次打开时有效。'}</small>`,
    [
      ['返回', hide],
      ['开始出击', start, true],
    ],
    hide,
  );
  const overlay = document.createElement('div');
  overlay.id = 'serviceView';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.innerHTML = '<span id="aimPart"><i></i></span><div><small></small><strong></strong><span></span></div>';
  $('modal').append(overlay);
  const modules = all('.shopRow');
  const view = (i) => {
    const l = book.levels[i];
    modules.forEach((row, j) => row.classList.toggle('chosen', i === j));
    $('world').dataset.part = String(i);
    dirty = true;
    overlay.querySelector('small').textContent =
      airframes[pilot][1] +
      '　/　' +
      airframes[pilot][0] +
      '　·　' +
      ['武器挂架', '机身结构', '动力舱', '翼侧编队'][i];
    overlay.querySelector('strong').textContent = workshop[i][1] + '　Lv.' + l;
    overlay.querySelector(':scope > div > span').textContent =
      l >= 5
        ? '已完成全部升级'
        : book.cash >= price(i, l)
          ? '升级后剩余 ' + fmt(book.cash - price(i, l)) + ' 星币'
          : '还需 ' + fmt(price(i, l) - book.cash) + ' 星币';
  };
  view(active);
  modules.forEach((row, i) => {
    row.onpointerenter = () => view(i);
    row.onpointerdown = () => view(i);
    row.onfocusin = () => view(i);
  });
  all('[data-buy]').forEach(
    (b, i) =>
      (b.onclick = () => {
        let l = book.levels[i],
          cost = price(i, l);
        if (cost > book.cash || l >= 5) return;
        book.cash -= cost;
        book.levels[i]++;
        store();
        tick();
        tone(1240, 0.2, 1060, 0.032, 'sine', 0.1);
        menu();
        hangar(i);
      }),
  );
}
$('balance').onclick = $('hangar').onclick = () => {
  tick();
  hangar();
};
// Expeditions are separate flights. Their internal combat stage always starts at one.
const stageNumber = (g) => (g.mission >= 0 ? g.mission + 1 : g.stage);
const stageUnit = (g) => (g.mode === 'survival' ? '波' : '关');
const stageLabel = (g) => `第 ${stageNumber(g)} ${stageUnit(g)}`;
function recordProgress(r) {
  if (!num(r.stage)) return '';
  // Old expedition entries did not store the mission. Do not guess it from stage=1.
  if (!r.unit && ['expedition', 'relay', 'raid', 'coop', 'duel'].some((k) => r.mode.startsWith(modes[k][0])))
    return '';
  const wave = r.unit === '波' || (!r.unit && r.mode.startsWith(modes.survival[0]));
  return `　·　第 ${num(r.stage)} ${wave ? '波' : '关'}`;
}
function saveRun(g, mode, pilotName) {
  book.cash += g.cash;
  if (g.points || g.answered) {
    book.runs.push({
      mode,
      pilot: pilotName,
      score: g.points,
      ...(g.team || g.pair ? {} : { stage: stageNumber(g), unit: stageUnit(g) }),
      ok: g.correct,
      total: g.answered,
      kills: g.kills,
      date: new Date().toLocaleDateString('zh-CN'),
    });
    book.runs.sort((a, b) => b.score - a.score);
    book.runs.length = Math.min(10, book.runs.length);
  }
  store();
  menu();
}
$('logs').onclick = () => {
  tick();
  show(
    'SUNCHASE  /  LOGBOOK',
    '飞行记录',
    `<p>本机总分前十名</p>` +
      (book.runs
        .map(
          (r, i) =>
            `<div class="record"><b>#${i + 1}</b><div>${html(r.mode)}${recordProgress(r)}<small>${html(r.date)}　${html(r.pilot)}　击落 ${num(r.kills)} 架${r.total ? '　答对 ' + num(r.ok) + '/' + num(r.total) : ''}</small></div><b>${fmt(num(r.score))}</b></div>`,
        )
        .join('') || '<p>完成首次结算后，这里会显示你的战绩。</p>'),
    [
      ['返回', hide],
      ['再飞一局', start, true],
    ],
    hide,
  );
};
function summary() {
  return stats([
    ['击落敌机', game.kills],
    ['击破母舰', game.defeated],
    ['获得星币', '+' + game.cash],
  ]);
}
function pause() {
  if (playback) {
    if (!dialog) show('NOVA  /  REPLAY','回放已暂停',`<p>${$('replayTime').textContent}　·　${tours[game.tour]} ${branches[game.branch][0]}</p><p>回放不更改成绩、星币或远征记录。</p>`,
      [['退出回放',()=>stopReplay(false)],['继续回放',hide,true]],hide);
    return;
  }
  if (currentSquad) {
    if (phase === 'squad' && !dialog) squadPause();
    return;
  }
  if (phase !== 'play' || dialog || !['question', 'run'].includes(game.state)) return;
  pilotPause();
}
function pilotPause() {
  const g = game;
  show(
    'NOVA  /  PAUSE',
    '已暂停',
    `<p>${stageLabel(g)} · ${zones[g.zone]}　${modeName()}</p><p>Lv.${g.level} ${forms[g.level - 1]} · ${[...g.fused].map((i) => combos[i][0]).join(' / ') || '尚未融合'}</p>${summary()}<p>威力 ${Math.round(g.dmg * 10)}%　射速 ${g.rate.toFixed(1)}/秒　护盾 ${g.shield} 层</p><p>连锁 ${g.stats.arc}　追星弹 ${g.stats.rocket}　暴击 ${g.stats.crit * 15}%</p><p>${g.quiz ? '答对 ' + g.correct + '/' + g.answered + ' 题。' : ''}返航后会结算已获得的星币和分数。</p>`,
    [
      ['返航结算', () => finish(true)],
      ['画面与声音', () => comfortPanel(pilotPause)],
      ['继续飞行', hide, true],
    ],
    hide,
  );
}
$('pauseBtn').onclick = pause;
// Use the same airframe and weapon stage the player actually flew on this sortie.
function reportBanner(p, level, label, value, subtitle, solo = false) {
  const id = 'angle' + p + clamp(level || 1, 1, 6);
  return `<section class="missionRibbon"><div><small>${label}</small><b class="${solo ? 'sum' : 'accuracy'}">${value}</b><span>${subtitle}</span></div><img src="${vehicleAssets[id]}" alt="${airframes[p][0]}战机"></section>`;
}
function finish(land) {
  if (!game || locked) return;
  locked = true;
  changePhase('result');
  const g = game,
    best = g.points > num(book.best[bestKey()]);
  if (best) book.best[bestKey()] = g.points;
  const outcome = settle(logbook,g,stars);
  logbook = outcome.next;
  const campaignDirty = outcome.gained > 0 || g.mission >= 0 && g.defeated;
  const campaignFailed = campaignDirty && !save('campaign',logbook);
  g.cash += outcome.bonus;
  saveRun(g, modeName() + (g.tour ? ' · ' + tours[g.tour] : '') + ' · ' + difficulties[g.difficulty][0], pilots[pilot].name);
  const won = runMode === 'expedition' && g.defeated > 0;
  if (won) {
    stars[mission] = Math.max(g.missionStars, stars[mission]);
  }
  const starSaveFailed = won && save('stars', stars) === false;
  flightReport(g,won,land,best,outcome,campaignFailed,starSaveFailed);
}
function flightReport(g,won,land,best,outcome,campaignFailed,starSaveFailed) {
  const mistakes = g.errors
    .map(
      ({ row, choice }) =>
        `<div class="mistake">${html(row[0])}<br>你的选择　${html(choice)}<strong>正确答案　${html(row[1])}</strong>${html(row[5] || '')}</div>`,
    )
    .join('');
  show(
    'NOVA  /  FLIGHT REPORT',
    won
      ? '前哨解放　' + '★'.repeat(g.missionStars)
      : land
        ? g.state === 'loot'
          ? '凯旋返航'
          : '安全返航'
        : '飞行结束',
    reportBanner(
      pilot,
      g.level,
      best ? '刷新最高分' : '本局得分',
      fmt(g.points),
      `${difficulties[g.difficulty][0]}　·　${stageLabel(g)}　·　${fmt(g.distance)} m`,
      true,
    ) +
      (won ? `<p>击破时耐久 ${g.finishHull} / ${g.max}　·　历史最佳 ${'★'.repeat(stars[mission])}</p>` : '') +
      (g.tour ? `<div class="campaignNote">${tours[g.tour]} · ${branches[g.branch][0]}　${missions[g.mission][0]} ${outcome.fulfilled ? '✓' : '未完成'}　${outcome.bonus ? `首次完成 +${outcome.bonus} 星币` : ''}<small>特种机 ${g.eliteKills}　闪避 ${g.dodges}　补给 ${g.supplies}　${contractText(g.mission,g.tour)}</small></div>` : '') +
      (outcome.unlocked.length || outcome.gained ? `<div class="campaignNote">${outcome.gained ? `新收录 ${outcome.gained} 种融合　` : ''}${outcome.unlocked.length ? '解锁称号 · ' + outcome.unlocked.join('、') : ''}</div>` : '') +
      (g.mission >= 0 ? `<small>${nextObjective(logbook)}</small>` : '') +
      (g.tour && trace?.duration > 0 && !trace.full ? `<button class="lineBtn" id="replayFlight">回看本局飞行　${playTime(trace.duration)}　▷</button><small id="replayMessage" role="status">回放仅保留到离开战报</small>` : '') +
      (campaignFailed ? '<small>当前浏览器未保存任务记录，本页仍可查看。</small>' : '') +
      `<p>${modeName()}　${g.quiz ? `<b>答对 ${g.correct} / ${g.answered} 题</b>` : '最高连击 ' + g.peak}　·　极限闪避 ${g.perfect} 次</p>${summary()}<p class="loadout">${airframes[pilot][0]}　Lv.${g.level} ${forms[g.level - 1]}　${[...g.fused].map((i) => combos[i][0]).join(' · ')}</p>${mistakes ? `<details><summary>错题回顾　${g.errors.length} 题</summary>${mistakes}</details><div class="guideStrip"><button id="againWrong">错题再战</button><button id="exportWrong">导出错题 CSV</button></div>` : ''}${canSave ? '' : '<p>浏览器无法保存，本次记录关闭后会丢失。</p>'}${starSaveFailed ? '<p>远征星级未保存，本次星级仅在当前页面有效。</p>' : ''}`,
    [
      ['首页', lobby],
      [
        '机库',
        () => {
          lobby();
          hangar();
        },
      ],
      won
        ? [
            '远征地图',
            () => {
              lobby();
              mapScreen();
            },
            true,
          ]
        : [
            '再飞一局',
            () => {
              const mode = retrySource || runMode;
              retryRows = retrySource = null;
              start(mode);
            },
            true,
          ],
    ],
    null,
  );
  if ($('replayFlight')) $('replayFlight').onclick = () => startReplay(() => flightReport(g,won,land,best,outcome,campaignFailed,starSaveFailed));
  if ($('exportWrong'))
    $('exportWrong').onclick = () =>
      downloadCsv('星穹战机-错题复习.csv', [
        sample[0],
        ...[...new Set(g.errors.map((e) => e.row))].map((row) => [
          ...Array.from({ length: 6 }, (_, i) => row[i] || ''),
          '单选题',
        ]),
      ]);
  if ($('againWrong'))
    $('againWrong').onclick = () => {
      retrySource ??= runMode;
      retryRows = [...new Set(g.errors.map((e) => e.row))];
      start('normal');
    };
}
function playTime(value) {
  return Math.floor(value/60) + ':' + String(Math.floor(value%60)).padStart(2,'0');
}
function startReplay(back) {
  if (!trace || trace.full || playback || phase !== 'result') return;
  const run = trace.replay((k,v) => { if (k !== 'loot' && k !== 'end') event(k,v); });
  playback = {run,back,original:game,speed:1};
  game = run.game;
  changePhase('replay');
  resetEffects(); fly();
  $('app').classList.add('replaying');
  $('replayStrip').hidden = false;
  text('replaySpeed','1×');
  text('replayTime','回放　0:00 / '+playTime(trace.duration));
}
function stopReplay(complete) {
  if (!playback) return;
  const { original, back } = playback;
  const same = original.points === game.points && original.hp === game.hp && original.kills === game.kills && original.correct === game.correct && original.defeated === game.defeated;
  game = original; playback = null;
  $('replayStrip').hidden = true;
  $('app').classList.remove('replaying');
  changePhase('result');
  resetEffects(); world.effect('reset'); lastGate = null; lastHud = Object.create(null); hud(0);
  back();
  text('replayMessage', complete ? same ? '回放完成 · 战绩一致' : '回放结果有差异，已保留原战绩' : '已退出回放 · 战绩未变');
  $('replayFlight').focus({preventScroll:true});
}
$('replayStop').onclick = () => stopReplay(false);
$('replaySpeed').onclick = () => {
  if (!playback || dialog) return;
  playback.speed = playback.speed === 4 ? 0.5 : playback.speed * 2;
  text('replaySpeed',playback.speed+'×');
};
function flightInput(key, value) {
  trace?.input(key,value);
  return game[key](value);
}
function pick(i) {
  if (phase !== 'loot' || !game?.loot[i]) return;
  changePhase('play');
  game.pick(i);
  fly();
}
function cards() {
  if (runMode === 'expedition') return finish(true);
  changePhase('loot');
  const g = game;
  show(
    `STAGE ${String(g.stage).padStart(2, '0')}  /  CLEAR`,
    runMode === 'survival' ? '第 ' + g.stage + ' 波防守成功' : '母舰已击破',
    (runMode === 'survival'
      ? '<p>获得 12 星币，选一项强化迎接下一波。</p>'
      : `<p>${carriers[g.zone]}　·　+${g.difficulty === 2 ? 55 : 35} 星币　·　修复 20 点</p><p>选一项改装，飞往<b>${zones[(g.zone + 1) % 3]}</b></p>`) +
      g.loot
        .map(
          (k, i) =>
            `<button class="gear" data-gear="${i}" style="--tone:${mods[k][3]}">${svg(k)}<div><b>${mods[k][0]}　${mods[k][2]}</b><small>${mods[k][4]}${comboTip(g, k)}</small></div><kbd>${i + 1}</kbd></button>`,
        )
        .join(''),
    [['返航结算', () => finish(true)]],
    null,
  );
  all('.gear').forEach((b, i) => (b.onclick = () => pick(i)));
}
function message(msg, duration = 1.5, bad = false) {
  text('notice', msg);
  $('notice').classList.toggle('bad', bad);
  elapsedNotice = duration;
}
function playSfx(fn) {
  if (sound && ac && mixer && comfort.effects && sfx) fn(sfx);
}
function event(k, v) {
  switch (k) {
    case 'evolution':
      announce('进化 · ' + forms[v - 1]);
      if (game) world.effect('equip', { x: game.x, z: 0 });
      playSfx((s) => s.equip(true));
      break;
    case 'fusion':
      announce('融合 · ' + combos[v][0]);
      if (game) world.effect('equip', { x: game.x, z: 0 });
      playSfx((s) => s.equip(true));
      break;
    case 'laser':
      tone(940, 0.16, 141, 0.022, 'triangle');
      break;
    case 'fracture':
      announce(v.phase === 1 ? '左翼装甲已摧毁' : '核心暴露 · 最后阶段');
      break;
    case 'stage':
      break;
    case 'question':
      resetControls();
      if (playback && !$('superArt').hidden) $('superArt').classList.add('underQuiz');
      elapsedNotice = 0;
      tone(450, 0.15, 680);
      break;
    case 'answer':
      resetControls();
      message(
        v.ok
          ? `答对了！${mods[v.gate.k][0]} ${mods[v.gate.k][2]}`
          : `${v.i < 0 ? '超时' : '答错了'}　·　正解 ${v.gate.q.row[1]}`,
        2,
        !v.ok,
      );
      if (v.ok) {
        if (game) world.effect('equip', { x: game.x, z: 0 });
        playSfx((s) => s.equip(false));
      } else {
        tone(320, 0.21, 111, 0.047, 'triangle');
      }
      break;
    case 'equip':
      message(mods[v][0] + ' ' + mods[v][2], 1.25);
      if (game) world.effect('equip', { x: game.x, z: 0 });
      playSfx((s) => s.equip(false));
      break;
    case 'fire':
      playSfx((s) => s.fire(game?.projectiles || 1));
      break;
    case 'pursuit':
      message('追踪机锁定 · 横移脱离', 1.2, true);
      break;
    case 'ouch':
      flashTime = v ? 0.42 : 0.06;
      message(v ? '机体受损　−' + v : '护盾抵挡', 1, !!v);
      if (v) world.effect('hurt');
      playSfx((s) => s.hurt(!v));
      break;
    case 'boss':
      elapsedNotice = 0;
      $('bossBar').animate?.(
        [
          { opacity: 0, translate: '0 -12px' },
          { opacity: 1, translate: '0 0' },
        ],
        { duration: 350 },
      );
      tone(95, 0.62, 185, 0.048, 'sawtooth');
      break;
    case 'boom':
      world.effect(k, v);
      if (sound) turbine?.burst(v.kind === 'boss');
      playSfx((s) => s.boom(v?.kind));
      break;
    case 'arc':
      world.effect(k, v);
      playSfx((s) => s.hit((game?.streak || 0) + 4, true));
      break;
    case 'spark':
      world.effect(k, v);
      playSfx((s) => s.hit(game?.streak || 0, !!v?.crit));
      break;
    case 'orb': {
      world.effect(k, v);
      const now = performance.now();
      orbStreak = now - lastOrbAt < 1800 ? orbStreak + 1 : 0;
      lastOrbAt = now;
      message(orbStreak >= 2 ? `星币 +5　能量 +14%　·　连收 ×${orbStreak + 1}` : '星币 +5　能量 +14%', 1.05);
      playSfx((s) => s.orb(orbStreak));
      break;
    }
    case 'ready':
      tone(785, 0.22, 1440);
      break;
    case 'warn':
      tone(638, 0.19, 391, 0.033);
      tone(638, 0.21, 391, 0.034, 'sine', 0.26);
      break;
    case 'chain':
      message(v + ' 连击　射速提升', 1.3);
      playSfx((s) => s.chain(v));
      break;
    case 'pulse':
      cutin(pilots[pilot].spell, pilot, powers[pilot]);
      world.effect(k);
      message(pilots[pilot].spell + '　·　' + powers[pilot]);
      playSfx((s) => s.ultimate(pilot));
      tone(130, 0.63, 986, 0.04, 'sawtooth');
      break;
    case 'perfect':
      message('极限闪避 +350　超频 1.2 秒', 1.15);
      playSfx((s) => s.dodge(true));
      break;
    case 'dodge':
      message('闪避 +175', 0.8);
      playSfx((s) => s.dodge(false));
      break;
    case 'clear':
      message('母舰击破　+' + ((game.difficulty === 2 ? 55 : 35) + (game.branch ? 20 : 0)) + ' 星币', 1.5);
      [392, 494, 587, 784].forEach((n, i) => tone(n, 0.39, n, 0.05, 'triangle', i * 0.1));
      break;
    case 'loot':
      cards();
      break;
    case 'end':
      finish(false);
      break;
  }
}
function fly() {
  world.effect('reset');
  hide();
  paint(game.zone, false);
  $('app').dataset.mission = String(game.mission);
  resetControls();
  flashTime = 0;
  orbStreak = 0;
  lastOrbAt = 0;
  lastGate = null;
  lastHud = Object.create(null);
  message(
    runMode === 'expedition'
      ? stages[mission][3]
      : `${stageLabel(game)}　·　${zones[game.zone]}`,
    1.45,
  );
  hud(0);
}
function bankData() {
  const rows = retryRows || custom;
  return rows
    ? rows.map((row) => ({ name: bankName(), row }))
    : banks.flatMap(([name, rows], i) =>
        !subject || i === subject - 1 ? rows.map((row) => ({ name: name.split(' ')[0], row })) : [],
      );
}
function start(which = 'normal') {
  frameHistory.reset();
  runMode = typeof which === 'string' ? which : 'normal';
  currentSquad = null;
  $('battle').hidden = true;
  $('app').dataset.squad = '';
  resetEffects();
  if (!world) return;
  locked = false;
  tick();
  tone(184, 0.39, 740, 0.022, 'triangle');
  turbine?.burst(true, true);
  const bank = runMode === 'survival' ? [] : runMode === 'expedition' || retryRows || quiz ? bankData() : [];
  const options = { pilot, bank, zone: route, mode: runMode, mission, delay: timings.solo.delay, timing: { ...timings.solo }, difficulty, tour, branch };
  game = new Flight(book.levels, event, options);
  trace = game.tour ? new FlightTrace(book.levels,{ ...options,seed:game.seed }) : null;
  changePhase('play');
  $('home').hidden = true;
  $('flight').hidden = false;
  $('avatar').style.backgroundImage = `url("${all('.pilot img')[pilot].src}")`;
  text('callsign', pilots[pilot].name);
  text('spell', pilots[pilot].spell);
  $('correctBox').hidden = !game.quiz;
  fly();
}
$('launchBtn').onclick = start;
// Single-player HUD nodes are permanent. Invalidate the value cache on every sortie,
// because the lobby and the team view also control hit opacity and answering state.
const hudNodes = Object.fromEntries(
  [...document.querySelectorAll('#flight [id], #flight, #app, #hit')].map((e) => [e.id, e]),
);
const gateButtons = [hudNodes.left, hudNodes.right];
const quizSheet = hudNodes.prompt.parentElement;
const gateBars = gateButtons.map((e) => e.querySelector('div'));
let lastGate = null, lastHud = Object.create(null);
function changed(id, key, value) {
  const values = (lastHud[id] ??= Object.create(null));
  if (values[key] === value) return false;
  values[key] = value;
  return true;
}
function hudText(id, value) {
  if (changed(id, 'label', value)) hudNodes[id].textContent = value;
}
function hudHidden(id, hidden) {
  if (changed(id, 'hidden', hidden)) hudNodes[id].hidden = hidden;
}
function hudClass(id, name, enabled) {
  if (changed(id, name, enabled)) hudNodes[id].classList.toggle(name, enabled);
}
function hudStyle(id, name, value, unit = '%') {
  if (!changed(id, name, value)) return;
  const style = hudNodes[id].style;
  if (name === '--p') style.setProperty(name, value + unit);
  else style[name] = value + unit;
}
const pendingHazard = (a) => !a.done;
function hud(dt) {
  const g = game;
  hudText('tier', `Lv.${g.level}  ${forms[g.level - 1]}${g.fused.size ? '　融合 ×' + g.fused.size : ''}`);
  superTimer -= dt;
  hudHidden('evolveFx', superTimer <= 0 || g.state === 'question');
  elapsedNotice -= dt;
  flashTime -= dt;
  hudText('health', g.hp + ' / ' + g.max);
  hudText('shield', g.shield ? `盾 ×${g.shield}` : '');
  hudStyle('hpBar', 'width', (100 * g.hp) / g.max);
  hudStyle('hit', 'opacity', clamp(flashTime * 2.7, 0, 0.83) * flashGain(), '');
  hudText(
    'distance',
    runMode === 'survival'
      ? `生存 · 第 ${g.stage} 波`
      : runMode === 'expedition'
        ? stages[mission][0]
        : String(g.stage).padStart(2, '0') + '  ' + zones[g.zone],
  );
  hudText('meters', Math.floor(g.distance) + ' m');
  hudStyle('progress', 'width', Math.min(100, (100 * g.t) / g.stageDuration));
  const points = Math.round(g.points);
  if (changed('score', 'points', points)) hudText('score', fmt(points));
  hudText('streak', g.streak >= 3 ? g.streak + ' 连击 ×' + g.mult : '');
  hudText('cash', '✦ ' + g.cash + ' 星币');
  hudText('power', '×' + g.projectiles);
  hudText('wing', '×' + g.stats.wing);
  hudText('correct', g.correct + '/' + g.answered);
  const fighting = !!g.boss && g.boss.hp > 0;
  hudHidden('bossBar', !fighting);
  hudClass('flight', 'fightingBoss', fighting);
  if (g.boss) {
    hudText('bossName', carriers[g.zone] + (g.tour ? [' · 锁定炮',' · 交替封锁',' · 核心追击'][g.boss.phase || 0] : '') + (Math.abs(g.x - g.boss.x) < 0.23 ? '　核心锁定 ×1.8' : '　对准核心'));
    hudStyle('bossHp', 'width', Math.max(0, (100 * g.boss.hp) / g.boss.max));
  }
  const ready = g.energy >= 100;
  hudClass('skill', 'ready', ready);
  hudStyle('skill', '--p', g.energy);
  hudText('charge', ready ? '释放' : Math.floor(g.energy) + '%');
  const h = g.hazards.find(pendingHazard);
  hudHidden('danger', !h);
  const x = h ? safeLane(g.hazards, g.x) : null;
  hudHidden('escapeLane', x === null);
  if (h) {
    const safe = x === null;
    const dir = safe ? '保持位置' : Math.abs(x) < 0.22 ? '移到中间' : x < g.x ? '◀ 向左躲避' : '向右躲避 ▶';
    hudText('danger', dir + '　' + h.t.toFixed(1) + ' s');
    hudClass('danger', 'safe', safe);
    if (!safe) hudStyle('escapeLane', 'left', innerWidth / 2 + x * Math.min(innerWidth * 0.351, innerHeight * 0.464), 'px');
  }
  const q = g.state === 'question',
    a = g.gate;
  hudHidden('prompt', !q);
  hudClass('app', 'answering', q);
  if (!q) hudClass('flight', 'wideQ', false);
  hudHidden('gates', !a);
  hudHidden('notice', elapsedNotice <= 0 || q || !!h);
  hudText(
    'hint',
    q
      ? '点答案或按方向键'
      : a
        ? '穿过强化门'
        : g.t < 3
          ? '左右移动 · 自动开火'
          : g.freeze
            ? '冻结 ' + g.freeze.toFixed(1) + ' s'
            : g.prism
              ? '分裂 ' + g.prism.toFixed(1) + ' s'
              : ready
                ? '大招就绪'
                : g.over
                  ? '超频射击'
                  : '',
  );
  if (a) {
    const f = q ? a.left / g.delay : a.z,
      side = q ? a.selected : Number(g.x >= 0);
    hudStyle('gates', 'top', q ? 43 : 32 + 27 * (1 - f));
    if (a !== lastGate) {
      lastGate = a;
      hudClass('gates', 'supply', !q);
      if (q) {
        const detailed = a.q.row[0].length > 32 || /[\r\n]/.test(a.q.row[0]) || a.choices.some((x) => x.length > 14 || /[\r\n]/.test(x));
        hudClass('flight', 'wideQ', detailed);
        if (detailed) quizSheet.scrollTop = 0;
        hudNodes.prompt.scrollTop = 0;
        hudText('question', a.q.row[0]);
        hudText('bonus', '答对获得　' + mods[a.k][0] + ' ' + mods[a.k][2]);
      }
      for (let i = 0; i < 2; i++) {
        const button = gateButtons[i];
        const k = q ? null : a.route[i];
        button.querySelector('span').textContent = q ? a.choices[i] : mods[k][2];
        button.setAttribute('aria-label', (i ? '右侧，' : '左侧，') + (q ? a.choices[i] : mods[k][2]));
        button.querySelector('i').innerHTML = q ? (i ? '→' : '←') : svg(k) + mods[k][1];
        button.classList.toggle('long', q && a.choices[i].length > 8);
        button.style.setProperty('--edge', q ? (i ? '#ffbf60' : '#79efff') : mods[k][3]);
      }
    }
    if (q) hudText('topic', `${a.q.name}　${g.turn} / 6　·　${Math.ceil(a.left)} 秒`);
    hudClass('left', 'hot', side === 0);
    hudClass('right', 'hot', side === 1);
    if (changed('gates', 'scale', f)) {
      gateBars[0].style.transform = gateBars[1].style.transform = `scaleX(${f})`;
    }
  }
}
function canPlay() {
  return phase === 'play' && !dialog && (game?.state === 'run' || game?.state === 'question');
}
function choose(i) {
  if (!canPlay()) return;
  if (game.state === 'question') flightInput('answer',i);
  else flightInput('steer',i ? 0.58 : -0.58);
}
for (const [id, i] of [
  ['left', 0],
  ['right', 1],
])
  $(id).onclick = () => choose(i);
function cast() {
  if (canPlay() && game.state === 'run' && !flightInput('pulse'))
    message('能量 ' + Math.floor(game.energy) + '%　击落敌机可充能', 1.1);
}
$('skill').onclick = cast;
window.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.target.closest?.('input,textarea,select') && e.code !== 'Escape') return;
  if (dialog && e.code === 'KeyT' && $('modal').dataset.screen === 'control') {
    if (!e.repeat) closeAction?.();
    return;
  }
  if (currentSquad && !dialog && phase === 'squad') {
    if (e.target.closest?.('#teacherStrip button:enabled, #pauseBtn, [data-answer]:enabled, [data-cast]:enabled') && ['Enter','NumpadEnter','Space'].includes(e.code)) {
      if (e.repeat) e.preventDefault();
      return;
    }
    squadKey(e);
    return;
  }
  let k = e.code;
  if (gallery && ['ArrowLeft', 'ArrowRight'].includes(k)) {
    e.preventDefault();
    if (!e.repeat) $(k === 'ArrowLeft' ? 'prevForm' : 'nextForm').click();
    return;
  }
  if (gallery && k === 'Escape') {
    $('exitGallery').click();
    return;
  }
  if (e.repeat) {
    if (canPlay()) e.preventDefault();
    return;
  }
  if (k === 'Escape' || k === 'KeyP') {
    if (dialog) closeAction?.();
    else pause();
    return;
  }
  if (phase === 'loot' && /^Digit[123]$/.test(k)) {
    pick(Number(k.at(-1)) - 1);
    return;
  }
  if (!canPlay()) return;
  if (k === 'Space') {
    e.preventDefault();
    cast();
    return;
  }
  const neg = ['ArrowLeft', 'KeyA', 'Digit1'].includes(k),
    pos = ['ArrowRight', 'KeyD', 'Digit2', 'KeyB'].includes(k);
  if (!neg && !pos) return;
  e.preventDefault();
  if (game.state === 'question' || (game.gate && k.startsWith('Digit'))) {
    choose(Number(pos));
    return;
  }
  pressDirection(k, -1, pos ? 1 : -1);
  flightInput('steer',game.goal + pressed * 0.27);
});
window.addEventListener('keyup', (e) => {
  const key = heldDirections.get(e.code);
  if (!key) return;
  heldDirections.delete(e.code);
  // Resume the most recently held key for this pilot, including equivalent aliases.
  let dir = 0;
  for (const held of heldDirections.values()) if (held.side === key.side) dir = held.dir;
  if (key.side === -1) pressed = dir || null;
  else dirs[key.side] = dir;
});
let canvas = $('world');
const listeners = [];
function onFlightCanvas(type, fn) {
  listeners.push([type, fn]);
  canvas.addEventListener(type, fn);
}
function aim(e) {
  if (!canPlay()) return;
  flightInput('steer',(e.clientX - innerWidth * 0.5) / Math.min(innerWidth * 0.351, innerHeight * 0.464));
}
onFlightCanvas('pointerdown', (e) => {
  if (!canPlay() || e.button !== 0) return;
  // A second finger must not steal an active solo drag.
  if (drag !== null && drag !== e.pointerId) return;
  canvas.setPointerCapture(e.pointerId);
  drag = e.pointerId;
  aim(e);
});
onFlightCanvas('pointermove', (e) => {
  if (drag === e.pointerId) aim(e);
});
onFlightCanvas('lostpointercapture', () => (drag = null));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    turbine?.adjust(0, false);
    stopPreview();
    music(0);
    mixer?.update(false, comfort);
    pause();
  } else { last = performance.now(); mixer?.update(sound,comfort); }
  dirty = true;
});
window.addEventListener('blur', pause);
let displayScale = devicePixelRatio, nextScaleCheck = 0;
function resizeWorld() {
  displayScale = devicePixelRatio;
  if (!world.resize()) return;
  dirty = true;
  frameHistory.reset();
  if ($('frameRate')) requestAnimationFrame(updateFrameStats);
}
window.addEventListener('resize', resizeWorld);
let last = performance.now(),
  lastHUD = 0,
  prevState = '';
// Replacing only the display preserves the in-memory roster and question bank.
function displayStatus(message) {
  $('fallbackMsg')?.remove();
  const bar = document.createElement('div');
  bar.id = 'fallbackMsg';
  bar.setAttribute('role', 'status');
  bar.textContent = message;
  $('app').append(bar);
  setTimeout(() => bar.remove(), 6000);
}
function watchDisplay() {
  canvas.setAttribute('aria-label', isLight ? '轻量 2D 星轨战场' : '3D 星轨战场');
  if (!isLight) canvas.addEventListener('webglcontextlost', onDisplayLost, { once: true });
}
function changeDisplay(light, failed) {
  frameHistory.reset();
  const replacement = canvas.cloneNode(false);
  replacement.style.visibility = 'visible';
  canvas.removeEventListener('webglcontextlost', onDisplayLost);
  canvas.replaceWith(replacement);
  for (const [k, fn] of listeners) canvas.removeEventListener(k, fn);
  world.dispose?.(!failed);
  const old = lightChoice;
  lightChoice = light;
  isLight = false;
  loadWorld();
  lightChoice = old;
  canvas = $('world');
  watchDisplay();
  for (const [k, fn] of listeners) canvas.addEventListener(k, fn);
  resetControls();
  orbitDrag = null;
  dirty = true;
  if (gallery) $('gallery').querySelector('footer span').textContent = isLight ? '轻量 2D' : '拖动战机旋转视角';
}
function onDisplayLost(e) {
  e.preventDefault();
  if (isLight || e.target !== canvas) return;
  changeDisplay(true, true);
  if ($('rendererChoice')) {
    $('rendererChoice').value = '2d';
    $('quality').disabled = true;
    text('mixStatus','3D 显示已中断，已切换到轻量 2D。');
    updateFrameStats();
  }
  if (!dialog && ['play', 'squad', 'replay'].includes(phase)) pause();
  if (phase === 'home') {
    menu();
    if (dialog && $('modal').dataset.screen === 'flight-school') $('guide').onclick();
  }
  displayStatus('3D 显示已中断，自动切换到轻量 2D。当前进度已保留。');
}
watchDisplay();
// Locked answers, teacher explanations and manual holds have no advancing clock.
// Keep a live rAF timestamp, but leave the last composited frame intact until input.
let heldFrame = null, heldState = '';
function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  // A projector can change pixel density without a resize or media event.
  // Use the existing clock, including while a question is held for discussion.
  if (now >= nextScaleCheck) {
    nextScaleCheck = now + 250;
    if (devicePixelRatio !== displayScale) resizeWorld();
  }
  let span = now - last;
  const frozen = !dialog && phase === 'squad' && currentSquad && (currentSquad.discussing || currentSquad.awaiting || currentSquad.waitingToAsk ||
    (explaining(currentSquad) && currentSquad.state === 'reveal'));
  if (frozen && !dirty && heldFrame === currentSquad && heldState === currentSquad.state) { last = now; return; }
  heldFrame = frozen ? currentSquad : null;
  heldState = frozen ? currentSquad.state : '';
  const service = dialog && phase === 'home' && canvas.dataset.part !== undefined;
  if (!dirty && dialog && !service) return;
  last = now;
  let dt = dialog && !service ? 0 : clamp(span / 1000, 0, 0.1);
  dirty = false;
  if (currentSquad && phase === 'squad' && !dialog) {
    if (frozen) dt = 0;
    if (currentSquad.lesson) {
      // Only a question already shown to the class can consume real elapsed time.
      const answering = !frozen && currentSquad.state === 'question';
      if (answering && span > 3000) pause();
      else if (!frozen) currentSquad.advanceLessonFrame(answering ? Math.max(0, span/1000) : dt, dirs);
    } else {
      const n = Math.max(1, Math.ceil(dt * 75));
      for (let i = 0; i < n && !dialog; i++) currentSquad.tick(dt / n, dirs);
    }
    if (!dialog && (frozen || prevState !== currentSquad.state || now - lastHUD > 46)) {
      lastHUD = now;
      prevState = currentSquad.state;
      drawSquad();
    }
  } else if (playback && !dialog) {
    dt *= playback.speed;
    playback.run.advance(dt);
    if (playback.run.done) stopReplay(true);
    else {
      hud(dt);
      text('replayTime',`回放　${playTime(playback.run.elapsed)} / ${playTime(trace.duration)}`);
    }
  } else if (game && !dialog) {
    let n = Math.max(1, Math.ceil(dt * 90));
    for (let i = 0; i < n && !dialog; i++) {
      trace?.step(dt / n,pressed || 0);
      game.tick(dt / n, pressed || 0);
    }
    hud(dt);
  }
  const flightState = currentSquad || game;
  if (!dialog && !frozen && flightState?.state === 'run' && (phase === 'play' || phase === 'squad')) frameHistory.frame(now);
  else frameHistory.stop();
  const running = flightState && flightState.state === 'run' && !flightState.waitingToAsk && !dialog && sound;
  if (!previewTimer) turbine?.adjust(running ? (flightState.over || flightState.pulseFlash ? 1.22 : 0.73) : 0, !dialog && sound);
  const classroomFocus = !!currentSquad?.lesson &&
    (currentSquad.lecture || currentSquad.discussing || currentSquad.awaiting) &&
    ['question', 'reveal'].includes(currentSquad.state);
  if (!previewTimer) music(!dialog && sound ? (flightState ? running ? 1 : 0.25 : 0.62) : 0, classroomFocus);
  world.draw(dt, currentSquad || game, gallery ? showcase : (currentSquad?.pilot ?? pilot), route);
}
if (world) requestAnimationFrame(frame);
if (sound) prepareMusic();

function cutin(name, hero = pilot, tail = '') {
  const art = $('superArt');
  if (!comfort.flashes || matchMedia('(prefers-reduced-motion: reduce)').matches || !art.animate) return;
  artAnimation?.cancel();
  // Choose the banner lane before playback. A prompt can open before the
  // 1.12 s animation ends, including during faster expedition replays.
  const duration = 1120;
  const untilQuestion = currentSquad?.pair ? currentSquad.wait
    : game?.quiz && game.turn < 6 ? game.questionAt - game.t : Infinity;
  art.classList.toggle('underQuiz', untilQuestion <= (duration / 1000 + 0.1) * (playback?.speed || 1));
  art.hidden = false;
  art.style.setProperty('--trim', pilots[hero].color);
  art.firstElementChild.style.backgroundImage = `url("${all('.pilot img')[hero].src}")`;
  art.querySelector('small').textContent = pilots[hero].name + '    /    NOVA';
  art.querySelector('b').textContent = name;
  art.querySelector('em').textContent = tail;
  artAnimation = art.animate(
    [
      { opacity: 0, transform: 'translateX(-55%) skewX(-9deg)' },
      { opacity: 1, transform: 'translateX(1%) skewX(-9deg)', offset: 0.14 },
      { opacity: 1, transform: 'translateX(4%) skewX(-9deg)', offset: 0.7 },
      { opacity: 0, transform: 'translateX(34%) skewX(-9deg)' },
    ],
    { duration, easing: 'ease-out' },
  );
  artAnimation.onfinish = () => (art.hidden = true);
}
function announce(v) {
  const fx = $('evolveFx');
  if (superTimer > 0.9 && !fx.textContent.includes(v)) v = fx.textContent + '  /  ' + v;
  text('evolveFx', v);
  superTimer = 1.65;
  tone(550, 0.24, 988, 0.04, 'triangle');
  tone(977, 0.25, 1510, 0.028, 'sine', 0.16);
}
function comboTip(g, k) {
  const fit = combos.filter(
    (a, i) => !g.fused.has(i) && [a[1], a[2]].includes(k) && g.owned.has(a[1] === k ? a[2] : a[1]),
  );
  return fit.length ? '<br><b>激活融合 · ' + fit.map((a) => a[0]).join(' / ') + '</b>' : '';
}
$('difficulty').onclick = () => {
  show(
    'SUNCHASE  /  DIFFICULTY',
    '单人难度',
    `<p>适用于答题、无尽、远征和生存。各难度的最高分分开记录，远征星级和机库共享。</p>` +
      difficulties
        .map(
          ([label, note], i) =>
            `<button class="bank dlevel ${i === difficulty ? 'on' : ''}" data-level="${i}"><b>${label} ${i === difficulty ? '✓' : ''}</b><span>${note}</span></button>`,
        )
        .join('') +
      '<p class="quiet">贴着红区边缘躲过炮击，可以触发极限闪避，得到双倍闪避分和短时超频。</p>',
    [['返回', hide]],
    hide,
  );
  all('[data-level]').forEach(
    (el) =>
      (el.onclick = () => {
        difficulty = +el.dataset.level;
        save('difficulty', difficulty);
        menu();
        hide();
      }),
  );
};
function persistTiming() { return save('timings', timings); }
function timerHTML(scope = 'solo') {
  const value = timings[scope].delay;
  const options = [...new Set([8,12,20,30,45,60,value])].sort((a,b)=>a-b);
  return `<div class="timerField"><label class="field">答题时间<select id="delay">${options.map(d=>`<option value="${d}" ${d===value?'selected':''}>${d} 秒</option>`).join('')}</select></label><button class="paceLink" id="timerMore" title="${timingSummary(timings[scope], scope !== 'solo' && lectureMode)}">出题节奏 ›</button></div>`;
}
function bindTimer(scope, back) {
  $('delay').onchange = e => {
    timings[scope].delay = answerLimit(+e.target.value);
    persistTiming();
  };
  $('timerMore').onclick = () => comfortPanel(back, scope);
}
function prepareImport(feedback) {
  try {
    spreadsheet();
  } catch {
    feedback.textContent = '表格组件加载失败，请重新打开游戏再试。';
  }
}
function useInHall(rows) {
  custom = rows;
  retryRows = null;
  const savedItem = rows && library?.find(rows);
  if (!library?.standalone) save('customBank', savedItem?.saved ? savedItem.name : '');
  menu();
}
function importDialog(back, onUse, launchQuiz = false, pending = null) {
  show(
    'CLASSROOM   /   LOCAL',
    '导入题库',
    `<p>选择星穹战机的 Excel 或 CSV 文件，读取首张表。前六列依次为题干、正确答案、三个干扰项和解析。单人飞行随机出现两个选项，班级和双人玩法可以保留全部选项。</p>
 <label class="upload">选择题库文件<input id="fileBank" type="file" accept=".csv,.tsv,.xlsx,.xls"></label><div id="checkImport" aria-live="polite">请选择表格，或进入题库管理导入 JSON、HTML 课件。</div>
 <button id="importManage" class="bankEntry">题库管理 · 导入课件　›</button>
 <div id="importKeep" hidden class="keepBank">${library.portable?'使用后自动保存到游戏文件 / 课堂数据':library.standalone?'独立课件请下载新 HTML 保存':'<label><input type="checkbox" id="keepInHall"> 保存到此浏览器，清场后仍保留</label>'}</div>
 <button id="template" class="lineBtn">下载 CSV 示例模板 ↓</button>`,
    [
      ['返回', back],
      ['使用题库', () => {}, true],
    ],
    back,
  );
  const confirm = $('modalActions').lastElementChild,
    input = $('fileBank'),
    out = $('checkImport');
  confirm.disabled = true;
  prepareImport(out);
  let ticket = 0;
  $('template').onclick = () => downloadCsv('星穹战机-导题模板.csv', sample);
  function useRows(rows,builtin,index) {
    if (builtin) {subject=index;save('bank',subject);}
    if (launchQuiz) quiz = true;
    useInHall(builtin ? null : rows);
    onUse();
  }
  function preview(next) {
    pending=next;
    const {rows,warnings}=next;
    out.innerHTML=`<b>可用 ${rows.length} 题 · 跳过 ${warnings.length} 行</b>`+
      (rows.length ? `<p>预览　${html(rows[0][0])}</p>` : '')+
      warnings.slice(0,8).map(x=>`<small>${html(x)}</small>`).join('')+
      (warnings.length>8 ? '<small>仅列出前八处问题</small>' : '');
    $('importKeep').hidden=!rows.length || !!library.find(rows)?.saved;
    if ($('keepInHall')) $('keepInHall').checked=!!next.pin;
    $('importManage').textContent=rows.length?'查看全部 '+rows.length+' 题 · 编辑与导出　›':'题库管理 · 导入课件　›';
    confirm.disabled=!rows.length;
  }
  confirm.onclick=()=>{
    if(!pending?.rows.length)return;
    try {useRows(library.accept(pending.rows,pending.name,$('keepInHall')?.checked));}
    catch(e){out.textContent=e.message;}
  };
  $('importManage').onclick=()=>{
    if (pending) pending.pin=$('keepInHall')?.checked;
    library.open({...(pending?.rows.length?pending:{rows:custom,subject}),apply:useRows,
      back:(updated=pending)=>importDialog(back,onUse,launchQuiz,updated)});
  };
  if(pending)preview(pending);
  input.onchange=async()=>{
    const file=input.files[0];
    if (!file)return;
    input.value='';
    const id=++ticket;
    pending=null;
    confirm.disabled=true;
    $('importKeep').hidden=true;
    $('importManage').textContent='题库管理 · 导入课件　›';
    out.textContent='正在检查…';
    try {
      const result=normalizeRows(await worksheet(file));
      if(id===ticket && out.isConnected) preview({...result,name:library.baseName(file.name)});
    } catch(e){if(id===ticket && out.isConnected)out.textContent=e.message;}
  };
}
function hangarArt(key, i) {
  const picture = (what, j) => `<img alt="" class="model${j}" src="${vehicleAssets[what]}">`;
  const ids = {
    duel: ['reverse01', 'angle11'],
    coop: ['flight21', 'flight01'],
    relay: ['angle14', 'angle05', 'angle24'],
    raid: ['boss10'],
    expedition: ['angle23'],
    survival: ['angle06'],
  };
  return `<div class="missionArt">${ids[key].map(picture).join('')}</div>`;
}
function modeHub() {
  tick();
  show(
    'SUNCHASE  /  OPERATIONS',
    '选择玩法',
    `<div class="modeGrid">${Object.entries(modes)
      .map(
        ([key, [name, desc, en]], i) =>
          `<button class="modeTile m${i}" data-mode="${key}">${hangarArt(key, i)}<small>0${i + 1}　/　${en}</small><b>${name}</b><span>${desc}</span></button>`,
      )
      .join('')}</div><p class="quiet">当前题库　${bankName()} · ${bankData().length} 题　　出题时间可在设置中调整</p>`,
    [
      ['返回', hide],
      ['更换题库', () => selectBank(modeHub)],
    ],
    hide,
  );
  $('panel').className = 'wide';
  all('.modeTile').forEach(
    (el) =>
      (el.onclick = () => {
        tick();
        const key = el.dataset.mode;
        if (key === 'expedition') mapScreen();
        else if (key === 'survival') start('survival');
        else setupGame(key);
      }),
  );
}
$('moreBtn').onclick = modeHub;
function mapScreen() {
  show(
    'NOVA  /  EXPEDITION',
    '星际远征',
    `<p>收集勋星　<b>${stars.reduce((x, y) => x + y, 0)} / 18</b>　·　通关、击破时至少半血、六题全对各得一星。</p><div class="routeGrid">` +
      stages
        .map(
          ([n, d, z, perk], i) =>
            `<button class="node z${z}" data-mission="${i}" ${i && !stars[i - 1] ? 'disabled' : ''}><div class="courseScene"><img alt="" src="${vehicleAssets['boss' + z + 0]}"></div><small>0${i + 1}　${zones[z]}</small><b>${n}</b><span>${perk}</span><strong>${i && !stars[i - 1] ? '未解锁' : '★'.repeat(stars[i]) + '☆'.repeat(3 - stars[i])}</strong></button>`,
        )
        .join('') +
      '</div>',
    [['玩法大厅', modeHub], ['勋章与称号', ()=>medals(mapScreen)]],
    hide,
  );
  $('panel').className = 'wide';
  all('.node').forEach(
    (b) =>
      (b.onclick = () => {
        const i = +b.dataset.mission;
        if (i && !stars[i - 1]) return;
        mission = i;
        tour = branch = 0;
        contractScreen();
      }),
  );
}
function medals(back) {
  const titles = ranks(logbook);
  show('CAMPAIGN  /  HONORS','勋章与称号',
    `<div class="desk"><p>${nextObjective(logbook)}</p><div class="titleRack">${titles.map(([title,hint,open],i)=>`<button data-rank="${i}" aria-pressed="${i===logbook.title}" ${open?'':'disabled'}><b>${open ? '✦' : '◇'}　${title}</b><small>${hint}</small></button>`).join('')}</div>
    <p>收录融合 ${logbook.combos.filter(Boolean).length} / 6　·　特殊任务 ${logbook.tasks.reduce((n,r)=>n+Number(r[1])+Number(r[2]),0)} / 12</p>
    <div class="classTable"><table><thead><tr><th>前哨</th>${tours.map(t=>`<th>${t}</th>`).join('')}</tr></thead><tbody>${logbook.stars.map((row,i)=>`<tr><td>${stages[i][0]}</td>${row.map((v,j)=>`<td>${'★'.repeat(v)||'—'} ${logbook.tasks[i][j]?'✓':''}</td>`).join('')}</tr>`).join('')}</tbody></table></div><small>普通列显示原有最高勋星。✓ 表示已完成本档任务。称号仅装饰，不影响战力。</small><span id="medalNotice" role="status"></span></div>`,
    [['返回',back,true]],back);
  $('panel').className='academy';
  for (const button of all('[data-rank]')) button.onclick=()=>{
    const index=+button.dataset.rank;
    if (!titles[index][2]) return;
    logbook.title=index;
    text('medalNotice',save('campaign',logbook) ? '已佩戴 · '+titles[index][0] : '仅本次打开生效');
    for (const b of all('[data-rank]')) b.setAttribute('aria-pressed',String(b===button));
    menu();
  };
}
function contractScreen() {
  const i=mission;
  show('OUTPOST  /  0'+(i+1),stages[i][0],
    `<div class="desk"><p>${stages[i][1]}　${bankName()} · 六题　${carriers[stages[i][2]]}</p>
      <div class="presetGrid">${tours.map((name,j)=>`<button data-tour="${j}" aria-pressed="${tour===j}"><b>${name}</b><small>${j ? logbook.tasks[i][j] ? '任务完成 ✓' : `首次达成 +${j*30} 星币` : '原版航线'}</small></button>`).join('')}</div>
      <div id="contractGoal" class="campaignNote">${contractText(i,tour)}</div>
      <div id="routeFork" ${tour?'':'hidden'}><div class="presetGrid bankShelf">${branches.map(([name,desc],j)=>`<button data-branch="${j}" aria-pressed="${branch===j}"><b>${name}</b><small>${desc}</small></button>`).join('')}</div>
        <p>击破母舰并完成目标即可获得任务勋章。母舰会从定点炮切换到交替封锁，再进入核心追击。</p>
        <details><summary>识别四种特种机</summary>${Object.values(codes).map(([name,tone,desc],j)=>`<p><b style="color:${tone}">${['盾','分叉','准星','十字'][j]} · ${name}</b>　${desc}</p>`).join('')}</details></div>
      <small>${['焰尾 · 集中爆发','折光 · 扇形弹幕','霜脊 · 冻结与维修'][pilot]}　/　全局难度 ${difficulties[difficulty][0]}</small></div>`,
    [['返回',mapScreen],['出击',()=>start('expedition'),true]],mapScreen);
  $('panel').className='academy compactDesk';
  for(const b of all('[data-tour]')) b.onclick=()=>{
    tour=+b.dataset.tour;
    for(const item of all('[data-tour]'))item.setAttribute('aria-pressed',String(item===b));
    $('routeFork').hidden=!tour;
    text('contractGoal',contractText(i,tour));
  };
  for(const b of all('[data-branch]')) b.onclick=()=>{
    branch=+b.dataset.branch;
    for(const item of all('[data-branch]'))item.setAttribute('aria-pressed',String(item===b));
  };
}
function evoBook() {
  show(
    'NOVA  /  EVOLUTION',
    '战机进化',
    `<p>每次获得改装加 1 点，每击落 24 架再加 1 点。机库改装在下次起飞生效，进化等级每局重新计算。</p><div class="forms">${forms.map((name, i) => `<button data-form="${i + 1}"><img class="formArt" alt="" src="${vehicleAssets['angle' + pilot + (i + 1)]}"><small>LV.0${i + 1}　·　${[0, 2, 4, 7, 10, 14][i]} 点</small><b>${name}</b><span>${['自动开火', '双翼火炮', '重装增伤', '额外导弹', '贯穿光束', '加速光束 · 大招回能'][i]}</span></button>`).join('')}</div><p><b>融合配方　${logbook.combos.filter(Boolean).length} / 6</b>　集齐两种强化自动激活，结算后收录。</p>` +
      combos
        .map((c,i) => `<div class="recipe"><b>${logbook.combos[i]?'✓ ':''}${c[0]}</b><span>${c[3]}<small>${c[4]}</small></span></div>`)
        .join(''),
    [['关闭', hide],['勋章与称号',()=>medals(evoBook)]],
    hide,
  );
  $('panel').className = 'wide';
  all('[data-form]').forEach((b) => (b.onclick = () => previewForm(+b.dataset.form)));
}
function previewForm(i) {
  const resetView = () => {
    const ds = $('world').dataset;
    ds.orbit = '0';
    ds.elevation = '0';
    ds.zoom = '1';
    dirty = true;
  };
  resetView();
  gallery = i;
  showcase = pilot;
  hide();
  $('home').hidden = true;
  $('tools').hidden = true;
  changePhase('gallery');
  paint(route, true);
  $('app').dataset.art = 'false';
  const el = document.createElement('section');
  el.id = 'gallery';
  el.innerHTML = `<div><small id="hangarType"></small><h2></h2><p></p><nav aria-label="进化等级">${forms.map((form, j) => `<button class="pip" aria-label="第${j + 1}阶 ${form}">${j + 1}</button>`).join('')}</nav><section><button id="prevForm">‹ 上一阶</button><button id="nextForm">下一阶 ›</button><button id="galleryPilot">更换机型</button><button class="gold" id="exitGallery">返回图鉴</button></section></div><footer><span></span><button id="magnify" aria-pressed="false">放大细节</button><button id="resetView">复位</button></footer>`;
  $('app').append(el);
  const zoom = () => {
    const zoomed = Number(canvas.dataset.zoom) > 1;
    $('magnify').setAttribute('aria-pressed', String(zoomed));
    $('magnify').textContent = zoomed ? '缩小视图' : '放大细节';
    dirty = true;
  };
  $('magnify').onclick = () => {
    canvas.dataset.zoom = Number(canvas.dataset.zoom) > 1 ? '1' : '1.36';
    zoom();
  };
  $('resetView').onclick = () => {
    resetView();
    zoom();
  };
  el.querySelector('footer span').textContent = isLight ? '轻量 2D' : '拖动战机旋转视角';
  const pips = all('#gallery .pip');
  pips.forEach(
    (b, n) =>
      (b.onclick = () => {
        gallery = n + 1;
        update();
      }),
  );
  function update() {
    const model = airframes[showcase];
    text('hangarType', model[1] + '　/　' + model[0] + '　·　' + model[3]);
    el.querySelector('h2').textContent = `Lv.${gallery}　${forms[gallery - 1]}`;
    el.querySelector('p').textContent = [
      '标准机体 · 自动开火',
      '双翼火炮 · 扩大弹幕',
      '重装机翼 · 提升火力',
      '导弹挂架 · 追踪目标',
      '棱镜光炮 · 贯穿敌阵',
      '日冕之翼 · 加速回能',
    ][gallery - 1];
    pips.forEach((btn, n) => btn.setAttribute('aria-pressed', String(n + 1 === gallery)));
    $('world').dataset.preview = gallery;
    dirty = true;
  }
  $('prevForm').onclick = () => {
    gallery = ((gallery + 4) % 6) + 1;
    update();
  };
  $('nextForm').onclick = () => {
    gallery = (gallery % 6) + 1;
    update();
  };
  $('galleryPilot').onclick = () => {
    showcase = (showcase + 1) % 3;
    update();
  };
  $('exitGallery').onclick = () => {
    el.remove();
    $('tools').hidden = false;
    gallery = 0;
    lobby();
    evoBook();
  };
  update();
}
$('evoBtn').onclick = evoBook;
const labels = [
  ['A', 'D', 'W'],
  ['←', '→', '↑'],
];
const defaultRoster = '赤焰队，星海队，极光队，飞羽队';
let grouped = null,
  roster = defaultRoster,
  matchLength = 6,
  teamLength = 3;
let pairPick = null;
function paintRoster() {
  const duelHints = ['烈焰轰击 · 强力打击', '棱镜双发 · 4 秒双弹', '冰晶修复 · 回复 8 点'];
  $('chooseShips').innerHTML = pairPick
    .map(
      (v, i) => `<div>
 <img class="squadModel" alt="" src="${vehicleAssets[(i ? 'reverse' : 'angle') + v + 1]}"><b>${i ? '蓝方' : '红方'} · ${pilots[v].name}</b><span>${duelHints[v]}</span>
 <span>${labels[i].slice(0, 2).join(' / ')} 横移　${labels[i][2]} 大招</span><button data-switch-pilot="${i}">切换机型 ↻</button></div>`,
    )
    .join('');
  all('[data-switch-pilot]').forEach(
    (el, i) =>
      (el.onclick = () => {
        const open = [0, 1, 2].find((j) => !pairPick.includes(j));
        pairPick[i] = open;
        tick();
        paintRoster();
      }),
  );
}
function setupGame(key) {
  const team = key === 'raid' || key === 'relay',
    coop = key === 'coop';
  const instructions = {
    duel: '移动躲避红区，击落敌机得分。答对而对手答错时，发射导弹扣除对方 19 点耐久。耐久归零出局，打完按总分排名。',
    coop: '两机在场时同时答对可合击。相隔不超过 1.65 秒开大，合击造成 135 点伤害并修复。坠机后可继续答题得分，等队友放大招救援。',
    relay: '每队轮流回答同样数量的题，答对得 600 分。自动飞行，全部轮次结束后排名。',
    raid: '每队轮流挑战同一艘母舰，答对造成 130 点伤害。击破后继续完成余下轮次，统计全班正确率。',
  };
  show(
    'MISSION  /  ' + modes[key][2],
    modes[key][0],
    `<p>${instructions[key]}</p>${team ? `${library.classes.items.length ? `<label class="field">使用已存班级<select id="hallClass"><option value="">选择班级</option>${library.classes.items.map((c,i)=>`<option value="${i}">${html(c.title)} · ${c.groups.flat().length} 人</option>`).join("")}</select></label>` : ""}<label class="field roster">参赛队名或昵称<textarea id="roster" autocomplete="off" maxlength="420" rows="3" spellcheck="false">${html(roster)}</textarea></label><small>用逗号或换行分开，2 至 12 组，每组最多 12 字。只保留在本次打开中。</small><div class="guideStrip"><button id="importRoster">${grouped ? '重新分组' : '名单随机分组'}</button><button id="goTeacher">带入教师中心</button></div>${grouped ? '<p class="quiet">已分 ' + grouped.length + ' 组，共 ' + grouped.flat().length + ' 人。每题轮换一名学生。</p>' : ''}` : `<div id="chooseShips" class="briefing"></div><p class="quiet">两人各选一架不同机型。默认左右键答题，双方锁定才揭晓，机库加成不带入对局。</p>`}
 <label class="field">${team ? '每组题数' : '本局题数'}<select id="rounds">${(team ? [...new Set([1, 2, 3, 5, 8, teamLength, ...(grouped ? [Math.max(...grouped.map((g) => g.length))] : [])])].sort((a, b) => a - b) : [4, 6, 8, 12]).map((n) => `<option value="${n}" ${(team ? teamLength : matchLength) === n ? 'selected' : ''}>${n} 题</option>`).join('')}</select></label>${timerHTML(team ? 'team' : 'pair')}<div class="field"><span>${bankName()} · ${bankData().length} 题</span><button id="matchImport">导入题库</button></div><label class="lecture"><input type="checkbox" id="originalOptions" ${originalOptions ? 'checked' : ''}> 保留原题选项　每题 2 至 4 个</label><small class="keyCaption" id="choiceHelp" ${originalOptions ? '' : 'hidden'}>${team ? '使用数字 1、2、3、4，或直接点选。' : '红方用 A S D F，蓝方用 H J K L。可直接点选。'}</small><label class="lecture"><input type="checkbox" id="explain" ${lectureMode ? 'checked' : ''}> 讲解模式　揭晓后由老师点按继续</label><small id="setupError" role="alert"></small>`,
    [
      ['返回', modeHub],
      [
        '开始出击',
        () => {
          const rounds = +$('rounds').value;
          const names = team ? teamNames($('roster').value) : ['红方', '蓝方'];
          if (team) {
            const raw = $('roster')
              .value.split(/[\n,，、]/)
              .map((x) => x.trim())
              .filter(Boolean);
            const invalid =
              raw.length > 12
                ? '最多支持 12 组，请减少组数'
                : raw.some((x) => x.length > 12)
                  ? '每个队名最多 12 字，请缩短队名'
                  : raw.length !== names.length
                    ? '队名不能重复，请给每队起不同的名字'
                    : '';
            if (invalid) {
              text('setupError', invalid);
              return;
            }
          }
          if (names.length < 2) {
            text('setupError', '请至少填写两个不同的队名');
            return;
          }
          if (team && grouped && names.length !== grouped.length) {
            text('setupError', '分组数量和队名数量不一致，请调整队名或重新分组');
            return;
          }
          if (team) {
            roster = $('roster').value;
            teamLength = rounds;
          } else matchLength = rounds;
          beginMatch({
            mode: key,
            names,
            rounds,
            original: originalOptions,
            groups: team ? grouped : null,
            formation: team ? null : [...pairPick],
          });
        },
        true,
      ],
    ],
    modeHub,
  );
  $('panel').className = 'medium';
  if (!team) {
    pairPick ??= [pilot, (pilot + 1) % 3];
    paintRoster();
  }
  bindTimer(team ? 'team' : 'pair', () => setupGame(key));
  $('rounds').onchange = () => {
    if (team) teamLength = +$('rounds').value;
    else matchLength = +$('rounds').value;
  };
  if (team) {
    const field = $('roster');
    if ($('hallClass')) $('hallClass').onchange=e=>{
      const item=library.classes.items[e.target.value];
      if(!item)return;
      grouped=item.groups.map(g=>g.slice());
      roster=item.names.join('，');
      teamLength=Math.min(120,Math.floor(480/grouped.length),Math.max(...grouped.map(g=>g.length)));
      setupGame(key);
    };
    $('goTeacher').onclick = () => {
      const names = field.value.split(/[\n,，、]/).map(x=>x.trim()).filter(Boolean);
      try {
        classroom.fromHall({ mode:key,names,groups:grouped,rounds:+$('rounds').value,rows:custom,subject,delay:timings.team.delay,timing:timings.team,
          original:originalOptions,lecture:lectureMode });
      } catch (e) {
        text('setupError',e.message);
        $('setupError').scrollIntoView({block:'nearest'});
      }
    };
    const refreshClear = () => {
      const old = $('clearRoster');
      if (!grouped && roster === defaultRoster) {
        old?.remove();
        return;
      }
      if (old) return;
      const clear = document.createElement('button');
      clear.id = 'clearRoster';
      clear.textContent = '清除本次名单';
      clear.onclick = () => {
        grouped = setup = null;
        teamLength = 3;
        roster = defaultRoster;
        setupGame(key);
      };
      $('importRoster').after(clear);
    };
    field.oninput = () => {
      roster = field.value;
      text('setupError', '');
      refreshClear();
    };
    refreshClear();
    $('importRoster').onclick = () => {
      roster = field.value;
      rosterDialog(key);
    };
  }
  $('originalOptions').onchange = (e) => {
    originalOptions = e.target.checked;
    save('originalOptions', originalOptions);
    $('choiceHelp').hidden = !originalOptions;
  };
  $('explain').onchange = (e) => {
    lectureMode = e.target.checked;
    save('lectureMode', lectureMode);
  };
  $('matchImport').onclick = () => {
    if (team) roster = $('roster').value;
    const back = () => setupGame(key);
    importDialog(back, back);
  };
}
// A simultaneous two-finger tap can suppress both synthesized click events.
// Handle each completed touch independently. Leave mouse and keyboard clicks intact.
function battleButton(button, action) {
  const contacts = new Map();
  button.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' && !button.disabled && !dialog)
      contacts.set(e.pointerId, [e.clientX, e.clientY]);
  });
  const cancel = (e) => contacts.delete(e.pointerId);
  button.addEventListener('pointercancel', cancel);
  button.addEventListener('lostpointercapture', cancel);
  button.addEventListener('pointermove', (e) => {
    const from = contacts.get(e.pointerId);
    if (from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 14) cancel(e);
  });
  button.addEventListener('pointerup', (e) => {
    const from = contacts.get(e.pointerId);
    cancel(e);
    if (
      !from ||
      dialog ||
      button.disabled ||
      !button.isConnected ||
      Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 14 ||
      !button.contains(document.elementFromPoint(e.clientX, e.clientY))
    )
      return;
    action();
  });
  button.onclick = (e) => {
    if (!dialog && !button.disabled && button.isConnected && e.pointerType !== 'touch') action();
  };
}
function beginMatch(opts) {
  frameHistory.reset();
  setup = opts;
  tick();
  runMode = opts.mode;
  turbine?.burst(true, true);
  changePhase('squad');
  game = null;
  $('app').dataset.mission = '';
  hide();
  resetControls();
  resetEffects();
  world.effect('reset');
  const schedule = timings[['coop','duel'].includes(opts.mode) ? 'pair' : 'team'];
  const s = (currentSquad = opts.restored || new Squad({
    ...opts,
    zone: route,
    pilot: opts.formation?.[0] ?? pilot,
    partner: opts.formation?.[1],
    bank: opts.bank || bankData(),
    delay: opts.lesson?.delay ?? schedule.delay,
    timing: schedule,
    signal: matchEvent,
  }));
  s.signal = matchEvent;
  $('home').hidden = $('flight').hidden = true;
  $('battle').hidden = false;
  $('app').dataset.squad = s.pair ? 'pair' : 'team';
  classroom.attach(s);
  $('app').classList.remove('answering');
  $('hit').style.opacity = 0;
  paint(route, false);
  text('matchMode', s.lesson ? blueprints[s.lesson.type][0] : retryRows ? '错题再战' : modes[runMode][0]);
  $('enemyMeter').hidden = !s.shared;
  $('sides').innerHTML = s.people
    .map(
      (p, i) =>
        `<div class="side s${i}"><span></span><b></b><div class="life"><i></i></div><small></small></div>`,
    )
    .join('');
  $('pairActions').innerHTML = s.pair
    ? labels
        .map(
          (keys, i) =>
            `<div class="unit u${i}"><button data-cast="${i}"></button><small>${keys[0]} / ${keys[1]} 横移</small></div>`,
        )
        .join('')
    : '';
  $('answerGrid').replaceChildren();
  all('[data-cast]').forEach((el) =>
    battleButton(el, () => {
      if (s === currentSquad) s.cast(+el.dataset.cast);
    }),
  );
  $('arenaTargets').innerHTML = s.pair ? '<i></i><i></i>' : '';
  $('explainNext').onclick = () => {
    if (!dialog && s.state === 'reveal') {
      s.next();
      if (!dialog) drawSquad();
    }
  };
  $('challenge').hidden = true;
  $('challenge').className = '';
  if (!s.lesson) lessonBar.style.removeProperty('transform');
  showFeedback = lessonHudMounted = false;
  if (opts.restored) {
    if (s.state === 'question' || s.state === 'reveal') {
      matchEvent('ask');
      if (s.state === 'reveal') matchEvent('reveal',[s.lead.answer===s.q.right]);
    }
    classroom.attach(s);
    drawSquad();
    classroom.live(s);
  } else {
    drawSquad();
    if (s.lesson) classroom.focusStage();
  }
}
function extendedKeys(team, index) {
  return team ? ['1', '2', '3', '4'] : index ? ['H', 'J', 'K', 'L'] : ['A', 'S', 'D', 'F'];
}
function paintChoices(s) {
  $('challenge').classList.toggle('many', s.q.list.length > 2);
  $('answerGrid').innerHTML = s.people
    .map(
      (p, i) =>
        `<div class="lock u${i}"><b></b><div>${s.q.list.map((value, j) => `<button data-side="${i}" data-answer="${j}"><kbd>${s.original ? extendedKeys(s.team, i)[j] : s.team ? ['←', '→'][j] : labels[i][j]}</kbd><span></span></button>`).join('')}</div></div>`,
    )
    .join('');
  all('[data-answer]').forEach((el) =>
    (() => {
      const side = +el.dataset.side,
        answer = +el.dataset.answer;
      el.setAttribute('aria-label', (s.team ? s.activeName : s.people[side].name) + '，' + el.querySelector('kbd').textContent + '，' + s.q.list[answer]);
      battleButton(el, () => {
        if (s !== currentSquad || s.state !== 'question') return;
        s.choose(side, answer);
        drawSquad();
      });
    })(),
  );
}
function matchEvent(raw, v) {
  const k = commonSignal(raw);
  const s = currentSquad;
  if (k === 'end') {
    matchReport();
    return;
  }
  if (k === 'question') {
    paintChoices(s);
    $('explainNext').hidden = true;
    resetControls();
    tone(485, 0.15, 910);
    showFeedback = false;
    $('challenge').scrollTop = 0;
    text('task', s.q.q.row[0]);
    $('challenge').classList.remove('reveal');
    text('feedback', '');
    all('[data-answer]').forEach((el) => {
      el.classList.remove('yes', 'no');
      el.querySelector('span').textContent = s.q.list[+el.dataset.answer];
      el.disabled = false;
    });
  } else if (k === 'answer') {
    $('explainNext').hidden = !!s.lesson || !lectureMode;
    if (v.every(Boolean)) {
      world.effect('equip', { x: 0, z: 0 });
      playSfx((sfxObj) => sfxObj.equip(!!s.answerSync));
    } else {
      tone(325, 0.32, 160);
    }
    $('challenge').classList.add('reveal');
    all('[data-answer]').forEach((el) => {
      const a = +el.dataset.answer;
      el.classList.toggle('yes', a === s.q.right);
      el.classList.toggle('no', a !== s.q.right && s.people[+el.dataset.side].answer === a);
    });
    text(
      'feedback',
      (s.practice ? (v[0] ? '补答成功 · 不计分　' : '补答不计分　') : s.judgment === 'show' ? '展示不计分　' : s.answerSync ? '双星合击！　' :
        s.lesson ? v[0] ? `本组 +${s.records.at(-1).points} 分　` : `复习方向 · ${s.q.q.name}　` : '') +
        '正解　' +
        s.q.list[s.q.right] +
        (s.q.q.row[5] ? '　·　' + s.q.q.row[5] : '') +
        (s.q.q.previous ? `　上次正确率 ${rate(s.q.q.previous.correct,s.q.q.previous.n)}　${s.q.q.previous.wrong.map(([w,n])=>`误选 ${w} ×${n}`).join(' ')}` : '') +
        (s.lesson && s.turn === s.total ? '　·　本轮结束后查看战报' : ''),
    );
    showFeedback = !!s.lesson;
  } else if (k === 'ouch') {
    world.effect('hurt');
    playSfx((sfxObj) => sfxObj.hurt(false));
  } else if (k === 'warn') tone(598, 0.17, 264);
  else if (k === 'pulse') {
    const hero = s.people[v].hero;
    cutin(pilots[hero].spell, hero, s.people[v].name + ' · ' + ['烈焰轰击', '棱镜双发', '冰晶修复'][hero]);
    world.effect('pulse');
    playSfx((sfxObj) => sfxObj.ultimate(hero));
    tone(180, 0.49, 1060);
  } else if (k === 'boom') {
    world.effect('boom', v);
    if (sound) turbine?.burst(v.kind === 'boss');
    playSfx((sfxObj) => sfxObj.boom(v?.kind));
  } else if (k === 'spark') {
    world.effect('spark', v);
    playSfx((sfxObj) => sfxObj.hit(0, !!v?.crit));
  } else if (k === 'fire') playSfx((sfxObj) => sfxObj.fire(2));
}
function setLabel(el, value) {
  if (el.textContent !== value) el.textContent = value;
}
// Team panels are rebuilt between matches. Cache widths by the actual element.
const meterWidths = new WeakMap();
function meterWidth(el, value) {
  if (meterWidths.get(el) === value) return;
  meterWidths.set(el, value);
  el.style.width = value + '%';
}
function setHidden(el, value) {
  if (el.hidden !== value) el.hidden = value;
}
function toggleClass(el, name, value) {
  if (el.classList.contains(name) !== value) el.classList.toggle(name, value);
}
const lessonBar = $('challenge').querySelector('.timebar i');
let showFeedback = false, lessonRemaining = -1, lessonSecond = -1, lessonHudMounted = false;
function drawLessonClock(s, reveal) {
  const left = reveal ? 0 : s.left / s.limit;
  if (left !== lessonRemaining) {
    lessonRemaining = left;
    lessonBar.style.transform = `scaleX(${left})`;
  }
  const sec = Math.ceil(s.left);
  if (sec !== lessonSecond) {
    lessonSecond = sec;
    text('roundLabel', reveal ? s.discussing ? '讲解中 · 已停表' : '本轮揭晓' : s.awaiting ? '等待教师揭晓' :
      `${s.q.q.name}　/　${s.discussing ? '暂停在 ' : ''}${sec} 秒`);
  }
}
function drawSquad() {
  const s = currentSquad,
    asking = s.state === 'question',
    reveal = s.state === 'reveal',
    question = asking || reveal;
  if (s.lesson) {
    const changed = classroom.hud(s);
    if (!changed && !showFeedback && lessonHudMounted) {
      if (asking) drawLessonClock(s, false);
      return;
    }
    lessonHudMounted = true;
    lessonSecond = lessonRemaining = -1;
  }
  setHidden($('challenge'), !question);
  toggleClass($('app'), 'answering', question);
  setHidden($('pairActions'), question);
  setHidden($('midNote'), question || !!s.lesson);
  setHidden($('arenaTargets'), question);
  text(
    'matchRound',
    `${Math.min(s.total, s.turn + (question ? 0 : 1))} / ${s.total} 题` + (s.shared ? `　母舰 ${s.boss.hp}` : ''),
  );
  if (s.shared) meterWidth($('enemyMeter').firstElementChild, (s.boss.hp / s.boss.max) * 100);
  const people = s.people;
  for (let i = 0; i < people.length; i++) {
    const p = people[i];
    const box = $('sides').children[i];
    setLabel(box.children[0], s.pair ? p.name + ' · ' + airframes[p.hero][0] : s.concealed ? `第${s.index+1}组` : p.name);
    setLabel(box.children[1], fmt(p.score) + ' 分');
    meterWidth(box.children[2].firstElementChild, s.lesson ? 100 * p.attempts / s.lesson.rounds : p.hp);
    setLabel(box.children[3], s.lesson ? `已答 ${p.attempts}/${s.lesson.rounds}　答对 ${p.correct}` : s.team ? '答对 ' + p.correct + '/' + p.attempts : `耐久 ${p.hp}　Lv.${p.rank}`);
    if (s.pair) {
      const bt = $('pairActions').children[i].firstElementChild;
      setLabel(
        bt,
        labels[i][2] +
        '　' +
        (!p.hp
          ? '待救援'
          : p.energy >= 100
            ? s.mode === 'coop' && !people[1 - i].hp
              ? '救援'
              : '大招'
            : Math.floor(p.energy) + '%'),
      );
      if (bt.disabled !== !p.hp) bt.disabled = !p.hp;
      toggleClass(bt, 'ready', p.energy >= 100 && !!p.hp);
      let marker = $('arenaTargets').children[i],
        h = s.hazards[i];
      setHidden(marker, !p.hp || !h || !!h.done);
      if (h && !h.done) {
        let danger = Math.abs(p.x - h.x) <= h.r;
        toggleClass(marker, 'danger', danger);
        setLabel(
          marker,
          (danger ? (p.x < (i ? 0.5 : -0.5) ? '向右 ▶' : '◀ 向左') : '安全') + ' ' + h.t.toFixed(1) + 's',
        );
      }
    }
    if (question) {
      const card = $('answerGrid').children[i];
      const locked = p.answer !== null;
      setLabel(
        card.querySelector('b'),
        (s.team ? s.activeName : p.name) +
        '　' +
        (reveal
          ? s.judgment === 'show' ? '教学展示' : !locked
            ? '超时'
            : p.answer === s.q.right
              ? '答对了 ✓'
              : '答错了'
          : s.discussing ? '讨论中 · 已停表' : s.awaiting && !locked ? '时间到 · 等待揭晓' : locked
            ? '已锁定 ✓'
            : '请选择'),
      );
      const disabled = reveal || locked || s.awaiting || s.discussing;
      for (const el of card.lastElementChild.children) {
        if (el.disabled !== disabled) el.disabled = disabled;
        if (s.lesson) toggleClass(el, 'chosen', s.awaiting && +el.dataset.answer === p.answer);
        if (s.lesson && el.dataset.concealed !== String(s.concealed)) {
          el.dataset.concealed = String(s.concealed);
          el.setAttribute('aria-label', s.activeName + '，' + el.firstElementChild.textContent + '，' + s.q.list[+el.dataset.answer]);
        }
      }
    }
  }
  if (s.lesson) {
    setHidden($('teamGuide'), true);
    if (question) {
      meterWidth(lessonBar,100);
      drawLessonClock(s,reveal);
      if (reveal && showFeedback) {
        // Measure only once the challenge is visible, including after an import.
        showFeedback = false;
        const box = $('challenge');
        if (box.scrollHeight > box.clientHeight) box.scrollTop = Math.max(0,$('feedback').offsetTop - 56);
      }
    }
    return;
  }
  if (question) {
    text('roundLabel', reveal ? '本轮揭晓' : `${s.q.q.name}　/　${Math.ceil(s.left)} 秒`);
    meterWidth(lessonBar, reveal ? 0 : (s.left / (s.limit || s.delay)) * 100);
  }
  text(
    'midNote',
    s.waitingToAsk ? `${s.activeName} · 等待老师发题` : s.noteTime > 0
      ? s.toast
      : s.team
        ? `${s.activeName}　准备作答`
        : s.t < 3
          ? '左右移动 · 自动开火'
          : s.shared
            ? people.some((p) => !p.hp) ? '队友坠机 · 能量满后开大救援' : '同步大招触发合击'
            : '躲开红区 · 争夺积分',
  );
  setHidden($('teamGuide'), !s.team || question);
  text(
    'teamGuide',
    s.team ? `下一棒　${s.members[(s.index + 1) % s.members.length].name}　·　全场答对 ${s.correct} 题` : '',
  );
}
function squadPause() {
  if (currentSquad.lesson) return classroom.live(currentSquad);
  show(
    'PAUSE  /  ' + modes[runMode][2],
    '已暂停',
    `<p>第 ${Math.min(currentSquad.turn + Number(currentSquad.state === 'run'), currentSquad.total)} 题 · ${modes[runMode][0]}</p><p>提前返航保留已获星币，本局不判胜负。</p>`,
    [
      ['返航结算', () => currentSquad.conclude(true)],
      ['画面与声音', () => comfortPanel(squadPause)],
      ['继续飞行', hide, true],
    ],
    hide,
  );
}
function matchReport() {
  const s = currentSquad;
  changePhase('result');
  if (s.lesson) {
    // Never leave a revealed name or an answer mounted beneath an anonymous report.
    // Teacher sessions and resumed backups are isolated from permanent flight rewards.
    classroom.attach(null);
    $('battle').hidden = true;
    $('app').classList.remove('answering');
    $('explainNext').onclick = null;
    for (const id of ['sides','answerGrid','pairActions','midNote','teamGuide','task','feedback','roundLabel']) $(id).replaceChildren();
    return classroom.report(s);
  }
  saveRun(
    s,
    modes[s.mode][0] + (retryRows ? ' · 错题再战' : ''),
    s.pair ? s.members.map((p) => pilots[p.hero].name).join(' / ') : pilots[pilot].name,
  );
  const sorted = s.members
    .slice()
    .sort((a, b) =>
      s.mode === 'duel' ? Number(!!b.hp) - Number(!!a.hp) || b.score - a.score : b.score - a.score,
    );
  const missed = [...new Set(s.errors.map((e) => e.row))];
  const rank = (i) =>
    sorted.findIndex(
      (item) => item.score === sorted[i].score && (s.mode !== 'duel' || !!item.hp === !!sorted[i].hp),
    ) + 1;
  const errors = s.errors
    .map(
      (r) =>
        `<div class="mistake"><b>${html(r.who)}</b>　${html(r.row[0])}<br>选择　${html(r.choice)}<strong>正确答案　${html(r.row[1])}</strong>${html(r.row[5] || '')}</div>`,
    )
    .join('');
  show(
    'REPORT  /  ' + modes[s.mode][2],
    s.result,
    reportBanner(
      s.pair ? sorted[0].hero : pilot,
      s.pair ? sorted[0].rank : 1,
      modes[s.mode][0] + '　/　' + (s.pair ? '双方' : '全班') + '正确率',
      rate(s.correct, s.answered),
      `答对 ${s.correct} / ${s.answered}　·　星币 +${s.cash}`,
    ) +
      (s.shared ? `<p class="loadout">母舰剩余耐久　${s.boss.hp} / ${s.boss.max}</p>` : '') +
      sorted
        .map(
          (p, i) =>
            `<div class="record tally" style="--amount:${((100 * p.score) / Math.max(1, ...sorted.map((item) => item.score))).toFixed(3)}%"><b>${s.aborted || s.shared ? '' : `<i>${String(rank(i)).padStart(2, '0')}</i>`}${html(p.name)}</b><span>答对 ${p.correct}/${p.attempts}${s.shared ? '　伤害 ' + p.damage : s.pair ? '　耐久 ' + p.hp : ''}</span><strong>${fmt(p.score)} 分</strong></div>`,
        )
        .join('') +
      (errors
        ? `<details><summary>错题回顾　${missed.length} 题 · ${s.errors.length} 次</summary>${errors}</details><div class="guideStrip"><button id="retryTeam">错题再战</button><button id="saveMissed">导出错题题库</button></div>`
        : '') +
      (s.groups ? '<p class="quiet">导出的成绩表将包含本次参与作答的姓名，请妥善保存。</p>' : '') +
      '<button class="lineBtn" id="exportScores">导出本次成绩 CSV ↓</button>' +
      (canSave ? '' : '<p>浏览器无法保存，关闭后本局星币不会保留。</p>'),
    [
      ['首页', lobby],
      [
        '换玩法',
        () => {
          lobby();
          modeHub();
        },
      ],
      [
        '再来一局',
        () => {
          retryRows = null;
          beginMatch(setup.base || setup);
        },
        true,
      ],
    ],
    null,
  );
  $('panel').className = 'medium';
  if (missed.length) {
    $('saveMissed').onclick = () =>
      downloadCsv('星穹战机-错题题库.csv', [
        sample[0],
        ...missed.map((row) => Array.from({ length: 6 }, (_, i) => row[i] || '').concat('单选题')),
      ]);
    $('retryTeam').onclick = () => {
      const base = setup.base || setup;
      const retrySetup = { ...base, base, rounds: Math.ceil(missed.length / (s.team ? s.members.length : 1)) };
      retryRows = missed;
      beginMatch(retrySetup);
    };
  }
  $('exportScores').onclick = () =>
    downloadCsv('星穹战机-' + modes[s.mode][0] + '战报.csv', [
      ['参赛方', '得分', '答对', '作答', '击落', '对母舰伤害', '结果'],
      ...sorted.map((p) => [p.name, p.score, p.correct, p.attempts, p.kills, p.damage, s.result]),
      ...(s.groups ? [[], ['轮次', '小组与学生', '作答结果'], ...s.log] : []),
      [],
      ['错题人', '题干', '所选', '正确答案', '解析'],
      ...s.errors.map((e) => [e.who, e.row[0], e.choice, e.row[1], e.row[5] || '']),
    ]);
}
function squadKey(e) {
  const s = currentSquad,
    k = e.code;
  if (s.lesson) {
    if (k === 'KeyT') { if (!e.repeat) pause(); return; }
    if (k === 'KeyB' && s.canDiscuss) {
      e.preventDefault();
      if (!e.repeat) classroom.command(s,'discuss');
      return;
    }
    if ((k === 'Enter' || k === 'Space' || k === 'NumpadEnter') && (s.state === 'run' || s.discussing || s.awaiting || (s.state === 'reveal' && s.lecture))) {
      e.preventDefault();
      if (!e.repeat) classroom.command(s, s.discussing ? 'discuss' : s.state === 'run' ? 'ask' : s.awaiting ? 'reveal' : 'next');
      return;
    }
    if (['Equal','NumpadAdd','Minus','NumpadSubtract'].includes(k)) {
      if (!e.repeat && s.state === 'question' && !s.awaiting) classroom.command(s,k==='Minus' || k==='NumpadSubtract' ? 'minus' : 'plus');
      return;
    }
  }
  if (!s.lesson && s.state === 'reveal' && lectureMode && ['Enter', 'Space'].includes(k)) {
    e.preventDefault();
    if (!e.repeat) $('explainNext').click();
    return;
  }
  if (['KeyP', 'Escape'].includes(k)) {
    if (!e.repeat) pause();
    return;
  }
  if (s.state === 'question' && s.original) {
    if (e.repeat) return;
    const key = k.replace(/^(Digit|Numpad|Key)/, '');
    for (const [i] of s.people.entries()) {
      const v = extendedKeys(s.team, i).indexOf(key);
      if (v >= 0 && v < s.q.list.length) {
        e.preventDefault();
        s.choose(i, v);
        drawSquad();
        break;
      }
    }
    return;
  }
  const acts = {
    KeyA: [0, 0],
    KeyD: [0, 1],
    ArrowLeft: [s.team ? 0 : 1, 0],
    ArrowRight: [s.team ? 0 : 1, 1],
    KeyW: [0, 2],
    ArrowUp: [1, 2],
  };
  if (!acts[k]) return;
  e.preventDefault();
  if (e.repeat) return;
  const [i, v] = acts[k];
  if (s.state === 'question' && v < 2) {
    s.choose(i, v);
    drawSquad();
  } else if (s.state === 'run' && s.pair) {
    if (v === 2) s.cast(i);
    else {
      pressDirection(k, i, v ? 1 : -1);
      s.move(i, s.members[i].x + dirs[i] * 0.225);
    }
  }
}
let orbitDrag = null;
onFlightCanvas('pointerdown', (e) => {
  if (gallery && !isLight) {
    canvas.setPointerCapture(e.pointerId);
    orbitDrag = [e.pointerId, e.clientX, +canvas.dataset.orbit || 0, e.clientY, +canvas.dataset.elevation || 0];
  }
});
onFlightCanvas('pointermove', (e) => {
  if (gallery && orbitDrag && e.pointerId === orbitDrag[0]) {
    canvas.dataset.elevation = clamp(orbitDrag[4] + ((e.clientY - orbitDrag[3]) * 3) / innerHeight, -1.12, 1.27);
    canvas.dataset.orbit = orbitDrag[2] + ((e.clientX - orbitDrag[1]) * 5) / innerWidth;
    dirty = true;
  }
});
onFlightCanvas('lostpointercapture', () => (orbitDrag = null));
function trackTouch(e) {
  const s = currentSquad;
  if (!s?.pair || phase !== 'squad' || dialog || s.state !== 'run') return;
  if (e.type === 'pointerdown') {
    const side = Number(e.clientX >= innerWidth / 2);
    // Only one active touch can control each pilot.
    if ([...pairPointers.values()].includes(side)) return;
    canvas.setPointerCapture(e.pointerId);
    pairPointers.set(e.pointerId, side);
  }
  if (pairPointers.has(e.pointerId))
    s.move(
      pairPointers.get(e.pointerId),
      (e.clientX - innerWidth / 2) / Math.min(innerWidth * 0.351, innerHeight * 0.464),
    );
}
onFlightCanvas('pointerdown', trackTouch);
onFlightCanvas('pointermove', trackTouch);
onFlightCanvas('lostpointercapture', (e) => pairPointers.delete(e.pointerId));
function rosterDialog(key) {
  const back = () => setupGame(key);
  show(
    'CLASSROOM   /   TEAMS',
    '名单分组',
    `<p>可用《星穹战机》名单模板，A 列姓名，B 列学号可选。也可以粘贴姓名，每行一人。</p><label class="upload">选择名单文件<input accept=".csv,.tsv,.xlsx,.xls" type="file" id="classFile"></label>
 <label class="field roster">粘贴名单<textarea id="namesPaste" rows="3" maxlength="10000" placeholder="每行一个姓名，可直接从表格粘贴" autocomplete="off"></textarea></label>
 <label class="field">随机均分<select id="groupsCount">${Array.from({ length: 11 }, (_, i) => `<option value="${i + 2}" ${i === 2 ? 'selected' : ''}>${i + 2} 组</option>`).join('')}</select></label>
 <button class="lineBtn" id="shuffleNames">打乱并预览分组</button><div id="groupList" aria-live="polite"></div><p class="quiet">仅在本次打开时使用。学号只用来区分同名，姓名不会写进游戏存档。每队每轮轮换一人，人数较少的队会循环。</p>`,
    [
      ['返回', back],
      ['应用分组', () => {}, true],
    ],
    back,
  );
  const paste = $('namesPaste'),
    choose = $('classFile'),
    n = $('groupsCount'),
    feedback = $('groupList'),
    use = $('modalActions').lastElementChild;
  let rows = null,
    preview = null,
    revision = 0;
  function reset() {
    use.disabled = true;
    preview = null;
    feedback.replaceChildren();
  }
  function previewList() {
    reset();
    try {
      const data = rows || paste.value.split(/\r?\n/).map((s) => s.split(/[\t，,]/));
      let r = splitRoster(data, Number(n.value));
      preview = r.groups;
      feedback.innerHTML =
        `<p>共 ${preview.flat().length} 人　重复 ${r.duplicate} 条　跳过 ${r.skipped} 条</p>` +
        preview.map((group, i) => `<p><b>第 ${i + 1} 组</b>　${group.map(html).join('、')}</p>`).join('');
      use.disabled = false;
    } catch (e) {
      feedback.textContent = e.message;
    }
  }
  reset();
  prepareImport(feedback);
  paste.oninput = () => {
    revision++;
    rows = null;
    choose.value = '';
    reset();
  };
  choose.onchange = async () => {
    const id = ++revision;
    rows = null;
    paste.value = '';
    reset();
    try {
      const file = choose.files[0];
      choose.value = '';
      const data = await worksheet(file);
      if (id !== revision || !feedback.isConnected) return;
      rows = data;
      previewList();
    } catch (e) {
      if (id === revision) feedback.textContent = e.message;
    }
  };
  n.onchange = reset;
  $('shuffleNames').onclick = previewList;
  use.onclick = () => {
    if (!preview) return;
    grouped = preview;
    roster = grouped.map((_, i) => `第${i + 1}组`).join('，');
    teamLength = Math.max(...grouped.map((group) => group.length));
    setupGame(key);
  };
}

function stopPreview() {
  if (!previewTimer) return;
  clearTimeout(previewTimer);
  previewTimer = null;
  turbine?.adjust(0,false);
  music(0);
}
function editTiming(scope) {
  const lesson = scope === 'lesson', p = classroom.currentPlan();
  const model = lesson ? { ...timingFor(scope,p.timing), delay:answerLimit(p.delay,blueprints[p.type][4]),
    lecture:p.lecture, original:p.original, defaultDelay:blueprints[p.type][4] }
    : { ...timings[scope], lecture:lectureMode, original:originalOptions, defaultDelay:12 };
  timingPanel({ scope, model, select:editTiming, hasDefault:timings.lesson.useDefault,
    persist(value) {
      const timing = timingFor(scope, value);
      if (lesson) {
        Object.assign(p, { timing, delay:value.delay, lecture:value.lecture, original:value.original });
        return true;
      }
      timings[scope] = { ...timing, delay:value.delay };
      let ok = persistTiming();
      if (scope !== 'solo') {
        if (lectureMode !== value.lecture) ok = save('lectureMode', lectureMode=value.lecture) && ok;
        if (originalOptions !== value.original) ok = save('originalOptions', originalOptions=value.original) && ok;
      }
      return ok;
    },
    remember(value) {
      // Explicit allowlist. This preference must never include roster, question or report data.
      timings.lesson = value ? { ...timingFor('lesson', value), useDefault:true, delay:value.delay,
        lecture:value.lecture, original:value.original } : timingFor('lesson');
      return persistTiming();
    },
  });
}
function setDetail(value) {
  if (quality === value) return true;
  quality = value;
  frameHistory.reset();
  if (!isLight) world.setQuality(value);
  dirty = true;
  return save('quality',value);
}
function switchRenderer(next) {
  if (next === isLight) return true;
  changeDisplay(next, false);
  if (next !== isLight) return false;
  lightChoice = next;
  save('light', next);
  return true;
}
function updateFrameStats() {
  if (!$('frameRate')) return;
  const sample = frameHistory.read();
  const lead = `${isLight ? '轻量 2D' : '3D'} · ${canvas.width} × ${canvas.height}`;
  text('frameRate',lead + (sample ? `　${sample.fps.toFixed(1)} FPS` : '　继续飞行后可查看帧率'));
  text('frameStats',sample ? `最近 ${sample.seconds.toFixed(1)} 秒飞行中，95% 的帧间隔不超过 ${sample.p95.toFixed(1)} 毫秒，超过约 50 毫秒的有 ${sample.slow} 次。仅统计本机游戏画面，不含答题、暂停和投屏传输时间。`
    : '累计飞行半秒后开始统计，等待出题、答题和暂停期间不计入。');
}
function comfortPanel(back = hide, scope = 'solo') {
  const edit = phase === 'home';
  const knobs = [['music','背景音乐'],['engine','引擎声音'],['effects','答题与战斗音效'],['flashes','受击与大招闪光']];
  const reopen = () => comfortPanel(back, document.querySelector('[data-pace][aria-pressed=true]')?.dataset.pace || scope);
  show('NOVA  /  SETTINGS',edit ? '游戏设置' : '画面与声音', `<div class="desk soundDesk ${edit?'controlsGrid':''}">
    ${edit?'<section><h3 class="courseTitle"><i>01</i>出题节奏<button id="jumpAV" class="textKey sectionJump">画面与声音 ↓</button></h3><div id="paceEditor"></div></section>':''}
    <section class="avSection"><h3 class="courseTitle">${edit?'<i>02</i>':''}视听设置${edit?'<button id="jumpTiming" class="textKey sectionJump">出题节奏 ↑</button>':''}</h3>
    ${edit ? '' : `<details class="frameDetails"><summary id="frameRate"></summary><small id="frameStats"></small></details>`}
    <div class="deskFields duo displayControls"><label>显示模式<select id="rendererChoice"><option value="3d">3D 战场</option><option value="2d">轻量 2D</option></select></label>
    <label>3D 画质<select id="quality"><option value="auto">自动</option><option value="high">精细</option><option value="medium">流畅</option></select></label></div>
    <div class="pilotNav"><label class="switch"><input id="masterSound" type="checkbox" ${sound?'checked':''}>开启声音</label><button id="listen" class="plainKey">试听 3 秒</button></div>` +
    knobs.map(([key,title])=>`<label class="knob">${title}<input aria-label="${title}" data-mix="${key}" type="range" min="0" max="100" step="1" value="${comfort[key]}"><output id="out-${key}">${comfort[key]}%</output></label>`).join('') +
    `<div class="switchRow"><label class="switch"><input type="checkbox" id="shake" ${comfort.shake?'checked':''}>轻微镜头震动</label><label class="switch"><input type="checkbox" id="levelHorizon" ${comfort.levelHorizon?'checked':''}>固定地平线</label><label class="switch"><input type="checkbox" id="contrast" ${comfort.contrast?'checked':''}>投屏高对比</label></div>
    <small>固定地平线后，3D 转弯时只有战机倾斜。系统开启“减少动态效果”会关闭震动。答题时音乐自动降低。</small><div id="mixStatus" role="status"></div></section></div>`,
    [['恢复视听',()=>{ Object.assign(comfort,preferences); update(); reopen(); }],['课堂静音预设',()=>{Object.assign(comfort,{ music:0, engine:0, effects:0, flashes:15, shake:false, levelHorizon:true, contrast:true }); update(); reopen(); }],['完成',back,true]],back);
  $('panel').className='academy settingsDesk' + (edit?'':' compactDesk');
  if (edit) {
    editTiming(scope);
    $('jumpAV').onclick = () => {
      $('jumpTiming').parentElement.scrollIntoView({block:'start'});
      $('rendererChoice').focus({preventScroll:true});
    };
    $('jumpTiming').onclick = () => {
      $('body').scrollTop = 0;
      $('paceEditor').querySelector('[aria-pressed=true]').focus({preventScroll:true});
    };
  }
  $('title').tabIndex=-1;
  $('title').focus({preventScroll:true});
  const display = $('rendererChoice'), detail = $('quality');
  function reflectDisplay() {
    display.value = isLight ? '2d' : '3d';
    detail.value = quality;
    detail.disabled = isLight;
    if (!edit) updateFrameStats();
  }
  reflectDisplay();
  detail.onchange = () => {
    text('mixStatus', setDetail(detail.value) ? '画质已切换。' : '当前页面已切换，浏览器未能保存。');
    reflectDisplay();
  };
  display.onchange = () => {
    const ok = switchRenderer(display.value === '2d');
    reflectDisplay();
    if (phase === 'home') menu();
    text('mixStatus', ok ? `已切换到${isLight?'轻量 2D':'3D 战场'}。` : '本机暂时无法启动 3D，已保留轻量 2D。');
  };
  function update() {
    if (!save('comfort',comfort)) text('mixStatus','无法保存设置，当前页面仍然生效。');
    mixer?.update(sound,comfort);
    if (previewTimer) music(1);
    $('app').classList.toggle('highContrast',comfort.contrast);
    dirty = true;
  }
  for (const input of all('[data-mix]')) input.oninput = () => {
    comfort[input.dataset.mix] = +input.value;
    text('out-'+input.dataset.mix,input.value+'%'); update();
  };
  for (const key of ['shake','levelHorizon','contrast']) $(key).onchange = () => { comfort[key]=$(key).checked; update(); };
  $('masterSound').onchange = () => {
    sound = $('masterSound').checked; save('sound',sound); stopPreview();
    if (sound) enableAudio();
    text('mixStatus', sound ? '已开启声音' : '已关闭声音'); update(); menu();
  };
  $('listen').onclick=()=>{
    if (!sound) { text('mixStatus','请先开启声音。'); return; }
    if (!comfort.music && !comfort.engine && !comfort.effects) { text('mixStatus','三路音量均为零，请先调高音量。'); return; }
    stopPreview(); enableAudio();
    if (!ac || !mixer || !musicTrack) { text('mixStatus','当前浏览器未能开启声音，仍可继续游戏。'); return; }
    music(1); turbine?.adjust(0.65,true); tone(610,0.21,920);
    text('mixStatus',musicMode && comfort.music ? '正在试听《破云追击》…' : '正在试听…');
    previewTimer = setTimeout(()=>{ stopPreview(); if ($('mixStatus')) text('mixStatus','试听结束'); },3000);
  };
}
const library = createBankDesk({show,banks,replaceActive(oldRows,newRows) {
  if (custom===oldRows) useInHall(newRows);
  library.replaceLesson?.(oldRows,newRows);
}});
if (library.first) { quiz=true;useInHall(library.first); }
else {
  const remembered = read('customBank', '');
  const savedBank = remembered && library.byName(remembered);
  if (savedBank) useInHall(savedBank.rows);
}
const classroom = createClassroom({
  library, useInHall,
  newLessonTiming() {
    const defaults = timings.lesson;
    return defaults.useDefault ? { timing:timingFor('lesson', defaults), delay:defaults.delay,
      lecture:defaults.lecture, original:defaults.original } : {};
  },
  banks, show, hide, start:beginMatch, draw() { dirty = true; drawSquad(); }, lobby, comfort:comfortPanel,
  leader:()=>({ index:pilot,name:pilots[pilot].name,ship:airframes[pilot][0] }),
  sources:()=>({groups:grouped,rows:custom}),
  clear(){
    library.clear();
    save('customBank', '');
    grouped = custom = retryRows = retrySource = setup = null;
    roster = defaultRoster; teamLength = 3;
    lobby(); menu();
  },
});
$('teacherBtn').onclick = () => { tick(); classroom.prepare('', true); };
$('comfortBtn').onclick = () => comfortPanel();
