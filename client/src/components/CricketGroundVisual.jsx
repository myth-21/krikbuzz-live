function CricketGroundVisual() {
  return (
    <figure className="relative mx-auto w-full max-w-[400px]" aria-label="Cricket ground and pitch illustration">
      <svg
        viewBox="0 0 360 280"
        className="w-full drop-shadow-lg"
        role="img"
        aria-label="Aerial cricket stadium oval with pitch strip, stumps, bat, and stitched red cricket ball"
      >
        <defs>
          <clipPath id="ovalClip">
            <ellipse cx="180" cy="140" rx="164" ry="118" />
          </clipPath>
        </defs>

        {/* Stadium outer rim */}
        <ellipse cx="180" cy="140" rx="172" ry="126" fill="var(--border-default)" />
        {/* Outfield base */}
        <ellipse cx="180" cy="140" rx="164" ry="118" fill="var(--field-outer)" />

        {/* Mown outfield stripes */}
        <g clipPath="url(#ovalClip)">
          {[20, 68, 116, 164, 212, 260, 308].map((x) => (
            <rect key={x} x={x} y="16" width="24" height="248" fill="var(--field-stripe)" />
          ))}
        </g>

        {/* Boundary rope */}
        <ellipse
          cx="180"
          cy="140"
          rx="156"
          ry="110"
          fill="none"
          stroke="var(--pitch-crease)"
          strokeOpacity="0.82"
          strokeWidth="2.5"
        />

        {/* 30-yard inner fielding circle */}
        <ellipse
          cx="180"
          cy="140"
          rx="98"
          ry="72"
          fill="var(--field-inner)"
          fillOpacity="0.55"
          stroke="var(--pitch-crease)"
          strokeOpacity="0.65"
          strokeWidth="2"
          strokeDasharray="6 6"
        />

        {/* 22-yard cricket pitch */}
        <rect
          x="160"
          y="80"
          width="40"
          height="120"
          rx="4"
          fill="var(--pitch-strip)"
          stroke="#b39a6e"
          strokeWidth="1.5"
        />

        {/* Popping creases */}
        <line x1="150" y1="98" x2="210" y2="98" stroke="var(--pitch-crease)" strokeWidth="2.2" />
        <line x1="150" y1="182" x2="210" y2="182" stroke="var(--pitch-crease)" strokeWidth="2.2" />

        {/* Top & bottom wicket stumps */}
        {[171, 180, 189].map((cx) => (
          <g key={cx}>
            <circle cx={cx} cy="89" r="2.2" fill="#5c401f" />
            <circle cx={cx} cy="191" r="2.2" fill="#5c401f" />
          </g>
        ))}

        {/* Stylized cricket bat emblem resting at bottom-left */}
        <g transform="translate(56,162) rotate(-28)">
          <rect x="0" y="0" width="8" height="32" rx="3" fill="#1e293b" stroke="#e2e8f0" strokeWidth="1" />
          <rect x="-7" y="29" width="22" height="58" rx="4" fill="#d9a66c" stroke="#6d471d" strokeWidth="2" />
          <line x1="4" y1="33" x2="4" y2="83" stroke="#b68145" strokeWidth="1.6" />
        </g>

        {/* Stitched red leather cricket ball at top-right */}
        <g transform="translate(274,76)">
          <circle cx="0" cy="0" r="22" fill="#b91c2c" stroke="#f8d486" strokeWidth="2" />
          <path
            d="M-16 -9c8 6 20 8.5 32 6.5"
            stroke="#fff7ed"
            strokeWidth="2"
            strokeDasharray="3.2 2.4"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M-16 4c12-2 24 .5 32 6.5"
            stroke="#fff7ed"
            strokeWidth="2"
            strokeDasharray="3.2 2.4"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="-7" cy="-10" r="4" fill="#ffffff" fillOpacity="0.24" />
        </g>
      </svg>

      <figcaption className="mt-3 text-center text-sm font-semibold text-ink-secondary">
        22-yard match centre &middot; Ready for live coverage
      </figcaption>
    </figure>
  );
}

export default CricketGroundVisual;
