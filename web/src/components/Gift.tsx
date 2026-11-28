/** Wrapping paper, ribbon and bow. Flat shapes only: the page is the present. */
export function Paper() {
  return (
    <svg className="paper" aria-hidden="true">
      <defs>
        <pattern id="wrap" width="168" height="168" patternUnits="userSpaceOnUse" patternTransform="rotate(-8) scale(1.35)">
          <rect width="168" height="168" fill="#f3ebdd" />
          {/* violet discs and half-discs */}
          <circle cx="28" cy="30" r="15" fill="#3b1e8c" />
          <path d="M112 0 a26 26 0 0 0 52 0z" fill="#3b1e8c" />
          <path d="M112 168 a26 26 0 0 1 52 0z" fill="#3b1e8c" />
          {/* coral quarter-circles */}
          <path d="M84 84 L84 54 A30 30 0 0 1 114 84 Z" fill="#ff5c39" />
          <path d="M10 140 L10 118 A22 22 0 0 1 32 140 Z" fill="#ff5c39" />
          {/* lime squares, set like lattice points */}
          <rect x="132" y="104" width="14" height="14" fill="#c8ff2e" stroke="#1b1240" strokeWidth="2.5" />
          <rect x="52" y="96" width="9" height="9" fill="#c8ff2e" stroke="#1b1240" strokeWidth="2" />
          {/* ink crosses: lattice marks */}
          <path d="M70 18v16M62 26h16" stroke="#1b1240" strokeWidth="3" strokeLinecap="round" />
          <path d="M140 52v12M134 58h12" stroke="#1b1240" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M40 74v10M35 79h10" stroke="#1b1240" strokeWidth="2.5" strokeLinecap="round" />
          {/* squiggle */}
          <path d="M92 134 q8 -10 16 0 t16 0 t16 0" fill="none" stroke="#1b1240" strokeWidth="3" strokeLinecap="round" />
          <circle cx="150" cy="18" r="4" fill="#1b1240" />
          <circle cx="58" cy="150" r="5" fill="#1b1240" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#wrap)" />
    </svg>
  );
}

/** The bow. The ribbon bands are drawn by .giftcol so they always cross exactly here. */
export function Bow() {
  return (
    <svg className="bow" viewBox="0 0 240 190" aria-hidden="true">
      <path d="M112 92 L70 166 L92 160 L100 180 L124 100 Z" fill="#a7d61a" stroke="#1b1240" strokeWidth="4" strokeLinejoin="round" />
      <path d="M128 92 L170 166 L148 160 L140 180 L116 100 Z" fill="#a7d61a" stroke="#1b1240" strokeWidth="4" strokeLinejoin="round" />
      <path d="M118 78 C 70 10, 8 22, 26 74 C 38 110, 92 100, 118 84 Z" fill="#c8ff2e" stroke="#1b1240" strokeWidth="4" strokeLinejoin="round" />
      <path d="M122 78 C 170 10, 232 22, 214 74 C 202 110, 148 100, 122 84 Z" fill="#c8ff2e" stroke="#1b1240" strokeWidth="4" strokeLinejoin="round" />
      <path d="M50 58 C 70 46, 92 60, 108 74" fill="none" stroke="#1b1240" strokeWidth="3" strokeLinecap="round" />
      <path d="M190 58 C 170 46, 148 60, 132 74" fill="none" stroke="#1b1240" strokeWidth="3" strokeLinecap="round" />
      <rect x="102" y="62" width="36" height="36" rx="10" fill="#c8ff2e" stroke="#1b1240" strokeWidth="4" />
    </svg>
  );
}

/** A wax seal, pressed onto sealed cards. */
export function WaxSeal({ size = 92 }: { size?: number }) {
  return (
    <svg className="wax" width={size} height={size} viewBox="0 0 100 100" aria-label="Sealed with ML-DSA-87">
      <path
        d="M50 4c6 0 9 5 14 6s10-2 14 2 2 9 5 13 8 6 9 11-3 9-3 14 4 9 3 14-6 8-9 12-2 9-6 12-9 1-14 3-8 6-14 6-9-5-14-6-10 2-14-2-2-9-5-13-8-6-9-11 3-9 3-14-4-9-3-14 6-8 9-12 2-9 6-12 9-1 14-3 8-6 14-6z"
        fill="#c2261a"
      />
      <circle cx="50" cy="50" r="31" fill="none" stroke="#7e130b" strokeWidth="3" />
      <circle cx="50" cy="50" r="25" fill="#d8392b" />
      <path d="M38 38h24v24H38zM38 50h24M50 38v24" fill="none" stroke="#7e130b" strokeWidth="3.4" strokeLinejoin="round" />
      <path d="M30 22c6-4 14-6 20-6" fill="none" stroke="#ff8f80" strokeWidth="3" strokeLinecap="round" opacity=".7" />
    </svg>
  );
}
