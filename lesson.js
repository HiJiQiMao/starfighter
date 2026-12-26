import { policyFor } from './fleet.js';
import { validRecordedWrong, requiresInput, answerText, makeQuestion } from './questions.js';
import { timingFor } from './timing.js';
// Rules shared by the simulator and the offline classroom. No browser storage here.
import { normalizeRows } from './bank.js';
export const blueprints = {
  warm: ['热身侦察', '轮流试答，先找出难点', 'relay', 1, 12, 'coverage'],
  race: ['分组竞速', '抢先答对，拿速度加分', 'relay', 3, 12, 'accuracy'],
  raid: ['协作攻坚', '全班合力击破母舰', 'raid', 3, 20, 'boss'],
  review: ['错题巩固', '再练一次，对比上次表现', 'relay', 2, 20, 'accuracy'],
  teach: ['讲解课堂', '先锁定，由老师揭晓', 'relay', 2, 30, 'accuracy'],
  quest: ['挑战任务', '全班接力，挑战连答', 'raid', 3, 12, 'streak'],
};
export const objectives = { coverage: '全员参与', accuracy: '全班正确率', boss: '限时击破母舰', streak: '全班连续答对' };
export const outcomes = { right: '答对', wrong: '答错', timeout: '超时', skip: '跳过', show: '教学展示', abort: '中途结束' };
export const skipReasons = ['题目有误', '暂时缺席', '已讲过', '时间不足'];
export const ranges = {
  rounds: [1, 120], delay: [5, 120], score: [0, 5000], speed: [0, 500], streakBonus: [0, 500],
  target: [1, 100], timeLimit: [10, 86400], chain: [1, 50], teams: [2, 12], subject: [0, 100], seed: [1, 4294967295],
};
export function defaults(type = 'warm') {
  if (!Object.hasOwn(blueprints, type)) throw Error('找不到该课堂模板');
  const spec = blueprints[type];
  return {
    type, mode: spec[2], rounds: spec[3], delay: spec[4], goal: spec[5], teams: 4, subject: 0,
    score: 600, speed: type === 'race' ? 100 : 0, streakBonus: 0, target: 80, timeLimit: 300,
    chain: 3, seed: 1, level: 'standard', original: true, lecture: type === 'teach' || type === 'review',
    concealed: true, assist: type === 'race',
    timing: timingFor('lesson'), rewards:policyFor(),
  };
}
const labels = {type:'课堂模板',mode:'战场',rounds:'每组题数',delay:'每题秒数',goal:'目标',teams:'组数',subject:'科目',score:'基础分',speed:'速度加分',streakBonus:'连对加分',target:'目标正确率',timeLimit:'击破时限',chain:'连续答对题数',seed:'题序编号',level:'难度',original:'原题选项',lecture:'老师揭晓',concealed:'投屏编号',assist:'追赶机会'};
export function checkPlan(input, subjects = 100) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('课堂设置格式错误');
  const plan = defaults(input.type);
  const allowed = { type: Object.keys(blueprints), mode: ['relay','raid'], level: ['gentle','standard','expert'], goal: Object.keys(objectives) };
  for (const key of Object.keys(plan)) {
    const value = input[key];
    if (key === 'rewards') { plan.rewards=policyFor(value,true);continue; }
    if (key === 'timing') { plan.timing = timingFor('lesson', value, true); continue; }
    if (ranges[key]) {
      const [lo, hi] = ranges[key];
      if (!Number.isInteger(value) || value < lo || value > hi) throw Error(`请检查${labels[key]}，允许范围为 ${lo} 至 ${hi}`);
    } else if (allowed[key] ? !allowed[key].includes(value) : typeof value !== 'boolean') throw Error('课堂设置无效，请检查' + labels[key]);
    plan[key] = value;
  }
  if (plan.subject > subjects) throw Error('找不到这个内置题库');
  if (plan.mode !== 'raid' && plan.goal === 'boss') throw Error('击破母舰任务需要协作攻坚模式');
  if (plan.goal === 'streak' && plan.teams * plan.rounds < plan.chain) throw Error('总题数太少，请降低连答目标或增加每组题数');
  if (plan.teams * plan.rounds > 480) throw Error('每局最多安排 480 次轮换，请减少每组题数');
  return plan;
}
export function seedRandom(seed) {
  let state = seed >>> 0;
  return () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
}
export function newSeed() { return 1 + Math.floor(Math.random() * 4294967295); }
export function cleanName(value, max = 24) {
  const name = typeof value === 'string' && value.trim();
  if (!name || name.length > max || /[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/u.test(name))
    throw Error(`名称不能为空，最多 ${max} 字，请去除控制字符`);
  return name;
}
export function validateTeams(names, groups, count) {
  if (!Array.isArray(names) || names.length !== count || new Set(names.map(n => cleanName(n, 12))).size !== count)
    throw Error('组名需填写完整，且不能重复');
  if (groups != null) {
    if (!Array.isArray(groups) || groups.length !== count || groups.some(g => !Array.isArray(g) || !g.length)) throw Error('分组与组数不一致，请重新分组');
    const people = groups.flat().map(v => cleanName(v, 32));
    if (people.length > 240 || new Set(people).size !== people.length) throw Error('名单超过 240 人或存在未区分的重名');
  }
}
export const teamLabels = n => Array.from({ length: n }, (_, i) => `第${i + 1}组`);
// A chase bonus can only go to a trailing team, never to the leader or in
// round one. Reserve the most time the automatic rules can actually grant.
export const maxRounds = teams => Math.min(ranges.rounds[1], Math.floor(480 / teams));
const chaseRoom = plan => plan.assist ? Math.min(5,120 - plan.delay) * (plan.teams - 1) : 0;
export function estimate(plan, groups) {
  const total = plan.teams * plan.rounds;
  const sizes = groups?.map(g => g.length) || Array(plan.teams).fill(1);
  const roster = sizes.reduce((n, v) => n + v, 0);
  const covered = sizes.reduce((n, v) => n + Math.min(v, plan.rounds), 0);
  const { first, gap, reveal } = timingFor('lesson', plan.timing);
  const budget = first + gap * (total - 1) + (plan.delay + (plan.lecture ? 12 : reveal)) * total
    + chaseRoom(plan) * (plan.rounds - 1);
  return { total, roster, covered, seconds: Math.ceil(budget - 1e-8), all: Math.max(...sizes) };
}
// Work in centiseconds so an exact fit is not lost to decimal rounding. Leave
// intact any plan that would skip a student or make a streak goal impossible.
export function fitLesson(plan, groups, minutes) {
  if (!Number.isSafeInteger(minutes) || minutes <= 0 || minutes > 1440) throw Error('请输入 1 至 1440 分钟');
  const { first, gap, reveal } = timingFor('lesson', plan.timing);
  const perTurn = Math.round((gap + plan.delay + (plan.lecture ? 12 : reveal)) * 100);
  const chase = chaseRoom(plan) * 100;
  const available = minutes * 6000 - Math.round((first - gap) * 100) + chase;
  const cap = maxRounds(plan.teams);
  const rounds = Math.min(cap, Math.floor(available / (perTurn * plan.teams + chase)));
  const required = plan.goal === 'coverage' ? estimate(plan,groups).all :
    plan.goal === 'streak' ? Math.ceil(plan.chain / plan.teams) : 1;
  if (required > cap) throw Error(`最大组有 ${required} 人，每组最多 ${cap} 题。请先均分名单。`);
  if (rounds < required) {
    const reason = required === 1 ? '每组一题' : plan.goal === 'coverage' ? '全员参与' : '完成连答目标';
    const time = estimate({...plan,rounds:required},groups).seconds;
    throw Error(`${reason}至少要 ${duration(time)}。可增加时间或缩短每题秒数。`);
  }
  return { rounds, ...estimate({...plan,rounds},groups) };
}
// Explicit opt-in for any identifiable information or question text.
export function packLesson(profile, includeRows = false, includeRoster = false) {
  const { plan, groups, names, rows, previous } = profile;
  const out = { format: 'nova.lesson', version: 1, plan: checkPlan(plan) };
  if (includeRows && rows) {
    out.rows = rows.map(r => r.slice(0, 8));
    if (previous) out.previous = previous;
  }
  if (includeRoster) {
    validateTeams(names, groups, plan.teams);
    out.names = names;
    if (groups) out.groups = groups;
  }
  if (rows && !out.rows) out.needsBank = true;
  return JSON.stringify(out, null, 2);
}
export function unpackLesson(source, subjects) {
  let data;
  try { data = JSON.parse(source.replace(/^\ufeff/, '')); } catch { throw Error('文件无法读取，请使用课堂配置 JSON'); }
  if (data?.format !== 'nova.lesson' || data.version !== 1) throw Error('文件类型或版本不支持');
  const plan = checkPlan(data.plan, subjects);
  const names = data.names ?? teamLabels(plan.teams), groups = data.groups ?? null;
  validateTeams(names, groups, plan.teams);
  if (data.needsBank != null && (typeof data.needsBank !== 'boolean' || data.needsBank && data.rows != null)) throw Error('配置中的题库标记有误');
  if (data.previous != null && data.rows == null) throw Error('缺少与上次分布对应的错题');
  let rows = null, previous = null;
  if (data.rows != null) {
    if (!Array.isArray(data.rows) || !data.rows.length || data.rows.length > 2499 ||
      data.rows.some(r => !Array.isArray(r) || r.length < 3 || r.length > 8 || r.some(v => typeof v !== 'string') || (r[5]?.length || 0) > 500)) throw Error('配置中的题库格式错误');
    rows = normalizeRows(data.rows).rows;
    if (rows.length !== data.rows.length) throw Error('配置中有无效或重复的题目');
    if (data.previous != null) {
      if (!Array.isArray(data.previous) || data.previous.length > rows.length) throw Error('上次作答分布无效');
      previous = data.previous.map((item, i) => {
        if (!item || ![item.n, item.correct].every(x => Number.isInteger(x) && x >= 0 && x <= 10000) || item.correct > item.n ||
          !Array.isArray(item.wrong) || item.wrong.length > (requiresInput(rows[i]) ? 480 : 3) || item.wrong.some(v => !Array.isArray(v) || v.length !== 2 || !v[0] || !validRecordedWrong(rows[i],v[0]) || !Number.isInteger(v[1]) || v[1] < 1 || v[1] > item.n)) throw Error('上次答题分布有误');
        if (new Set(item.wrong.map(v => v[0])).size !== item.wrong.length || item.wrong.reduce((n, v) => n + v[1], item.correct) > item.n) throw Error('上次误选次数与答题数不符');
        return { n: item.n, correct: item.correct, wrong: item.wrong.map(([a, n]) => [a, n]) };
      });
    }
  }
  return { plan, groups: groups?.map(group => group.map(n => n.trim())) || null, names: names.map(n => n.trim()), rows, previous, needsBank: !rows && data.needsBank === true };
}
// Use the usual whole percent unless rounding would imply full marks, no
// correct answers, or that a class reached a target it narrowly missed.
export function rate(a, b, lesson) {
  if (!b) return '—';
  const value = 100 * a / b;
  const target = lesson?.goal === 'accuracy' ? lesson.target : 100;
  let shown = Math.round(value);
  // At most 480 graded turns. Three places distinguish even a 1/480 point gap.
  for (let digits = 1; digits <= 3 && ((a > 0 && shown === 0) ||
       (a < b && shown === 100) || (value < target && shown >= target)); digits++) {
    shown = Number(value.toFixed(digits));
  }
  return shown + '%';
}
export const mean = obj => obj.timed ? (obj.time / obj.timed).toFixed(1) + ' 秒' : '—';
export const duration = seconds => Math.floor(seconds / 60) + '分' + String(Math.floor(seconds % 60)).padStart(2, '0') + '秒';
export function missionText(p) {
  return p.goal === 'boss' ? `${duration(p.timeLimit)}内击破母舰` : p.goal === 'coverage' ? '全员至少作答一次' :
    p.goal === 'accuracy' ? `全班正确率达到 ${p.target}%` : `全班连续答对 ${p.chain} 题`;
}
// Count down through the last fractional second. Allow only sub-nanosecond
// summation noise so an answer exactly on the deadline is not marked late.
export const bossSeconds = s => Math.max(0, Math.ceil(s.lesson.timeLimit - s.lessonTime - 1e-9));
export function bossTime(s) {
  if (s.defeatedAt == null) return `剩余 ${duration(bossSeconds(s))}`;
  const over = s.defeatedAt - s.lesson.timeLimit;
  return `击破用时 ${duration(Math.ceil(s.defeatedAt - 1e-9))}` + (over > 1e-9 ? ' · 超出时限' : '');
}
export function progress(s, stats) {
  const p = s.lesson;
  if (!p) return null;
  const seats = stats.seats ?? stats.players.length;
  const [value, max, caption] = {
    coverage: [stats.participated, seats, `${stats.participated} / ${seats} 已参与`],
    accuracy: [s.answered ? 100 * s.correct / s.answered : 0, p.target, `正确率 ${rate(s.correct, s.answered, p)}`],
    streak: [stats.peak, p.chain, `最高连对 ${stats.peak} / ${p.chain}`],
    boss: [s.defeatedAt != null && s.defeatedAt <= p.timeLimit + 1e-9 ? 1 : 0, 1,
      p.goal === 'boss' ? bossTime(s) : ''],
  }[p.goal];
  return { text: missionText(p), caption, fraction: Math.min(1, value / max), met: !s.aborted && value >= max };
}
// The HUD only needs participation and streaks. Consume each record once,
// including any restored history. Keep full item analysis for reports.
export class LiveProgress {
  constructor(s) {
    this.seats = s.groups ? s.groups.reduce((n,g)=>n+g.length,0) : s.members.length;
    this.submitted = new Set();
    this.version = this.participated = this.streak = this.peak = 0;
  }
  update(s) {
    while (this.version < s.records.length) {
      const r = s.records[this.version++];
      if (!r.graded) continue;
      if (r.status !== 'timeout') this.submitted.add(r.student * s.members.length + r.team);
      if (r.status === 'right') this.peak = Math.max(this.peak, ++this.streak);
      else this.streak = 0;
    }
    this.participated = this.submitted.size;
    return progress(s, this);
  }
}
export function scoreAnswer(plan, seconds, limit, streak) {
  return plan.score + Math.round(plan.speed * Math.max(0, 1 - seconds / limit)) + Math.min(3, streak - 1) * plan.streakBonus;
}
const fresh = () => ({ correct: 0, n: 0, timeout: 0, skipped: 0, shown: 0, interrupted: 0, extra: 0, recovery: 0, submitted: 0, time: 0, timed: 0, points: 0, moved: 0 });
function count(stat, event) {
  if (event.practice) {
    if (event.status === 'right') stat.recovery++;
    if (['right','wrong','timeout'].includes(event.status)) stat.extra++;
    return;
  }
  if (event.status === 'abort') { stat.interrupted++; return; }
  stat.moved++;
  if (!event.graded) { if (event.status === 'skip') stat.skipped++; else stat.shown++; return; }
  stat.n++;
  stat.points += event.points;
  if (event.status === 'timeout') { stat.timeout++; return; }
  stat.submitted++;
  stat.timed++;
  stat.time += event.seconds;
  if (event.status === 'right') stat.correct++;
}
// Top and bottom third by other questions only. Do not show a spurious index for a one-off turn.
function discrimination(item) {
  const usable = [];
  for (const [player, responses] of item.people) {
    const rest = player.n - responses.n;
    if (rest >= 2) usable.push([(player.correct - responses.correct) / rest, responses.correct / responses.n]);
  }
  if (usable.length < 6) return null;
  usable.sort((a, b) => b[0] - a[0]);
  const third = Math.floor(usable.length / 3);
  if (usable[third - 1][0] <= usable[usable.length - third][0]) return null;
  const avg = list => list.reduce((sum, v) => sum + v[1], 0) / third;
  return +(avg(usable.slice(0, third)) - avg(usable.slice(-third))).toFixed(2);
}
export function analyze(s) {
  const result = { ...fresh(), items: [], players: [], teams: [], peak: 0, streak: 0, participated: 0 };
  const byQuestion = new Map();
  for (const [i, member] of s.members.entries()) {
    const team = { ...fresh(), name: member.name, members: [], index: i, damage: member.damage };
    for (const [j, name] of (s.groups?.[i] || [member.name]).entries()) {
      const player = { ...fresh(), team: member.name, index: j, name, topics: new Set() };
      team.members.push(player);
      result.players.push(player);
    }
    result.teams.push(team);
  }
  for (const event of s.records) {
    const team = result.teams[event.team], player = team.members[event.student];
    for (const group of [result, team, player]) count(group, event);
    if (!event.graded) continue;
    const id = event.row[0];
    let item = byQuestion.get(id);
    if (!item) {
      item = { ...fresh(), row: event.row, topic: event.topic, choices: new Map(), people: new Map() };
      byQuestion.set(id, item);
      result.items.push(item);
    }
    count(item, event);
    if (!item.people.has(player)) item.people.set(player, fresh());
    count(item.people.get(player), event);
    if (event.status === 'right') result.peak = Math.max(result.peak, ++result.streak);
    else {
      result.streak = 0;
      player.topics.add(event.topic);
      if (event.choice != null) item.choices.set(event.choice, (item.choices.get(event.choice) || 0) + 1);
    }
  }
  for (const item of result.items) {
    item.wrong = [...item.choices].sort((a, b) => b[1] - a[1]);
    item.discrimination = discrimination(item);
    item.misses = item.n - item.correct;
    item.difficulty = item.n < 3 ? '样本少' : item.correct / item.n < 0.5 ? '需讲解' : item.correct / item.n < 0.8 ? '待巩固' : '掌握较好';
  }
  result.items.sort((a, b) => b.misses - a.misses || a.correct / a.n - b.correct / b.n);
  result.missed = result.items.filter(item => item.misses > 0);
  result.participated = result.players.filter(p => p.submitted).length;
  result.task = progress(s, result);
  return result;
}
// The projection deck contains no team identifiers, individual responses, or
// practice attempts. Two-option rounds may have shown different distractors.
export function reviewCards(records, stats) {
  const offered = new Map();
  for (const entry of records) {
    if (!entry.graded) continue;
    const id = entry.row[0];
    if (!offered.has(id)) offered.set(id, new Set());
    for (const option of entry.choices) offered.get(id).add(option);
  }
  return stats.missed.map(item => ({
    prompt:item.row[0], answer:answerText(item.row), explanation:item.row[5] || '',
    ...(item.row[7] ? {image:item.row[7]} : {}),
    ...(requiresInput(item.row) ? {exercise:makeQuestion({row:item.row},true,seedRandom(7241))} : {}),
    total:item.n, correct:item.correct, timeout:item.timeout,
    options:requiresInput(item.row) ? [] : [...offered.get(item.row[0])].map(text => ({
      text, count:text === item.row[1] ? item.correct : item.choices.get(text) || 0,
    })),
  }));
}
export function reviewProfile(s, stats, extraRows = []) {
  const plan = defaults('review');
  plan.timing = timingFor('lesson', s.timing);
  plan.rewards=policyFor(s.lesson?.rewards);
  plan.teams = s.members.length;
  plan.seed = newSeed();
  const rows = stats.missed.map(item => item.row);
  const included = new Set(rows.map(row => row[0]));
  for (const row of extraRows) if (!included.has(row[0]) && rows.length < 2499) {
    included.add(row[0]);
    rows.push(row);
  }
  if (!rows.length) throw Error('本局没有需要巩固的题目');
  plan.rounds = Math.min(Math.ceil(rows.length / plan.teams), 120, Math.floor(480 / plan.teams));
  return { plan, rows, names: teamLabels(plan.teams), groups: null,
    previous: stats.missed.map(({ n, correct, wrong }) => ({ n, correct, wrong })) };
}
// A lesson's stars are purely collective, with a second chance through ungraded correction.
export function classHonors(stats) {
  const goals = [['全员提交', stats.participated === stats.players.length],
    ['各组至少答对或补对一题', stats.teams.every(t => t.correct + t.recovery > 0)],
    ['课堂任务达成', !!stats.task?.met]];
  const stars = goals.filter(g => g[1]).length;
  return { stars, goals, title: ['初次起飞','星途先锋','协作之翼','星穹王牌'][stars] };
}
export function attendance(p) {
  return p.interrupted ? '中途结束' : p.submitted ? '已参与' : p.moved ? '未提交' : '未轮到';
}
export function reportLines(s, stats, full = false) {
  const label = (team, student) => !full ? `${team + 1}组-${student + 1}号` : stats.teams[team].members[student].name;
  const teamName = i => full ? stats.teams[i].name : `第${i + 1}组`;
  return [
    ['星穹战机', s.aborted ? '中途结束' : '正常结课', full ? '含姓名' : '匿名编号', stats.task?.text || '', stats.task ? stats.task.met ? '已达成' : '未达成' : ''],
    ['总轮次', '已计入', '答对', '正确率', '超时', '跳题', '教学展示', '中途中断', '平均提交秒数', '参与人数或组数', '总人数或组数'],
    [s.total, stats.n, stats.correct, rate(stats.correct, stats.n, s.lesson), stats.timeout, stats.skipped, stats.shown, stats.interrupted, stats.timed ? +(stats.time / stats.timed).toFixed(2) : '', stats.participated, stats.players.length], [],
    ['小组', '得分', '答对', '计分题', '正确率', '进度', '超时', '跳题', '教学展示', '中途中断', '平均答题时间', '母舰伤害'],
    ...stats.teams.map(t => [teamName(t.index), t.points, t.correct, t.n, rate(t.correct, t.n), t.moved + ' / ' + s.total / s.members.length, t.timeout, t.skipped, t.shown, t.interrupted, mean(t), t.damage]), [],
    ['小组', '成员或队伍', '实际提交', '答对', '计分题', '正确率', '超时', '跳题', '教学展示', '中途中断', '平均答题时间', '贡献分', '错题主题', '参与状态', '补答正确', '补答次数'],
    ...stats.teams.flatMap(t => t.members.map(p => [teamName(t.index), label(t.index, p.index), p.submitted, p.correct, p.n, rate(p.correct, p.n), p.timeout, p.skipped, p.shown, p.interrupted, mean(p), p.points, [...p.topics].join('、'), attendance(p), p.recovery, p.extra])), [],
    ['题目', '正确答案', '作答次数', '正确率', '错误含超时', '超时', '错误选项分布', '难度参考', '区分度参考', '解析'],
    ...stats.items.map(v => [v.row[0], v.row[1], v.n, rate(v.correct, v.n), v.misses, v.timeout, v.wrong.map(([x, n]) => `${x} ×${n}`).join('、'), v.difficulty, v.discrimination ?? '样本不足', v.row[5]]), [],
    ['轮次', '小组', '成员或队伍', '题干', '作答', '正解', '结果', '计分', '答题秒数', '说明'],
    ...s.records.map(r => [r.turn, teamName(r.team), label(r.team, r.student), r.row[0], r.choice ?? '', r.row[1], outcomes[r.status], r.points, +r.seconds.toFixed(2), r.practice ? '不计分补答' + (r.reason && r.reason !== '已重发' ? ' · '+r.reason : '') : r.reason]),
  ];
}
