import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { homePathFor } from '../auth/roles';
import { AuthError } from '../auth/types';
import { Logo } from '../brand/Logo';
import { useI18n } from '../i18n/I18nProvider';
import { FallbackNotice } from '../layouts/Banners';
import { LanguageSwitcher } from '../layouts/LanguageSwitcher';
import { AuthField } from './login/AuthField';
import { DemoAccounts } from './login/DemoAccounts';
import { AlertIcon, ArrowIcon, EyeIcon, EyeOffIcon, LockIcon, MailIcon, SpinnerIcon } from './login/icons';

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const POINTS = ['auth.panel.p1', 'auth.panel.p2', 'auth.panel.p3'] as const;

/** Chaque phrase de l'accroche sur sa propre ligne (« Observer intelligemment. Comprendre simplement. … »). */
const sentences = (s: string) => s.split(/(?<=[.!?])\s+/).filter(Boolean);
const delay = (ms: number) => ({ '--d': `${ms}ms` }) as React.CSSProperties;

export function LoginPage() {
  const { user, service } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [caps, setCaps] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [shaking, setShaking] = useState(false);
  const [busy, setBusy] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  if (user) return <Navigate to={homePathFor(user.role)} replace />;

  function validate(): { email?: string; password?: string } {
    const errs: { email?: string; password?: string } = {};
    const e = email.trim();
    if (!e) errs.email = t('auth.error.emailRequired');
    else if (!EMAIL_SHAPE.test(e)) errs.email = t('auth.error.emailInvalid');
    if (!password) errs.password = t('auth.error.passwordRequired');
    return errs;
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    if (busy) return;
    setError(null);
    const errs = validate();
    setFieldErrors(errs);
    if (errs.email || errs.password) {
      setShaking(true);
      (errs.email ? emailRef : passwordRef).current?.focus();
      return;
    }
    setBusy(true);
    try {
      await service.signIn(email.trim(), password);
      // La redirection est faite par le <Navigate> ci-dessus dès que la session est établie : le bouton
      // reste donc en « Connexion… » jusqu'à l'arrivée sur l'espace de l'utilisateur.
      navigate('/', { replace: true });
    } catch (err) {
      const code = err instanceof AuthError ? err.code : 'generic';
      setError(t(`auth.error.${code === 'no_role' ? 'noRole' : code}`));
      setShaking(true);
      setBusy(false);
      passwordRef.current?.select();
    }
  }

  const clearField = (k: 'email' | 'password') => { setFieldErrors((f) => ({ ...f, [k]: undefined })); setError(null); };
  const trackCaps = (e: KeyboardEvent) => setCaps(e.getModifierState?.('CapsLock') ?? false);
  const lines = sentences(t('app.tagline'));

  return (
    <div className="flex min-h-full flex-col bg-mist">
      <FallbackNotice />
      <div className="relative flex flex-1 flex-col lg:flex-row">
        <div className="absolute right-4 top-4 z-20 sm:right-8 sm:top-6"><LanguageSwitcher /></div>
        {/* Panneau visuel (grands écrans) */}
        <aside className="relative hidden overflow-hidden bg-forest-950 text-cream lg:flex lg:w-[54%] xl:w-[58%]">
          <img src={`${import.meta.env.BASE_URL}ia/landing/hero.webp`} alt="" decoding="async" fetchPriority="high" className="anim-fade absolute inset-0 h-full w-full object-cover" />
          <div aria-hidden="true" className="absolute inset-0 bg-linear-to-t from-forest-950 via-forest-950/55 to-forest-950/25" />
          <div className="relative z-10 flex w-full flex-col justify-between p-10 xl:p-14">
            <div className="anim-rise"><Logo light size={48} /></div>
            <div>
              <p className="anim-rise font-display text-4xl font-semibold leading-[1.1] tracking-tight xl:text-5xl" style={delay(150)}>
                {lines.map((l, i) => (
                  <span key={i} className={`block ${i === lines.length - 1 ? 'text-leaf-100' : ''}`}>{l}</span>
                ))}
              </p>
              <ul className="mt-8 space-y-3 text-base text-cream/90">
                {POINTS.map((k, i) => (
                  <li key={k} className="anim-rise flex items-center gap-3" style={delay(350 + i * 120)}>
                    <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-clay" />
                    {t(k)}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </aside>

        {/* Bandeau visuel (téléphone et tablette) */}
        <header className="relative h-44 shrink-0 overflow-hidden rounded-b-[2rem] bg-forest-950 sm:h-52 lg:hidden">
          <img src={`${import.meta.env.BASE_URL}ia/landing/hero.webp`} alt="" decoding="async" className="anim-fade absolute inset-0 h-full w-full object-cover" />
          <div aria-hidden="true" className="absolute inset-0 bg-linear-to-t from-forest-950/90 to-forest-950/20" />
          <div className="anim-rise absolute bottom-5 left-5"><Logo light size={44} /></div>
        </header>

        {/* Formulaire */}
        <main className="relative flex flex-1 flex-col px-5 pb-10 pt-6 sm:px-10 lg:justify-center lg:px-12">
          <div className="mx-auto w-full max-w-md lg:py-10">
            <div className="anim-rise" style={delay(80)}>
              <h1 className="font-display text-4xl font-semibold tracking-tight text-forest-950 sm:text-5xl">{t('auth.title')}</h1>
              <p className="mt-2 text-base text-forest-700">{t('auth.subtitle')}</p>
            </div>

            <form onSubmit={(e) => void submit(e)} noValidate className="mt-8 space-y-5" aria-busy={busy}>
              <div className={`space-y-5 ${shaking ? 'anim-shake' : ''}`} onAnimationEnd={(e) => { if (e.target === e.currentTarget) setShaking(false); }}>
                <div className="anim-rise" style={delay(160)}>
                  <AuthField
                    id="login-email" label={t('auth.email')} icon={<MailIcon />} error={fieldErrors.email}
                    type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false}
                    placeholder={t('auth.email.placeholder')} value={email} inputRef={emailRef}
                    onChange={(e) => { setEmail(e.target.value); clearField('email'); }}
                  />
                </div>
                <div className="anim-rise" style={delay(230)}>
                  <AuthField
                    id="login-password" label={t('auth.password')} icon={<LockIcon />} error={fieldErrors.password}
                    hint={caps ? t('auth.capsLock') : null}
                    type={show ? 'text' : 'password'} autoComplete="current-password" autoCapitalize="none" spellCheck={false}
                    value={password} inputRef={passwordRef}
                    onChange={(e) => { setPassword(e.target.value); clearField('password'); }}
                    onKeyDown={trackCaps} onKeyUp={trackCaps} onBlur={() => setCaps(false)}
                    trailing={
                      <button
                        type="button" onClick={() => setShow((s) => !s)} aria-pressed={show}
                        aria-label={t(show ? 'auth.password.hide' : 'auth.password.show')}
                        className="flex size-10 items-center justify-center rounded-lg text-forest-700 transition hover:bg-leaf-100 hover:text-forest-900"
                      >
                        {show ? <EyeOffIcon /> : <EyeIcon />}
                      </button>
                    }
                  />
                </div>
              </div>

              <div aria-live="polite">
                {error && (
                  <p role="alert" className="anim-rise flex items-start gap-2 rounded-xl border border-critical/25 bg-red-50 p-3.5 text-sm font-medium text-critical">
                    <span className="mt-0.5 shrink-0"><AlertIcon /></span>
                    <span>{error}</span>
                  </p>
                )}
              </div>

              <div className="anim-rise" style={delay(300)}>
                <button
                  type="submit" disabled={busy}
                  className="group flex min-h-14 w-full items-center justify-center gap-2.5 rounded-xl bg-forest-800 text-base font-bold text-cream shadow-sm transition hover:bg-forest-700 motion-safe:hover:-translate-y-px motion-safe:active:translate-y-0 motion-safe:active:scale-[0.99] disabled:cursor-wait disabled:bg-forest-700"
                >
                  {busy ? <><SpinnerIcon />{t('auth.submitting')}</> : <>{t('auth.submit')}<span className="transition-transform motion-safe:group-hover:translate-x-1"><ArrowIcon /></span></>}
                </button>
              </div>
            </form>

            {service.mode === 'demo' && (
              <div className="anim-rise mt-8" style={delay(380)}>
                <DemoAccounts selectedEmail={email} onPick={(e, p) => { setEmail(e); setPassword(p); setFieldErrors({}); setError(null); }} />
              </div>
            )}

            <p className="anim-rise mt-8 text-center" style={delay(430)}>
              <Link to="/demo" className="inline-flex min-h-11 items-center rounded-lg px-2 font-bold text-forest-800 underline underline-offset-4 hover:text-forest-700">{t('demo.loginLink')}</Link>
            </p>

            <p className="anim-rise mt-2 text-center text-sm text-forest-700" style={delay(450)}>{t('auth.help')}</p>
          </div>
        </main>
      </div>
    </div>
  );
}
