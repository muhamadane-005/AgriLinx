import type { SVGProps } from 'react';

/**
 * Logo AgriLYNX : un œil de lynx (amande) dont l'iris est une feuille,
 * posé sur un repère de localisation, avec deux pinceaux d'oreilles de lynx.
 * Dessin original, vectoriel, sans dépendance.
 */
export function LogoMark({ size = 40, ...rest }: { size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      role="img"
      aria-label="AgriLYNX"
      {...rest}
    >
      <rect width="64" height="64" rx="14" fill="#14532d" />
      {/* pinceaux d'oreilles */}
      <path d="M13 22 L17 8 L25 18 Z" fill="#a8895a" />
      <path d="M51 22 L47 8 L39 18 Z" fill="#a8895a" />
      {/* œil */}
      <path d="M6 36c8-12 17-17 26-17s18 5 26 17c-8 12-17 17-26 17S14 48 6 36z" fill="#f5f1e8" />
      <circle cx="32" cy="36" r="12" fill="#2f7d4f" />
      {/* feuille-iris */}
      <path d="M32 25c7 3 9 10 4 17-7-1-10-7-4-17z" fill="#f5f1e8" />
      <path d="M32 27v13" stroke="#2f7d4f" strokeWidth="1.5" strokeLinecap="round" />
      {/* repère de position */}
      <circle cx="32" cy="36" r="2.2" fill="#e8710a" />
    </svg>
  );
}

export function Logo({ light = false, size = 40 }: { light?: boolean; size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark size={size} />
      <span className={`text-xl font-extrabold tracking-tight ${light ? 'text-cream' : 'text-forest-800'}`}>
        Agri<span className="text-alert">LYNX</span>
      </span>
    </span>
  );
}
