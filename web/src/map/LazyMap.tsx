import { lazy, Suspense } from 'react';
import { useI18n } from '../i18n/I18nProvider';
import type { MapViewProps } from './MapView';

const MapView = lazy(() => import('./MapView'));

/** Chargement différé : Leaflet n'alourdit pas le reste de l'application (agriculteurs sur réseau faible). */
export function LazyMap(props: MapViewProps) {
  const { t } = useI18n();
  return (
    <Suspense fallback={<div className="flex h-80 items-center justify-center rounded-xl bg-leaf-100">{t('map.loading')}</div>}>
      <MapView {...props} label={props.label ?? t('map.aria')} />
    </Suspense>
  );
}
