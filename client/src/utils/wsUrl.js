import { API_BASE_URL } from './constants.js';

/**
 * Derives the WebSocket endpoint URL for a match:
 *   ws://localhost:5000/ws?matchId=<id>&since=<seq>
 * Automatically upgrades to wss:// when served over HTTPS.
 */
export const buildMatchWsUrl = (matchId, since = 0) => {
  const configuredWsBase = import.meta.env.VITE_WS_BASE_URL?.trim();
  const safeSince = Number.isInteger(since) && since >= 0 ? since : 0;

  let baseOrigin;
  if (configuredWsBase) {
    baseOrigin = configuredWsBase.replace(/\/+$/, '');
  } else {
    let apiUrl;
    try {
      apiUrl = new URL(API_BASE_URL, window.location.origin);
    } catch {
      apiUrl = new URL(window.location.origin);
    }
    const isPageHttps =
      typeof window !== 'undefined' && window.location.protocol === 'https:';
    const wsProtocol =
      isPageHttps || apiUrl.protocol === 'https:' ? 'wss:' : 'ws:';
    baseOrigin = `${wsProtocol}//${apiUrl.host}`;
  }

  const wsUrl = new URL(`${baseOrigin}/ws`);
  wsUrl.searchParams.set('matchId', matchId);
  wsUrl.searchParams.set('since', String(safeSince));
  return wsUrl.toString();
};
