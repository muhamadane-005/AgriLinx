import { useEffect, useId, useRef, type KeyboardEvent } from 'react';
import { useI18n } from '../i18n/I18nProvider';
import { btnDangerSolid, btnPrimary, btnSecondary, BusyLabel, ErrorBox } from './kit';

interface Props {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  tone?: 'danger' | 'default';
  busy?: boolean;
  error?: unknown;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Confirmation d'une action sensible. Le focus démarre sur « Annuler » (choix sûr), reste piégé dans la boîte,
 * Échap annule, et le focus revient à l'élément qui l'a ouverte.
 */
export function ConfirmDialog({ open, title, message, confirmLabel, tone = 'danger', busy = false, error, onConfirm, onCancel }: Props) {
  const { t } = useI18n();
  const titleId = useId();
  const bodyId = useId();
  const box = useRef<HTMLDivElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    cancel.current?.focus();
    return () => previous?.focus?.();
  }, [open]);

  if (!open) return null;

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && !busy) { e.stopPropagation(); onCancel(); return; }
    if (e.key !== 'Tab' || !box.current) return;
    const items = [...box.current.querySelectorAll<HTMLElement>('button:not(:disabled)')];
    if (items.length === 0) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-forest-950/50 p-4 sm:items-center" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}>
      <div ref={box} role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={bodyId} onKeyDown={onKey}
        className="anim-rise scroll-contain max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <h2 id={titleId} className="text-xl font-extrabold text-forest-900">{title}</h2>
        <p id={bodyId} className="mt-2 text-forest-800">{message}</p>
        {error ? <div className="mt-3"><ErrorBox error={error} /></div> : null}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button ref={cancel} type="button" className={btnSecondary} onClick={onCancel} disabled={busy}>{t('common.cancel')}</button>
          <button type="button" className={tone === 'danger' ? btnDangerSolid : btnPrimary} onClick={onConfirm} disabled={busy}>
            <BusyLabel busy={busy} busyText={t('common.saving')}>{confirmLabel}</BusyLabel>
          </button>
        </div>
      </div>
    </div>
  );
}
