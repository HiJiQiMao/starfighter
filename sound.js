// Procedural, local jet noise. The filter sweeps with boost and the mix ducks during questions.
export function motor(context, engine = context.destination, effects = context.destination) {
  const size = Math.floor(context.sampleRate * 2.1),
    noise = context.createBuffer(1, size, context.sampleRate),
    samples = noise.getChannelData(0);
  let previous = 0;
  for (let i = 0; i < size; i++) {
    previous = (previous + 0.037 * (Math.random() * 2 - 1)) / 1.032;
    samples[i] = previous * 5.92;
  }
  const motor = context.createBufferSource(),
    filter = context.createBiquadFilter(),
    gain = context.createGain();
  motor.buffer = noise;
  motor.loop = true;
  filter.type = 'lowpass';
  filter.frequency.value = 460;
  filter.Q.value = 0.4;
  gain.gain.value = 0;
  motor.connect(filter).connect(gain).connect(engine);
  motor.start();
  const eventGain = context.createGain();
  eventGain.connect(effects);
  let level = -1,
    last = -1,
    lastBurst = -10;
  return {
    adjust(value, on) {
      if (value === level && on === last) return;
      level = value;
      last = on;
      const now = context.currentTime;
      gain.gain.setTargetAtTime(value * 0.041, now, value ? 0.186 : 0.044);
      filter.frequency.setTargetAtTime(290 + 690 * value, now, 0.24);
      eventGain.gain.setTargetAtTime(on ? 1 : 0, now, 0.021);
    },
    burst(loud = false, fly = false) {
      const now = context.currentTime;
      if (!loud && now - lastBurst < 0.091) return;
      lastBurst = now;
      const dur = fly ? 1.4 : loud ? 0.89 : 0.26;
      const src = context.createBufferSource(),
        band = context.createBiquadFilter(),
        env = context.createGain();
      src.buffer = noise;
      band.type = fly ? 'bandpass' : 'lowpass';
      band.Q.value = fly ? 0.66 : 0.4;
      band.frequency.setValueAtTime(fly ? 147 : 2410, now);
      band.frequency.exponentialRampToValueAtTime(fly ? 1340 : 96, now + dur);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(loud ? 0.36 : 0.19, now + (fly ? 0.41 : 0.009));
      env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(band).connect(env).connect(eventGain);
      src.start(now);
      src.stop(now + dur + 0.023);
    },
  };
}

// Synthesize the identical 16-second loop in small idle slices. No AudioContext,
// autoplay or storage before a user gesture. Other sample rates also work on demand.
const notes = [146.83, 174.61, 220, 293.66, 220, 174.61, 130.81, 164.81];
let prepared = null;
function writeMusic(data, rate, from, end) {
  while (from < end) {
    const n = Math.floor(from / (2 * rate));
    const next = Math.min(end, Math.ceil((n + 1) * 2 * rate));
    const pitch = 2 * Math.PI * notes[n % notes.length];
    for (; from < next; from++) {
      const t = from / rate, beat = t - 2 * n;
      const envelope = Math.min(1, beat * 2.8) * Math.min(1, (2 - beat) * 1.7);
      const pad = Math.sin(pitch * t) * 0.42 + Math.sin(pitch * 0.5 * t) * 0.18;
      const shimmer = Math.sin(pitch * 2 * t) * 0.06;
      data[from] = (pad + shimmer) * envelope;
    }
  }
}
export function prepareMusic() {
  if (prepared) return;
  const work = prepared = [48000, 44100].map(rate => ({ rate, at: 0, data: new Float32Array(16 * rate) }));
  function slice() {
    if (prepared !== work) return;
    const job = work.find(j => j.at < j.data.length);
    if (!job) return;
    const end = Math.min(job.data.length, job.at + 24576);
    writeMusic(job.data, job.rate, job.at, end);
    job.at = end;
    setTimeout(slice, 8);
  }
  setTimeout(slice, 0);
}
// Keep the offline score out of the JS parser and decode only on first use.
async function loadScore(context) {
  const tag = document.getElementById('battleScore');
  const text = tag.textContent;
  let bytes;
  if (Uint8Array.fromBase64) bytes = Uint8Array.fromBase64(text);
  else {
    const raw = atob(text);
    bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  }
  const score = await context.decodeAudioData(bytes.buffer);
  tag.remove();
  return score;
}

