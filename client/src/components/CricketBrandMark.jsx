function CricketBrandMark({ size = 'md' }) {
  const dimension = size === 'lg' ? 'h-12 w-12' : 'h-10 w-10';

  return (
    <span
      aria-hidden="true"
      className={`inline-flex ${dimension} shrink-0 items-center justify-center rounded-xl border border-gold-border shadow-sm`}
      style={{ backgroundColor: '#7f1220' }}
    >
      <svg viewBox="0 0 36 36" className="h-7 w-7" fill="none">
        <circle cx="18" cy="18" r="13" fill="#b91c2c" stroke="#f8d486" strokeWidth="1.4" />
        <path
          d="M8.5 11.5c5 4 12.5 5.5 19.5 4.2"
          stroke="#fff7ed"
          strokeWidth="1.4"
          strokeDasharray="2.2 1.8"
          strokeLinecap="round"
        />
        <path
          d="M8 20.5c7-1.2 14.5.3 19.5 4.3"
          stroke="#fff7ed"
          strokeWidth="1.4"
          strokeDasharray="2.2 1.8"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

export default CricketBrandMark;
