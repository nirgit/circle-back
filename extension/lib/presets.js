const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

/** Quick choices shown in the popup and in the right-click menu. */
export const PRESETS = [
  { id: '5m', label: '5 min', long: 'In 5 minutes', ms: 5 * MINUTE },
  { id: '15m', label: '15 min', long: 'In 15 minutes', ms: 15 * MINUTE },
  { id: '30m', label: '30 min', long: 'In 30 minutes', ms: 30 * MINUTE },
  { id: '1h', label: '1 hour', long: 'In 1 hour', ms: HOUR },
  { id: '4h', label: '4 hours', long: 'In 4 hours', ms: 4 * HOUR },
  { id: '12h', label: '12 hours', long: 'In 12 hours', ms: 12 * HOUR },
  { id: '24h', label: '24 hours', long: 'In 24 hours', ms: 24 * HOUR },
];

export const SNOOZE_MS = 15 * MINUTE;

export function presetById(id) {
  return PRESETS.find((p) => p.id === id) ?? null;
}
