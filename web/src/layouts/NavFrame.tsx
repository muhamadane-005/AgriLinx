import { useCallback, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { LogoMark } from '../brand/Logo';
import { useI18n } from '../i18n/I18nProvider';
import { PanelIcon } from '../ui/icons';
import type { NavItem } from './navItems';

const iconBox = 'flex size-6 shrink-0 items-center justify-center';
const STORAGE_KEY = 'agrilynx.nav.collapsed';

/** Préférence « menu réduit » : mémorisée sur l'appareil, jamais bloquante si le stockage est indisponible. */
export function useSidebarCollapsed(): [boolean, () => void] {
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(STORAGE_KEY) === '1'; } catch { return false; }
  });
  const toggle = useCallback(() => setCollapsed((c) => {
    const next = !c;
    try { localStorage.setItem(STORAGE_KEY, next ? '1' : '0'); } catch { /* préférence non mémorisée */ }
    return next;
  }), []);
  return [collapsed, toggle];
}

/**
 * Menu latéral des écrans larges (≥ 768 px). De 768 à 1023 px il reste réduit à ses icônes pour laisser la place au
 * contenu ; à partir de 1024 px il est déployé, sauf si l'utilisateur l'a réduit. Les libellés restent lisibles par
 * les lecteurs d'écran même lorsque le menu est réduit.
 */
export function SideNav({ items, label, homeTo, collapsed, onToggle }: {
  items: NavItem[]; label: string; homeTo: string; collapsed: boolean; onToggle: () => void;
}) {
  const { t } = useI18n();
  const hide = collapsed ? 'sr-only' : 'max-lg:sr-only';
  const hideBlock = collapsed ? 'hidden' : 'max-lg:hidden';
  const groups = items.reduce<{ key: string; items: NavItem[] }[]>((acc, it) => {
    const last = acc[acc.length - 1];
    if (last && last.key === it.group) last.items.push(it); else acc.push({ key: it.group, items: [it] });
    return acc;
  }, []);
  return (
    <aside className={`sticky top-0 hidden h-dvh shrink-0 flex-col bg-forest-950 text-cream transition-[width] duration-200 ease-out md:flex w-[4.5rem] print:hidden ${collapsed ? '' : 'lg:w-64'}`}>
      <div className={`flex h-16 shrink-0 items-center border-b border-white/10 ${collapsed ? 'justify-center' : 'justify-center lg:justify-start lg:px-5'}`}>
        <Link to={homeTo} aria-label={`AgriLYNX — ${t('nav.home')}`} className="flex min-h-10 min-w-10 items-center justify-center gap-2.5 rounded-lg">
          <LogoMark size={34} />
          <span className={`text-xl font-extrabold tracking-tight ${hideBlock}`}>Agri<span className="text-alert">LYNX</span></span>
        </Link>
      </div>
      <nav aria-label={label} className="scroll-contain min-h-0 flex-1 overflow-y-auto px-3 py-4">
        {groups.map((g, gi) => (
          <div key={g.key} className={gi > 0 ? 'mt-5' : ''}>
            <p className={`mb-1.5 px-3 text-[0.68rem] font-bold uppercase tracking-[0.12em] text-cream/50 ${hideBlock}`}>{t(g.key)}</p>
            {gi > 0 && <div aria-hidden="true" className={`mx-3 mb-3 border-t border-white/10 ${collapsed ? '' : 'lg:hidden'}`} />}
            <ul className="space-y-0.5">
              {g.items.map(({ to, label: key, icon: Icon, end }) => (
                <li key={to}>
                  <NavLink to={to} end={end} title={t(key)}
                    className={({ isActive }) => `group relative flex min-h-11 items-center gap-3 rounded-lg px-3 text-[0.93rem] font-semibold transition-colors ${collapsed ? 'justify-center' : 'max-lg:justify-center'} ${
                      isActive
                        ? 'bg-white/[0.13] text-white before:absolute before:inset-y-2 before:-left-3 before:w-1 before:rounded-r before:bg-clay'
                        : 'text-cream/75 hover:bg-white/[0.07] hover:text-white'}`}>
                    <span className={`${iconBox} transition-transform motion-safe:group-hover:scale-110`}><Icon /></span>
                    <span className={`truncate ${hide}`}>{t(key)}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="hidden shrink-0 border-t border-white/10 p-3 lg:block">
        <button type="button" onClick={onToggle} title={t(collapsed ? 'nav.expand' : 'nav.collapse')}
          aria-label={t(collapsed ? 'nav.expand' : 'nav.collapse')}
          className={`flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-semibold text-cream/70 transition-colors hover:bg-white/[0.07] hover:text-white ${collapsed ? 'justify-center' : ''}`}>
          <span className={`${iconBox} transition-transform duration-200 ${collapsed ? 'rotate-180' : ''}`}><PanelIcon /></span>
          {!collapsed && <span>{t('nav.collapse')}</span>}
        </button>
      </div>
    </aside>
  );
}

/** Barre de navigation du téléphone : cinq entrées au plus, toutes visibles sans défilement. */
export function BottomNav({ items, label }: { items: NavItem[]; label: string }) {
  const { t } = useI18n();
  const primary = items.filter((i) => i.primary).slice(0, 5);
  return (
    <nav aria-label={label} className="fixed inset-x-0 bottom-0 z-30 border-t border-forest-900/10 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden print:hidden">
      <ul className="mx-auto flex max-w-xl">
        {primary.map(({ to, label: key, icon: Icon, end }) => (
          <li key={to} className="min-w-0 flex-1">
            <NavLink to={to} end={end}
              className={({ isActive }) => `relative flex min-h-16 flex-col items-center justify-center gap-0.5 px-1 text-[0.7rem] font-semibold leading-tight transition ${isActive ? 'text-forest-800 before:absolute before:inset-x-4 before:top-0 before:h-0.5 before:rounded-b before:bg-clay' : 'text-forest-700 hover:bg-leaf-100/50'}`}>
              {({ isActive }) => (
                <>
                  <span className={`${iconBox} ${isActive ? 'text-forest-800' : ''}`}><Icon /></span>
                  <span className="max-w-full truncate">{t(key)}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
