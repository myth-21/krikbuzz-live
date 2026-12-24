import { APP_NAME, CURRENT_PHASE } from '../utils/constants.js';

function Footer() {
  return (
    <footer className="border-t border-stadium-700/70 bg-stadium-950/80">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-6 text-xs text-slate-400 sm:flex-row sm:px-6 lg:px-8">
        <p>
          <span className="font-medium text-slate-200">{APP_NAME}</span> &mdash; Real-Time Cricket
          Match Centre with AI
        </p>
        <p className="font-mono text-slate-500">{CURRENT_PHASE}</p>
      </div>
    </footer>
  );
}

export default Footer;
