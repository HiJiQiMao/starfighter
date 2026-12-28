"""Fixed clock, input helpers and passive Canvas observations for offline UI checks."""
import json
from pathlib import Path

answers = {r[0]:r[1] for _,rows in json.loads(Path('art/questions.json').read_text('utf-8-sig')) for r in rows}
clock = r'''(() => {
  let clock = 0, jobs = new Map(), serial = 0, seed = 3991;
  const options = {sound:false, stars:[3,3,3,3,3,3], difficulty:0, pilot:0, quiz:true, bank:0};
  for (const [k,v] of Object.entries(options)) localStorage.setItem('nova.sunchase4.'+k, JSON.stringify(v));
  Math.random = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
  Object.defineProperty(performance, 'now', {value:() => clock});
  window.requestAnimationFrame = f => (jobs.set(++serial, f), serial);
  window.cancelAnimationFrame = n => jobs.delete(n);
  const c = CanvasRenderingContext2D.prototype, draw = c.drawImage, oval = c.ellipse;
  window.ships = []; window.rings = [];
  c.drawImage = function(img,...args) {
    if(this.canvas.id==='world' && img.src && args.length===4) {
      const a=this.getTransform(); ships.push({x:a.e,y:a.f,w:args[2],opacity:this.globalAlpha});
    }
    return draw.call(this, img, ...args);
  };
  c.ellipse = function(x,y,r,h,...args) {
    if(this.canvas.id==='world' && r>0 && r===h) rings.push([x,r]);
    return oval.call(this, x,y,r,h,...args);
  };
  window.advance = (n=1, ms=100) => {
    for (let i=0;i<n;i++) {
      clock+=ms; const callbacks=jobs; jobs=new Map(); ships=[]; rings=[];
      for (const fn of callbacks.values()) fn(clock);
    }
  };
  window.el = selector => document.querySelector(selector);
  window.ui = (selector) => {
    const e = el(selector);
    if (!e || e.disabled || e.closest('[hidden]')) throw Error('unavailable '+selector);
    const section=e.closest('details:not([open])');
    if(section && !e.matches('summary')) section.querySelector('summary').click();
    e.click();
  };
  window.key = (code, type='keydown') => window.dispatchEvent(new KeyboardEvent(type, {code,bubbles:true,cancelable:true}));
  window.tap = (code) => {key(code);key(code,'keyup')};
  window.until = (cond, max=200) => {
    for(let n=0;n<max;n++) {if(cond())return;advance()}
    if(!cond())throw Error('did not reach '+cond.toString());
  };
  window.finishNow = () => {tap('Escape');ui('#modalActions button')};
  window.homeNow = () => ui('#modalActions button');
  window.begin = (mode) => {ui('#moreBtn');ui('[data-mode="'+mode+'"]')};
  window.questionNow = () => until(()=>!el('#prompt').hidden);
  window.challengeNow = () => until(()=>!el('#challenge').hidden && !el('#challenge').classList.contains('reveal'));
  window.soloAnswer = (right=false) => {
    const answer = correct[el('#question').textContent];
    if(!answer)throw Error('unexpected question');
    ui((answer===el('#left span').textContent)===right ? '#left' : '#right');advance();
  };
  window.twoAnswers = (right=false) => {
    for(const lock of document.querySelectorAll('#answerGrid .lock')) {
      const answer=correct[(lock.querySelector('.sideQuestion') || el('#task')).textContent];
      if(!answer)throw Error('unexpected question');
      const button = [...lock.querySelectorAll('button')].find(b=>(answer===b.querySelector('span').textContent)===right);
      if(!button || button.disabled)throw Error('missing answer');button.click();
    }
    advance();
  };
})()'''
