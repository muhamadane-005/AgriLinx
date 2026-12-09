import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '../../brand/Logo';
import { DATASET_TOTAL, DISEASE_CLASSES, referenceImage, type DiseaseClass } from '../../domain/diseaseClasses';
import { useI18n } from '../../i18n/I18nProvider';
import { FallbackNotice } from '../../layouts/Banners';
import { LanguageSwitcher } from '../../layouts/LanguageSwitcher';
import { ChevronRightIcon, CloseIcon, DropIcon, LeafIcon, MapIcon, MissionsIcon, ObservationsIcon } from '../../ui/icons';
import { ReferenceImage } from '../../ui/ReferenceImage';
import { prefersReducedMotion, Reveal } from './useReveal';

const asset = (name: string) => `${import.meta.env.BASE_URL}ia/landing/${name}.webp`;

const NAV = [['vision', 'landing.nav.vision'], ['features', 'landing.nav.features'], ['ai', 'landing.nav.ai'], ['gallery', 'landing.nav.gallery'], ['tools', 'landing.nav.tools'], ['benefits', 'landing.nav.benefits']] as const;

const btnBase = 'inline-flex min-h-12 whitespace-nowrap items-center justify-center gap-2 rounded-lg px-6 text-[0.8rem] font-bold uppercase tracking-[0.14em] transition duration-200 motion-safe:hover:-translate-y-0.5 motion-safe:active:translate-y-0';
const btnSolid = `${btnBase} bg-olive-700 text-white shadow-lg shadow-olive-950/20 hover:bg-olive-800`;
const btnSand = `${btnBase} bg-sand text-bark-700 shadow-lg shadow-olive-950/10 hover:bg-white`;
const btnLine = `${btnBase} border border-white/70 text-white hover:bg-white/15`;

function Eyebrow({ children, light = false, center = false }: { children: ReactNode; light?: boolean; center?: boolean }) {
  return (
    <p className={`flex items-center gap-3 text-[0.72rem] font-bold uppercase tracking-[0.22em] ${center ? 'justify-center' : ''} ${light ? 'text-clay' : 'text-bark-700'}`}>
      <span aria-hidden="true" className="h-px w-6 bg-clay" />{children}<span aria-hidden="true" className={`h-px w-6 bg-clay ${center ? '' : 'hidden'}`} />
    </p>
  );
}
const h2 = 'mt-4 font-display text-4xl leading-[1.1] text-olive-950 sm:text-5xl';
const wrap = 'mx-auto w-full max-w-7xl px-5 sm:px-8 lg:px-12';

/* ------------------------------------------------------------------ En-tête */
function Header() {
  const { t } = useI18n();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 40);
    on(); window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [open]);
  const solid = scrolled || open;
  const link = `inline-flex min-h-10 items-center whitespace-nowrap rounded-md px-3 text-[0.75rem] font-bold uppercase tracking-[0.14em] transition-colors ${solid ? 'text-bark-700 hover:text-olive-700' : 'text-white/90 hover:text-white'}`;
  return (
    <header className={`fixed inset-x-0 top-0 z-40 transition-[background-color,box-shadow,backdrop-filter] duration-300 ${solid ? 'bg-sand/95 shadow-[0_1px_0_rgb(125_82_40/0.15)] backdrop-blur-md' : 'bg-transparent'}`}>
      <div className={`${wrap} flex h-20 items-center justify-between gap-4`}>
        <Link to="/" aria-label={`AgriLYNX — ${t('nav.home')}`} className="rounded-lg"><Logo light={!solid} size={42} /></Link>
        <nav aria-label={t('landing.nav.aria')} className="hidden items-center gap-0.5 xl:flex">
          {NAV.map(([id, key]) => <a key={id} href={`#${id}`} className={link}>{t(key)}</a>)}
        </nav>
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="hidden sm:block"><LanguageSwitcher dark={!solid} /></div>
          <div className="hidden 2xl:block"><Link to="/demo" className={`${btnBase} min-h-10 border px-4 ${solid ? 'border-bark-700/40 text-bark-700 hover:bg-white' : 'border-white/70 text-white hover:bg-white/15'}`}>{t('landing.cta.demoShort')}</Link></div>
          <Link to="/login" className={`${solid ? btnSolid : btnSand} min-h-10 px-5`}>{t('landing.cta.login')}</Link>
          <button type="button" aria-expanded={open} aria-controls="landing-menu" aria-label={t(open ? 'landing.menu.close' : 'landing.menu.open')} onClick={() => setOpen((v) => !v)}
            className={`inline-flex size-11 items-center justify-center rounded-lg xl:hidden ${solid ? 'text-bark-700' : 'text-white'}`}>
            {open ? <CloseIcon size={24} /> : <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>}
          </button>
        </div>
      </div>
      {open && (
        <div id="landing-menu" className="anim-pop border-t border-bark-700/15 bg-sand px-5 pb-5 pt-2 shadow-xl xl:hidden">
          <nav aria-label={t('landing.nav.aria')}>
            <ul>{NAV.map(([id, key]) => <li key={id}><a href={`#${id}`} onClick={() => setOpen(false)} className="flex min-h-12 items-center border-b border-bark-700/10 text-sm font-bold uppercase tracking-[0.16em] text-bark-700">{t(key)}</a></li>)}</ul>
          </nav>
          <div className="mt-4 flex flex-wrap items-center gap-3"><LanguageSwitcher /><Link to="/demo" className={`${btnBase} min-h-11 border border-bark-700/40 px-4 text-bark-700`}>{t('landing.cta.demo')}</Link></div>
        </div>
      )}
    </header>
  );
}

