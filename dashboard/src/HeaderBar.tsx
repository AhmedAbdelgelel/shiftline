import {type ReactNode, type RefObject} from 'react';
import {shortTime, type Entry, type Lang} from '../../shared/client';
import {Button} from './components';
import {dict} from './i18n';
import {Icon} from './icons';

export type LiveAlert = {
  id: string;
  text: string;
  time: string;
  entryId?: string;
};

type HeaderBarProps = {
  lang: Lang;
  anyLoading: boolean;
  notifOpen: boolean;
  notifRef: RefObject<HTMLDivElement | null>;
  liveAlerts: LiveAlert[];
  pendingCount: number;
  pendingEntries: Entry[];
  breakWarnings: Entry[];
  dayItems: Entry[];
  employeeName: (id: string) => string;
  themeButton: ReactNode;
  langSwitcher: ReactNode;
  onToggleNotif: () => void;
  onClearAlerts: () => void;
  onOpenEntry: (entry: Entry) => void;
  onGoHomeFromAlert: () => void;
  onReload: () => void;
};

export function HeaderBar({
  lang,
  anyLoading,
  notifOpen,
  notifRef,
  liveAlerts,
  pendingCount,
  pendingEntries,
  breakWarnings,
  dayItems,
  employeeName,
  themeButton,
  langSwitcher,
  onToggleNotif,
  onClearAlerts,
  onOpenEntry,
  onGoHomeFromAlert,
  onReload,
}: HeaderBarProps) {
  const t = dict[lang];
  const totalNotifications = liveAlerts.length + pendingCount + breakWarnings.length;

  return (
    <header className="relative z-20 flex min-h-14 flex-wrap items-center justify-between gap-2 border-b border-line bg-card px-4 py-2 sm:px-6 md:sticky md:top-0 md:h-15 md:flex-nowrap md:bg-card/95 md:py-0 md:backdrop-blur-sm">
      <div className="flex min-w-0 items-center gap-2 text-sm">
        <Icon name="Building2" className="h-[17px] w-[17px] shrink-0 text-accent-ink" />
        <b className="truncate font-semibold text-ink">{t.companyName}</b>
        <small className="hidden shrink-0 text-xs text-muted sm:inline">· {t.companyCity}</small>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            aria-label={t.header.notifications}
            aria-expanded={notifOpen}
            aria-haspopup="dialog"
            title={t.header.notifications}
            onClick={onToggleNotif}
            className={`relative grid h-9 w-9 place-items-center rounded-[10px] border border-line bg-card transition-colors hover:bg-hover ${
              notifOpen ? 'border-accent bg-pale text-accent-ink' : 'text-muted hover:text-ink'
            }`}
          >
            <Icon name="Bell" className="h-[17px] w-[17px]" />
            {totalNotifications > 0 && (
              <span className="absolute -end-1 -top-1 grid min-h-[18px] min-w-[18px] place-items-center rounded-full bg-accent px-1 text-[10px] font-bold leading-none tabular-nums text-white ring-2 ring-card">
                {totalNotifications > 99 ? '99+' : totalNotifications}
              </span>
            )}
          </button>

          {notifOpen && (
            <div
              role="dialog"
              aria-label={t.header.notifications}
              className="card fixed inset-x-3 top-28 z-40 overflow-hidden bg-card shadow-xl sm:inset-x-auto sm:end-6 md:absolute md:end-0 md:top-11 md:w-[350px]"
            >
              <div className="flex items-center justify-between border-b border-line px-4 py-3">
                <b className="text-sm font-bold text-ink">{t.header.notifications}</b>
                {liveAlerts.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearAlerts}
                    className="text-xs font-semibold text-accent hover:underline"
                  >
                    {t.header.clearAlerts}
                  </button>
                )}
              </div>

              <div className="max-h-[360px] divide-y divide-line overflow-y-auto">
                {liveAlerts.length > 0 && (
                  <div className="p-3">
                    <p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
                      {t.header.liveEvents}
                    </p>
                    <div className="grid gap-1.5">
                      {liveAlerts.map(alert => {
                        const matched = alert.entryId
                          ? dayItems.find(item => item.id === alert.entryId) ??
                            pendingEntries.find(item => item.id === alert.entryId)
                          : undefined;
                        return (
                          <button
                            key={alert.id}
                            type="button"
                            onClick={() => {
                              if (matched) onOpenEntry(matched);
                              else onGoHomeFromAlert();
                            }}
                            className="flex w-full items-center justify-between gap-2 rounded-lg bg-pale/60 px-2.5 py-2 text-start text-xs hover:bg-pale"
                          >
                            <span className="font-semibold text-ink">{alert.text}</span>
                            <bdi className="shrink-0 text-[11px] text-muted">{alert.time}</bdi>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {pendingEntries.length > 0 && (
                  <div className="p-3">
                    <p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
                      {t.header.pendingReviews} ({pendingCount})
                    </p>
                    <div className="grid gap-1.5">
                      {pendingEntries.map(entry => (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() => onOpenEntry(entry)}
                          className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-start text-xs transition-colors hover:bg-hover"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-ink">{employeeName(entry.user_id)}</div>
                            <div className="truncate text-[11px] text-muted">
                              {t.header.pendingAlertDesc(shortTime(entry.clock_out))}
                            </div>
                          </div>
                          <span className="shrink-0 font-semibold text-accent-ink">{t.header.review}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {breakWarnings.length > 0 && (
                  <div className="p-3">
                    <p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
                      {t.header.breakAlerts}
                    </p>
                    <div className="grid gap-1.5">
                      {breakWarnings.map(entry => (
                        <button
                          key={`brk-${entry.id}`}
                          type="button"
                          onClick={() => onOpenEntry(entry)}
                          className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-start text-xs transition-colors hover:bg-hover"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <Icon name="AlertTriangle" className="h-4 w-4 shrink-0 text-[#d97706]" />
                            <div className="min-w-0">
                              <div className="truncate font-semibold text-ink">{employeeName(entry.user_id)}</div>
                              <div className="truncate text-[11px] text-muted">{t.header.breakAlertDesc}</div>
                            </div>
                          </div>
                          <span className="shrink-0 font-semibold text-accent-ink">{t.header.review}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {totalNotifications === 0 && (
                  <p className="px-4 py-8 text-center text-xs text-muted">{t.header.noNotifications}</p>
                )}
              </div>
            </div>
          )}
        </div>

        {themeButton}
        {langSwitcher}

        <Button onclick={onReload} className="min-h-9 px-2.5 text-xs sm:px-3 sm:text-sm" ariaLabel={t.header.refresh}>
          <Icon name="RefreshCw" className={`h-4 w-4 ${anyLoading ? 'animate-spin text-accent-ink' : ''}`} />
          <span className="hidden sm:inline">{t.header.refresh}</span>
        </Button>
      </div>
    </header>
  );
}
