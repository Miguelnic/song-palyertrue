const BPM = 124;
const BAR = 60 / BPM * 4;
const TONE: Record<string, number> = {
  A1: 55,
  A2: 110,
  A3: 220,
  C3: 130.81,
  C4: 261.63,
  D3: 146.83,
  D4: 293.66,
  E3: 164.81,
  E4: 329.63,
  G2: 98,
  G3: 196,
  G4: 392,
  B3: 246.94,
  B4: 493.88,
  F3: 174.61,
  F4: 349.23,
};

function sequence(list: string[], count: number): number[] {
  return Array.from({ length: count }, (_, i) => TONE[list[i % list.length]]);
}

function render(ctx: OfflineAudioContext, total: number) {
  const master = ctx.createGain();
  master.gain.value = 0.85;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 4;
  comp.connect(master);
  master.connect(ctx.destination);

  // Spacey delay/feedback bus for pads & arps
  const delay = ctx.createDelay(1.5);
  delay.delayTime.value = 60 / BPM * 0.75;
  const fb = ctx.createGain();
  fb.gain.value = 0.34;
  const wet = ctx.createGain();
  wet.gain.value = 0.24;
  delay.connect(fb);
  fb.connect(delay);
  delay.connect(wet);
  wet.connect(comp);

  const send = (node: AudioNode, amount: number) => {
    const s = ctx.createGain();
    s.gain.value = amount;
    node.connect(s);
    s.connect(delay);
  };

  // ---- Drums ----
  const kick = (t: number) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.11);
    g.gain.setValueAtTime(1.1, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    o.connect(g).connect(comp);
    o.start(t);
    o.stop(t + 0.35);
  };

  const hat = (t: number, open: boolean) => {
    const dur = open ? 0.16 : 0.045;
    const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2.4);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7800;
    const g = ctx.createGain();
    g.gain.value = open ? 0.2 : 0.14;
    src.connect(hp).connect(g).connect(comp);
    src.start(t);
  };

  const clap = (t: number) => {
    const buf = ctx.createBuffer(1, ctx.sampleRate * 0.22, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const e = Math.exp(-i / (ctx.sampleRate * 0.028));
      d[i] = (Math.random() * 2 - 1) * e;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1400;
    bp.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.value = 0.5;
    src.connect(bp).connect(g).connect(comp);
    send(g, 0.18);
    src.start(t);
  };

  // ---- Synths ----
  const pluck = (t: number, freq: number, dur: number, vol: number) => {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = freq;
    const o2 = ctx.createOscillator();
    o2.type = 'square';
    o2.frequency.value = freq * 1.005;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(3400, t);
    f.frequency.exponentialRampToValueAtTime(320, t + dur);
    f.Q.value = 5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f);
    o2.connect(f);
    f.connect(g).connect(comp);
    send(g, 0.22);
    o.start(t); o2.start(t);
    o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  };

  const bass = (t: number, freq: number, dur: number) => {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = freq;
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = freq / 2;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(900, t);
    f.frequency.exponentialRampToValueAtTime(180, t + dur);
    f.Q.value = 7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.42, t + 0.02);
    g.gain.setValueAtTime(0.42, t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); sub.connect(f);
    f.connect(g).connect(comp);
    o.start(t); sub.start(t);
    o.stop(t + dur + 0.05); sub.stop(t + dur + 0.05);
  };

  const padChord = (t: number, freqs: number[], dur: number) => {
    for (const freq of freqs) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = freq;
      o.detune.value = (Math.random() - 0.5) * 14;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(500, t);
      f.frequency.linearRampToValueAtTime(2200, t + dur * 0.5);
      f.frequency.linearRampToValueAtTime(500, t + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.055, t + dur * 0.35);
      g.gain.linearRampToValueAtTime(0.0001, t + dur);
      o.connect(f).connect(g).connect(comp);
      send(g, 0.3);
      o.start(t);
      o.stop(t + dur + 0.1);
    }
  };

  const lead = (t: number, freq: number, dur: number) => {
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(comp);
    send(g, 0.4);
    o.start(t);
    o.stop(t + dur + 0.05);
  };

  // ---- Arrangement: intro 8 bars, groove 16, breakdown 8, full 16, outro 4
  const bassSeq = sequence(['A1', 'A1', 'C3', 'A1', 'G2', 'G2', 'D3', 'G2'], 9999);
  const arpSeq = sequence(['A3', 'C4', 'E4', 'G4', 'E4', 'C4', 'A3', 'E4', 'A3', 'C4', 'G4', 'E4'], 9999);
  const padSets = [
    [TONE.A2, TONE.C4, TONE.E4, TONE.G4],
    [TONE.F3, TONE.A3, TONE.C4, TONE.E4],
    [TONE.C3, TONE.E3, TONE.G3, TONE.B3],
    [TONE.G2, TONE.B3, TONE.D4, TONE.F4],
  ];

  const leadNotes = [
    [0, TONE.E4], [1.5, TONE.G4], [2, TONE.A4 ?? TONE.G4], [3.5, TONE.C4],
  ];
  for (let bar = 0; bar < 52; bar++) {
    const t0 = bar * BAR;
    const section = bar < 8 ? 'intro' : bar < 24 ? 'groove' : bar < 32 ? 'break' : bar < 48 ? 'full' : 'outro';

    if (section !== 'intro') kick(t0 + 0 * 0.5), kick(t0 + 1.5 * 0.5), kick(t0 + 2 * 0.5), kick(t0 + 3.5 * 0.5);
    if (section === 'groove' || section === 'full') {
      for (let i = 0; i < 8; i++) hat(t0 + i * 0.25, i % 4 === 2);
      clap(t0 + 1);
      clap(t0 + 3);
    }
    if (section === 'full' || section === 'outro') {
      hat(t0 + 3.75, true);
    }

    if (section !== 'intro' && section !== 'outro') {
      for (let i = 0; i < 8; i++) {
        bass(t0 + i * 0.5, bassSeq[bar * 8 + i], 0.44);
      }
    }

    if (section === 'intro' || section === 'break' || section === 'full') {
      const chord = padSets[bar % 4];
      padChord(t0, chord, BAR * 1.02);
    }

    if (section === 'break' || section === 'full') {
      for (let i = 0; i < 12; i++) {
        const step = i * (BAR / 12);
        pluck(t0 + step, arpSeq[(bar * 12 + i) % 24], 0.28, 0.12);
      }
    }

    if (section === 'full' && bar % 2 === 0) {
      for (const [beat, note] of leadNotes) {
        lead(t0 + beat * 0.5 * 2, note, 0.5);
      }
    }
  }

  void total;
}

export async function generateDemoTrack(): Promise<{ blobUrl: string; duration: number }> {
  const sampleRate = 44100;
  const duration = 52 * BAR + 2;
  const ctx = new OfflineAudioContext(2, sampleRate * duration, sampleRate);
  render(ctx, duration);
  const buffer = await ctx.startRendering();
  const wav = audioBufferToWav(buffer);
  const blob = new Blob([wav], { type: 'audio/wav' });
  return { blobUrl: URL.createObjectURL(blob), duration };
}

function audioBufferToWav(buffer: AudioBuffer): ArrayBuffer {
  const numCh = buffer.numberOfChannels;
  const len = buffer.length;
  const sampleRate = buffer.sampleRate;
  const bytesPerSample = 2;
  const blockAlign = numCh * bytesPerSample;
  const dataSize = len * blockAlign;
  const out = new ArrayBuffer(44 + dataSize);
  const view = new DataView(out);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numCh, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numCh; c++) channels.push(buffer.getChannelData(c));

  let offset = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < numCh; c++) {
      let s = channels[c][i];
      s = Math.max(-1, Math.min(1, s));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }
  return out;
}
