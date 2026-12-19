import { Music2 } from 'lucide-react';

interface Props {
  coverUrl: string | null | undefined;
  alt: string;
  size?: 'lg' | 'sm';
}

export default function CoverArt({ coverUrl, alt, size = 'lg' }: Props) {
  const cls = size === 'lg' ? 'h-24 w-24 rounded-2xl' : 'h-10 w-10 rounded-lg';
  if (coverUrl) {
    return (
      <img
        src={coverUrl}
        alt={`Capa de ${alt}`}
        className={`${cls} shrink-0 border border-[var(--surface-border)] object-cover shadow-[0_8px_30px_rgba(0,0,0,0.25)]`}
      />
    );
  }
  return (
    <div
      className={`${cls} flex shrink-0 items-center justify-center border border-[var(--surface-border)] bg-[var(--hover-bg)]`}
    >
      <Music2
        size={size === 'lg' ? 26 : 15}
        className="text-[var(--text-4)]"
        strokeWidth={1.5}
      />
    </div>
  );
}