export function backgroundMusic(context, destination = context.destination, onFailure) {
  const rate = context.sampleRate, size = Math.floor(rate * 16);
  const buffer = context.createBuffer(1, size, rate), data = buffer.getChannelData(0);
  const job = prepared?.find(j => j.rate === rate);
  prepared = null;
  if (job) data.set(job.data.subarray(0, job.at));
  writeMusic(data, rate, job?.at || 0, size);
  const source = context.createBufferSource(),
    gain = context.createGain();
  source.buffer = buffer;
  source.loop = true;
  gain.gain.value = 0;
  source.connect(gain).connect(destination);
  source.start();
  let level = -1, boosted = false, loading = false, failed = false;
  let score, battle, channel, stopTimer, started = 0, offset = 0;
  function blend() {
    const now = context.currentTime;
    const active = boosted && score && level > 0;
    gain.gain.setTargetAtTime(active ? 0 : level * 0.018, now, level ? 0.06 : 0.012);
    if (active) {
      clearTimeout(stopTimer);
      if (!battle) {
        if (!channel) {
          channel = context.createGain();
          channel.gain.value = 0;
          channel.connect(destination);
        }
        battle = context.createBufferSource();
        battle.buffer = score;
        battle.loop = true;
        battle.connect(channel);
        battle.start(now, offset);
        started = now;
      }
      channel.gain.setTargetAtTime(level * 0.4, now, level === 0.25 ? 0.035 : 0.06);
    } else if (battle) {
      channel.gain.setTargetAtTime(0, now, 0.015);
      clearTimeout(stopTimer);
      // Let the fade finish, then stop processing. Rapid reactivation reuses this voice.
      stopTimer = setTimeout(() => {
        offset = (offset + context.currentTime - started) % score.duration;
        battle.stop();
        battle.disconnect();
        battle = null;
      }, 140);
    }
  }
  return {
    adjust(value, hype = false) {
      if (value === level && hype === boosted) return;
      level = value;
      boosted = hype;
      if (!boosted) failed = false;
      blend();
      if (boosted && level && !score && !loading && !failed) {
        loading = true;
        loadScore(context).then(buffer => {
          score = buffer;
          loading = false;
          blend(); // The user may have paused, muted or changed mode during decoding.
        }, () => {
          loading = false;
          failed = boosted;
          if (failed) onFailure?.();
        });
      }
    },
  };
}

export function createMixer(context) {
  const mixer = {};
  // Keep dense combat cues from clipping when several short effects overlap.
  // Music and engine stay untouched so their existing balance and ducking
  // behavior remain exactly the same.
  const effectsLimiter = context.createDynamicsCompressor();
  effectsLimiter.threshold.value = -8;
  effectsLimiter.knee.value = 6;
  effectsLimiter.ratio.value = 10;
  effectsLimiter.attack.value = 0.003;
  effectsLimiter.release.value = 0.16;
  effectsLimiter.connect(context.destination);
  for (const name of ['music', 'engine', 'effects']) {
    const bus = mixer[name] = context.createGain();
    bus.gain.value = 0;
    bus.connect(name === 'effects' ? effectsLimiter : context.destination);
  }
  mixer.effectsLimiter = effectsLimiter;
  mixer.update = (enabled, prefs) => {
    const time = context.currentTime;
    for (const name of ['music', 'engine', 'effects']) {
      const gain = mixer[name].gain;
      gain.cancelScheduledValues(time);
      gain.setTargetAtTime(enabled ? prefs[name] / 100 : 0, time, 0.018);
    }
  };
  return mixer;
}

