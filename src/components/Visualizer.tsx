import { useEffect, useRef, useState } from 'react';
import type { VisualizerMode } from '../types';
import { getVizColor } from '../lib/visualizers';
import {
  drawBars,
  drawCircular,
  drawAndUpdateParticles,
  drawIdleRing,
  spawnParticles,
  type CircularState,
  type Particle,
} from '../lib/visualizers';

interface Props {
  analyser: AnalyserNode | null;
  mode: VisualizerMode;
  isPlaying: boolean;
}

export default function Visualizer({ analyser, mode, isPlaying }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const modeRef = useRef(mode);
  const playingRef = useRef(isPlaying);
  const analyserRef = useRef(analyser);
  modeRef.current = mode;
  playingRef.current = isPlaying;
  analyserRef.current = analyser;
  const [color, setColor] = useState(getVizColor());
  const colorRef = useRef(color);
  colorRef.current = color;

  useEffect(() => {
    const observer = new MutationObserver(() => setColor(getVizColor()));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let last = performance.now();
    const freq = new Uint8Array(2048);
    const particles: Particle[] = [];
    const circ: CircularState = { rot: 0 };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const frame = (now: number) => {
      const dt = Math.min((now - last) / 16.667, 4);
      last = now;
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      ctx.clearRect(0, 0, w, h);

      const a = analyserRef.current;
      const active = a && playingRef.current;
      if (a && active) a.getByteFrequencyData(freq);
      else freq.fill(0);

      if (!active) {
        drawIdleRing(ctx, w, h, now);
      } else {
        const m = modeRef.current;
        const c = colorRef.current;
        if (m === 'bars') drawBars(ctx, freq, w, h, now, c);
        else if (m === 'circular') drawCircular(ctx, freq, w, h, circ, c);
        else {
          spawnParticles(particles, freq, w, h);
          drawAndUpdateParticles(ctx, particles, freq, w, h, dt, c);
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="h-full w-full rounded-2xl"
      aria-hidden="true"
    />
  );
}
