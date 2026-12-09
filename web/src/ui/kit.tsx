import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../data/types';
import { useI18n } from '../i18n/I18nProvider';
import { ChevronRightIcon, SpinnerIcon } from './icons';

/* ------------------------------------------------------------------ *
 * Système de design AgriLYNX : classes partagées + petits composants.
 * Tout écran doit s'appuyer sur ces éléments plutôt que de recréer ses styles.
 * ------------------------------------------------------------------ */

/** Champ de saisie : hauteur tactile, focus vert net, état d'erreur via aria-invalid. */
export const inputCls =
  'mt-1 block min-h-11 w-full rounded-lg border border-forest-900/20 bg-white px-3 text-base text-forest-950 transition placeholder:text-forest-700/60 hover:border-forest-700/60 focus:border-forest-700 focus:outline-none focus:ring-4 focus:ring-leaf-500/20 aria-[invalid=true]:border-critical disabled:bg-stone-100 disabled:text-stone-500 lg:min-h-10 lg:text-[0.95rem]';

const btnBase =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 font-semibold transition motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 lg:min-h-10 lg:text-[0.95rem]';
export const btnPrimary = `${btnBase} bg-forest-800 text-white shadow-sm hover:bg-forest-700 hover:shadow-md`;
export const btnSecondary = `${btnBase} border border-forest-900/25 bg-white text-forest-800 hover:border-forest-700/60 hover:bg-leaf-100/70`;
export const btnDanger = `${btnBase} border border-critical/60 bg-white text-critical hover:border-critical hover:bg-red-50`;
export const btnDangerSolid = `${btnBase} bg-critical text-white shadow-sm hover:bg-red-800`;
/** À ajouter à un bouton pour une version compacte (actions de tableau) ; reste tactile (40 px) sur téléphone. */
export const btnSm = '!min-h-10 !px-3 !text-sm whitespace-nowrap lg:!min-h-9';

/** Carte standard et carte de formulaire. */
export const card = 'rounded-2xl bg-white p-4 shadow-card ring-1 ring-forest-900/10 sm:p-5';
/** Carte cliquable (sans `display` : à combiner avec block, flex ou grid). */
export const cardInteractive = `${card} transition duration-150 hover:shadow-lift hover:ring-forest-700/30 motion-safe:hover:-translate-y-0.5`;
export const cardLink = `${cardInteractive} block`;
export const formCard = `${card} mb-5 grid max-w-5xl gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3 lg:p-6`;
export const sectionTitle = 'text-lg font-bold text-forest-900';
/** Barre de recherche / filtres au-dessus d'une liste. */
export const toolbar = 'mb-4 flex flex-wrap items-end gap-3';

export function PageHeader({ title, action, description, crumbs }: {
  title: string; action?: ReactNode; description?: ReactNode; crumbs?: Crumb[];
}) {
  return (
    <div className="mb-6 lg:mb-7">
      {crumbs && crumbs.length > 0 && <Breadcrumbs crumbs={crumbs} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <span aria-hidden="true" className="mb-2 block h-1 w-10 rounded-full bg-clay" />
          <h1 className="font-display text-3xl font-semibold tracking-tight text-forest-900 lg:text-4xl">{title}</h1>
          {description && <p className="mt-1 text-forest-700">{description}</p>}
        </div>
        {action}
      </div>
    </div>
  );
}

export interface Crumb { label: string; to?: string }

/** Fil d'Ariane : la dernière entrée est la page courante. */
export function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }) {
  const { t } = useI18n();
  return (
    <nav aria-label={t('common.breadcrumb')} className="mb-2 print:hidden">
      <ol className="flex flex-wrap items-center gap-1 text-sm text-forest-700">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li key={`${c.label}-${i}`} className="flex items-center gap-1">
              {c.to && !last
                ? <Link to={c.to} className="inline-flex min-h-11 items-center rounded px-1 font-medium lg:min-h-9 underline-offset-2 hover:underline">{c.label}</Link>
                : <span aria-current={last ? 'page' : undefined} className={last ? 'font-semibold text-forest-900' : ''}>{c.label}</span>}
              {!last && <ChevronRightIcon />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function Field({ label, hint, required, error, children }: { label: string; hint?: string; required?: boolean; error?: string | null; children: ReactNode }) {
  return (
    <label className="block text-sm font-medium text-forest-900">
      <span>{label}{required && <span aria-hidden="true" className="ml-0.5 text-critical"> *</span>}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs font-normal text-forest-700">{hint}</span>}
      {error && <span role="alert" className="mt-1 block text-xs font-medium text-critical">{error}</span>}
    </label>
  );
}

/** « * champ obligatoire », une seule fois par formulaire. */
export function RequiredNote() {
  const { t } = useI18n();
  return <p className="text-xs text-forest-700 col-span-full">{t('common.requiredNote')}</p>;
}

/** Affiche un message compréhensible (clé traduite) suivi du détail technique pour l'équipe. */
export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t } = useI18n();
  if (!error) return null;
  const code = error instanceof ApiError ? error.code : 'unknown';
  const detail = error instanceof Error && error.message !== code ? error.message : undefined;
  return (
    <div role="alert" className="rounded-xl border border-critical/25 bg-red-50 p-3 text-critical">
      <p className="font-semibold">{t(`error.${code}`)}</p>
      {detail && <p className="mt-1 text-sm">{t('error.detail', { detail })}</p>}
      {onRetry && <button type="button" className="mt-2 min-h-11 rounded-lg px-1 font-semibold underline" onClick={onRetry}>{t('common.retry')}</button>}
    </div>
  );
}

/** Chargement : indicateur annoncé aux lecteurs d'écran, jamais un simple texte figé. */
export function Loading({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div role="status" aria-live="polite" className="flex items-center gap-3 py-8 text-forest-700">
      <SpinnerIcon size={22} /><span>{label ?? t('common.loading')}</span>
    </div>
  );
}

/** Squelette de liste : évite le saut de mise en page pendant le chargement. */
export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  const { t } = useI18n();
  return (
    <div role="status" aria-label={t('common.loading')} className="space-y-3">
      {Array.from({ length: rows }, (_, i) => <div key={i} className="h-24 rounded-2xl bg-white/70 ring-1 ring-earth-300/50 motion-safe:animate-pulse" />)}
    </div>
  );
}

