import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import type { ThemeName } from '../types';

const THEMES: { id: ThemeName; label: string; dots: [string, string, string] }[] = [
  { id: 'dark', label: 'Escuro', dots: ['#0a0a0c', '#3f3f46', '#f4f4f5'] },
  { id: 'light', label: 'Claro', dots: ['#f4f4f6', '#d4d4d8', '#18181b'] },
  { id: 'green', label: 'Verde', dots: ['#0d1410', '#46543f', '#96b982'] },
  { id: 'purple', label: 'Roxo', dots: ['#120e19', '#554a68', '#b9a5d7'] },
];

interface Props {
  theme: ThemeName;
  onChange: (t: ThemeName) => void;
}

export default function ThemePicker({ theme, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [open]);

  return (
    <div className="relative" ref={rootRef}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="surface flex items-center gap-1.5 rounded-full px-3 py-2 transition-colors hover:opacity-80"
        aria-label="Escolher tema"
        title="Tema"
      >
        <span className="flex -space-x-1">
          {THEMES.map((t) => (
            <span
              key={t.id}
              className="h-3 w-3 rounded-full border border-black/30"
              style={{ background: t.dots[2] }}
            />
          ))}
        </span>
      </button>

      {open && (
        <div className="surface absolute right-0 top-full z-20 mt-2 w-40 rounded-xl p-1.5 shadow-[0_10px_40px_rgba(0,0,0,0.4)]">
          {THEMES.map((t) => (
            <button
              key={t.id}
              onClick={() => {
                onChange(t.id);
                setOpen(false);
              }}
              className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] transition-colors ${
                theme === t.id
                  ? 'bg-[var(--active-bg)] text-[var(--text)]'
                  : 'text-[var(--text-2)] hover:bg-[var(--hover-bg)]'
              }`}
            >
              <span className="flex -space-x-1">
                {t.dots.map((c) => (
                  <span
                    key={c}
                    className="h-3.5 w-3.5 rounded-full border border-black/25"
                    style={{ background: c }}
                  />
                ))}
              </span>
              <span className="flex-1 text-left">{t.label}</span>
              {theme === t.id && <Check size={13} className="text-[var(--text)]" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
