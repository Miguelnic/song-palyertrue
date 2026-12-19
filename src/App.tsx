import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioWaveform, BarChart3, CircleDot, Sparkles } from 'lucide-react';
import Visualizer from './components/Visualizer';
import Playlist from './components/Playlist';
import NowPlaying from './components/NowPlaying';
import PlayerControls from './components/PlayerControls';
import ThemePicker from './components/ThemePicker';
import { ensureAudioGraph, resumeAudioContext } from './lib/audioGraph';
import { generateDemoTrack } from './lib/demoTrack';
import { extractPalette, parseId3 } from './lib/id3';
import { deleteTrackFromDB, loadStoredTracks, saveTrackToDB } from './lib/db';
import type { ThemeName, Track, VisualizerMode } from './types';

const MODES: { id: VisualizerMode; label: string; Icon: typeof BarChart3 }[] = [
  { id: 'bars', label: 'Barras', Icon: BarChart3 },
  { id: 'circular', label: 'Círculo', Icon: CircleDot },
  { id: 'particles', label: 'Partículas', Icon: Sparkles },
];

const AUDIO_EXT = /\.(mp3|wav|ogg)$/i;

function titleFromName(name: string): { title: string; artist: string } {
  const base = name.replace(AUDIO_EXT, '').replace(/[_-]/g, ' ').trim();
  const parts = base.split(' - ');
  if (parts.length >= 2) {
    return { artist: parts[0].trim(), title: parts.slice(1).join(' - ').trim() };
  }
  return { title: base || name, artist: 'Artista desconhecido' };
}

