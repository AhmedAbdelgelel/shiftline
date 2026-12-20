import type {Lang} from '../../shared/client';
import {dict} from './i18n';

export type IconName =
  | 'LayoutDashboard'
  | 'ListChecks'
  | 'CalendarDays'
  | 'ChartNoAxesCombined'
  | 'Clock3'
  | 'History'
  | 'UsersRound'
  | 'Timer'
  | 'AlarmClock'
  | 'ArrowLeft'
  | 'RotateCcw'
  | 'ChevronRight'
  | 'ChevronLeft'
  | 'X'
  | 'Check'
  | 'PencilLine'
  | 'Plus'
  | 'Trash2'
  | 'ListFilter'
  | 'Download'
  | 'LogOut'
  | 'Building2'
  | 'RefreshCw'
  | 'Play'
  | 'Coffee'
  | 'LogIn'
  | 'MapPin'
  | 'Bell'
  | 'Sun'
  | 'Moon'
  | 'AlertTriangle'
  | 'Globe'
  | 'Eye'
  | 'EyeOff'
  | 'CheckCircle2'
  | 'Square';

const paths: Record<IconName, string> = {
  LayoutDashboard: 'M3 3h7v9H3zM14 3h7v5h-7zM3 16h7v5H3zM14 12h7v9h-7z',
  ListChecks: 'M3 6l2 2 4-5M12 6h9M3 15l2 2 4-5M12 15h9M12 20h6',
  CalendarDays: 'M3 5h18v16H3zM3 10h18M7 3v4M17 3v4M8 14h1m5 0h1M8 17h1',
  ChartNoAxesCombined: 'M3 21V4M3 21h18M8 17v-4m5 4V9m5 8V5',
  Clock3: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  History: 'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v6l3 1',
  UsersRound: 'M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 21q0-6 8-6t8 6M17 4q6 4 0 8M19 15q4 2 3 6',
  Timer: 'M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0M10 2h4M12 14l3-4M18 8l2-2',
  AlarmClock: 'M20 13a8 8 0 1 1-16 0 8 8 0 1 1 16 0M2 6l4-4M18 2l4 4M12 9v5h3M6 19l-2 3m14-3 2 3',
  ArrowLeft: 'M21 12H3l7-7M3 12l7 7',
  RotateCcw: 'M3 11a9 9 0 1 1 2 7M3 5v6h6',
  ChevronRight: 'M9 5l7 7-7 7',
  ChevronLeft: 'M15 5l-7 7 7 7',
  X: 'M6 6l12 12M6 18L18 6',
  Check: 'M3 13l6 6L21 5',
  PencilLine: 'M4 20l1-5L17 3l4 4L9 19zM14 6l4 4M13 21h8',
  Plus: 'M4 12h16M12 4v16',
  Trash2: 'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3M10 10v7m4 0v-7',
  ListFilter: 'M2 5h20M5 12h14M9 19h6',
  Download: 'M12 3v13m-5-5 5 5 5-5M3 17v4h18v-4',
  LogOut: 'M10 3H4v18h6M9 12h13l-5-5m5 5-5 5',
  Building2: 'M3 21h18M5 21V3h10v18M15 9h5v12M9 7h2M9 11h2M9 15h2',
  RefreshCw: 'M3 11a9 9 0 0 1 16-5l2 3M21 4v5h-5M21 13a9 9 0 0 1-16 5l-2-3M3 20v-5h5',
  Play: 'M6 4v16l13-8z',
  Coffee: 'M3 9h14v6a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zM17 10h2a3 3 0 0 1 0 6h-2M6 3v2m4-2v2m4-2v2',
  LogIn: 'M14 3h6v18h-6M2 12h13l-5-5m5 5-5 5',
  MapPin: 'M20 10q0 5-8 12Q4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  Bell: 'M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0',
  Sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41',
  Moon: 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z',
  AlertTriangle: 'M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4M12 17h.01',
  Globe: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10',
  Eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  EyeOff: 'M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24M1 1l22 22',
  CheckCircle2: 'M22 11.08V12a10 10 0 1 1-5.93-9.14M22 4L12 14.01l-3-3',
  Square: 'M5 5h14v14H5z',
};

export function Icon({name, className = 'h-[19px] w-[19px] shrink-0'}: {name: IconName; className?: string}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d={paths[name]} />
    </svg>
  );
}

export function BrandLogo({lang = 'en', compact = false}: {lang?: Lang; compact?: boolean}) {
  return (
    <div className="flex items-center gap-2.5 text-[19px] font-bold tracking-[-0.03em] text-ink">
      <div className="grid h-8 w-8 shrink-0 place-items-center">
        <svg viewBox="0 0 36 36" fill="none" className="h-8 w-8" aria-hidden="true">
          <rect x="1" y="1" width="34" height="34" rx="9.5" className="fill-ink" />
          <rect x="7.5" y="11" width="13.5" height="4" rx="2" className="fill-card" />
          <rect x="15" y="21" width="13.5" height="4" rx="2" className="fill-card opacity-55" />
          <rect x="17" y="7.5" width="2" height="21" rx="1" className="fill-[#25b88b] dark:fill-[#0f6b52]" />
          <circle cx="18" cy="7.5" r="2.2" className="fill-[#25b88b] dark:fill-[#0f6b52]" />
        </svg>
      </div>
      {!compact && <span className="truncate">{dict[lang].brand}</span>}
    </div>
  );
}
