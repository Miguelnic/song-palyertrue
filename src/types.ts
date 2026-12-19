export interface Track {
  id: string;
  title: string;
  artist: string;
  album?: string;
  coverUrl?: string;
  url: string;
  duration?: number;
  isDemo?: boolean;
}

export type VisualizerMode = 'bars' | 'circular' | 'particles';

export type ThemeName = 'dark' | 'light' | 'green' | 'purple';
