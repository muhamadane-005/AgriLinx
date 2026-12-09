/**
 * Illustration originale : des parcelles vues du ciel, la trajectoire d'un drone et des marqueurs d'observation
 * (cercle plein = position estimée, pointillés = position approximative), comme sur la carte de l'application.
 * Décorative uniquement : aucune donnée réelle ni fictive n'y est représentée.
 */
const PARCELS: Array<{ x: number; y: number; w: number; h: number; fill: string; pattern: 'h' | 'v' | 'dots' | 'none'; o?: number }> = [
  { x: -140, y: 40, w: 400, h: 290, fill: '#1d6b3b', pattern: 'h' },
  { x: 270, y: 40, w: 330, h: 290, fill: '#2f7d4f', pattern: 'v', o: 0.55 },
  { x: 610, y: 40, w: 330, h: 290, fill: '#14532d', pattern: 'h' },
  { x: -140, y: 340, w: 320, h: 330, fill: '#a8895a', pattern: 'none', o: 0.28 },
  { x: 190, y: 340, w: 420, h: 330, fill: '#1d6b3b', pattern: 'v' },
  { x: 620, y: 340, w: 320, h: 330, fill: '#2f7d4f', pattern: 'dots', o: 0.5 },
  { x: -140, y: 680, w: 440, h: 330, fill: '#2f7d4f', pattern: 'h', o: 0.5 },
  { x: 310, y: 680, w: 300, h: 330, fill: '#14532d', pattern: 'v' },
  { x: 620, y: 680, w: 320, h: 330, fill: '#1d6b3b', pattern: 'dots' },
];

export function FieldIllustration({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 800 1000" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="fi-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#14532d" />
          <stop offset="1" stopColor="#0a2a18" />
        </linearGradient>
        <pattern id="fi-h" width="16" height="16" patternUnits="userSpaceOnUse"><path d="M0 8H16" stroke="#f5f1e8" strokeOpacity=".14" strokeWidth="2" /></pattern>
        <pattern id="fi-v" width="16" height="16" patternUnits="userSpaceOnUse"><path d="M8 0V16" stroke="#f5f1e8" strokeOpacity=".14" strokeWidth="2" /></pattern>
        <pattern id="fi-dots" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="10" cy="10" r="2.2" fill="#f5f1e8" fillOpacity=".16" /></pattern>
      </defs>
      <rect width="800" height="1000" fill="url(#fi-bg)" />

      <g transform="rotate(-16 400 500)">
        {PARCELS.map((p, i) => (
          <g key={i}>
            <rect x={p.x} y={p.y} width={p.w} height={p.h} rx="6" fill={p.fill} fillOpacity={p.o ?? 0.7} />
            {p.pattern !== 'none' && <rect x={p.x} y={p.y} width={p.w} height={p.h} rx="6" fill={`url(#fi-${p.pattern})`} />}
          </g>
        ))}
        {/* parcelle en cours d'analyse : cadre en coins */}
        <g stroke="#f5f1e8" strokeWidth="3" strokeLinecap="round" fill="none" opacity=".9">
          <path d="M208 392v-34h34M572 358h34v34M606 618v34h-34M242 652h-34v-34" />
        </g>
      </g>

      {/* trajectoire du drone */}
      <path
        className="anim-flight"
        d="M70 300H560C640 300 640 372 560 372H240C160 372 160 444 240 444H560"
        fill="none" stroke="#f5f1e8" strokeOpacity=".9" strokeWidth="3" strokeLinecap="round" strokeDasharray="2 14"
      />
      <g className="anim-drone">
        <g transform="translate(560 444)" fill="none" stroke="#f5f1e8" strokeWidth="3" strokeLinecap="round">
          <ellipse cx="0" cy="34" rx="22" ry="7" fill="#0a2a18" fillOpacity=".35" stroke="none" />
          <path d="M-16 -16L16 16M16 -16L-16 16" />
          <circle cx="-18" cy="-18" r="9" fill="#0a2a18" fillOpacity=".6" />
          <circle cx="18" cy="-18" r="9" fill="#0a2a18" fillOpacity=".6" />
          <circle cx="-18" cy="18" r="9" fill="#0a2a18" fillOpacity=".6" />
          <circle cx="18" cy="18" r="9" fill="#0a2a18" fillOpacity=".6" />
          <rect x="-8" y="-8" width="16" height="16" rx="5" fill="#f5f1e8" stroke="none" />
          <circle r="2.6" fill="#e8710a" stroke="none" />
        </g>
      </g>

      {/* observations : position estimée (cercle plein) et position approximative (pointillés) */}
      <g>
        <circle cx="430" cy="585" r="32" fill="#e8710a" fillOpacity=".16" stroke="#e8710a" strokeWidth="2.5" />
        <circle className="anim-ping" cx="430" cy="585" r="32" fill="none" stroke="#e8710a" strokeWidth="2" />
        <circle cx="430" cy="585" r="9" fill="#e8710a" stroke="#f5f1e8" strokeWidth="3" />
        <circle cx="655" cy="520" r="50" fill="#e8710a" fillOpacity=".07" stroke="#e8710a" strokeWidth="2.5" strokeDasharray="7 7" />
        <circle cx="655" cy="520" r="8" fill="#e8710a" stroke="#f5f1e8" strokeWidth="3" />
        <circle cx="690" cy="650" r="18" fill="#e8710a" fillOpacity=".16" stroke="#e8710a" strokeWidth="2.5" />
        <circle cx="690" cy="650" r="6" fill="#e8710a" stroke="#f5f1e8" strokeWidth="3" />
      </g>
    </svg>
  );
}
