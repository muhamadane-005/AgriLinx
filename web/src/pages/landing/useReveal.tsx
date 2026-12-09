import { useEffect, useRef, useState, type CSSProperties, type ElementType, type ReactNode } from 'react';

/** Vrai si l'utilisateur demande moins de mouvement (les effets de défilement sont alors désactivés). */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Apparition douce au défilement. Sans IntersectionObserver (anciens navigateurs, tests), le contenu est affiché tout de suite. */
export function Reveal({ as, delay = 0, className = '', children }: { as?: ElementType; delay?: number; className?: string; children: ReactNode }) {
  const Tag = as ?? 'div';
  const ref = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    const el = ref.current;
    if (shown || !el) return;
    const io = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) { setShown(true); io.disconnect(); } }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    io.observe(el);
    return () => io.disconnect();
  }, [shown]);
  return <Tag ref={ref} className={`rv ${shown ? 'rv-in' : ''} ${className}`} style={{ '--rv-d': `${delay}ms` } as CSSProperties}>{children}</Tag>;
}
