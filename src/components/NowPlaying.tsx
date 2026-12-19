import { Music2 } from 'lucide-react';
import CoverArt from './CoverArt';
import type { Track } from '../types';

interface Props {
  track: Track | null;
}

export default function NowPlaying({ track }: Props) {
  return (
    <div className="surface flex min-w-0 items-center gap-4 rounded-2xl px-4 py-4 sm:px-5">
      {track ? (
        <>
          <CoverArt coverUrl={track.coverUrl} alt={track.title} size="lg" />
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold tracking-tight text-[var(--text)]">
              {track.title}
            </h2>
            <p className="mt-1 truncate text-sm text-[var(--text-3)]">
              {track.artist}
              {track.album && <span className="text-[var(--text-4)]"> — {track.album}</span>}
            </p>
            {track.isDemo && (
              <span className="mt-2 inline-block rounded-full border border-[var(--surface-border)] bg-[var(--hover-bg)] px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--text-3)]">
                Demo
              </span>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl border border-[var(--surface-border)] bg-[var(--hover-bg)]">
            <Music2 size={26} className="text-[var(--text-4)]" strokeWidth={1.5} />
          </div>
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-[var(--text-2)]">
              Nada tocando
            </h2>
            <p className="mt-1 text-sm text-[var(--text-4)]">
              Escolha uma faixa na playlist ou arraste seus arquivos
            </p>
          </div>
        </>
      )}
    </div>
  );
}
