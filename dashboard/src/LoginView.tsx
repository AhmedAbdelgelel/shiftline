import {type FormEvent, type ReactNode} from 'react';
import {type Lang} from '../../shared/client';
import {Button} from './components';
import {dict} from './i18n';
import {BrandLogo, Icon} from './icons';

type LoginViewProps = {
  lang: Lang;
  busy: boolean;
  showPwd: boolean;
  emailErr: string;
  pwdErr: string;
  loginError: string;
  themeButton: ReactNode;
  langSwitcher: ReactNode;
  onTogglePwd: () => void;
  onClearEmailErr: () => void;
  onClearPwdErr: () => void;
  onClearLoginErr: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

export function LoginView({
  lang,
  busy,
  showPwd,
  emailErr,
  pwdErr,
  loginError,
  themeButton,
  langSwitcher,
  onTogglePwd,
  onClearEmailErr,
  onClearPwdErr,
  onClearLoginErr,
  onSubmit,
}: LoginViewProps) {
  const t = dict[lang];

  return (
    <div className="manager-auth flex min-h-dvh flex-col">
      <header className="flex h-15 items-center justify-between gap-2 border-b border-line bg-card px-4 sm:px-7">
        <BrandLogo lang={lang} />
        <div className="flex shrink-0 items-center gap-2">
          {themeButton}
          {langSwitcher}
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center px-4 py-8">
        <form onSubmit={onSubmit} noValidate className="card grid w-full gap-4 p-7 sm:p-8">
          <div>
            <span className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-line bg-pale px-2.5 py-1 text-[11px] font-semibold tracking-wide text-pale-ink">
              <Icon name="Building2" className="h-3.5 w-3.5" />
              {t.auth.portalBadge}
            </span>
            <h1 className="text-[23px] font-bold tracking-[-0.025em] text-ink">{t.auth.title}</h1>
            <p className="mt-1 text-sm text-muted">{t.auth.subtitle}</p>
          </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="mgr-email">{t.auth.email}</label>
          <input
            id="mgr-email"
            dir="ltr"
            name="email"
            type="email"
            placeholder={t.auth.emailPlaceholder}
            required
            autoComplete="email"
            aria-invalid={!!emailErr}
            aria-describedby={emailErr ? 'manager-email-error' : undefined}
            onChange={() => {
              if (emailErr) onClearEmailErr();
              if (loginError) onClearLoginErr();
            }}
            className={emailErr ? 'border-red-500' : ''}
          />
          {emailErr ? (
            <p id="manager-email-error" role="alert" className="text-xs font-medium" style={{color: 'var(--sl-alert-text)'}}>
              {emailErr}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="mgr-password">{t.auth.password}</label>
          <div className="relative" dir="ltr">
            <input
              id="mgr-password"
              dir="ltr"
              name="password"
              type={showPwd ? 'text' : 'password'}
              placeholder={t.auth.passwordPlaceholder}
              required
              minLength={8}
              autoComplete="current-password"
              aria-invalid={!!pwdErr}
              aria-describedby={pwdErr ? 'manager-password-error' : undefined}
              onChange={() => {
                if (pwdErr) onClearPwdErr();
                if (loginError) onClearLoginErr();
              }}
              className={`pr-11 ${pwdErr ? 'border-red-500' : ''}`.trim()}
            />
            <button
              type="button"
              onClick={onTogglePwd}
              aria-label={showPwd ? t.auth.hidePassword : t.auth.showPassword}
              title={showPwd ? t.auth.hidePassword : t.auth.showPassword}
              className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-hover hover:text-ink"
            >
              <Icon name={showPwd ? 'EyeOff' : 'Eye'} className="h-4 w-4" />
            </button>
          </div>
          {pwdErr ? (
            <p id="manager-password-error" role="alert" className="text-xs font-medium" style={{color: 'var(--sl-alert-text)'}}>
              {pwdErr}
            </p>
          ) : null}
        </div>

        {loginError && (
          <p
            role="alert"
            className="rounded-[11px] px-3.5 py-2.5 text-sm"
            style={{backgroundColor: 'var(--sl-alert-bg)', color: 'var(--sl-alert-text)'}}
          >
            {loginError}
          </p>
        )}

        <Button type="submit" variant="primary" disabled={busy} className="mt-1 min-h-12 w-full">
          {busy ? t.auth.submitting : t.auth.submit}
        </Button>
      </form>
      </main>
    </div>
  );
}
