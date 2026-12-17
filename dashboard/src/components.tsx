import {useEffect,useState,type ReactNode} from 'react';
import {cairoDate,errorMessage,humanDay,move,statusLabels,type Api,type Entry,type Lang} from '../../shared/client';
import {dict} from './i18n';
import {Icon,type IconName} from './icons';

const avatarPalettes = [
  'bg-[#e9ece8] text-[#28332c] dark:bg-[#232925] dark:text-[#d5ddd7]',
  'bg-[#f3eae0] text-[#5e4429] dark:bg-[#2e261d] dark:text-[#e6d0b8]',
  'bg-[#e3efe9] text-[#175240] dark:bg-[#132b23] dark:text-[#86d9bd]',
  'bg-[#e8edf2] text-[#2f455a] dark:bg-[#1d2630] dark:text-[#b4c8dc]',
  'bg-[#f4e7e4] text-[#6d352d] dark:bg-[#2e1b19] dark:text-[#e8b9b2]',
  'bg-[#f2eedc] text-[#5b4d22] dark:bg-[#2c2818] dark:text-[#e2d4a3]',
  'bg-[#e6eceb] text-[#294847] dark:bg-[#192827] dark:text-[#abd0ce]',
  'bg-[#eceae4] text-[#45423a] dark:bg-[#262522] dark:text-[#d6d3cb]',
];

function hashIndex(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return Math.abs(h) % avatarPalettes.length;
}

export function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part[0] ?? '')
    .join('').toUpperCase();
}

export function Avatar({name, id, size = 'md'}: {name: string; id?: string; size?: 'sm' | 'md' | 'lg'}) {
  const palette = avatarPalettes[hashIndex(id ?? name)];
  const dims =
    size === 'lg' ? 'h-11 w-11 text-sm' : size === 'sm' ? 'h-8 w-8 text-xs' : 'h-9 w-9 text-[13px]';
  return (
    <span aria-hidden="true" className={`inline-grid shrink-0 place-items-center rounded-full font-semibold ${dims} ${palette}`}>
      {initials(name)}
    </span>
  );
}

export function PersonCell({name, id, sub, size = 'md'}: {name: string; id?: string; sub?: string; size?: 'sm' | 'md' | 'lg'}) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <Avatar name={name} id={id} size={size} />
      <div className="grid min-w-0 gap-0.5">
        <b title={name} className="truncate font-semibold text-ink">{name}</b>
        {sub ? <small className="truncate text-xs text-muted">{sub}</small> : null}
      </div>
    </div>
  );
}

export function StatusBadge({entry, lang}: {entry: Entry; lang: Lang}) {
  const t = dict[lang];
  const onBreak = !entry.clock_out && entry.breaks.some(b => !b.end_at);
  const cls = entry.clock_out
    ? entry.status === 'approved'
      ? 'pill-approved'
      : entry.status === 'corrected'
        ? 'pill-corrected'
        : 'pill-pending'
    : onBreak
      ? 'pill-coffee'
      : 'pill-working';
  const text = entry.clock_out ? statusLabels[lang][entry.status] : onBreak ? t.common.onBreak : t.common.working;
  return (
    <span className={`pill ${cls}`}>
      <i className="dot" />
      {text}
    </span>
  );
}

export function Button({
  children,
  onclick,
  type = 'button',
  variant = 'default',
  disabled = false,
  className = '',
  title,
  ariaLabel,
}: {
  children: ReactNode;
  onclick?: () => void;
  type?: 'button' | 'submit';
  variant?: 'default' | 'primary' | 'quiet' | 'link' | 'danger';
  disabled?: boolean;
  className?: string;
  title?: string;
  ariaLabel?: string;
}) {
  const v = variant === 'default' ? '' : variant;
  return (
    <button
      type={type}
      className={`button ${v} ${className}`.trim()}
      onClick={onclick}
      disabled={disabled}
      title={title}
      aria-label={ariaLabel}
    >
      {children}
    </button>
  );
}

export type StatItem = {
  label: string;
  value: string | number;
  desc: string;
  icon: IconName;
  tone: 'green' | 'blue' | 'purple' | 'amber';
  onClick?: () => void;
};

