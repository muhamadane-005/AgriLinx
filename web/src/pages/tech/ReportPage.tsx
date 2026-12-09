import { Link, useParams } from 'react-router-dom';
import { useAdminApi } from '../../data/AdminApiProvider';
import { useLoad } from '../../data/useLoad';
import { openRing } from '../../geo/types';
import { toGeoJSONPolygon } from '../../geo/importers';
import { downloadText } from '../../lib/download';
import { Logo } from '../../brand/Logo';
import { useI18n } from '../../i18n/I18nProvider';
import { Breadcrumbs, btnPrimary, btnSecondary, card, EmptyState, ErrorBox, ListSkeleton, PageHeader, useFormatDate } from '../../ui/kit';
import { useFormat } from '../../ui/format';

/** Rapport d'installation : consultable, imprimable (PDF via l'impression du navigateur) et exportable. */
export function ReportPage() {
  const { clientId = '' } = useParams();
  const api = useAdminApi();
  const { t } = useI18n();
  const f = useFormat();
  const fmtDate = useFormatDate();
  const { data, error, loading } = useLoad(() => api.getInstallation(clientId), [api, clientId]);

  const crumbs = [{ label: t('tech.title'), to: '/tech' }, { label: t('report.crumb') }];
  if (loading) return <div><PageHeader title={t('report.title')} crumbs={crumbs} /><ListSkeleton rows={2} /></div>;
  if (error) return <div><PageHeader title={t('report.title')} crumbs={crumbs} /><ErrorBox error={error} /></div>;
  if (!data) return (
    <div>
      <PageHeader title={t('report.title')} crumbs={crumbs} />
      <EmptyState title={t('report.noneTitle')} hint={t('report.none')} action={<Link className={btnPrimary} to={`/tech/install/${clientId}`}>{t('tech.resume')}</Link>} />
    </div>
  );
  const r = data.report;

  async function exportGeoJSON() {
    const parcels = await api.listParcels({ clientId });
    const fc = {
      type: 'FeatureCollection',
      features: parcels.map((p) => ({
        type: 'Feature',
        properties: { name: p.name, crop: p.crop, areaSquareMeters: Math.round(p.areaSquareMeters), surveyMethod: p.surveyMethod, ...(p.surveyAccuracyMeters !== undefined ? { surveyAccuracyMeters: p.surveyAccuracyMeters } : {}) },
        geometry: toGeoJSONPolygon(openRing(p.ring)),
      })),
    };
    downloadText(`agrilynx-parcelles-${clientId}.geojson`, JSON.stringify(fc, null, 2), 'application/geo+json');
  }

  return (
    <article className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Breadcrumbs crumbs={crumbs} />
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnPrimary} onClick={() => window.print()}>{t('report.print')}</button>
          <button type="button" className={btnSecondary} onClick={() => downloadText(`agrilynx-installation-${clientId}.json`, JSON.stringify(data, null, 2), 'application/json')}>{t('report.json')}</button>
          <button type="button" className={btnSecondary} onClick={() => void exportGeoJSON()}>{t('report.geojson')}</button>
        </div>
      </div>

      <header className="flex items-center justify-between border-b-2 border-forest-800 pb-3">
        <Logo />
        <div className="text-right text-sm"><h1 className="text-xl font-extrabold text-forest-900">{t('report.title')}</h1><p>{fmtDate(data.completedAt)}</p></div>
      </header>
      {data.origin === 'demo' && <p className="rounded-lg bg-alert px-3 py-2 text-sm font-bold text-forest-950">{t('report.demo')}</p>}

      <section className={card}>
        <h2 className="font-bold">{t('report.client')}</h2>
        <p>{r.client.name} — {r.client.farmName}</p><p>{r.client.locality} · {r.client.phone}</p>
        <p className="text-xs text-forest-700">{t('clients.id', { id: r.client.id })}</p>
      </section>
      <section className={card}>
        <h2 className="font-bold">{t('report.farm')}</h2>
        <p>{r.farm.name} · {r.farm.ownerName} · {r.farm.locality}</p>
        {r.farm.center && <p className="text-sm">{r.farm.center.lat.toFixed(5)}, {r.farm.center.lng.toFixed(5)}</p>}
      </section>
      <section className={card}>
        <h2 className="font-bold">{t('report.parcels')}</h2>
        <table className="mt-2 w-full text-left text-sm">
          <thead><tr className="border-b border-earth-300"><th className="py-1">{t('parcel.field.name')}</th><th>{t('parcel.field.crop')}</th><th>{t('parcel.area')}</th><th>{t('parcel.method.label')}</th><th>{t('report.accuracy')}</th></tr></thead>
          <tbody>
            {r.parcels.map((p) => (
              <tr key={p.id} className="border-b border-earth-300/50">
                <td className="py-1">{p.name}</td><td>{p.crop}{p.variety ? ` (${p.variety})` : ''}</td><td>{f.area(p.areaSquareMeters)}</td>
                <td>{t(`parcel.method.${p.surveyMethod}`)}</td>
                <td>{p.surveyAccuracyMeters !== undefined ? `± ${f.num(p.surveyAccuracyMeters, 1)} m` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 font-bold">{t('report.total')} : {f.area(r.totalAreaSquareMeters)}</p>
        <p className="mt-1 text-xs text-forest-700">{t('parcel.disclaimer')}</p>
      </section>
      <section className={card}>
        <h2 className="font-bold">{t('report.drone')}</h2>
        <p>{r.drone.id} · {r.drone.model} · {t('drones.serial', { serial: r.drone.manufacturerSerial })}</p>
        <p className="text-sm">{t('report.fingerprint')} : {r.drone.activationKeyFingerprint}</p>
        <p className="mt-2 font-medium">{t('report.sync')} : {t('wizard.sync.status')}</p>
      </section>
      <section className={card}>
        <h2 className="font-bold">{t('report.technician')}</h2>
        <p>{r.technician.name}</p>
        {r.notes && <p className="mt-2 text-sm">{t('wizard.notes')} : {r.notes}</p>}
      </section>
    </article>
  );
}
