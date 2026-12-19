import { Pause, Play, Shuffle, SkipBack, SkipForward, Volume1, Volume2, VolumeX } from 'lucide-react';
import { formatTime } from '../lib/format';

interface Props {
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  hasTrack: boolean;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleShuffle: () => void;
  onSeek: (t: number) => void;
  onVolumeChange: (v: number) => void;
  onToggleMute: () => void;
}

export default function PlayerControls({
  isPlaying,
  currentTime,
  duration,
  volume,
  muted,
  shuffle,
  hasTrack,
  onTogglePlay,
  onPrev,
  onNext,
  onToggleShuffle,
  onSeek,
  onVolumeChange,
  onToggleMute,
}: Props) {
  const pct = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div className="surface rounded-2xl px-5 py-4 sm:px-6">
      {/* thin progress bar */}
      <div className="flex items-center gap-3.5">
        <span className="w-10 shrink-0 text-right font-mono text-[11px] tabular-nums text-[var(--text-3)]">
          {formatTime(currentTime)}
        </span>
        <input
          type="range"
          min={0}
          max={duration || 1}
          step={0.1}
          value={Math.min(currentTime, duration || 0)}
          onChange={(e) => onSeek(Number(e.target.value))}
          disabled={!hasTrack}
          className="w-full flex-1 disabled:cursor-not-allowed disabled:opacity-30"
          style={{ ['--fill' as string]: `${pct}%` }}
          aria-label="Progresso da música"
        />
        <span className="w-10 shrink-0 font-mono text-[11px] tabular-nums text-[var(--text-3)]">
          {formatTime(duration)}
        </span>
      </div>

      {/* controls row */}
      <div className="mt-4 flex items-center justify-between gap-4">
        <button
          onClick={onToggleShuffle}
          className={`rounded-full p-2 transition-colors ${
            shuffle ? 'bg-[var(--active-bg)] text-[var(--text)]' : 'text-[var(--text-3)] hover:bg-[var(--hover-bg)] hover:text-[var(--text-2)]'
          }`}
          aria-label="Aleatório"
          title="Aleatório"
        >
          <Shuffle size={16} strokeWidth={1.75} />
        </button>

        <div className="flex items-center gap-4 sm:gap-6">
          <button
            onClick={onPrev}
            className="rounded-full p-2 text-[var(--text-2)] transition-colors hover:text-[var(--text)]"
            aria-label="Anterior"
          >
            <SkipBack size={20} fill="currentColor" strokeWidth={0} />
          </button>
          <button
            onClick={onTogglePlay}
            disabled={!hasTrack}
            className="flex items-center justify-center rounded-full bg-[var(--play-bg)] text-[var(--play-fg)] shadow-[var(--shadow-play)] transition-all hover:scale-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:scale-100"
            style={{ height: 48, width: 48 }}
            aria-label={isPlaying ? 'Pausar' : 'Tocar'}
          >
            {isPlaying ? (
              <Pause size={19} fill="currentColor" strokeWidth={0} />
            ) : (
              <Play size={19} fill="currentColor" strokeWidth={0} className="ml-0.5" />
            )}
          </button>
          <button
            onClick={onNext}
            className="rounded-full p-2 text-[var(--text-2)] transition-colors hover:text-[var(--text)]"
            aria-label="Próxima"
          >
            <SkipForward size={20} fill="currentColor" strokeWidth={0} />
          </button>
        </div>

        <div className="flex w-28 items-center gap-2">
          <button
            onClick={onToggleMute}
            className="rounded-full p-1.5 text-[var(--text-3)] transition-colors hover:text-[var(--text)]"
            aria-label={muted ? 'Ativar som' : 'Silenciar'}
          >
            {muted || volume === 0 ? (
              <VolumeX size={15} strokeWidth={1.75} />
            ) : volume < 0.5 ? (
              <Volume1 size={15} strokeWidth={1.75} />
            ) : (
              <Volume2 size={15} strokeWidth={1.75} />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={muted ? 0 : volume}
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            className="w-full"
            style={{ ['--fill' as string]: `${(muted ? 0 : volume) * 100}%` }}
            aria-label="Volume"
          />
        </div>
      </div>
    </div>
  );
}
