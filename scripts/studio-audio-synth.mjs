// 4.0 广播级高瞬态抓耳音效 + 112 BPM 律动配乐纯 Node 合成引擎（零外网依赖、跨平台 100% 稳定复刻）
// 供 scripts/fetch-sfx.mjs 调用：为每期单期生成高解析度、高穿透力音效包与现代财经律动 BGM（CC0 1.0 自制）。
import fs from 'node:fs';
import path from 'node:path';

const SR = 48000;

function makeRng(seedInit = 424242) {
  let seed = seedInit | 0;
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
}

function biquad(x, type, f0, Q = 1.2) {
  const n = x.length, y = new Float64Array(n);
  const w0 = (2 * Math.PI * Math.min(f0, SR * 0.45)) / SR;
  const cw = Math.cos(w0), sw = Math.sin(w0), alpha = sw / (2 * Q);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'bp') { b0 = alpha; b1 = 0; b2 = -alpha; a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha; }
  else if (type === 'hp') { b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = (1 + cw) / 2; a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha; }
  else { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = (1 - cw) / 2; a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha; }
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < n; i++) {
    const xi = x[i];
    const yi = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = xi; y2 = y1; y1 = yi;
    y[i] = yi;
  }
  return y;
}

function noiseBuf(n, rand) {
  const a = new Float64Array(n);
  for (let i = 0; i < n; i++) a[i] = rand();
  return a;
}

function writeStereoWav(outPath, L, R = L, targetPeak = 0.93) {
  fs.mkdirSync(path.dirname(outPath), {recursive: true});
  const n = L.length;
  let mL = 0, mR = 0;
  for (let i = 0; i < n; i++) { mL += L[i]; mR += R[i]; }
  mL /= n; mR /= n;
  let peak = 1e-12;
  for (let i = 0; i < n; i++) {
    const a = Math.abs(L[i] - mL), b = Math.abs(R[i] - mR);
    if (a > peak) peak = a;
    if (b > peak) peak = b;
  }
  const gain = targetPeak / peak;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    const vL = Math.max(-1, Math.min(1, (L[i] - mL) * gain));
    const vR = Math.max(-1, Math.min(1, (R[i] - mR) * gain));
    buf.writeInt16LE(Math.round(vL * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(vR * 32767), 44 + i * 4 + 2);
  }
  fs.writeFileSync(outPath, buf);
}

export const STUDIO_SFX_KINDS = ['boom', 'shutter', 'whoosh', 'depth', 'swell', 'slide', 'pop', 'count', 'check', 'strike', 'shimmer'];

