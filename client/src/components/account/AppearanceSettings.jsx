import { useTheme } from '../../hooks/useTheme.js';

const OPTIONS = [
  {
    value: 'light',
    title: 'Light Mode',
    subtitle: 'Pavilion Daylight',
    description: 'Warm white backgrounds, cricket green accents, and dark readable text.',
    preview: (
      <div
        aria-hidden="true"
        className="flex h-20 w-full flex-col justify-between rounded-xl border border-[#cfc8b8] bg-[#f5f2ea] p-3"
      >
        <div className="flex items-center justify-between">
          <span className="h-2.5 w-14 rounded-full bg-[#0b6b3a]" />
          <span className="h-2.5 w-6 rounded-full bg-[#cfa034]" />
        </div>
        <div className="rounded-lg border border-[#cfc8b8] bg-white px-2.5 py-2">
          <div className="h-2 w-2/3 rounded-full bg-[#111a15]" />
        </div>
      </div>
    ),
  },
  {
    value: 'dark',
    title: 'Dark Mode',
    subtitle: 'Night Stadium Floodlights',
    description: 'Deep midnight navy surfaces, electric mint accents, and crisp white text.',
    preview: (
      <div
        aria-hidden="true"
        className="flex h-20 w-full flex-col justify-between rounded-xl border border-[#2b3f57] bg-[#0a111a] p-3"
      >
        <div className="flex items-center justify-between">
          <span className="h-2.5 w-14 rounded-full bg-[#22c58b]" />
          <span className="h-2.5 w-6 rounded-full bg-[#f7c755]" />
        </div>
        <div className="rounded-lg border border-[#2b3f57] bg-[#121d2b] px-2.5 py-2">
          <div className="h-2 w-2/3 rounded-full bg-[#f5f7f6]" />
        </div>
      </div>
    ),
  },
  {
    value: 'system',
    title: 'System Mode',
    subtitle: 'Follow Device Setting',
    description: 'Automatically matches your device appearance and updates whenever it changes.',
    preview: (
      <div
        aria-hidden="true"
        className="grid h-20 w-full grid-cols-2 overflow-hidden rounded-xl border border-line-strong"
      >
        <div className="flex flex-col justify-between bg-[#f5f2ea] p-2.5">
          <span className="h-2 w-8 rounded-full bg-[#0b6b3a]" />
          <span className="h-5 rounded bg-white border border-[#cfc8b8]" />
        </div>
        <div className="flex flex-col justify-between bg-[#0a111a] p-2.5">
          <span className="h-2 w-8 rounded-full bg-[#22c58b]" />
          <span className="h-5 rounded bg-[#121d2b] border border-[#2b3f57]" />
        </div>
      </div>
    ),
  },
];

function AppearanceSettings() {
  const { preference, resolvedTheme, setPreference } = useTheme();

  return (
    <div className="space-y-6">
      <div className="space-y-1 border-b border-line pb-5">
        <h2 className="font-display text-2xl font-extrabold text-ink">Appearance Settings</h2>
        <p className="text-base text-ink-secondary">
          Choose how Krikbuzz Live looks on this device. Your preference stays saved after
          refreshing or logging out and back in.
        </p>
      </div>

      <div
        role="radiogroup"
        aria-label="Application theme"
        className="grid gap-4 md:grid-cols-3"
      >
        {OPTIONS.map((option) => {
          const isSelected = preference === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => setPreference(option.value)}
              className={`flex h-full cursor-pointer flex-col rounded-2xl border-2 p-5 text-left transition ${
                isSelected
                  ? 'border-pitch bg-pitch-soft/60 shadow-sm'
                  : 'border-line bg-surface-muted hover:border-line-strong'
              }`}
            >
              {option.preview}

              <div className="mt-4 flex items-center justify-between gap-2">
                <span className="font-display text-lg font-extrabold text-ink">{option.title}</span>
                {isSelected && (
                  <span className="rounded-md bg-pitch px-2.5 py-0.5 text-xs font-bold uppercase text-pitch-ink">
                    Active
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-sm font-bold text-pitch-text">{option.subtitle}</p>
              <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                {option.description}
              </p>
            </button>
          );
        })}
      </div>

      <div className="rounded-2xl border border-line bg-surface-muted px-5 py-4 text-base text-ink-secondary">
        <p>
          Current preference:{' '}
          <strong className="capitalize text-ink">{preference}</strong>
          {preference === 'system' && (
            <>
              {' '}
              (currently displaying <strong className="capitalize text-pitch-text">{resolvedTheme}</strong>{' '}
              mode to match your device)
            </>
          )}
          .
        </p>
      </div>
    </div>
  );
}

export default AppearanceSettings;
