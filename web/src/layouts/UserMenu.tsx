import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { useI18n } from '../i18n/I18nProvider';
import { ChevronDownIcon, LogoutIcon, PlayIcon } from '../ui/icons';
import { Badge } from '../ui/kit';
import { navFor } from './navItems';

const initials = (name: string) =>
  name.replace(/\(.*?\)/g, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';

/** Menu du compte : identité, rubriques secondaires, déconnexion. Échap, clic extérieur et sortie du focus le ferment. */
export function UserMenu() {
  const { user, service } = useAuth();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const { pathname } = useLocation();

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  if (!user) return null;
  // La démonstration 3D est accessible à tous les rôles, y compris au technicien qui n'a pas de menu latéral.
  const secondary = [...(navFor(user.role) ?? []).filter((i) => !i.primary), { to: '/demo', label: 'demo.link', icon: PlayIcon }];

  return (
    <div ref={root} className="relative"
      onKeyDown={(e) => { if (e.key === 'Escape' && open) { setOpen(false); button.current?.focus(); } }}
      onBlur={(e) => { if (open && !root.current?.contains(e.relatedTarget as Node | null)) setOpen(false); }}>
      <button ref={button} type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((o) => !o)}
        aria-label={`${t('menu.account')} : ${user.displayName}`}
        className="flex min-h-11 items-center gap-2 rounded-xl border border-forest-900/10 bg-white py-1 pl-1 pr-2 text-forest-900 transition hover:border-forest-700/40 hover:bg-leaf-100/50 lg:min-h-10">
        <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-lg bg-forest-800 text-xs font-extrabold text-cream">{initials(user.displayName)}</span>
        <span className="hidden max-w-40 truncate text-sm font-semibold sm:inline">{user.displayName}</span>
        <ChevronDownIcon />
      </button>
      {open && (
        <div id={panelId} className="anim-pop absolute right-0 z-40 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl bg-white p-2 text-forest-900 shadow-xl ring-1 ring-forest-900/10">
          <div className="px-3 py-2">
            <p className="font-bold">{user.displayName}</p>
            <p className="break-all text-sm text-forest-700">{user.email}</p>
            <p className="mt-1.5"><Badge tone="bg-leaf-100 text-forest-800">{t(`role.${user.role}`)}</Badge></p>
            {user.farmName && <p className="mt-1 text-sm">{user.farmName}</p>}
          </div>
          <ul className="border-t border-earth-300/70 py-1">
              {secondary.map(({ to, label, icon: Icon }) => (
                <li key={to}>
                  <Link to={to} className="flex min-h-11 items-center gap-3 rounded-xl px-3 font-semibold hover:bg-leaf-100"><Icon />{t(label)}</Link>
                </li>
              ))}
          </ul>
          <div className="border-t border-earth-300/70 pt-1">
            <button type="button" onClick={() => void service.signOut()} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 font-semibold text-critical hover:bg-red-50">
              <LogoutIcon />{t('auth.logout')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