// Layered procedural combat & pickup SFX. Creates zero persistent GainNodes at init
// so mixer/engine/music gain indexing stays deterministic.
const orbScale = [587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98];
export function createSfx(context, destination = context.destination) {
  const crackSize = Math.max(1, Math.floor(context.sampleRate * 0.14));
  const crack = context.createBuffer(1, crackSize, context.sampleRate);
  const data = crack.getChannelData(0);
  for (let i = 0; i < crackSize; i++) {
    const env = Math.pow(1 - i / crackSize, 1.8);
    data[i] = (Math.random() * 2 - 1) * env;
  }
  let lastHit = -10, lastFire = -10;
  function osc(start, dur, f0, f1, vol, type = 'triangle') {
    const o = context.createOscillator(), g = context.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), start);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), start + dur);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(vol, start + Math.min(0.007, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g).connect(destination);
    o.start(start);
    o.stop(start + dur + 0.02);
  }
  function noise(start, dur, freq, q, vol, filterType = 'bandpass') {
    const src = context.createBufferSource(), f = context.createBiquadFilter(), g = context.createGain();
    src.buffer = crack;
    f.type = filterType;
    f.frequency.setValueAtTime(freq, start);
    f.Q.value = q;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(vol, start + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(f).connect(g).connect(destination);
    src.start(start);
    src.stop(start + dur + 0.02);
  }
  return {
    fire(multi = 1) {
      const now = context.currentTime;
      if (now - lastFire < 0.062) return;
      lastFire = now;
      const boost = Math.min(1.18, 1 + (multi - 1) * 0.035);
      osc(now, 0.072, 650 * boost, 140, 0.022, 'triangle');
      noise(now, 0.032, 2600, 1.4, 0.015, 'bandpass');
    },
    hit(streak = 0, crit = false) {
      const now = context.currentTime;
      if (now - lastHit < 0.042) return;
      lastHit = now;
      const pitch = 1 + Math.min(0.36, streak * 0.014) + (crit ? 0.22 : 0);
      osc(now, crit ? 0.085 : 0.055, 760 * pitch, (crit ? 1480 : 420) * pitch, crit ? 0.045 : 0.032, 'triangle');
      noise(now, 0.036, (crit ? 3600 : 2800) * pitch, 1.8, crit ? 0.042 : 0.03, 'bandpass');
    },
    boom(kind = 'fly') {
      const now = context.currentTime;
      const boss = kind === 'boss', tank = kind === 'tank';
      osc(now, boss ? 0.56 : tank ? 0.34 : 0.22, boss ? 130 : 165, 28, boss ? 0.11 : tank ? 0.08 : 0.06, 'triangle');
      osc(now, boss ? 0.38 : 0.16, boss ? 260 : 320, 62, boss ? 0.055 : 0.032, 'sawtooth');
      noise(now, boss ? 0.14 : 0.09, boss ? 920 : 1550, 0.9, boss ? 0.09 : tank ? 0.065 : 0.048, 'bandpass');
    },
    orb(chain = 0) {
      const now = context.currentTime;
      const base = orbScale[Math.min(orbScale.length - 1, Math.max(0, chain))];
      osc(now, 0.14, base, base * 1.25, 0.046, 'sine');
      osc(now + 0.038, 0.13, base * 1.5, base * 1.52, 0.032, 'triangle');
    },
    equip(major = false) {
      const now = context.currentTime;
      const notes = major ? [523.25, 659.25, 783.99, 1046.5] : [587.33, 880, 1174.66];
      notes.forEach((n, i) => osc(now + i * 0.055, major ? 0.24 : 0.16, n, n * 1.03, major ? 0.052 : 0.042, 'triangle'));
    },
    ultimate(hero = 0) {
      const now = context.currentTime;
      if (hero === 1) {
        [523.25, 659.25, 783.99, 1046.5].forEach((n, i) =>
          osc(now + i * 0.07, 0.28, n, n * 1.12, 0.044, 'sine'),
        );
        osc(now, 0.52, 190, 980, 0.028, 'triangle');
        noise(now + 0.16, 0.1, 4300, 2.2, 0.032, 'bandpass');
        return;
      }
      if (hero === 2) {
        osc(now, 0.58, 920, 128, 0.056, 'sine');
        osc(now + 0.06, 0.48, 1380, 190, 0.038, 'triangle');
        [988, 784, 523].forEach((n, i) => osc(now + i * 0.09, 0.2, n, n * 0.86, 0.034, 'sine'));
        noise(now + 0.12, 0.1, 860, 0.7, 0.034, 'lowpass');
        return;
      }
      osc(now, 0.2, 92, 210, 0.078, 'sawtooth');
      osc(now + 0.035, 0.62, 180, 54, 0.062, 'triangle');
      osc(now + 0.08, 0.54, 360, 1220, 0.044, 'sawtooth');
      noise(now + 0.1, 0.12, 1450, 0.65, 0.06, 'bandpass');
    },
    hurt(shielded = false) {
      const now = context.currentTime;
      if (shielded) {
        osc(now, 0.18, 980, 440, 0.048, 'triangle');
        osc(now, 0.12, 1480, 1120, 0.028, 'sine');
        return;
      }
      osc(now, 0.32, 168, 42, 0.075, 'sawtooth');
      noise(now, 0.11, 820, 0.8, 0.068, 'lowpass');
    },
    chain(count = 5) {
      const now = context.currentTime;
      const f = 660 * Math.min(1.45, 1 + count * 0.015);
      osc(now, 0.11, f, f * 1.25, 0.036, 'triangle');
      osc(now + 0.065, 0.15, f * 1.25, f * 1.5, 0.04, 'sine');
    },
    dodge(perfect = false) {
      const now = context.currentTime;
      noise(now, 0.08, perfect ? 2400 : 1700, 1.2, 0.034, 'bandpass');
      osc(now, perfect ? 0.22 : 0.13, perfect ? 560 : 440, perfect ? 1320 : 780, perfect ? 0.052 : 0.034, 'sine');
    },
  };
}
