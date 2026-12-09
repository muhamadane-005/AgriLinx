import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { DISEASE_CLASSES, referenceImage } from '../../domain/diseaseClasses';
import { buildAlerts, byDateDesc, cropsOf, isOpen, summarizeParcel, type AppAlert } from '../../domain/observations';
import { useI18n } from '../../i18n/I18nProvider';
import { useFormat } from '../../ui/format';
import { cardLink, PageHeader, Panel, StatCard, useFormatDate } from '../../ui/kit';
import { ChevronRightIcon, FieldsIcon, HistoryIcon, MapIcon, MissionsIcon, ObservationsIcon, PlayIcon } from '../../ui/icons';
import { ReferenceImage } from '../../ui/ReferenceImage';
import { useFarmerData } from './FarmerData';
import { MissionStatusBadge, ObservationImage, TrackingBadge } from './shared';

const ALERT_TONE = { critical: 'bg-red-50 text-critical', warning: 'bg-amber-100 text-amber-900', info: 'bg-sky-50 text-sky-900' } as const;

function alertTarget(a: AppAlert): string {
  if (a.kind === 'new_observations') return '/app/observations';
  if (a.kind === 'important_observation') return a.refId ? `/app/observations/${a.refId}` : '/app/observations';
  return a.refId ? `/app/missions/${a.refId}` : '/app/missions';
}

const quick = 'flex min-h-14 items-center gap-3 rounded-xl bg-white p-3 font-semibold text-forest-900 shadow-card ring-1 ring-forest-900/10 transition hover:shadow-lift hover:ring-forest-700/30';