/** Absence de résultats : explique pourquoi et propose la suite. */
export function EmptyState({ title, hint, action, icon }: { title: string; hint?: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-forest-900/25 bg-white/70 px-6 py-12 text-center">
      {icon && <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-leaf-100 text-forest-800">{icon}</div>}
      <p className="text-lg font-bold text-forest-900">{title}</p>
      {hint && <p className="mx-auto mt-1 max-w-md text-forest-700">{hint}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

/** Indicateur chiffré ; devient un lien lorsqu'il mène quelque part. */
export function StatCard({ label, value, hint, to, tone = 'default', icon }: { label: string; value: ReactNode; hint?: string; to?: string; tone?: 'default' | 'warn'; icon?: ReactNode }) {
  const body = (
    <>
      {icon && <span aria-hidden="true" className={`float-right ml-2 flex size-9 items-center justify-center rounded-lg ${tone === 'warn' ? 'bg-orange-100 text-orange-800' : 'bg-leaf-100 text-forest-800'}`}>{icon}</span>}
      <p data-stat className={`font-display text-4xl font-semibold tracking-tight ${tone === 'warn' ? 'text-orange-800' : 'text-forest-800'}`}>{value}</p>
      <p className="mt-0.5 text-sm font-medium leading-snug text-forest-900 sm:text-base">{label}</p>
      {hint && <p className="mt-1 text-xs text-forest-700">{hint}</p>}
    </>
  );
  const tight = 'min-w-0 break-words !p-3 sm:!p-4 lg:!p-5';
  return to ? <Link to={to} className={`${cardLink} ${tight}`}>{body}</Link> : <div className={`${card} ${tight}`}>{body}</div>;
}

const TONES: Record<string, string> = {
  active: 'bg-leaf-100 text-forest-800', associated: 'bg-leaf-100 text-forest-800', install_done: 'bg-leaf-100 text-forest-800',
  configuring: 'bg-amber-100 text-amber-900', install_planned: 'bg-amber-100 text-amber-900', sold: 'bg-amber-100 text-amber-900',
  suspended: 'bg-red-100 text-critical', retired: 'bg-stone-200 text-stone-700',
  prospect: 'bg-stone-100 text-stone-700', registered: 'bg-blue-50 text-blue-900', in_stock: 'bg-blue-50 text-blue-900',
};

export function Badge({ tone = 'bg-stone-100 text-stone-700', children }: { tone?: string; children: ReactNode }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ring-black/[0.04] ${tone}`}>{children}</span>;
}

/** Bloc de tableau de bord : titre, action facultative, contenu. */
export function Panel({ id, title, action, children, className = '' }: { id?: string; title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={`min-w-0 rounded-2xl bg-white shadow-card ring-1 ring-forest-900/10 ${className}`}>
      <header className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-forest-900/10 px-5 py-3">
        <h2 id={id} className="font-display text-xl font-semibold text-forest-900">{title}</h2>
        {action}
      </header>
      <div className="p-5">{children}</div>
    </section>
  );
}

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Colonne d'identité : sur téléphone, elle devient le titre de la carte (sans étiquette). */
  primary?: boolean;
  /** Colonne secondaire : masquée en dessous de ce seuil d'écran pour garder un tableau lisible, mais toujours visible sur téléphone (carte). */
  hideBelow?: 'lg' | 'xl' | '2xl';
  /** Pas de retour à la ligne (identifiants, dates, badges). */
  nowrap?: boolean;
  className?: string;
}

/**
 * Tableau responsive : un seul balisage. Dès 768 px c'est un vrai tableau (en-têtes, survol, actions à droite) ;
 * sous 768 px chaque ligne devient une carte « étiquette : valeur », sans défilement horizontal.
 * `expanded` insère un panneau pleine largeur sous une ligne (formulaire d'action, historique).
 */
export function DataTable<T>({ columns, rows, rowKey, actions, actionsLabel, caption, expanded }: {
  columns: Column<T>[]; rows: T[]; rowKey: (row: T) => string; actions?: (row: T) => ReactNode; actionsLabel?: string;
  caption: string; expanded?: (row: T) => ReactNode;
}) {
  const colSpan = columns.length + (actions ? 1 : 0);
  return (
    <div className="overflow-x-auto rounded-2xl bg-white shadow-card ring-1 ring-forest-900/10">
      <table className="block w-full border-collapse text-left md:table">
        <caption className="sr-only">{caption}</caption>
        <thead className="sr-only md:not-sr-only md:table-header-group">
          <tr className="md:table-row">
            {columns.map((c) => (
              <th key={c.key} scope="col" className={`border-b border-forest-900/10 bg-forest-900/[0.035] px-3 py-3 text-xs font-bold uppercase tracking-wider text-forest-700 first:pl-5 xl:px-4 ${c.hideBelow ? HIDE[c.hideBelow] : ''}`}>{c.header}</th>
            ))}
            {actions && <th scope="col" className="border-b border-forest-900/10 bg-forest-900/[0.035] px-4 py-3 pr-5 text-right text-xs font-bold uppercase tracking-wider text-forest-700">{actionsLabel ?? ''}</th>}
          </tr>
        </thead>
        <tbody className="block divide-y divide-forest-900/10 md:table-row-group">
          {rows.map((row) => {
            const extra = expanded?.(row);
            return (
              <FragmentRows key={rowKey(row)}>
                <tr className="block p-4 transition-colors hover:bg-leaf-100/30 md:table-row md:p-0">
                  {columns.map((c) => (
                    <td key={c.key} data-label={c.primary ? undefined : c.header}
                      className={`flex min-w-0 items-baseline gap-3 py-0.5 text-sm text-forest-900 md:table-cell md:px-3 md:py-3.5 md:align-middle md:first:pl-5 xl:md:px-4 ${
                        c.primary ? 'mb-1 text-base' : 'before:w-24 before:shrink-0 before:text-xs before:font-semibold before:text-forest-700 before:content-[attr(data-label)] md:before:hidden'
                      } ${c.hideBelow ? HIDE[c.hideBelow] : ''} ${c.nowrap ? 'md:whitespace-nowrap' : ''} ${c.className ?? ''}`}>
                      <span className="min-w-0 break-words">{c.cell(row)}</span>
                    </td>
                  ))}
                  {actions && (
                    <td className="flex flex-wrap gap-2 pt-3 md:table-cell md:px-3 md:py-3 md:pr-5 md:text-right md:align-middle xl:md:px-4">
                      <span className="inline-flex flex-wrap gap-2 md:justify-end lg:flex-nowrap">{actions(row)}</span>
                    </td>
                  )}
                </tr>
                {extra && <tr className="block bg-forest-900/[0.025] px-4 pb-4 md:table-row md:px-0 md:pb-0"><td colSpan={colSpan} className="block md:table-cell md:px-5 md:pb-4">{extra}</td></tr>}
              </FragmentRows>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const HIDE = { lg: 'md:max-lg:hidden', xl: 'md:max-xl:hidden', '2xl': 'md:max-2xl:hidden' } as const;

function FragmentRows({ children }: { children: ReactNode }) { return <>{children}</>; }

export function StatusBadge({ kind, status }: { kind: 'client' | 'drone'; status: string }) {
  const { t } = useI18n();
  return <Badge tone={TONES[status]}>{t(`status.${kind}.${status}`)}</Badge>;
}

/** Bouton avec indicateur d'action en cours. */
export function BusyLabel({ busy, busyText, children }: { busy: boolean; busyText: string; children: ReactNode }) {
  return busy ? <><SpinnerIcon />{busyText}</> : <>{children}</>;
}

/** Affiche une valeur secrète une seule fois, avec copie et confirmation explicite de l'avoir notée. */
export function SecretReveal(props: { title: string; warning: string; value: string; doneLabel: string; onDone: () => void }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(props.value);
      setCopied(true);
    } catch {
      /* copie impossible : la valeur reste sélectionnable à l'écran */
    }
  }
  return (
    <div role="alertdialog" aria-label={props.title} className="rounded-2xl border-2 border-alert bg-orange-50 p-4">
      <h2 className="font-display text-xl font-semibold text-forest-900">{props.title}</h2>
      <p className="mt-1 text-sm">{props.warning}</p>
      <p className="mt-3 select-all break-all rounded-xl bg-white p-3 font-mono text-lg font-bold">{props.value}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={btnSecondary} onClick={() => void copy()}>
          {copied ? t('drones.secret.copied') : t('drones.secret.copy')}
        </button>
        <button type="button" className={btnPrimary} onClick={props.onDone}>{props.doneLabel}</button>
      </div>
    </div>
  );
}

export function useFormatDate() {
  const { locale, usesFallback } = useI18n();
  const tag = usesFallback ? 'fr' : locale;
  return (iso?: string) => (iso ? new Intl.DateTimeFormat(tag, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(iso)) + ' UTC' : '');
}
