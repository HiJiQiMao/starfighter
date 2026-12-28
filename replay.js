// Deterministic flight input log, retained only until the report closes. Store physics steps at
// original precision. Adjacent equal steps share a count, independent of the playback frame rate.
import { Flight } from './flight.js';
const commands = ['steer','answer','pulse','takeLane','restoreAim','setReadPause','changeQuestion'];
const pageSize = 1024, fields = 3, maxPages = 128;
export class FlightTrace {
  constructor(levels, options) {
    this.levels = levels.slice();
    this.options = { ...options };
    this.pages = [];
    this.responses = new Map();
    this.size = this.duration = 0;
    this.full = false;
  }
  put(code, value) {
    if (this.full) return;
    const page = Math.floor(this.size/pageSize), i = fields*(this.size%pageSize);
    if (page >= maxPages) { this.full = true; this.pages.length = 0; return; }
    const data = this.pages[page] ??= new Float64Array(pageSize*fields);
    data[i] = code; data[i+1] = value; data[i+2] = 1;
    this.size++;
  }
  input(name, value = 0) {
    const index=commands.indexOf(name);
    if (index<0) throw Error('未知飞行操作');
    if (name==='answer' && typeof value==='string') {
      if (!this.full) this.responses.set(this.size,value);
      this.put(-index-1,0);
    } else this.put(-index-1, value);
  }
  step(dt, dir) {
    if (this.full) return;
    this.duration += dt;
    const last = this.size - 1, data = this.pages[Math.floor(last/pageSize)], i = fields*(last%pageSize);
    if (data && data[i]===dt && data[i+1]===dir) data[i+2]++;
    else this.put(dt,dir);
  }
  replay(signal = () => {}) {
    if (this.full || !this.size) throw Error('本次没有完整飞行记录');
    let index = 0, repeats = 0, clock = 0, elapsed = 0;
    const thisTrace = this;
    const g = new Flight(this.levels,signal,this.options);
    return {
      game: g,
      get done(){return index>=thisTrace.size},
      get elapsed(){return elapsed},
      advance: (seconds) => {
        if (!Number.isFinite(seconds) || seconds<0) return;
        clock += seconds;
        while(index<this.size) {
          const data = this.pages[Math.floor(index/pageSize)], i = fields*(index%pageSize);
          const code = data[i], value = data[i+1];
          if (code < 0) g[commands[-code-1]](thisTrace.responses.get(index) ?? value);
          else {
            if (elapsed + code > clock + 1e-9) break;
            g.tick(code, value); elapsed += code;
          }
          if (++repeats===data[i+2]) { index++; repeats=0; }
        }
      },
    };
  }
}
