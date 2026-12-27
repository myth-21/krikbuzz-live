export const APP_NAME = 'Krikbuzz Live';

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL?.trim() || 'http://localhost:5000/api'
).replace(/\/+$/, '');

export const NAV_LINKS = [
  { label: 'Home', to: '/' },
  { label: 'Live Matches', to: '/matches' },
];

export const PLATFORM_HIGHLIGHTS = [
  {
    title: 'Real-Time Scoreboard',
    description:
      'Designed around instant ball-by-ball coverage, over summaries, and crisp match state visibility.',
  },
  {
    title: 'Interactive Fan Zone',
    description:
      'Built for cricket fans to follow key moments together with match discussions and community predictions.',
  },
  {
    title: 'AI Match Insights',
    description:
      'Powered to pair live match context with intelligent commentary, momentum reads, and quick recaps.',
  },
];
