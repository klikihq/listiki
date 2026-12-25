// The product name lives here. manifest.json has to repeat it, because Chrome
// cannot read a constant from there; tests/unit checks that the two match.
export const APP_NAME = 'Listiki';
export const APP_SUBTITLE = 'Open source directory launcher';
export const PRIVACY_URL = 'https://github.com/klikihq/listiki/blob/main/PRIVACY.md';

export const MAX_OPEN_TABS = 10;
export const VERSION_COUNT = 4;
export const TEXT_LIMITS = { tagline: 60, short: 160 };
export const IMAGE_LIMITS = { logo: 1024 * 1024, screenshot: 2 * 1024 * 1024 };
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

export const STATUSES = [
  { id: 'todo', label: 'To do' },
  { id: 'opened', label: 'Opened' },
  { id: 'submitted', label: 'Submitted' },
  { id: 'live', label: 'Live' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'skipped', label: 'Skipped' },
];

export const PRICING_MODELS = ['Free', 'Freemium', 'Free trial', 'Paid', 'Open source'];

export const SOCIAL_LINKS = [
  { id: 'x', label: 'X (Twitter)' },
  { id: 'linkedin', label: 'LinkedIn' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'facebook', label: 'Facebook' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'github', label: 'GitHub' },
];