/** Tableau de bord : tous les chiffres viennent des données enregistrées de l'exploitation, rien n'est estimé ni inventé. */
export function Dashboard() {
  const { user } = useAuth();
  const { t } = useI18n();
  const date = useFormatDate();
  const f = useFormat();
  const { parcels, missions, observations } = useFarmerData();
  if (!user) return null;
  const recent = [...missions].sort(byDateDesc).slice(0, 3);
  const fresh = observations.filter((o) => o.status === 'new');
  const treated = observations.filter((o) => o.status === 'verified' || o.status === 'resolved').length;
  const alerts = buildAlerts(missions, observations);
  const crops = cropsOf(parcels);
  return (
    <section>
      <PageHeader title={t('farmer.greeting', { name: user.displayName })} description={user.farmName ? t('farmer.farm', { farm: user.farmName }) : undefined} />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 lg:gap-4">
        <StatCard icon={<ObservationsIcon />} label={t('farmer.dash.newObs')} value={fresh.length} to="/app/observations" tone={fresh.length > 0 ? 'warn' : 'default'} />
        <StatCard icon={<MissionsIcon />} label={t('farmer.dash.openObs')} value={observations.filter(isOpen).length} to="/app/observations" />
        <StatCard icon={<ObservationsIcon />} label={t('farmer.dash.treated')} value={treated} />
        <StatCard icon={<FieldsIcon />} label={t('farmer.dash.parcels')} value={parcels.length} to="/app/fields" />
        <StatCard icon={<MissionsIcon />} label={t('farmer.dash.missions')} value={missions.length} to="/app/missions" />
      </div>

      <nav aria-label={t('farmer.dash.quick')} className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Link to="/app/fields" className={quick}><FieldsIcon />{t('farmer.dash.quick.fields')}</Link>
        <Link to="/app/observations" className={quick}><ObservationsIcon />{t('farmer.dash.quick.obs')}</Link>
        <Link to="/app/map" className={quick}><MapIcon />{t('farmer.dash.quick.map')}</Link>
        <Link to="/app/history" className={quick}><HistoryIcon />{t('farmer.dash.quick.history')}</Link>
      </nav>

      <div className="grid items-start gap-4 lg:gap-6 xl:grid-cols-3">
        <div className="space-y-4 lg:space-y-6 xl:col-span-2">
          <Panel title={t('farmer.dash.alerts')}>
            {alerts.length === 0 ? <p>{t('farmer.dash.noAlerts')}</p> : (
              <ul className="space-y-2">
                {alerts.map((a) => (
                  <li key={a.kind}>
                    <Link to={alertTarget(a)} className={`flex min-h-11 items-center justify-between gap-2 rounded-lg p-3 font-semibold transition hover:brightness-95 ${ALERT_TONE[a.severity]}`}><span>{t(`farmer.alert.${a.kind}`, { count: a.count })}</span><ChevronRightIcon /></Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          {fresh.length > 0 && (
            <Panel title={t('farmer.dash.photos')} action={<Link className="text-sm font-semibold text-forest-800 underline-offset-2 hover:underline" to="/app/observations">{t('farmer.dash.seeAll')}</Link>}>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {fresh.slice(0, 3).map((o) => (
                  <li key={o.id}>
                    <Link to={`/app/observations/${o.id}`} aria-label={t(`symptom.${o.symptom}.name`)} className="group block">
                      <span className="block overflow-hidden rounded-xl"><ObservationImage obs={o} className="transition duration-300 motion-safe:group-hover:scale-[1.03]" /></span>
                      <span className="mt-1.5 block text-sm font-semibold">{t(`symptom.${o.symptom}.name`)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          <Panel title={t('farmer.dash.myFields')} action={<Link className="text-sm font-semibold text-forest-800 underline-offset-2 hover:underline" to="/app/fields">{t('farmer.dash.quick.fields')}</Link>}>
            {parcels.length === 0 ? <p>{t('fields.empty')}</p> : (
              <ul className="grid gap-3 sm:grid-cols-2">
                {parcels.map((p) => {
                  const s = summarizeParcel(p.id, observations);
                  return (
                    <li key={p.id}>
                      <Link to={`/app/fields/${p.id}`} className={`${cardLink} !p-3`}>
                        <span className="flex flex-wrap items-center justify-between gap-2"><span className="font-bold text-forest-900">{p.name}</span><TrackingBadge status={s.tracking} /></span>
                        <span className="mt-1 block text-sm">{p.crop} · {f.area(p.areaSquareMeters)}</span>
                        {s.open > 0 && <span className="mt-0.5 block text-sm font-semibold text-orange-900">{t('farmer.dash.fieldObs', { count: s.open })}</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>

        <div className="space-y-4 lg:space-y-6">
          <Panel title={t('farmer.dash.recentMissions')}>
            {recent.length === 0 ? <p>{t('farmer.dash.noMission')}</p> : (
              <ul className="space-y-2">
                {recent.map((m) => (
                  <li key={m.id}>
                    <Link to={`/app/missions/${m.id}`} className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-lg px-2 hover:bg-leaf-100">
                      <span className="font-semibold">{date(m.startedAt)}</span><MissionStatusBadge status={m.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2"><Link className="inline-flex min-h-11 items-center font-semibold text-forest-800 underline lg:min-h-9" to="/app/missions">{t('farmer.dash.seeMissions')}</Link></p>
          </Panel>
          <Panel title={t('farmer.dash.crops')}>
            {crops.length === 0 ? <p>{t('farmer.dash.noCrops')}</p> : (
              <ul className="space-y-1.5">
                {crops.map((c) => (
                  <li key={c.crop} className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-semibold text-forest-900">{c.crop}</span>
                    <span className="text-sm">{t('farmer.dash.cropLine', { parcels: c.parcels, area: f.area(c.areaSquareMeters) })}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Link to="/ia" className={`${cardLink} !p-3`}>
            <span aria-hidden="true" className="grid grid-cols-4 gap-1.5 overflow-hidden rounded-lg">
              {DISEASE_CLASSES.map((c) => <ReferenceImage key={c.slug} src={referenceImage(c.slug, 1, 'sm')} alt="" className="!aspect-square" />)}
            </span>
            <span className="mt-3 block px-1 font-extrabold text-forest-900">{t('ia.teaser.title')}</span>
            <span className="mt-0.5 block px-1 text-sm text-forest-700">{t('ia.teaser.body', { classes: DISEASE_CLASSES.length })}</span>
            <span className="mt-2 block px-1 pb-1 font-semibold text-forest-800 underline underline-offset-4">{t('ia.teaser.cta')}</span>
          </Link>
          <Link to="/demo" className={`${cardLink} flex items-center gap-3 font-semibold text-forest-800`}>
            <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-leaf-100"><PlayIcon /></span>
            <span className="underline underline-offset-4">{t('farmer.dash.demo')}</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