/* ------------------------------------------------------------------ Hero */
function Hero() {
  const { t } = useI18n();
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (prefersReducedMotion()) return;
    let raf = 0;
    const on = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (img.current && window.scrollY < 1400) img.current.style.transform = `translate3d(0, ${window.scrollY * 0.18}px, 0) scale(1.08)`; }); };
    window.addEventListener('scroll', on, { passive: true });
    return () => { window.removeEventListener('scroll', on); cancelAnimationFrame(raf); };
  }, []);
  return (
    <section aria-labelledby="landing-title" className="relative isolate flex min-h-[max(40rem,100svh)] items-end overflow-hidden bg-olive-950 text-white lg:items-center">
      <img ref={img} src={asset('hero')} alt="" fetchPriority="high" decoding="async" width={1920} height={1080} className="absolute inset-0 -z-20 h-full w-full scale-[1.08] object-cover will-change-transform" />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-r from-olive-950/85 via-olive-950/50 to-olive-950/10" />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-t from-olive-950/70 via-transparent to-olive-950/40" />
      <div className={`${wrap} grid items-end gap-10 pb-20 pt-36 lg:grid-cols-12 lg:pb-28`}>
        <div className="lg:col-span-8 xl:col-span-7">
          <p className="anim-rise flex items-center gap-3 text-[0.75rem] font-bold uppercase tracking-[0.24em] text-clay"><span aria-hidden="true" className="h-px w-8 bg-clay" />{t('landing.hero.eyebrow')}</p>
          <h1 id="landing-title" className="anim-rise mt-5 font-display text-[2.7rem] leading-[1.04] tracking-tight sm:text-6xl lg:text-7xl" style={{ '--d': '120ms' } as React.CSSProperties}>{t('landing.hero.title')}</h1>
          <p className="anim-rise mt-6 max-w-xl text-lg leading-relaxed text-white/90 sm:text-xl" style={{ '--d': '260ms' } as React.CSSProperties}>{t('landing.hero.lead')}</p>
          <div className="anim-rise mt-9 flex flex-wrap gap-3" style={{ '--d': '400ms' } as React.CSSProperties}>
            <Link to="/login" className={btnSolid}>{t('landing.cta.login')}<ChevronRightIcon size={18} /></Link>
            <Link to="/demo" className={btnSand}>{t('landing.cta.demo')}</Link>
          </div>
        </div>
        <aside className="anim-rise lg:col-span-4 xl:col-span-5 lg:justify-self-end" style={{ '--d': '560ms' } as React.CSSProperties}>
          <div className="max-w-sm rounded-2xl bg-white/12 p-4 ring-1 ring-white/30 backdrop-blur-md">
            <ul aria-hidden="true" className="grid grid-cols-4 gap-1.5 overflow-hidden rounded-xl">
              {DISEASE_CLASSES.map((c) => <li key={c.slug}><ReferenceImage src={referenceImage(c.slug, 1, 'sm')} alt="" className="!aspect-square" /></li>)}
            </ul>
            <p className="mt-3 text-sm font-bold">{t('landing.hero.ai.title')}</p>
            <p className="text-sm text-white/85">{t('landing.hero.ai.body', { classes: DISEASE_CLASSES.length, images: DATASET_TOTAL })}</p>
          </div>
        </aside>
      </div>
      <p className="absolute bottom-3 right-5 hidden text-[0.7rem] text-white/70 sm:block">{t('landing.hero.credit')}</p>
    </section>
  );
}