export function synthStudioSfx(kind, outPath) {
  const rand = makeRng(424242 + kind.split('').reduce((s, c) => s + c.charCodeAt(0) * 31, 0));

  if (kind === 'boom') {
    const dur = 1.05, n = Math.floor(SR * dur), hit = 0.26;
    const nr = noiseBuf(n, rand), nc = noiseBuf(n, rand);
    const r1 = biquad(nr, 'bp', 1100, 1.0), r2 = biquad(nr, 'bp', 3600, 1.2);
    const crack = biquad(nc, 'hp', 2200, 0.9);
    const L = new Float64Array(n), R = new Float64Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      let s = 0;
      if (t < hit) {
        const u = t / hit;
        s += (r1[i] * (1 - u) + r2[i] * u) * Math.pow(u, 2.2) * 1.1;
      } else {
        const th = t - hit;
        ph += (2 * Math.PI * (140 * Math.exp(-th * 16) + 46)) / SR;
        s += Math.sin(ph) * Math.exp(-th * 4.2) * 1.2 + Math.sin(2 * Math.PI * (260 * Math.exp(-th * 35) + 92) * th) * Math.exp(-th * 18) * 0.78 + crack[i] * Math.exp(-th * 45) * 1.15;
      }
      L[i] = Math.tanh(s * 1.45);
      R[i] = Math.tanh((s * 0.96 + (t >= hit ? crack[i] * Math.exp(-(t - hit) * 45) * 0.25 : 0)) * 1.45);
    }
    return writeStereoWav(outPath, L, R, 0.95);
  }

  if (kind === 'shutter') {
    const dur = 0.24, n = Math.floor(SR * dur);
    const nr1 = noiseBuf(n, rand), nr2 = noiseBuf(n, rand);
    const hi1 = biquad(nr1, 'hp', 2400, 0.9), mid1 = biquad(nr1, 'bp', 3800, 1.8);
    const hi2 = biquad(nr2, 'hp', 3000, 0.9), mid2 = biquad(nr2, 'bp', 5200, 1.8);
    const L = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      let s = 0;
      if (t >= 0.015) { const dt = t - 0.015; s += (hi1[i] * 1.1 + mid1[i] * 1.2 + Math.sin(2 * Math.PI * 1350 * dt) * 0.35) * Math.exp(-dt * 150) * 0.85; }
      if (t >= 0.062) { const dt = t - 0.062; s += (hi2[i] * 1.25 + mid2[i] * 1.4 + Math.sin(2 * Math.PI * 1850 * dt) * 0.4) * Math.exp(-dt * 135) * 1.15; }
      L[i] = Math.tanh(s * 1.65);
    }
    return writeStereoWav(outPath, L, L, 0.94);
  }

  if (kind === 'whoosh') {
    const dur = 0.42, n = Math.floor(SR * dur);
    const nL = noiseBuf(n, rand), nR = noiseBuf(n, rand);
    const aL = biquad(nL, 'bp', 550, 1.1), bL = biquad(nL, 'bp', 2600, 1.0), cL = biquad(nL, 'bp', 5200, 1.3);
    const aR = biquad(nR, 'bp', 620, 1.1), bR = biquad(nR, 'bp', 2900, 1.0), cR = biquad(nR, 'bp', 4800, 1.3);
    const L = new Float64Array(n), R = new Float64Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR, u = t / dur;
      const env = Math.pow(Math.sin(Math.PI * u), 1.3) * Math.exp(-Math.pow((t - 0.14) / 0.10, 2));
      ph += (2 * Math.PI * (190 + 980 * Math.exp(-Math.pow((t - 0.14) / 0.065, 2)))) / SR;
      const tone = Math.sin(ph) * env * 0.36;
      const wL = (aL[i] * (1 - u) + bL[i] * Math.sin(Math.PI * u) * 1.6 + cL[i] * Math.sin(Math.PI * u)) * env * 2.2;
      const wR = (aR[i] * (1 - u) + bR[i] * Math.sin(Math.PI * u) * 1.6 + cR[i] * Math.sin(Math.PI * u)) * env * 2.2;
      L[i] = Math.tanh((wL + tone) * Math.cos(u * Math.PI * 0.42 + 0.12) * 1.4);
      R[i] = Math.tanh((wR + tone) * Math.sin(u * Math.PI * 0.42 + 0.12) * 1.4);
    }
    return writeStereoWav(outPath, L, R, 0.93);
  }

  if (kind === 'depth') {
    const dur = 0.46, n = Math.floor(SR * dur), hit = 0.14;
    const nr = noiseBuf(n, rand);
    const pre = biquad(nr, 'bp', 1650, 1.1), snap = biquad(nr, 'hp', 2400, 1.0);
    const L = new Float64Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      let s = 0;
      if (t < hit) { const u = t / hit; s += pre[i] * u * u * 1.4; }
      else { const dt = t - hit; ph += (2 * Math.PI * (165 * Math.exp(-dt * 22) + 56)) / SR; s += Math.sin(ph) * Math.exp(-dt * 9.5) * 1.15 + snap[i] * Math.exp(-dt * 48) * 1.0; }
      L[i] = Math.tanh(s * 1.45);
    }
    return writeStereoWav(outPath, L, L, 0.94);
  }

  if (kind === 'swell') {
    const dur = 0.38, n = Math.floor(SR * dur);
    const bp = biquad(noiseBuf(n, rand), 'bp', 1450, 1.0);
    const L = new Float64Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const env = Math.exp(-Math.pow((t - 0.16) / 0.088, 2)) * (1 - Math.exp(-t * 110));
      ph += (2 * Math.PI * (240 + 520 * Math.sin((Math.PI * t) / dur))) / SR;
      L[i] = Math.tanh((bp[i] * 1.7 + Math.sin(ph) * 0.42) * env * 1.4);
    }
    return writeStereoWav(outPath, L, L, 0.90);
  }

  if (kind === 'slide') {
    const dur = 0.26, n = Math.floor(SR * dur);
    const nr = noiseBuf(n, rand);
    const p1 = biquad(nr, 'bp', 3400, 1.2), p2 = biquad(nr, 'bp', 6600, 1.5);
    const L = new Float64Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const env = Math.exp(-Math.pow((t - 0.08) / 0.052, 2)) * (1 - Math.exp(-t * 260));
      ph += (2 * Math.PI * (620 + 1850 * (t / dur))) / SR;
      L[i] = Math.tanh(((p1[i] * 1.9 + p2[i] * 1.4) + Math.sin(ph) * 0.32) * env * 1.45);
    }
    return writeStereoWav(outPath, L, L, 0.92);
  }

  if (kind === 'pop') {
    const dur = 0.18, n = Math.floor(SR * dur);
    const sn = biquad(noiseBuf(n, rand), 'hp', 2800, 1.0);
    const L = new Float64Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      ph += (2 * Math.PI * (320 + 820 * (1 - Math.exp(-t * 68)))) / SR;
      L[i] = Math.tanh((Math.sin(ph) * Math.exp(-t * 30) * (1 - Math.exp(-t * 500)) + Math.sin(2 * Math.PI * 1680 * t) * Math.exp(-t * 62) * 0.45 + sn[i] * Math.exp(-t * 140) * 0.55) * 1.55);
    }
    return writeStereoWav(outPath, L, L, 0.93);
  }

  if (kind === 'count') {
    const dur = 0.32, n = Math.floor(SR * dur);
    const hi = biquad(noiseBuf(n, rand), 'hp', 3400, 1.0);
    const L = new Float64Array(n);
    const times = [0.02, 0.062, 0.104, 0.146, 0.19];
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      let s = 0;
      for (let k = 0; k < times.length; k++) {
        if (t < times[k]) continue;
        const dt = t - times[k], f = 1750 + k * 280;
        s += (Math.sin(2 * Math.PI * f * dt) * Math.exp(-dt * 95) + hi[i] * Math.exp(-dt * 170) * 0.8) * (0.65 + k * 0.1);
      }
      L[i] = Math.tanh(s * 1.55);
    }
    return writeStereoWav(outPath, L, L, 0.92);
  }

  if (kind === 'check') {
    const dur = 0.46, n = Math.floor(SR * dur);
    const L = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const bell = (t0, f0, dec, amp) => {
        if (t < t0) return 0;
        const dt = t - t0, atk = 1 - Math.exp(-dt * 480);
        return (Math.sin(2 * Math.PI * f0 * dt) + 0.42 * Math.sin(2 * Math.PI * f0 * 2 * dt) * Math.exp(-dt * 18) + 0.2 * Math.sin(2 * Math.PI * f0 * 3 * dt) * Math.exp(-dt * 28)) * Math.exp(-dt * dec) * atk * amp;
      };
      L[i] = Math.tanh((bell(0.01, 1046.5, 13, 0.85) + bell(0.082, 1567.98, 9.5, 1.05)) * 1.35);
    }
    return writeStereoWav(outPath, L, L, 0.93);
  }

  if (kind === 'strike') {
    const dur = 0.34, n = Math.floor(SR * dur), t0 = 0.038;
    const nr = noiseBuf(n, rand);
    const rip = biquad(nr, 'bp', 2600, 1.1), smack = biquad(nr, 'hp', 3400, 1.0);
    const L = new Float64Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      let s = rip[i] * Math.exp(-Math.pow((t - 0.05) / 0.032, 2)) * 1.5;
      if (t >= t0) {
        const dt = t - t0;
        ph += (2 * Math.PI * (195 * Math.exp(-dt * 28) + 60)) / SR;
        s += Math.sin(ph) * Math.exp(-dt * 14) * 1.15 + smack[i] * Math.exp(-dt * 65) * 0.95;
      }
      L[i] = Math.tanh(s * 1.5);
    }
    return writeStereoWav(outPath, L, L, 0.94);
  }

  // shimmer (default)
  const dur = 0.54, n = Math.floor(SR * dur);
  const air = biquad(noiseBuf(n, rand), 'hp', 4500, 1.0);
  const L = new Float64Array(n), R = new Float64Array(n);
  const notes = [[0.015, 880, 0.9, 1.1], [0.055, 1108.73, 1.1, 0.9], [0.095, 1318.51, 0.85, 1.15], [0.135, 1760, 1.0, 1.0]];
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let sL = 0, sR = 0;
    for (const [t0, f0, pL, pR] of notes) {
      if (t < t0) continue;
      const dt = t - t0;
      const v = (Math.sin(2 * Math.PI * f0 * dt) + 0.3 * Math.sin(2 * Math.PI * f0 * 2 * dt)) * Math.exp(-dt * 9) * (1 - Math.exp(-dt * 320)) * 0.45;
      sL += v * pL; sR += v * pR;
    }
    const a = air[i] * Math.exp(-Math.pow((t - 0.14) / 0.09, 2)) * 0.65;
    L[i] = Math.tanh((sL + a) * 1.4); R[i] = Math.tanh((sR + a) * 1.4);
  }
  return writeStereoWav(outPath, L, R, 0.92);
}

