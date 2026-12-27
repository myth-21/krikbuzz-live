import { useTheme } from '../hooks/useTheme.js';

const THEME_OPTIONS = [
  {
    value: 'light',
    label: 'Light',
    icon: (
      <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <circle cx="10" cy="10" r="3.5" />
        <path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    value: 'dark',
    label: 'Dark',
    icon: (
      <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M15.8 12.6A6.5 6.5 0 0 1 7.4 4.2a6.5 6.5 0 1 0 8.4 8.4Z" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
];

function ThemeSwitcher({ compact = false }) {
  const { resolvedTheme, setPreference } = useTheme();

  return (
    <div
      role="radiogroup"
      aria-label="Color theme"
      className="inline-flex items-center rounded-xl border border-line bg-surface-muted p-1"
    >
      {THEME_OPTIONS.map((option) => {
        const isActive = resolvedTheme === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={isActive}
            onClick={() => setPreference(option.value)}
            className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg text-sm font-semibold transition ${
              compact ? 'px-2.5 sm:px-3' : 'px-3'
            } ${
              isActive
                ? 'bg-pitch text-pitch-ink shadow-sm'
                : 'text-ink-secondary hover:bg-surface hover:text-ink'
            }`}
          >
            {option.icon}
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export default ThemeSwitcher;
