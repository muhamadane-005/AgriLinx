import { DEMO_ACCOUNTS } from '../../auth/demoAuth';
import { useI18n } from '../../i18n/I18nProvider';

/** Comptes de démonstration (mode démo uniquement) : un clic remplit le formulaire, la connexion reste à valider. */
export function DemoAccounts({ selectedEmail, onPick }: { selectedEmail: string; onPick: (email: string, password: string) => void }) {
  const { t } = useI18n();
  return (
    <section aria-labelledby="demo-title" className="rounded-2xl border border-dashed border-earth-500/70 bg-white/60 p-4">
      <h2 id="demo-title" className="text-sm font-bold text-forest-900">{t('auth.demo.title')}</h2>
      <p className="mt-0.5 text-xs text-forest-700">{t('auth.demo.hint')}</p>
      <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {DEMO_ACCOUNTS.map((a) => {
          const selected = a.email === selectedEmail;
          return (
            <li key={a.uid}>
              <button
                type="button"
                onClick={() => onPick(a.email, a.password)}
                aria-pressed={selected}
                aria-label={`${t('auth.demo.use')} : ${t(`role.${a.role}`)}`}
                className={`min-h-12 w-full rounded-xl border px-3 py-2 text-left transition motion-safe:active:scale-[0.98] ${
                  selected ? 'border-forest-800 bg-leaf-100 ring-1 ring-forest-800' : 'border-earth-300 bg-white hover:border-forest-700/60 hover:bg-leaf-100/50'
                }`}
              >
                <span className="block text-sm font-semibold text-forest-900">{t(`role.${a.role}`)}</span>
                <span className="block truncate text-xs text-forest-700">{a.email}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
