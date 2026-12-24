export const APP_NAME = 'Krikbuzz Live';
export const CURRENT_PHASE = 'Phase 1 • Project Initialization';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.trim() || 'http://localhost:5000/api';

export const NAV_LINKS = [{ label: 'Home', to: '/' }];

export const ARCHITECTURE_MODULES = [
  {
    phase: 'Phase 1',
    title: 'React + Vite + Tailwind',
    description:
      'Modular client shell with React Router, reusable Axios API instance, dark stadium theme, and live health probe.',
  },
  {
    phase: 'Phase 1',
    title: 'Express + MongoDB Core',
    description:
      'ES module backend with validated env config, reusable Mongoose connector, request logging, CORS, and central error handling.',
  },
  {
    phase: 'Upcoming',
    title: 'Auth & Live Match Features',
    description:
      'JWT authentication, WebSocket ball-by-ball updates, predictions, leaderboard, fan chat, and Gemini AI commentary come in later phases.',
  },
];