export function StatStrip({items}: {items: StatItem[]}) {
  return (
    <div className="stat-strip card grid grid-cols-2 overflow-hidden lg:grid-cols-4">
      {items.map((item, idx) => {
        const Tag = item.onClick ? 'button' : 'div';
        const showLiveDot = item.tone === 'green' && Number(item.value) > 0;
        const showAlertDot = item.tone === 'amber' && Number(item.value) > 0;
        const iconTone =
          item.tone === 'green'
            ? 'text-accent-ink'
            : item.tone === 'amber'
              ? 'text-[#b45309] dark:text-[#f5b841]'
              : item.tone === 'purple'
                ? 'text-[#b55529] dark:text-[#e07b4a]'
                : 'text-muted';
        return (
          <Tag
            key={item.label}
            type={item.onClick ? 'button' : undefined}
            onClick={item.onClick}
            className={`relative grid min-w-0 content-between gap-2 border-line p-3.5 text-start transition-colors sm:gap-2.5 sm:p-5 ${
              idx > 0 ? 'lg:border-s' : ''
            } ${idx >= 2 ? 'border-t lg:border-t-0' : ''} ${idx % 2 === 1 ? 'border-s lg:border-s' : ''} ${
              item.onClick ? 'hover:bg-hover/70' : ''
            }`}
          >
            <span className="flex items-center gap-2 text-[12.5px] font-semibold tracking-wide text-muted">
              <Icon name={item.icon} className={`h-4 w-4 shrink-0 ${iconTone}`} />
              <span className="truncate">{item.label}</span>
              {(showLiveDot || showAlertDot) && (
                <i
                  className={`ms-auto inline-block h-1.5 w-1.5 shrink-0 rounded-full ${
                    showLiveDot ? 'bg-[#0f6b52] dark:bg-[#3cc89b]' : 'bg-[#c84336] dark:bg-[#f87171]'
                  }`}
                />
              )}
            </span>
            <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <bdi className="text-[22px] font-semibold leading-tight tracking-tight text-ink tabular-nums sm:text-[28px] lg:text-[30px]">{item.value}</bdi>
              <small className="text-xs font-normal text-muted">{item.desc}</small>
            </span>
          </Tag>
        );
      })}
    </div>
  );
}

export type Resource<T> = {data?: T; error?: string; loading: boolean};

export function useData<T>(api: Api, path: string | null, rev: number, lang: Lang = 'en'): Resource<T> {
  const [snapshot, set] = useState<{key: string; route: string; api: Api; data?: T; error?: string}>();
  const route = path ? path.split('?')[0] : '';
  const key = path + '#' + rev;
  useEffect(() => {
    if (!path) return;
    let live = true;
    api<T>(path).then(
      data => {
        if (live) set({key, route, api, data});
      },
      e => {
        if (live) set({key, route, api, error: errorMessage(e, lang)});
      }
    );
    return () => {
      live = false;
    };
  }, [api, path, key, route, lang]);

  if (!path) return {loading: false};
  if (snapshot?.key === key && snapshot.api === api) {
    return {data: snapshot.data, error: snapshot.error, loading: false};
  }
  const staleData = snapshot?.api === api && snapshot.route === route ? snapshot.data : undefined;
  return {data: staleData, loading: true};
}

export function InlineLoadingPill({lang}: {lang: Lang}) {
  return (
    <span
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-1.5 rounded-full border border-line bg-subtle px-2.5 py-0.5 text-xs font-medium text-muted"
    >
      <Icon name="RefreshCw" className="h-3.5 w-3.5 animate-spin text-accent-ink" />
      <span>{dict[lang].header.updating}</span>
    </span>
  );
}

export type StateBoxVariant = 'daily' | 'records' | 'planner' | 'reports';

