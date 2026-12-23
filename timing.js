// Timing is measured in active seconds. No clocks, DOM or storage in these rules.
export const timingDefaults = Object.freeze({
  solo: Object.freeze({ first: 3.25, gap: 5.23 }),
  pair: Object.freeze({ first: 3.6, gap: 5.55, reveal: 1.9 }),
  team: Object.freeze({ first: 3.6, gap: 2.35, reveal: 2.45 }),
  lesson: Object.freeze({ first: 3.6, gap: 2.35, reveal: 2.45, manual: false }),
});
export const timingFields = {
  first: ['首题前飞行', 0, 60], gap: ['题间飞行', 0, 60], reveal: ['揭晓停留', 1, 60], delay: ['每题作答', 5, 120],
};
export function validSeconds(key, n) {
  const [, min, max] = timingFields[key];
  return Number.isFinite(n) && n >= min && n <= max && (key === 'delay' ? Number.isInteger(n) : Math.round(n * 100) / 100 === n);
}
export const answerLimit = (n, fallback = 12) => validSeconds('delay', n) ? n : fallback;
// Invalid local preferences fall back independently. Malformed imported plans fail as a unit.
export function timingFor(scope, input, strict = false) {
  const spec = timingDefaults[scope];
  if (input === undefined) return { ...spec }; // v1 files before custom timing
  const out = {};
  for (const [key, fallback] of Object.entries(spec)) {
    const value = input?.[key];
    const valid = key === 'manual' ? typeof value === 'boolean' : validSeconds(key, value);
    if (strict && !valid) throw Error('课堂出题设置无效，请检查' + (timingFields[key]?.[0] ?? '老师发题'));
    out[key] = valid ? value : fallback;
  }
  return out;
}
export function timingSummary(timing, lecture = false) {
  const intro = timing.manual ? '老师发题' : timing.first ? `首题前 ${timing.first} 秒` : '立即出首题';
  const gap = timing.gap ? `题间 ${timing.gap} 秒` : '连续出题';
  return [intro, timing.manual ? '' : gap, timing.reveal ? lecture ? '手动继续' : `揭晓 ${timing.reveal} 秒` : ''].filter(Boolean).join(' · ');
}
