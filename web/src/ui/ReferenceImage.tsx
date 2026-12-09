import { useState } from 'react';
import { useI18n } from '../i18n/I18nProvider';
import { LeafIcon } from './icons';

/** Image d'illustration (chargement différé, ratio réservé, repli lisible si le fichier est introuvable). */
export function ReferenceImage({ src, alt, className = '', eager = false }: { src: string; alt: string; className?: string; eager?: boolean }) {
  const { t } = useI18n();
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div {...(alt ? { role: 'img', 'aria-label': alt } : { 'aria-hidden': true })} className={`flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 bg-leaf-100 p-3 text-center text-sm text-forest-700 ${className}`}>
        <LeafIcon size={28} /><span>{t('ia.image.unavailable')}</span>
      </div>
    );
  }
  return <img src={src} alt={alt} width={1000} height={750} loading={eager ? 'eager' : 'lazy'} decoding="async" onError={() => setFailed(true)} className={`aspect-[4/3] w-full bg-leaf-100 object-cover ${className}`} />;
}