export function StateBox<T>({
  resource,
  retry,
  lang,
  variant = 'daily',
  emptyText,
  children,
}: {
  resource: Resource<T>;
  retry: () => void;
  lang: Lang;
  variant?: StateBoxVariant;
  emptyText?: string;
  children: (v: T, loading: boolean) => ReactNode;
}) {
  const t = dict[lang];
  if (resource.loading && !resource.data) {
    if (variant === 'planner') {
      return (
        <div className="grid gap-4" role="status" aria-label={t.common.loading}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-3">
              <div className="h-10 w-44 animate-pulse rounded-[10px] bg-control" />
              <div className="h-10 w-56 animate-pulse rounded-[10px] bg-control" />
            </div>
            <div className="flex gap-2">
              <div className="h-10 w-24 animate-pulse rounded-[10px] bg-control" />
              <div className="h-10 w-24 animate-pulse rounded-[10px] bg-control" />
            </div>
          </div>
          <div className="card overflow-hidden">
            <div className="grid grid-cols-8 gap-3 border-b border-line bg-subtle/70 px-4 py-3">
              {[0, 1, 2, 3, 4, 5, 6, 7].map(i => (
                <div key={i} className="h-4 animate-pulse rounded bg-control" />
              ))}
            </div>
            <div className="divide-y divide-line">
              {[0, 1, 2, 3].map(r => (
                <div key={r} className="grid grid-cols-8 items-center gap-3 px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <div className="h-8 w-8 shrink-0 animate-pulse rounded-full bg-control" />
                    <div className="h-3.5 w-20 animate-pulse rounded bg-control" />
                  </div>
                  {[0, 1, 2, 3, 4, 5, 6].map(c => (
                    <div key={c} className="h-14 animate-pulse rounded-[9px] bg-control/80" />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    }

    if (variant === 'records') {
      return (
        <div className="grid gap-4" role="status" aria-label={t.common.loading}>
          <div className="flex flex-wrap gap-3">
            <div className="h-10 w-44 animate-pulse rounded-[10px] bg-control" />
            <div className="h-10 w-40 animate-pulse rounded-[10px] bg-control" />
            <div className="h-10 w-40 animate-pulse rounded-[10px] bg-control" />
          </div>
          <div className="card overflow-hidden">
            <div className="divide-y divide-line">
              {[0, 1, 2, 3, 4, 5].map(i => (
                <div key={i} className="flex items-center justify-between gap-4 px-5 py-3.5">
                  <div className="flex items-center gap-3">
                    <div className="h-8 w-8 animate-pulse rounded-full bg-control" />
                    <div className="grid gap-1.5">
                      <div className="h-3.5 w-28 animate-pulse rounded bg-control" />
                      <div className="h-2.5 w-20 animate-pulse rounded bg-control" />
                    </div>
                  </div>
                  <div className="hidden h-4 w-24 animate-pulse rounded bg-control sm:block" />
                  <div className="h-4 w-16 animate-pulse rounded bg-control" />
                  <div className="h-6 w-24 animate-pulse rounded-md bg-control" />
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    }

    if (variant === 'reports') {
      return (
        <div className="grid gap-5" role="status" aria-label={t.common.loading}>
          <div className="flex flex-wrap gap-3">
            <div className="h-10 w-44 animate-pulse rounded-[10px] bg-control" />
            <div className="h-10 w-40 animate-pulse rounded-[10px] bg-control" />
            <div className="h-10 w-36 animate-pulse rounded-[10px] bg-control" />
          </div>
          <div className="card grid grid-cols-2 overflow-hidden lg:grid-cols-4">
            {[0, 1, 2, 3].map(i => (
              <div key={i} className="grid gap-3 border-line p-4 sm:p-5 lg:border-s lg:first:border-s-0">
                <div className="h-3.5 w-24 animate-pulse rounded bg-control" />
                <div className="h-7 w-20 animate-pulse rounded bg-control" />
              </div>
            ))}
          </div>
          <div className="card h-52 animate-pulse bg-subtle/60 p-5" />
          <div className="card h-56 animate-pulse bg-card" />
        </div>
      );
    }

    return (
      <div className="grid gap-5" role="status" aria-label={t.common.loading}>
        <div className="card grid grid-cols-2 overflow-hidden lg:grid-cols-4">
          {[0, 1, 2, 3].map(i => (
            <div key={i} className="grid gap-3 border-line p-4 sm:p-5 lg:border-s lg:first:border-s-0">
              <div className="flex items-center gap-2">
                <div className="h-4 w-4 animate-pulse rounded bg-control" />
                <div className="h-3.5 w-24 animate-pulse rounded bg-control" />
              </div>
              <div className="h-7 w-20 animate-pulse rounded bg-control" />
            </div>
          ))}
        </div>
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <div className="h-5 w-36 animate-pulse rounded bg-control" />
            <div className="h-8 w-44 animate-pulse rounded-lg bg-control" />
          </div>
          <div className="divide-y divide-line">
            {[0, 1, 2, 3].map(i => (
              <div key={i} className="flex items-center justify-between gap-4 px-5 py-3.5">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 animate-pulse rounded-full bg-control" />
                  <div className="grid gap-1.5">
                    <div className="h-3.5 w-28 animate-pulse rounded bg-control" />
                    <div className="h-2.5 w-16 animate-pulse rounded bg-control" />
                  </div>
                </div>
                <div className="h-6 w-20 animate-pulse rounded-md bg-control" />
                <div className="hidden h-4 flex-1 animate-pulse rounded bg-control sm:block" />
                <div className="h-4 w-12 animate-pulse rounded bg-control" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }
  if (resource.error && !resource.data) {
    return (
      <div role="alert" className="card flex flex-wrap items-center justify-between gap-3 p-5">
        <div className="flex items-center gap-3">
          <span
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg"
            style={{backgroundColor: 'var(--sl-alert-bg)', color: 'var(--sl-alert-text)'}}
          >
            <Icon name="AlertTriangle" className="h-4 w-4" />
          </span>
          <span className="text-sm font-medium" style={{color: 'var(--sl-alert-text)'}}>{resource.error}</span>
        </div>
        <Button onclick={retry}>
          <Icon name="RefreshCw" className="h-4 w-4" />
          {t.common.retry}
        </Button>
      </div>
    );
  }
  return resource.data ? (
    children(resource.data, resource.loading)
  ) : (
    <div className="card grid justify-items-center gap-2 p-10 text-center text-muted">
      <span className="grid h-10 w-10 place-items-center rounded-full bg-subtle text-muted">
        <Icon name="CalendarDays" className="h-5 w-5" />
      </span>
      <p className="text-sm font-medium text-ink">{emptyText ?? t.common.emptyPeriod}</p>
    </div>
  );
}

export function DayPicker({value, onChange, lang}: {value: string; onChange: (next: string) => void; lang: Lang}) {
  const today = cairoDate();
  const t = dict[lang];
  const prevIcon: IconName = lang === 'ar' ? 'ChevronRight' : 'ChevronLeft';
  const nextIcon: IconName = lang === 'ar' ? 'ChevronLeft' : 'ChevronRight';

  return (
    <div className="flex flex-wrap items-center gap-1 rounded-[10px] border border-line bg-card px-1 py-0.5 shadow-2xs">
      {value !== today && (
        <Button variant="link" onclick={() => onChange(today)} className="min-h-8 px-2 text-xs">
          {t.common.today}
        </Button>
      )}
      <button
        type="button"
        aria-label={t.common.previousDay}
        title={t.common.previousDay}
        onClick={() => onChange(move(value, -1))}
        className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-hover hover:text-ink"
      >
        <Icon name={prevIcon} className="h-4 w-4" />
      </button>
      <label className="relative flex min-w-[148px] cursor-pointer flex-row items-center justify-center gap-2 rounded-lg px-2 py-1 text-sm font-semibold text-ink hover:bg-hover focus-within:outline-2 focus-within:outline-accent">
        <Icon name="CalendarDays" className="h-4 w-4 text-accent-ink" />
        <span>{humanDay(value, lang)}</span>
        <input
          aria-label={t.common.attendanceDate}
          type="date"
          value={value}
          onChange={e => e.target.value && onChange(e.target.value)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </label>
      <button
        type="button"
        aria-label={t.common.nextDay}
        title={t.common.nextDay}
        onClick={() => onChange(move(value, 1))}
        className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-hover hover:text-ink"
      >
        <Icon name={nextIcon} className="h-4 w-4" />
      </button>
    </div>
  );
}
