import type { Intent } from './api';

/** Each mode's name and icon, as every screen shows them. */
export const INTENT = {
  dating: { title: 'Dating', icon: 'like' },
  networking: { title: 'Networking', icon: 'briefcase' },
} as const satisfies Record<Intent, { title: string; icon: string }>;
export const INTENTS = Object.keys(INTENT) as Intent[];