export default function App() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [mode, setMode] = useState<VisualizerMode>('bars');
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [demoReady, setDemoReady] = useState(false);
  const [glow, setGlow] = useState<[string, string]>(['#16181d', '#141216']);
  const [theme, setTheme] = useState<ThemeName>(() => {
    const saved = localStorage.getItem('song-theme');
    return saved === 'light' || saved === 'green' || saved === 'purple' ? saved : 'dark';
  });
  const objectUrls = useRef<Set<string>>(new Set());
  const pendingPlayRef = useRef(false);

  // ambient glow follows current track palette
  useEffect(() => {
    document.documentElement.style.setProperty('--glow-1', glow[0]);
    document.documentElement.style.setProperty('--glow-2', glow[1]);
  }, [glow]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('song-theme', theme);
  }, [theme]);

  const applyPalette = useCallback((track: Track | null) => {
    if (!track?.coverUrl) {
      setGlow(['#16181d', '#141216']);
      return;
    }
    void extractPalette(track.coverUrl).then(setGlow);
  }, []);

  // Generate demo track once on mount, and load persisted tracks from IndexedDB
  useEffect(() => {
    let cancelled = false;
    generateDemoTrack()
      .then(({ blobUrl, duration: d }) => {
        if (cancelled) {
          URL.revokeObjectURL(blobUrl);
          return;
        }
        objectUrls.current.add(blobUrl);
        const demo: Track = {
          id: 'demo-1',
          title: 'Neon Pulse',
          artist: 'Song Demo',
          url: blobUrl,
          duration: d,
          isDemo: true,
        };
        setTracks((prev) => [...prev, demo]);
        setCurrentId((prev) => prev ?? demo.id);
        setDemoReady(true);
      })
      .catch((err) => console.error('Demo track failed:', err));

    void loadStoredTracks()
      .then((stored) => {
        if (cancelled || stored.length === 0) return;
        const restored: Track[] = stored.map((s) => {
          const url = URL.createObjectURL(s.audioBlob);
          objectUrls.current.add(url);
          let coverUrl: string | undefined;
          if (s.coverBlob) {
            coverUrl = URL.createObjectURL(s.coverBlob);
            objectUrls.current.add(coverUrl);
          }
          return {
            id: s.id,
            title: s.title,
            artist: s.artist,
            album: s.album,
            coverUrl,
            url,
          };
        });
        setTracks((prev) => [...prev, ...restored]);
      })
      .catch((err) => console.error('Failed to load saved tracks:', err));

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const urls = objectUrls.current;
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const current = tracks.find((t) => t.id === currentId) ?? null;

  useEffect(() => {
    applyPalette(current);
  }, [current, applyPalette]);

  // keep <audio> src in sync
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (current && audio.src !== current.url && audio.src !== new URL(current.url, location.href).href) {
      audio.src = current.url;
      setCurrentTime(0);
      setDuration(current.duration ?? 0);
      if (isPlaying || pendingPlayRef.current) {
        pendingPlayRef.current = false;
        audio.play().catch(() => setIsPlaying(false));
      }
    }
  }, [current, isPlaying]);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) audio.volume = muted ? 0 : volume;
  }, [volume, muted]);

  const playTrack = useCallback(
    (id: string) => {
      const audio = audioRef.current;
      if (!audio) return;
      resumeAudioContext();
      const track = tracks.find((t) => t.id === id);
      if (!track) return;
      setCurrentId(id);
      pendingPlayRef.current = true;
      if (audio.src === track.url || audio.src.endsWith(track.url)) {
        pendingPlayRef.current = false;
        audio.play().catch(() => setIsPlaying(false));
      }
    },
    [tracks],
  );

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !current) return;
    resumeAudioContext();
    if (isPlaying) audio.pause();
    else audio.play().catch(() => setIsPlaying(false));
  }, [current, isPlaying]);

  const playNext = useCallback(
    (dir: 1 | -1) => {
      if (tracks.length === 0) return;
      if (shuffle && tracks.length > 1 && dir === 1) {
        let next: string = currentId ?? '';
        while (tracks.length > 1 && next === currentId) {
          next = tracks[Math.floor(Math.random() * tracks.length)].id;
        }
        playTrack(next);
        return;
      }
      const idx = tracks.findIndex((t) => t.id === currentId);
      const nextIdx = idx === -1 ? 0 : (idx + dir + tracks.length) % tracks.length;
      playTrack(tracks[nextIdx].id);
    },
    [tracks, currentId, shuffle, playTrack],
  );

  const addFiles = useCallback((files: FileList | File[]) => {
    const list = Array.from(files).filter(
      (f) => f.type.startsWith('audio/') || AUDIO_EXT.test(f.name),
    );
    if (list.length === 0) return;
    const newTracks: Track[] = list.map((f, i) => {
      const url = URL.createObjectURL(f);
      objectUrls.current.add(url);
      const { title, artist } = titleFromName(f.name);
      return {
        id: `file-${Date.now()}-${i}`,
        title,
        artist,
        url,
      };
    });
    setTracks((prev) => [...prev, ...newTracks]);

    // enrich with ID3 tags (title/artist/cover), persist the file + metadata
    list.forEach((f, i) => {
      const id = `file-${Date.now()}-${i}`;
      const base = newTracks[i];
      void parseId3(f)
        .then((tags) => {
          const finalTrack: Track = tags
            ? {
                ...base,
                title: tags.title?.trim() || base.title,
                artist: tags.artist?.trim() || base.artist,
                album: tags.album,
                coverUrl: tags.pictureUrl,
              }
            : base;
          setTracks((prev) =>
            prev.map((t) => (t.id === id ? finalTrack : t)),
          );
          return saveTrackToDB({
            id,
            title: finalTrack.title,
            artist: finalTrack.artist,
            album: finalTrack.album,
            audioBlob: f,
            coverBlob: tags?.pictureBlob,
            createdAt: Date.now(),
          });
        })
        .catch((err) => console.error('Failed to process track:', err));
    });
  }, []);

  const removeTrack = useCallback(
    (id: string) => {
      setTracks((prev) => {
        const t = prev.find((x) => x.id === id);
        if (t) {
          URL.revokeObjectURL(t.url);
          if (t.coverUrl) URL.revokeObjectURL(t.coverUrl);
        }
        return prev.filter((x) => x.id !== id);
      });
      if (id === currentId) {
        const audio = audioRef.current;
        if (audio) {
          audio.pause();
          audio.removeAttribute('src');
        }
        setIsPlaying(false);
        setCurrentId(null);
      }
      if (!id.startsWith('demo-')) {
        void deleteTrackFromDB(id);
      }
    },
    [currentId],
  );

  const handleLoadedMetadata = () => {
    const audio = audioRef.current;
    if (audio && isFinite(audio.duration)) setDuration(audio.duration);
  };

  // Spacebar shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay]);

  const handleCanPlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    const a = ensureAudioGraph(audio);
    if (a) setAnalyser(a);
  };

  return (
    <div
      className="flex h-screen flex-col overflow-hidden p-3 sm:p-4 lg:p-6"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files);
      }}
    >
      <div className="ambient-glow" />
      <audio
        ref={audioRef}
        onLoadedMetadata={handleLoadedMetadata}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onEnded={() => playNext(1)}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onCanPlay={handleCanPlay}
        preload="auto"
      />

      {/* Header */}
      <header className="flex shrink-0 items-center justify-between pb-3 sm:pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--surface-border)] bg-[var(--hover-bg)]">
            <AudioWaveform size={17} className="text-[var(--text)]" strokeWidth={1.75} />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-[var(--text)] sm:text-xl">Song</h1>
            <p className="text-[10px] uppercase tracking-[0.22em] text-[var(--text-4)]">
              Player
            </p>
          </div>
        </div>

        <div className="surface flex items-center gap-0.5 rounded-full p-1">
          {MODES.map(({ id, label, Icon }) => (
            <button
              key={id}
              onClick={() => setMode(id)}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                mode === id
                  ? 'bg-[var(--active-bg)] text-[var(--text)]'
                  : 'text-[var(--text-3)] hover:text-[var(--text-2)]'
              }`}
              aria-pressed={mode === id}
            >
              <Icon size={13} strokeWidth={1.75} />
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>
        <ThemePicker theme={theme} onChange={setTheme} />
      </header>

      {/* Main grid */}
      <main className="grid min-h-0 flex-1 grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-[300px_1fr] xl:grid-cols-[340px_1fr]">
        <div className="hidden min-h-0 lg:block">
          <Playlist
            tracks={tracks}
            currentId={currentId}
            isPlaying={isPlaying}
            onSelect={playTrack}
            onAddFiles={addFiles}
            onRemove={removeTrack}
          />
        </div>

        <div className="flex min-h-0 flex-col gap-3 sm:gap-4">
          {/* Visualizer card */}
          <div
            className={`surface relative min-h-0 flex-1 overflow-hidden rounded-2xl transition-colors ${
              dragOver ? 'border-[var(--fill)] bg-[var(--hover-bg)]' : ''
            }`}
          >
            <Visualizer analyser={analyser} mode={mode} isPlaying={isPlaying} />
            {dragOver && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-2xl border border-dashed border-[var(--fill)] bg-black/20">
                <p className="text-sm font-medium tracking-wide text-[var(--text)]">
                  Solte para adicionar à playlist
                </p>
              </div>
            )}
            {!demoReady && tracks.length === 0 && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <p className="text-xs tracking-wide text-[var(--text-4)]">
                  Sintetizando faixa demo…
                </p>
              </div>
            )}
          </div>

          {/* Mobile playlist */}
          <div className="min-h-0 lg:hidden" style={{ height: 210 }}>
            <Playlist
              tracks={tracks}
              currentId={currentId}
              isPlaying={isPlaying}
              onSelect={playTrack}
              onAddFiles={addFiles}
              onRemove={removeTrack}
            />
          </div>

          <NowPlaying track={current} />
          <PlayerControls
            isPlaying={isPlaying}
            currentTime={currentTime}
            duration={duration}
            volume={volume}
            muted={muted}
            shuffle={shuffle}
            hasTrack={!!current}
            onTogglePlay={togglePlay}
            onPrev={() => playNext(-1)}
            onNext={() => playNext(1)}
            onToggleShuffle={() => setShuffle((s) => !s)}
            onSeek={(t) => {
              const audio = audioRef.current;
              if (audio) {
                audio.currentTime = t;
                setCurrentTime(t);
              }
            }}
            onVolumeChange={(v) => {
              setVolume(v);
              if (v > 0) setMuted(false);
            }}
            onToggleMute={() => setMuted((m) => !m)}
          />
        </div>
      </main>
    </div>
  );
}