// 112 BPM 现代财经/科普律动配乐（8 小节无缝循环，避让人声核心中频，带感不抢词）
export function synthGrooveBgm(outPath) {
  const rand = makeRng(1122026);
  const BPM = 112, beatS = 60 / BPM, barS = beatS * 4, bars = 8, loopDur = barS * bars;
  const N = Math.round(loopDur * SR);
  const bL = new Float64Array(N), bR = new Float64Array(N);
  const add = (t0, sL, sR = sL) => {
    const i0 = Math.round(t0 * SR);
    for (let i = 0; i < sL.length; i++) {
      const idx = (i0 + i) % N;
      bL[idx] += sL[i]; bR[idx] += sR[i];
    }
  };

  const kn = Math.floor(0.24 * SR), kick = new Float64Array(kn), kClick = biquad(noiseBuf(kn, rand), 'hp', 2800, 1.0);
  let kph = 0;
  for (let i = 0; i < kn; i++) {
    const t = i / SR; kph += (2 * Math.PI * (145 * Math.exp(-t * 34) + 52)) / SR;
    kick[i] = Math.tanh((Math.sin(kph) * Math.exp(-t * 12.5) * (1 - Math.exp(-t * 800)) + kClick[i] * Math.exp(-t * 140) * 0.25) * 1.4) * 0.62;
  }
  const sn = Math.floor(0.18 * SR), snare = new Float64Array(sn), sN = noiseBuf(sn, rand), s1 = biquad(sN, 'bp', 2200, 1.0), s2 = biquad(sN, 'hp', 4800, 1.0);
  for (let i = 0; i < sn; i++) {
    const t = i / SR;
    snare[i] = Math.tanh((s1[i] * Math.exp(-t * 28) * 0.72 + s2[i] * Math.exp(-t * 38) * 0.48 + Math.sin(2 * Math.PI * 210 * t) * Math.exp(-t * 40) * 0.24) * 1.3) * 0.48;
  }
  const hn = Math.floor(0.065 * SR), hat = new Float64Array(hn), hN = biquad(noiseBuf(hn, rand), 'hp', 7200, 1.0);
  for (let i = 0; i < hn; i++) hat[i] = hN[i] * Math.exp(-(i / SR) * 85) * 0.28;
  const hon = Math.floor(0.14 * SR), hatOpen = new Float64Array(hon), hoN = biquad(noiseBuf(hon, rand), 'hp', 6400, 1.0);
  for (let i = 0; i < hon; i++) hatOpen[i] = hoN[i] * Math.exp(-(i / SR) * 24) * 0.24;

  const chords = [
    [87.31, [261.63, 311.13, 349.23, 415.30]],
    [69.30, [261.63, 277.18, 349.23, 415.30]],
    [103.83, [261.63, 311.13, 392.00, 415.30]],
    [77.78, [233.08, 311.13, 392.00, 466.16]],
  ];
  for (let bar = 0; bar < bars; bar++) {
    const b0 = bar * barS, [bassF, notes] = chords[bar % 4];
    for (const [off, vel] of [[0, 1.0], [1.5, 0.72], [2.0, 0.95], [3.25, bar % 2 === 1 ? 0.65 : 0]]) {
      if (vel > 0) add(b0 + off * beatS, kick.map(v => v * vel));
    }
    for (const off of [1.0, 3.0]) add(b0 + off * beatS, snare.map(v => v * 0.92), snare);
    for (let step = 0; step < 16; step++) {
      const acc = step % 4 === 2 ? 1.0 : step % 2 === 0 ? 0.55 : 0.35;
      if (step === 14 && bar % 2 === 1) add(b0 + step * (beatS / 4), hatOpen.map(v => v * 0.85), hatOpen.map(v => v * 1.05));
      else add(b0 + step * (beatS / 4), hat.map(v => v * acc * (step % 2 === 0 ? 0.85 : 1.1)), hat.map(v => v * acc * (step % 2 === 0 ? 1.1 : 0.85)));
    }
    for (const [step, mult] of [[0, 1], [3, 1], [6, 1.5], [8, 1], [11, 1], [14, bar % 2 === 0 ? 1.334 : 1.122]]) {
      const bn = Math.floor(0.26 * SR), fb = bassF * mult, bass = new Float64Array(bn);
      for (let i = 0; i < bn; i++) {
        const t = i / SR;
        bass[i] = (Math.sin(2 * Math.PI * fb * t) + 0.45 * Math.sin(2 * Math.PI * fb * 2 * t) * Math.exp(-t * 10) + 0.18 * Math.sin(2 * Math.PI * fb * 3 * t) * Math.exp(-t * 18)) * Math.exp(-t * 7.5) * (1 - Math.exp(-t * 250)) * 0.36;
      }
      add(b0 + step * (beatS / 4), bass);
    }
    const arpNotes = notes.map(f => f * 2);
    for (const step of [0, 2, 3, 6, 8, 10, 11, 14]) {
      const an = Math.floor(0.22 * SR), fa = arpNotes[(step + bar) % arpNotes.length], pl = new Float64Array(an);
      for (let i = 0; i < an; i++) {
        const t = i / SR;
        pl[i] = (Math.sin(2 * Math.PI * fa * t) + 0.25 * Math.sin(2 * Math.PI * fa * 2 * t) * Math.exp(-t * 20)) * Math.exp(-t * 14) * (1 - Math.exp(-t * 400)) * 0.15;
      }
      add(b0 + step * (beatS / 4), pl.map(v => v * (step % 4 === 0 ? 1.15 : 0.75)), pl.map(v => v * (step % 4 === 0 ? 0.75 : 1.15)));
    }
    for (const [off, vel] of [[0, 0.13], [2.5, 0.09]]) {
      const cn = Math.floor(0.65 * SR), st = new Float64Array(cn);
      for (let i = 0; i < cn; i++) {
        const t = i / SR;
        let s = 0;
        for (const fn of notes) s += Math.sin(2 * Math.PI * fn * t) + 0.2 * Math.sin(2 * Math.PI * fn * 2 * t) * Math.exp(-t * 8);
        st[i] = (s * Math.exp(-t * 4.5) * (1 - Math.exp(-t * 180)) * vel) / notes.length;
      }
      add(b0 + off * beatS, st.map(v => v * 0.95), st.map(v => v * 1.05));
    }
  }
  for (let i = 0; i < N; i++) { bL[i] = Math.tanh(bL[i] * 1.18); bR[i] = Math.tanh(bR[i] * 1.18); }
  writeStereoWav(outPath, bL, bR, 0.88);
}
