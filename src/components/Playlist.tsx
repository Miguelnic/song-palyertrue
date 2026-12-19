import { useRef, useState } from 'react';
import { ListMusic, Plus, Trash2, Upload } from 'lucide-react';
import CoverArt from './CoverArt';
import type { Track } from '../types';

interface Props {
  tracks: Track[];
  currentId: string | null;
  isPlaying: boolean;
  onSelect: (id: string) => void;
  onAddFiles: (files: FileList | File[]) => void;
  onRemove: (id: string) => void;
}

export default function Playlist({
  tracks,
  currentId,
  isPlaying,
  onSelect,
  onAddFiles,
  onRemove,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer?.files?.length) onAddFiles(e.dataTransfer.files);
  };

  return (
    <aside className="surface flex h-full min-h-0 flex-col rounded-2xl">
      <div
        className="flex items-center justify-between px-4 pb-3 pt-4"
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
      >
        <div className="flex items-center gap-2">
          <ListMusic size={15} className="text-[var(--text-3)]" strokeWidth={1.75} />
          <h2 className="text-[13px] font-semibold tracking-wide text-[var(--text-2)]">
            Playlist
          </h2>
          <span className="font-mono text-[11px] text-[var(--text-4)]">{tracks.length}</span>
        </div>
        <button
          onClick={() => inputRef.current?.click()}
          className="flex items-center gap-1.5 rounded-full border border-[var(--surface-border)] bg-[var(--hover-bg)] px-3 py-1.5 text-xs font-medium text-[var(--text-2)] transition-colors hover:bg-[var(--active-bg)] hover:text-[var(--text)]"
        >
          <Plus size={13} strokeWidth={2} />
          Adicionar
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="audio/mpeg,audio/wav,audio/ogg,.mp3,.wav,.ogg"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files?.length) onAddFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      <div
        className={`flex-1 space-y-0.5 overflow-y-auto px-2 transition-colors ${
          dragOver ? 'bg-[var(--hover-bg)]' : ''
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
      >
        {tracks.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 px-6 py-10 text-center">
            <Upload size={22} className="text-[var(--text-4)]" strokeWidth={1.5} />
            <p className="text-sm text-[var(--text-3)]">Arraste arquivos aqui</p>
            <p className="text-xs text-[var(--text-4)]">MP3, WAV ou OGG</p>
          </div>
        ) : (
          tracks.map((t, i) => {
            const active = t.id === currentId;
            return (
              <div
                key={t.id}
                onClick={() => onSelect(t.id)}
                className={`group flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 transition-colors ${
                  active ? 'bg-[var(--active-bg)]' : 'hover:bg-[var(--hover-bg)]'
                }`}
              >
                <span className="relative shrink-0">
                  <CoverArt coverUrl={t.coverUrl} alt={t.title} size="sm" />
                  {active && (
                    <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/55">
                      {isPlaying ? (
                        <span className="flex h-3 items-end gap-[2px]">
                          <span className="eq-bar h-2 w-[2.5px] rounded-sm bg-[var(--fill)]" style={{ animationDelay: '0ms' }} />
                          <span className="eq-bar h-3 w-[2.5px] rounded-sm bg-[var(--fill)]" style={{ animationDelay: '160ms' }} />
                          <span className="eq-bar h-2.5 w-[2.5px] rounded-sm bg-[var(--fill)]" style={{ animationDelay: '320ms' }} />
                        </span>
                      ) : (
                        <span className="flex gap-[2.5px]">
                          <span className="h-[9px] w-[2.5px] rounded-sm bg-[var(--fill)]" />
                          <span className="h-[9px] w-[2.5px] rounded-sm bg-[var(--fill)]" />
                        </span>
                      )}
                    </span>
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p
                    className={`truncate text-[13px] font-medium leading-tight ${
                      active ? 'text-[var(--text)]' : 'text-[var(--text-2)]'
                    }`}
                  >
                    {t.title}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-[var(--text-4)]">{t.artist}</p>
                </div>
                {!t.isDemo && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemove(t.id);
                    }}
                    className="rounded-md p-1 text-[var(--text-4)] opacity-0 transition-all hover:bg-[var(--active-bg)] hover:text-[var(--text-2)] group-hover:opacity-100"
                    aria-label={`Remover ${t.title}`}
                  >
                    <Trash2 size={13} />
                  </button>
                )}
                <span className="hidden" aria-hidden>{i}</span>
              </div>
            );
          })
        )}
      </div>

      <div className="px-4 pb-3 pt-2 text-[11px] text-[var(--text-4)]">Feito por Miguel</div>
    </aside>
  );
}
