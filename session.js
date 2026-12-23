// Application navigation is separate from the clocks of Flight and Squad.
const routes = {
  home: ['gallery','play','squad'], gallery: ['home'], play: ['result','loot','home'],
  squad: ['result','home'], loot: ['play','result','home'], result: ['home','play','squad','replay'], replay: ['result','home'],
};
export function transition(before, after) {
  if (!routes[before]?.includes(after) && before !== after) throw Error(`无法从 ${before} 进入 ${after}`);
  return after;
}
export const commonSignal = key => ({ ask:'question', reveal:'answer', report:'end', impact:'ouch', warning:'warn' })[key] || key;
export const preferences = { music: 68, engine: 65, effects: 85, shake: true, levelHorizon: false, flashes: 100, contrast: false };
export function restoreOptions(raw) {
  const out = {};
  for (const [k,v] of Object.entries(preferences)) {
    const n = raw?.[k];
    out[k] = typeof v === 'boolean' ? (typeof n === 'boolean' ? n : v) : (Number.isInteger(n) && n >= 0 && n <= 100 ? n : v);
  }
  return out;
}
export const comfort = { ...preferences };
export const flashGain = () => comfort.flashes / 100;
