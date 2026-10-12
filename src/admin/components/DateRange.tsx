export const PRESETS = [
  { key: '7d', label: 'Last 7 days', days: 7 },
  { key: '30d', label: 'Last 30 days', days: 30 },
  { key: '90d', label: 'Last 90 days', days: 90 },
] as const;
export type PresetKey = (typeof PRESETS)[number]['key'];

/** Range in IST calendar days: [start of first day, start of tomorrow). */
export function rangeFor(key: PresetKey): { from: string; to: string; days: number } {
  const days = PRESETS.find((p) => p.key === key)?.days ?? 30;
  const now = new Date();
  const ist = new Date(now.getTime() + 5.5 * 3600e3);
  const tomorrowIst =
    Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + 1) - 5.5 * 3600e3;
  return {
    from: new Date(tomorrowIst - days * 86400e3).toISOString(),
    to: new Date(tomorrowIst).toISOString(),
    days,
  };
}

/** One row of filters above the charts (segmented control). */
export function DateRange({
  value,
  onChange,
}: {
  value: PresetKey;
  onChange: (k: PresetKey) => void;
}) {
  return (
    <div className="ad-seg" role="radiogroup" aria-label="Date range">
      {PRESETS.map((p) => (
        <button
          key={p.key}
          type="button"
          role="radio"
          aria-checked={value === p.key}
          onClick={() => onChange(p.key)}
        >
          {p.label}
        </button>
      ))}
    </div>
  );
}
