import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useI18n } from '../i18n/I18nProvider';
import { CheckIcon, CloseIcon, InfoIcon } from './icons';

type Kind = 'success' | 'info';
interface ToastItem { id: number; kind: Kind; message: string }
interface ToastApi { success: (message: string) => void; info: (message: string) => void }

const Ctx = createContext<ToastApi | null>(null);
const LIFETIME_MS = 5000;

/**
 * Notifications de confirmation d'une action réussie. Les ERREURS ne passent pas par ici : elles restent affichées
 * près du formulaire concerné, avec leur explication, jusqu'à correction.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const dismiss = useCallback((id: number) => setItems((l) => l.filter((x) => x.id !== id)), []);
  const push = useCallback((kind: Kind, message: string) => {
    const id = ++seq.current;
    setItems((l) => [...l.slice(-2), { id, kind, message }]);
  }, []);
  const api = useMemo<ToastApi>(() => ({ success: (m) => push('success', m), info: (m) => push('info', m) }), [push]);

  return (
    <Ctx.Provider value={api}>
      {children}
      <div aria-live="polite" role="region" aria-label={t('common.notifications')} className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex flex-col items-center gap-2 px-4 md:bottom-6">
        {items.map((i) => <Toast key={i.id} item={i} onClose={() => dismiss(i.id)} />)}
      </div>
    </Ctx.Provider>
  );
}

function Toast({ item, onClose }: { item: ToastItem; onClose: () => void }) {
  const { t } = useI18n();
  useEffect(() => { const h = setTimeout(onClose, LIFETIME_MS); return () => clearTimeout(h); }, [onClose]);
  return (
    <div role="status" className="anim-rise pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl bg-forest-950 p-3.5 text-cream shadow-lg">
      <span className={`mt-0.5 shrink-0 ${item.kind === 'success' ? 'text-leaf-100' : 'text-earth-300'}`}>{item.kind === 'success' ? <CheckIcon /> : <InfoIcon />}</span>
      <p className="flex-1 text-sm font-medium">{item.message}</p>
      <button type="button" onClick={onClose} aria-label={t('common.dismiss')} className="-m-2 flex size-11 shrink-0 items-center justify-center rounded-lg text-cream/80 hover:bg-white/10 hover:text-cream"><CloseIcon /></button>
    </div>
  );
}

export function useToast(): ToastApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useToast doit être utilisé dans <ToastProvider>');
  return v;
}
