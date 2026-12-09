import type { InputHTMLAttributes, ReactNode, Ref } from 'react';
import { AlertIcon } from './icons';

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  id: string;
  label: string;
  icon: ReactNode;
  error?: string | null;
  /** Élément placé à droite du champ (ex. bouton d'affichage du mot de passe). */
  trailing?: ReactNode;
  /** Indication affichée sous le champ quand il n'y a pas d'erreur. */
  hint?: string | null;
  inputRef?: Ref<HTMLInputElement>;
}

/** Champ de formulaire de connexion : libellé visible, icône, erreur reliée au champ pour les lecteurs d'écran. */
export function AuthField({ id, label, icon, error, trailing, hint, inputRef, className = '', ...input }: Props) {
  const note = error ?? hint;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-forest-900">{label}</label>
      <div className="group relative">
        <span className={`pointer-events-none absolute inset-y-0 left-3.5 flex items-center transition-colors ${error ? 'text-critical' : 'text-forest-700/70 group-focus-within:text-forest-800'}`}>{icon}</span>
        <input
          id={id}
          ref={inputRef}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? `${id}-note` : undefined}
          className={`block min-h-13 w-full rounded-xl border bg-white pl-11 text-base text-forest-950 shadow-[0_1px_0_rgb(0_0_0/0.02)] transition placeholder:text-forest-700/60 hover:border-forest-700/60 focus:outline-none focus-visible:outline-none focus:ring-4 ${trailing ? 'pr-12' : 'pr-4'} ${
            error ? 'border-critical focus:border-critical focus:ring-critical/15' : 'border-earth-300 focus:border-forest-700 focus:ring-leaf-500/20'
          } ${className}`}
          {...input}
        />
        {trailing && <span className="absolute inset-y-0 right-1.5 flex items-center">{trailing}</span>}
      </div>
      {note && (
        <p id={`${id}-note`} className={`mt-1.5 flex items-start gap-1.5 text-sm ${error ? 'font-medium text-critical' : 'text-forest-700'}`}>
          {error && <span className="mt-0.5 shrink-0"><AlertIcon /></span>}
          <span>{note}</span>
        </p>
      )}
    </div>
  );
}
