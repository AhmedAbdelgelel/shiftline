import {type Lang, type Profile} from '../../shared/client';
import {Avatar} from './components';
import {dict} from './i18n';
import {BrandLogo, Icon, type IconName} from './icons';

const navIcons: IconName[] = ['LayoutDashboard', 'ListChecks', 'CalendarDays', 'ChartNoAxesCombined'];

type SidebarProps = {
  lang: Lang;
  profile: Profile;
  screen: number;
  pendingCount: number;
  onNavigate: (index: number) => void;
  onSignOut: () => void;
};

export function Sidebar({lang, profile, screen, pendingCount, onNavigate, onSignOut}: SidebarProps) {
  const t = dict[lang];
  const badgeText = pendingCount > 99 ? '99+' : String(pendingCount);

  return (
    <aside className="sticky top-0 z-30 flex items-center gap-2 border-b border-line bg-card px-3 py-2 text-ink md:h-dvh md:flex-col md:items-stretch md:gap-1.5 md:border-b-0 md:border-e md:px-2.5 md:py-5 xl:px-4 xl:py-5">
      <div className="flex shrink-0 items-center md:hidden">
        <BrandLogo lang={lang} compact />
      </div>
      <div className="hidden md:mb-6 md:flex md:items-center md:justify-center xl:hidden">
        <BrandLogo lang={lang} compact />
      </div>
      <div className="hidden xl:mb-6 xl:flex xl:items-center xl:justify-start xl:px-2">
        <BrandLogo lang={lang} />
      </div>

      <span className="hidden px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted/85 xl:block">
        {t.workspace}
      </span>

      <nav className="no-scrollbar flex flex-1 gap-1 overflow-x-auto md:flex-none md:flex-col md:items-center md:gap-1.5 md:overflow-visible xl:items-stretch">
        {t.screens.map((label, index) => {
          const active = screen === index;
          return (
            <button
              key={label}
              type="button"
              aria-current={active ? 'page' : undefined}
              aria-label={label}
              title={label}
              onClick={() => onNavigate(index)}
              className={`relative flex h-10 shrink-0 items-center justify-center gap-2 rounded-[10px] px-2.5 text-xs transition-colors md:w-10 md:px-0 xl:w-full xl:justify-start xl:gap-2.5 xl:px-3 xl:text-[13.5px] ${
                active
                  ? 'bg-pale/70 font-semibold text-ink ring-1 ring-accent/20'
                  : 'font-medium text-muted hover:bg-hover/70 hover:text-ink'
              }`}
            >
              {active && (
                <span className="hidden xl:block xl:absolute xl:start-0 xl:top-2 xl:bottom-2 xl:w-[3px] xl:rounded-full xl:bg-accent-ink" />
              )}
              <Icon
                name={navIcons[index]}
                className={`h-[18px] w-[18px] shrink-0 ${active ? 'text-accent-ink' : ''}`}
              />
              <span className="min-w-0 truncate whitespace-nowrap text-start md:hidden xl:block xl:flex-1">
                {label}
              </span>
              {index === 1 && pendingCount > 0 && (
                <>
                  <span className="hidden md:absolute md:end-1.5 md:top-1.5 md:block md:h-2 md:w-2 md:rounded-full md:bg-[#d97706] md:ring-2 md:ring-card dark:md:bg-[#f5b841] xl:hidden" />
                  <strong
                    className={`inline-flex shrink-0 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-3.5 tabular-nums md:hidden xl:inline-flex xl:px-2 xl:text-[11px] xl:leading-4 ${
                      active
                        ? 'bg-accent text-white'
                        : 'bg-[#fef4e4] text-[#a85609] dark:bg-[#2b1d0a] dark:text-[#f5b841]'
                    }`}
                  >
                    {badgeText}
                  </strong>
                </>
              )}
            </button>
          );
        })}
      </nav>

      <div className="hidden md:block md:flex-1" />

      <div className="flex items-center md:flex-col md:items-stretch xl:border-t xl:border-line xl:pt-4">
        <div className="hidden md:flex md:justify-center xl:justify-start xl:rounded-[12px] xl:border xl:border-line xl:bg-subtle/60 xl:p-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar name={profile.name} id={profile.id} size="sm" />
            <div className="hidden min-w-0 xl:block">
              <b className="block truncate text-[13.5px] font-semibold text-ink">{profile.name}</b>
              <small className="block truncate text-xs text-muted">{t.teamManager}</small>
            </div>
          </div>
        </div>

        <button
          type="button"
          title={t.auth.signOut}
          aria-label={t.auth.signOut}
          onClick={onSignOut}
          className="flex h-10 shrink-0 items-center justify-center gap-2.5 rounded-[10px] px-2.5 text-sm font-medium text-muted transition-colors hover:bg-hover hover:text-ink md:mx-auto md:mt-2 md:w-10 md:px-0 xl:mx-0 xl:w-full xl:justify-start xl:px-3"
        >
          <Icon name="LogOut" className="h-[18px] w-[18px] shrink-0" />
          <span className="hidden xl:inline">{t.auth.signOut}</span>
        </button>
      </div>
    </aside>
  );
}
