// The shots, sparks and shadows use only a Y rotation. The half angle and
// product order match Quaternion.setFromEuler and Matrix4.compose in Three.js.
export function writeTransform(array, index, x, y, z, sx, sy, sz, angle = 0) {
  const i = index * 16;
  let c = 1, s = 0;
  if (angle) {
    const q = Math.sin(angle * .5), twice = q + q;
    c -= q * twice;
    s = Math.cos(angle * .5) * twice;
  }
  array[i] = c * sx;
  array[i + 2] = (0 - s) * sx;
  array[i + 5] = sy;
  array[i + 8] = s * sz;
  array[i + 10] = c * sz;
  array[i + 12] = x;
  array[i + 13] = y;
  array[i + 14] = z;
  // The other eight components remain at their initial identity values.
}

// Keep only active flight intervals. Summaries are computed when the teacher
// opens the settings panel. No live overlay, network or browser storage.
export class FrameWindow {
  constructor() {
    this.intervals = new Float32Array(2400);
    this.reset();
  }
  reset() { this.count = this.index = this.span = 0; this.stop(); }
  stop() { this.last = null; }
  frame(now) {
    const last = this.last;
    this.last = now;
    if (last === null || now <= last) return;
    const buf = this.intervals, n = buf.length;
    if (this.count === n) this.span -= buf[this.index];
    else this.count++;
    buf[this.index] = now - last;
    this.span += buf[this.index];
    this.index = (this.index + 1) % n;
    while (this.span > 10000 && this.count > 1) {
      this.span -= buf[(this.index + n - this.count) % n];
      this.count--;
    }
  }
  read() {
    if (this.span < 500 || this.count < 2) return null;
    const sorted = new Float32Array(this.count);
    let slow = 0;
    for (let i = 0; i < this.count; i++) {
      const buf = this.intervals;
      sorted[i] = buf[(this.index + buf.length - this.count + i) % buf.length];
      if (sorted[i] > 50.5) slow++;
    }
    sorted.sort();
    return { fps:this.count * 1000 / this.span, seconds:this.span / 1000,
      p95:sorted[Math.ceil(.95 * this.count) - 1], slow, samples:this.count };
  }
}
