import { useState } from 'react';
import { DATASET_TOTAL, DISEASE_CLASSES, referenceImage, type DiseaseClass } from '../../domain/diseaseClasses';
import { useI18n } from '../../i18n/I18nProvider';
import { card, cardInteractive, PageHeader } from '../../ui/kit';
import { InfoIcon } from '../../ui/icons';
import { ReferenceImage } from '../../ui/ReferenceImage';

const KIND_TONE = { disease: 'bg-orange-100 text-orange-900 ring-orange-300', healthy: 'bg-leaf-100 text-forest-800 ring-leaf-500/40' } as const;

function KindBadge({ kind }: { kind: DiseaseClass['kind'] }) {
  const { t } = useI18n();
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ${KIND_TONE[kind]}`}>{t(`ia.kind.${kind}`)}</span>;
}

/** Mention affichée sur chaque image de référence : une illustration n'est jamais la photo analysée. */
function IllustrationTag() {
  const { t } = useI18n();
  return <span className="absolute left-2 top-2 rounded-md bg-forest-950/70 px-2 py-0.5 text-[0.7rem] font-semibold text-white backdrop-blur-sm">{t('ia.tag.illustration')}</span>;
}

export function DiseasesPage() {
  const { t } = useI18n();
  const [slug, setSlug] = useState(DISEASE_CLASSES[0].slug);
  const [shot, setShot] = useState(1);
  const cls = DISEASE_CLASSES.find((c) => c.slug === slug)!;
  const healthy = DISEASE_CLASSES.find((c) => c.kind === 'healthy')!;
  const name = (c: DiseaseClass) => t(`ia.${c.slug}.name`);
  const pick = (c: DiseaseClass) => { setSlug(c.slug); setShot(1); };

  return (
    <section>
      <PageHeader title={t('ia.title')} description={t('ia.subtitle', { classes: DISEASE_CLASSES.length, images: DATASET_TOTAL })} />

      <p role="note" className="mb-6 flex gap-3 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-950 lg:items-center">
        <span className="mt-0.5 shrink-0 text-sky-700 lg:mt-0"><InfoIcon /></span><span>{t('ia.note')}</span>
      </p>

      <h2 className="sr-only">{t('ia.pick')}</h2>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5">
        {DISEASE_CLASSES.map((c) => {
          const active = c.slug === slug;
          return (
            <li key={c.slug}>
              <button type="button" aria-pressed={active} onClick={() => pick(c)}
                className={`${cardInteractive} group block h-full w-full overflow-hidden !p-0 text-left ${active ? 'ring-2 !ring-forest-800 shadow-lift' : ''}`}>
                <span className="relative block overflow-hidden">
                  <ReferenceImage src={referenceImage(c.slug, 1, 'sm')} alt={t('ia.image.alt', { name: name(c), n: 1 })} className="transition duration-300 motion-safe:group-hover:scale-[1.04]" />
                  <IllustrationTag />
                </span>
                <span className="block space-y-1.5 p-3 sm:p-4">
                  <KindBadge kind={c.kind} />
                  <span className="block text-base font-extrabold leading-tight text-forest-900 sm:text-lg">{name(c)}</span>
                  <span className="block text-xs text-forest-700 sm:text-sm">{t('ia.count', { n: c.datasetCount })}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <article aria-labelledby="ia-detail" className={`${card} mt-6 grid gap-5 lg:mt-8 lg:grid-cols-5 lg:gap-8 lg:p-6`}>
        <div className="lg:col-span-3">
          <figure>
            <div className="relative overflow-hidden rounded-xl">
              <ReferenceImage key={`${slug}-${shot}`} src={referenceImage(cls.slug, shot)} alt={t('ia.image.alt', { name: name(cls), n: shot })} className="anim-fade" />
              <IllustrationTag />
            </div>
            <figcaption className="mt-2 text-xs text-forest-700">{t('ia.caption', { name: name(cls), n: shot, total: cls.shown })}</figcaption>
          </figure>
          <ul className="mt-3 grid grid-cols-4 gap-2" aria-label={t('ia.thumbs')}>
            {Array.from({ length: cls.shown }, (_, i) => i + 1).map((n) => (
              <li key={n}>
                <button type="button" aria-pressed={n === shot} aria-label={t('ia.image.alt', { name: name(cls), n })} onClick={() => setShot(n)}
                  className={`block w-full overflow-hidden rounded-lg ring-offset-2 transition ${n === shot ? 'ring-2 ring-forest-800' : 'opacity-75 hover:opacity-100'}`}>
                  <ReferenceImage src={referenceImage(cls.slug, n, 'sm')} alt="" />
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-2">
          <KindBadge kind={cls.kind} />
          <h2 id="ia-detail" className="mt-2 text-2xl font-extrabold tracking-tight text-forest-900">{name(cls)}</h2>
          <p className="mt-1 text-sm text-forest-700">{t('ia.modelClass')} : <code className="rounded bg-leaf-100 px-1.5 py-0.5 font-semibold text-forest-900">{cls.modelClass}</code></p>
          <p className="mt-3 text-forest-800">{t(`ia.${cls.slug}.summary`)}</p>
          <h3 className="mt-5 text-sm font-extrabold uppercase tracking-wide text-forest-700">{t(cls.kind === 'healthy' ? 'ia.visible.healthy' : 'ia.visible.disease')}</h3>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-forest-900">
            {[1, 2, 3].map((i) => <li key={i}>{t(`ia.${cls.slug}.s${i}`)}</li>)}
          </ul>
        </div>

        {cls.kind === 'disease' && (
          <div className="border-t border-forest-900/10 pt-5 lg:col-span-5">
            <h3 className="text-lg font-bold text-forest-900">{t('ia.compare.title')}</h3>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {[{ c: cls, tone: 'text-orange-900' }, { c: healthy, tone: 'text-forest-800' }].map(({ c, tone }) => (
                <figure key={c.slug}>
                  <div className="relative overflow-hidden rounded-xl">
                    <ReferenceImage src={referenceImage(c.slug, c.slug === cls.slug ? shot : 1)} alt={t('ia.image.alt', { name: name(c), n: c.slug === cls.slug ? shot : 1 })} />
                    <IllustrationTag />
                  </div>
                  <figcaption className={`mt-2 text-sm font-bold ${tone}`}>{c.kind === 'healthy' ? t('ia.kind.healthy') : `${t('ia.kind.disease')} · ${name(c)}`}</figcaption>
                </figure>
              ))}
            </div>
          </div>
        )}
      </article>
    </section>
  );
}
