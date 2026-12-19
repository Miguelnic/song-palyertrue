const sources = new WeakSet<HTMLAudioElement>();
let ctx: AudioContext | null = null;
let analyser: AnalyserNode | null = null;

export function ensureAudioGraph(audio: HTMLAudioElement): AnalyserNode | null {
  if (ctx && analyser) {
    if (ctx.state === 'suspended') void ctx.resume();
    return analyser;
  }
  if (sources.has(audio)) return analyser;

  const AC: typeof AudioContext | undefined =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;

  try {
    ctx = new AC();
    const source = ctx.createMediaElementSource(audio);
    analyser = ctx.createAnalyser();
    analyser.fftSize = 4096;
    analyser.smoothingTimeConstant = 0.8;
    source.connect(analyser);
    analyser.connect(ctx.destination);
    sources.add(audio);
    if (ctx.state === 'suspended') void ctx.resume();
    return analyser;
  } catch {
    ctx = null;
    analyser = null;
    return null;
  }
}

export function resumeAudioContext() {
  if (ctx && ctx.state === 'suspended') void ctx.resume();
}
