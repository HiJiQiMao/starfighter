export const icons = {
  jet: 'M12 2 15 10 22 15 22 18 14 15 14 19 17 22 12 21 7 22 10 19 10 15 2 18 2 15 9 10Z',
  sun: 'M2 13H8L12 9 16 13H22M5 17H19M9 20H15M12 3V6M4 6L7 9M20 6L17 9',
  cup: 'M6 3H18V10A6 6 0 0 1 6 10ZM6 5H2Q2 13 7 12M18 5H22Q22 13 17 12M12 16V21M7 21H17',
  coin: 'M12 2A10 10 0 1 0 12.01 2M12 6 14 10 18 12 14 14 12 18 10 14 6 12 10 10Z',
  tool: 'M21 6 16 10 13 7 17 2Q8 1 9 11L2 18 6 22 13 15Q23 16 21 6Z',
  help: 'M12 2A10 10 0 1 0 12.01 2M9 9C9 4 17 5 15 10L12 13V14M12 18V18.2',
  sound: 'M3 9H7L12 5V19L7 15H3ZM16 9Q19 12 16 15M19 5Q25 12 19 19',
  mute: 'M3 9H7L12 5V19L7 15H3ZM16 9L22 15M16 15L22 9',
  fast: 'M5 5L12 12 5 19M13 5 20 12 13 19',
  pause: 'M7 5H9V19H7ZM15 5H17V19H15Z',
  close: 'M5 5 19 19M19 5 5 19',
  pulse: 'M14 2 4 14H11L10 22 20 10H13Z',
  shield: 'M12 2 21 6Q21 18 12 22Q3 18 3 6Z',
  heal: 'M8 6V4Q8 3 9 3H15Q16 3 16 4V6M5 6H19Q21 6 21 8V18Q21 20 19 20H5Q3 20 3 18V8Q3 6 5 6ZM9 13H15M12 10V16',
  life: 'M9 3H15V9H21V15H15V21H9V15H3V9H9Z',
  crit: 'M12 5A7 7 0 1 0 12.01 5M12 2V9M12 15V22M2 12H9M15 12H22',
  split: 'M5 18 2 7 8 11M12 18V3M19 18 22 7 16 11',
  power: 'M6 20V8L9 3 12 8V20ZM16 19V11L19 6 22 11V19ZM6 16H12',
};
export function svg(k) {
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.15" stroke-linejoin="round" stroke-linecap="round"><path d="' +
    (icons[k] || icons[{ wing: 'jet', rocket: 'jet', speed: 'fast', charge: 'pulse', arc: 'pulse' }[k]]) +
    '"/></svg>'
  );
}
function icon(k) {
  return '<i>' + svg(k) + '</i>';
}
