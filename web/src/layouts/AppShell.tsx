import { Link, Outlet } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { homePathFor } from '../auth/roles';
import { Logo } from '../brand/Logo';
import { useI18n } from '../i18n/I18nProvider';
import { FallbackNotice } from './Banners';
import { LanguageSwitcher } from './LanguageSwitcher';
import { BottomNav, SideNav, useSidebarCollapsed } from './NavFrame';
import { navFor } from './navItems';
import { UserMenu } from './UserMenu';

/**
 * Coque commune à tous les espaces : menu latéral repliable (écrans larges) ou barre du bas (téléphone), en-tête
 * discret, lien d'évitement. Le menu dépend du RÔLE de l'utilisateur, pas de la page : il reste présent même sur les
 * pages d'erreur, donc aucune impasse de navigation. Le technicien n'a pas de menu : le logo reste dans l'en-tête.
 */
export function AppShell() {
  const { user } = useAuth();
  const { t } = useI18n();
  const [collapsed, toggle] = useSidebarCollapsed();
  const items = user ? navFor(user.role) : null;
  const navLabel = t('nav.main');
  const home = user ? homePathFor(user.role) : '/login';
  return (
    <div className="flex min-h-full">
      <a href="#main" onClick={(e) => { e.preventDefault(); const m = document.getElementById('main'); m?.focus(); m?.scrollIntoView(); }}
        className="sr-only z-50 rounded-lg bg-white px-4 py-2 font-semibold text-forest-900 shadow-lg focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        {t('common.skip')}
      </a>
      {items && <SideNav items={items} label={navLabel} homeTo={home} collapsed={collapsed} onToggle={toggle} />}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="print:hidden"><FallbackNotice /></div>
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-bark-700/15 bg-sand/90 px-4 backdrop-blur sm:px-6 xl:px-10 print:hidden">
          <div className="flex min-w-0 items-center gap-3">
            <Link to={home} aria-label={`AgriLYNX — ${t('nav.home')}`} className={`rounded-lg ${items ? 'md:hidden' : ''}`}><Logo size={34} /></Link>
            {user && (
              <p className="hidden min-w-0 items-center gap-2 truncate text-sm text-forest-700 md:flex">
                <span className="font-semibold text-forest-900">{t(`role.${user.role}`)}</span>
                {user.farmName && <><span aria-hidden="true">·</span><span className="truncate">{user.farmName}</span></>}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <UserMenu />
          </div>
        </header>
        <main id="main" tabIndex={-1} className={`mx-auto w-full max-w-[1600px] min-w-0 flex-1 p-4 focus:outline-none sm:p-6 xl:px-10 xl:py-8 ${items ? 'pb-24 md:pb-8' : ''}`}>
          <Outlet />
        </main>
      </div>
      {items && <BottomNav items={items} label={navLabel} />}
    </div>
  );
}
