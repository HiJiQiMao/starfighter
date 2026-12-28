// Both solo routes and both seats share the same gate geometry and active clock.
// A moving gate can reach the jet on its own. A pilot must still choose a lane.
export const laneCenter = (index, count) => (index + .5) * 2 / count - 1;
export function laneAt(x, count) {
  const k = (x + 1) * .5 * count;
  const index = Math.min(count - 1, Math.max(0, Math.floor(k)));
  return Math.abs(k - index - .5) > .466 ? -1 : index;
}
export const gateColors = ['#67f4ff','#ffcc6b','#bb9aff','#7bffc4'];
// The same lateral movement spans fewer pixels at the gates than at the nose.
// Use the renderer projection near the doors and blend back at the pilot.
export function lanePointer(view, x, y) {
  const t=Math.max(0,Math.min(1,(y-view.bottom)/Math.max(1,view.pilotY-view.bottom)));
  return (x-view.center)/(view.half+(view.pilotHalf-view.half)*t);
}
// Below the gates the pilot can use either thumb, even on a wide board.
// Starting a new swipe steps from the previous aim, without a jump to the finger.
export function swipeLane(drag, view, x, y) {
  if (!drag.below || drag.startY-y>=24 && y<=view.bottom) return lanePointer(view,x,y);
  const {lane, previous, start}=drag;
  const count=lane.card.list.length;
  const origin=previous<0 ? (count-1)*.5 : previous;
  const pitch=Math.max(34,Math.min(82,view.pilotHalf*lane.half*2/count));
  // Keep the fractional position. aimLane applies its boundary tolerance to
  // this one as well as to swipes across the physical openings.
  const index=Math.max(0,Math.min(count-1,origin+(x-start)/pitch));
  return gateX(lane,index);
}
export function gateAt(h, view, x, y) {
  if (y<view.top || y>view.bottom) return -1;
  const local=((x-view.center)/view.half-h.centre)/h.half;
  return Math.abs(local)>1 ? -1 : laneAt(local,h.card.list.length);
}
// Leave space for the fixed question panel above the physical gates.
const approach = .22;
const farGate = .264;
const nearGate = .065;
export const flightHalfWidth = (width, height) => Math.min(width * .351, height * .464);
// Short windows put a second row of options over the horizon. Move the gates
// towards the pilot in the projection only, preserving the same crossing time.
export const gateDepth=(h,w,height)=>h.z*(h.z>0 && (height<=510 || (w<=510 && height<710)) ? .46 : 1);
const crossing = .44, alignment = .74;
const smooth = value => {
  const t = Math.max(0, Math.min(1, value));
  return t*t*(3-2*t);
};
// Only the scenery and forward movement slow. Keep the configured question
// schedule, steering, and answer clocks independent of the presentation.
const approachTime=.9, returnTime=.64;
export const cruiseRate=.18;
export function readingSpeed(g) {
  g.motionScale=1-(g.readFocus || 0)*(g.readPause ? 1 : 1-cruiseRate);
}
export function approachQuestion(g,dt,seconds) {
  g.recovery=Math.max(0,(g.recovery || 0)-dt);
  const entering=smooth(1-seconds/approachTime);
  // A very short gap should not make the aircraft pulse between questions.
  g.readFocus=1-(1-entering)*(1-smooth(g.recovery/returnTime));
  readingSpeed(g);
}
export function beginReading(g) {
  g.readFocus=1;
  g.recovery=0;
  readingSpeed(g);
}
export function endReading(g) {
  g.recovery=returnTime;
}
export function pilotScale(g) {
  const shrink=g.answerMode==='fly' ? (g.pair ? .3 : .24) : .12;
  return 1-shrink*(g.readFocus || 0);
}
// Widths are in local flight coordinates. The other gates retract while the
// selected aperture opens for the wings, staying inside its own half-screen.
export function gateHalfSpan(h, index) {
  const base=h.half/h.card.list.length;
  if (h.locked<0) return base;
  if (index!==h.locked) return base*(1-smooth(h.travel/.48));
  const span=h.centre ? Math.min(.238,Math.abs(gateX(h,index))-.012) : .38;
  return base+Math.max(0,span-base)*smooth((h.travel-.14)/.51);
}
// The sill clears the wings before the frame dissolves behind the jet.
export const gateOpacity = (h,index=h.selected) => {
  const focus=h.selected>=0 && index!==h.selected ? .57 : 1;
  return focus*(1-smooth((h.travel-.78)/.215));
};
export function gateHeightScale(h,index,span) {
  return index===h.locked ? 1+.1*smooth(h.travel/.45) : Math.min(1,span*h.card.list.length/h.half);
}
export function laneState(card, delay, side, paused=true) {
  // Coordinates are local to one pilot. A two-player lane never straddles the centreline.
  const centre = side == null ? 0 : side ? .56 : -.56;
  const half = side == null ? 1 : .42;
  return { centre, half, kind:'lane', card, limit:delay, left:delay, elapsed:0,
    z:paused ? approach : farGate, selected:-1, locked:-1, travel:0, velocity:0 };
}
export function gateX(h, index) {
  return h.centre + h.half * laneCenter(index, h.card.list.length);
}
export function aimLane(g, x) {
  const h = g.lane;
  if (!h || h.locked >= 0 || !Number.isFinite(x)) return;
  const count = h.card.list.length;
  x = (x - h.centre) / h.half;
  // Keep the previous lane through small wobbles on a boundary, but never
  // select a side merely because the plane happened to be there at spawn.
  if (h.selected >= 0 && Math.abs(x - laneCenter(h.selected, count)) < 1.09 / count) return;
  const next = laneAt(Math.max(-.91, Math.min(.91, x)), count);
  if (next >= 0) restoreAim(g, next);
}
export function restoreAim(g, index) {
  const h = g.lane;
  if (!h || h.locked >= 0 || !Number.isInteger(index) || index < -1 || index >= h.card.list.length) return;
  h.selected = index;
  if (index < 0) h.velocity = 0;
  g.goal = index < 0 ? g.x : gateX(h, index);
}
export function takeLane(g, index) {
  const h = g.lane;
  if (!h || h.locked >= 0 || !Number.isInteger(index) || index < 0 || index >= h.card.list.length) return false;
  h.selected = h.locked = index;
  h.from = g.x;
  h.fromDepth = h.z;
  h.tilt = g.tilt;
  // Lock the answer at input time. A last-instant answer still gets the
  // entire fly-through, without billing animation time as thinking time.
  h.dash = crossing;
  g.goal = gateX(h, index);
  const distance = g.goal - h.from;
  // Match the drag velocity at release. A tap starts at rest, and a quick
  // reversal cannot overshoot or cross the neighbouring gate.
  h.tangent = Math.sign(distance)*Math.min(Math.abs(distance)*2.85,
    Math.max(0,Math.sign(distance)*h.velocity*crossing*alignment));
  return true;
}
export function advanceLane(g, seconds, finish, paused=g.readPause) {
  const h = g.lane;
  if (!h || seconds <= 0) return;
  if (h.locked < 0) {
    // Spread the approach over the remaining reading time. Holding or resuming
    // in the middle of a question leaves the gate exactly where the pilot saw it.
    if (!paused && h.left>0) {
      h.z += (nearGate-h.z)*Math.min(1,seconds/h.left);
    }
    h.elapsed = Math.min(h.limit, h.elapsed + seconds);
    h.left = Math.max(0, h.limit - h.elapsed);
    // Critically damped steering. Solve the spring exactly so a slow screen
    // doesn't jump past its target or bank abruptly on a change of direction.
    const rate=25, offset=g.x-g.goal, decay=Math.exp(-rate*seconds);
    const impulse=(h.velocity+rate*offset)*seconds;
    g.x=g.goal+(offset+impulse)*decay;
    h.velocity=(h.velocity-rate*impulse)*decay;
    g.tilt=.32*Math.tanh(h.velocity*.25);
    if (Math.abs(g.x-g.goal)<1e-5 && Math.abs(h.velocity)<1e-4) {
      g.x=g.goal;
      g.tilt=h.velocity=0;
    }
    if (h.left > 1e-7) return;
    if (h.selected < 0) return finish(null);
    if (!paused) {
      takeLane(g,h.selected);
      return;
    }
    // A deliberate aim can stay adjustable right up to the deadline.
    g.x = g.goal;
    g.tilt = 0;
    return finish(h.selected);
  }
  h.dash = Math.max(0, h.dash - seconds);
  const t = h.travel = h.dash < 1e-7 ? 1 : 1 - h.dash / crossing;
  const side = Math.min(1, t / alignment), remaining=1-side;
  g.x = h.from + (g.goal-h.from)*smooth(side) + h.tangent*side*remaining*remaining;
  g.tilt = h.tilt*remaining + Math.tanh((g.goal-h.from)*1.7)*.43*Math.sin(side*Math.PI);
  // Align before crossing the sill, then let it pass behind the tail.
  h.z = h.fromDepth * (1 - 1.4*t*t) - approach*.56*t**8;
  if (t === 1) {
    g.x = g.goal;
    g.tilt = 0;
    finish(h.locked);
  }
}
