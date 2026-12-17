export type ThemeMode = 'light' | 'dark';

export interface Palette {
  mode: ThemeMode;
  page: string;
  card: string;
  cardSubtle: string;
  ink: string;
  muted: string;
  line: string;
  primary: string;
  accentInk: string;
  primaryText: string;
  pale: string;
  green: string;
  greenBg: string;
  amber: string;
  amberBg: string;
  danger: string;
  dangerBg: string;
  correctedBg: string;
  correctedFg: string;
  overlay: string;
  dialTrack: string;
  dialTicks: string;
  dialBg: string;
  dialBreakBg: string;
  avatarBg: string;
  avatarInk: string;
  segBg: string;
  skeleton: string;
  heroBg: string;
  heroInk: string;
  heroMuted: string;
  heroAccent: string;
  brandBadgeBg: string;
  brandBadgeFg: string;
  brandCursor: string;
}

export const lightPalette: Palette = {
  mode: 'light',
  page: '#F7F6F3',
  card: '#FFFFFF',
  cardSubtle: '#F2F0EB',
  ink: '#161614',
  muted: '#66645E',
  line: '#E6E3DC',
  primary: '#0F6B52',
  accentInk: '#0F6B52',
  primaryText: '#FFFFFF',
  pale: '#EBF5F1',
  green: '#0F6B52',
  greenBg: '#EBF5F1',
  amber: '#A85609',
  amberBg: '#FEF4E4',
  danger: '#B9382C',
  dangerBg: '#FDF0EE',
  correctedBg: '#EDF2F7',
  correctedFg: '#2F4D6B',
  overlay: 'rgba(22, 22, 20, 0.48)',
  dialTrack: '#253530',
  dialTicks: '#6E857D',
  dialBg: '#121B18',
  dialBreakBg: '#231A11',
  avatarBg: '#E3EFE9',
  avatarInk: '#175240',
  segBg: '#EAE7E0',
  skeleton: '#EAE7E0',
  heroBg: '#121B18',
  heroInk: '#F7FAF9',
  heroMuted: '#A7BCB5',
  heroAccent: '#3CC89B',
  brandBadgeBg: '#161614',
  brandBadgeFg: '#FAFAF8',
  brandCursor: '#25B88B',
};

export const darkPalette: Palette = {
  mode: 'dark',
  page: '#0E0F0E',
  card: '#161716',
  cardSubtle: '#1D1F1D',
  ink: '#F3F2EE',
  muted: '#9A9890',
  line: '#272926',
  primary: '#138564',
  accentInk: '#3CC89B',
  primaryText: '#FFFFFF',
  pale: '#102921',
  green: '#3CC89B',
  greenBg: '#102921',
  amber: '#F5B841',
  amberBg: '#2B1D0A',
  danger: '#F87171',
  dangerBg: '#2E1312',
  correctedBg: '#1A2430',
  correctedFg: '#93C5FD',
  overlay: 'rgba(8, 9, 8, 0.76)',
  dialTrack: '#263831',
  dialTicks: '#6B827A',
  dialBg: '#121C18',
  dialBreakBg: '#241B11',
  avatarBg: '#132B23',
  avatarInk: '#86D9BD',
  segBg: '#1E201E',
  skeleton: '#1E201E',
  heroBg: '#121C18',
  heroInk: '#F3F7F5',
  heroMuted: '#9AB2AA',
  heroAccent: '#3CC89B',
  brandBadgeBg: '#F3F2EE',
  brandBadgeFg: '#161614',
  brandCursor: '#0F6B52',
};

export function getPalette(mode: ThemeMode): Palette {
  return mode === 'dark' ? darkPalette : lightPalette;
}