/* ------------------------------------------------------------------ Vision */
function Vision() {
  const { t } = useI18n();
  const stats = [[DISEASE_CLASSES.length, 'landing.stat.classes'], [DATASET_TOTAL, 'landing.stat.images'], [3, 'landing.stat.spaces'], [2, 'landing.stat.langs']] as const;
  return (
    <section id="vision" aria-labelledby="vision-title" className="scroll-mt-20 bg-white py-20 lg:py-28">
      <div className={`${wrap} grid items-center gap-12 lg:grid-cols-2 lg:gap-20`}>
        <Reveal className="relative mx-auto w-full max-w-md lg:max-w-none">
          <div aria-hidden="true" className="absolute -bottom-4 -left-4 h-full w-full rounded-[2.5rem] bg-clay/40" />
          <img src={asset('vision')} alt="" loading="lazy" decoding="async" width={900} height={1100} className="relative aspect-[4/5] w-full rounded-[2.5rem] object-cover shadow-xl" />
        </Reveal>
        <div>
          <Reveal><Eyebrow>{t('landing.vision.eyebrow')}</Eyebrow><h2 id="vision-title" className={h2}>{t('landing.vision.title')}</h2></Reveal>
          <Reveal delay={100}><p className="mt-6 text-lg leading-relaxed text-olive-950/80">{t('landing.vision.p1')}</p><p className="mt-4 text-lg leading-relaxed text-olive-950/80">{t('landing.vision.p2')}</p></Reveal>
          <Reveal delay={200}>
            <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-8 border-t border-bark-700/20 pt-8">
              {stats.map(([n, k]) => (
                <div key={k}><dd className="font-display text-5xl text-olive-700">{n}</dd><dt className="mt-1 text-sm leading-snug text-olive-950/75">{t(k)}</dt></div>
              ))}
            </dl>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ Fonctionnalités */
function Features() {
  const { t } = useI18n();
  const items = [
    { n: 1, icon: <MissionsIcon />, status: 'available' }, { n: 2, icon: <MapIcon />, status: 'available' },
    { n: 3, icon: <ObservationsIcon />, status: 'available' }, { n: 4, icon: <DropIcon />, status: 'simulation' },
  ] as const;
  return (
    <section id="features" aria-labelledby="features-title" className="scroll-mt-20 bg-sand py-20 lg:py-28">
      <div className={wrap}>
        <Reveal className="mx-auto max-w-2xl text-center"><Eyebrow center>{t('landing.features.eyebrow')}</Eyebrow><h2 id="features-title" className={h2}>{t('landing.features.title')}</h2><p className="mt-4 text-lg text-olive-950/75">{t('landing.features.sub')}</p></Reveal>
        <ul className="mt-14 grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((f, i) => (
            <li key={f.n}>
              <Reveal delay={i * 90} className="h-full border-t-2 border-clay pt-6">
                <span aria-hidden="true" className="flex size-12 items-center justify-center rounded-full bg-olive-700 text-white">{f.icon}</span>
                <h3 className="mt-5 font-display text-2xl text-bark-700">{t(`landing.f${f.n}.title`)}</h3>
                <p className="mt-2 leading-relaxed text-olive-950/80">{t(`landing.f${f.n}.body`)}</p>
                <span className={`mt-4 inline-block rounded-full px-3 py-1 text-xs font-bold ${f.status === 'available' ? 'bg-olive-700/10 text-olive-800' : 'bg-clay/25 text-bark-700'}`}>{t(`landing.status.${f.status}`)}</span>
              </Reveal>
            </li>
          ))}
        </ul>
        <Reveal className="mt-14 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 rounded-2xl border border-dashed border-bark-700/35 px-6 py-5 text-olive-950/85">
          <span className="text-sm font-bold uppercase tracking-[0.16em] text-bark-700">{t('landing.soon.title')}</span>
          {[1, 2, 3].map((n) => <span key={n} className="flex items-center gap-2"><span aria-hidden="true" className="text-clay"><LeafIcon size={18} /></span>{t(`landing.soon.${n}`)}</span>)}
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ Diagnostic IA */
function Diagnosis() {
  const { t } = useI18n();
  const [slug, setSlug] = useState(DISEASE_CLASSES[0].slug);
  const cls = DISEASE_CLASSES.find((c) => c.slug === slug)!;
  const name = (c: DiseaseClass) => t(`ia.${c.slug}.name`);
  return (
    <section id="ai" aria-labelledby="ai-title" className="relative isolate scroll-mt-20 overflow-hidden bg-olive-950 py-20 text-white lg:py-28">
      <img src={asset('band')} alt="" loading="lazy" decoding="async" width={1600} height={900} className="absolute inset-0 -z-20 h-full w-full object-cover opacity-30" />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-olive-950/70" />
      <div className={`${wrap} grid items-center gap-12 lg:grid-cols-2 lg:gap-16`}>
        <div>
          <Reveal><Eyebrow light>{t('landing.ai.eyebrow')}</Eyebrow><h2 id="ai-title" className="mt-4 font-display text-4xl leading-[1.1] sm:text-5xl">{t('landing.ai.title')}</h2><p className="mt-6 text-lg leading-relaxed text-white/85">{t('landing.ai.body')}</p></Reveal>
          <ol className="mt-9 space-y-5">
            {[1, 2, 3].map((n) => (
              <li key={n}><Reveal delay={n * 100} className="flex gap-4">
                <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-clay font-display text-lg text-olive-950">{n}</span>
                <span><span className="block text-lg font-bold">{t(`landing.ai.step${n}.title`)}</span><span className="text-white/80">{t(`landing.ai.step${n}.body`)}</span></span>
              </Reveal></li>
            ))}
          </ol>
          <Reveal delay={400}><p className="mt-8 flex items-start gap-3 rounded-xl bg-white/10 p-4 text-sm text-white/90 ring-1 ring-white/20"><span aria-hidden="true" className="mt-0.5 text-clay"><LeafIcon size={18} /></span>{t('landing.ai.pending')}</p></Reveal>
        </div>

        <Reveal delay={150}>
          <div className="overflow-hidden rounded-3xl bg-white text-olive-950 shadow-2xl">
            <div className="relative">
              <ReferenceImage key={slug} src={referenceImage(cls.slug, 1)} alt={t('ia.image.alt', { name: name(cls), n: 1 })} className="anim-fade !aspect-[16/11]" />
              <span className="absolute left-3 top-3 rounded-md bg-olive-950/70 px-2 py-0.5 text-[0.7rem] font-semibold text-white backdrop-blur-sm">{t('ia.tag.illustration')}</span>
            </div>
            <div className="p-5 sm:p-6">
              <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${cls.kind === 'healthy' ? 'bg-olive-700/12 text-olive-800' : 'bg-clay/30 text-bark-700'}`}>{t(`ia.kind.${cls.kind}`)}</span>
              <h3 className="mt-2 font-display text-3xl">{name(cls)}</h3>
              <p className="mt-1 text-olive-950/80">{t(`ia.${cls.slug}.summary`)}</p>
              <div role="group" aria-label={t('landing.ai.pick')} className="mt-5 grid grid-cols-4 gap-2">
                {DISEASE_CLASSES.map((c) => (
                  <button key={c.slug} type="button" aria-pressed={c.slug === slug} aria-label={name(c)} onClick={() => setSlug(c.slug)}
                    className={`overflow-hidden rounded-lg transition ${c.slug === slug ? 'ring-2 ring-olive-700 ring-offset-2' : 'opacity-70 hover:opacity-100'}`}>
                    <ReferenceImage src={referenceImage(c.slug, 1, 'sm')} alt="" className="!aspect-square" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ Galerie */
function Gallery() {
  const { t } = useI18n();
  const by = Object.fromEntries(DISEASE_CLASSES.map((c) => [c.slug, c])) as Record<string, DiseaseClass>;
  const tile = (c: DiseaseClass, n: number, cls: string, delay: number) => (
    <Reveal delay={delay} className={`group relative overflow-hidden rounded-2xl bg-olive-800 ${cls}`}>
      <ReferenceImage src={referenceImage(c.slug, n)} alt={t('ia.image.alt', { name: t(`ia.${c.slug}.name`), n })} className="h-full !aspect-auto transition duration-700 motion-safe:group-hover:scale-105" />
      <div aria-hidden="true" className="absolute inset-0 bg-linear-to-t from-olive-950/80 via-transparent to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-4 text-white sm:p-5">
        <span className={`inline-block rounded-full px-2.5 py-0.5 text-[0.7rem] font-bold ${c.kind === 'healthy' ? 'bg-olive-500 text-white' : 'bg-clay text-olive-950'}`}>{t(`ia.kind.${c.kind}`)}</span>
        <p className="mt-1.5 font-display text-xl sm:text-2xl">{t(`ia.${c.slug}.name`)}</p>
      </div>
    </Reveal>
  );
  return (
    <section id="gallery" aria-labelledby="gallery-title" className="scroll-mt-20 bg-white py-20 lg:py-28">
      <div className={wrap}>
        <Reveal className="mx-auto max-w-2xl text-center"><Eyebrow center>{t('landing.gallery.eyebrow')}</Eyebrow><h2 id="gallery-title" className={h2}>{t('landing.gallery.title')}</h2><p className="mt-4 text-lg text-olive-950/75">{t('landing.gallery.sub')}</p></Reveal>
        <div className="mt-12 grid auto-rows-[13rem] grid-cols-2 gap-3 sm:auto-rows-[16rem] lg:auto-rows-[15rem] lg:grid-cols-4 lg:gap-4">
          {tile(by.alternaria, 2, 'col-span-2 row-span-2', 0)}
          {tile(by.rosette, 1, '', 100)}
          {tile(by.rust, 1, '', 200)}
          {tile(by.healthy, 3, 'col-span-2', 300)}
        </div>
        <p className="mt-5 text-center text-sm text-olive-950/70">{t('landing.gallery.note')}</p>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ Outils */
function Tools() {
  const { t } = useI18n();
  const roles = [{ k: 'farmer', n: 5 }, { k: 'tech', n: 3 }, { k: 'admin', n: 4 }] as const;
  return (
    <section id="tools" aria-labelledby="tools-title" className="scroll-mt-20 bg-sand py-20 lg:py-28">
      <div className={wrap}>
        <Reveal className="mx-auto max-w-2xl text-center"><Eyebrow center>{t('landing.tools.eyebrow')}</Eyebrow><h2 id="tools-title" className={h2}>{t('landing.tools.title')}</h2><p className="mt-4 text-lg text-olive-950/75">{t('landing.tools.sub')}</p></Reveal>
        <div className="mt-14 grid gap-10 md:grid-cols-3">
          {roles.map((r, i) => (
            <Reveal key={r.k} delay={i * 100} className="border-t-2 border-clay pt-6">
              <h3 className="font-display text-2xl text-bark-700">{t(`landing.role.${r.k}`)}</h3>
              <ul className="mt-4 space-y-3">
                {Array.from({ length: r.n }, (_, j) => (
                  <li key={j} className="flex items-start gap-3 text-olive-950/85"><span aria-hidden="true" className="mt-1 text-olive-500"><LeafIcon size={18} /></span>{t(`landing.tools.${r.k}.${j + 1}`)}</li>
                ))}
              </ul>
            </Reveal>
          ))}
        </div>
        <Reveal className="mt-16 flex flex-col items-start justify-between gap-5 rounded-2xl bg-clay px-6 py-7 text-olive-950 sm:flex-row sm:items-center sm:px-10">
          <div><p className="font-display text-2xl sm:text-3xl">{t('landing.try.title')}</p><p className="mt-1 max-w-xl">{t('landing.try.body')}</p></div>
          <Link to="/demo" className={`${btnBase} shrink-0 bg-white text-bark-700 shadow-md hover:bg-sand`}>{t('landing.cta.start')}</Link>
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ Avantages */
function Benefits() {
  const { t } = useI18n();
  return (
    <section id="benefits" aria-labelledby="benefits-title" className="scroll-mt-20 bg-white py-20 lg:py-28">
      <div className={wrap}>
        <Reveal className="mx-auto max-w-2xl text-center"><Eyebrow center>{t('landing.benefits.eyebrow')}</Eyebrow><h2 id="benefits-title" className={h2}>{t('landing.benefits.title')}</h2></Reveal>
        <ul className="mt-14 grid gap-x-10 gap-y-10 sm:grid-cols-2">
          {[1, 2, 3, 4].map((n) => (
            <li key={n}><Reveal delay={(n % 2) * 100} className="flex gap-5">
              <span aria-hidden="true" className="font-display text-5xl leading-none text-clay">{n}</span>
              <span><span className="block font-display text-2xl text-olive-950">{t(`landing.b${n}.title`)}</span><span className="mt-1 block text-lg leading-relaxed text-olive-950/80">{t(`landing.b${n}.body`)}</span></span>
            </Reveal></li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ Appel à l'action + pied de page */
function FinalCta() {
  const { t } = useI18n();
  return (
    <section aria-labelledby="final-title" className="relative isolate overflow-hidden bg-olive-950 py-24 text-center text-white lg:py-32">
      <img src={asset('cta')} alt="" loading="lazy" decoding="async" width={1600} height={800} className="absolute inset-0 -z-20 h-full w-full object-cover" />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-olive-950/70" />
      <Reveal className={`${wrap} max-w-3xl`}>
        <h2 id="final-title" className="font-display text-4xl leading-[1.1] sm:text-5xl lg:text-6xl">{t('landing.final.title')}</h2>
        <p className="mx-auto mt-5 max-w-xl text-lg text-white/90">{t('landing.final.body')}</p>
        <div className="mt-9 flex flex-wrap justify-center gap-3"><Link to="/login" className={btnSolid}>{t('landing.cta.login')}<ChevronRightIcon size={18} /></Link><Link to="/demo" className={btnLine}>{t('landing.cta.demo')}</Link></div>
      </Reveal>
    </section>
  );
}

function Footer() {
  const { t } = useI18n();
  return (
    <footer className="bg-olive-950 text-white/85">
      <div className={`${wrap} grid gap-10 py-14 md:grid-cols-12`}>
        <div className="md:col-span-5"><Logo light size={44} /><p className="mt-4 max-w-sm leading-relaxed">{t('landing.footer.tagline')}</p></div>
        <nav aria-label={t('landing.footer.platform')} className="md:col-span-4">
          <p className="text-[0.72rem] font-bold uppercase tracking-[0.2em] text-clay">{t('landing.footer.platform')}</p>
          <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1">{NAV.map(([id, key]) => <li key={id}><a href={`#${id}`} className="inline-flex min-h-10 items-center hover:text-white hover:underline">{t(key)}</a></li>)}</ul>
        </nav>
        <div className="md:col-span-3">
          <p className="text-[0.72rem] font-bold uppercase tracking-[0.2em] text-clay">{t('landing.footer.access')}</p>
          <ul className="mt-4 space-y-1"><li><Link to="/login" className="inline-flex min-h-10 items-center hover:text-white hover:underline">{t('landing.cta.login')}</Link></li><li><Link to="/demo" className="inline-flex min-h-10 items-center hover:text-white hover:underline">{t('landing.cta.demo')}</Link></li></ul>
        </div>
      </div>
      <div className="border-t border-white/10"><div className={`${wrap} flex flex-col gap-2 py-5 text-sm text-white/70 sm:flex-row sm:justify-between`}><p>{t('landing.footer.rights', { year: new Date().getFullYear() })}</p><p>{t('landing.footer.note')}</p></div></div>
    </footer>
  );
}

export function LandingPage() {
  return (
    <div className="min-h-full bg-sand font-sans text-olive-950">
      <FallbackNotice />
      <Header />
      <main><Hero /><Vision /><Features /><Diagnosis /><Gallery /><Tools /><Benefits /><FinalCta /></main>
      <Footer />
    </div>
  );
}
