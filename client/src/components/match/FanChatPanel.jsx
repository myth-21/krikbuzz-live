import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

const MAX_CHAT_LENGTH = 500;

const formatMessageTime = (isoString) => {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

function ChatConnectionDot({ state }) {
  const isLive = state === 'live' || state === 'completed';
  const isReconnecting = state === 'reconnecting' || state === 'connecting';

  const label = isLive
    ? 'Live'
    : state === 'connecting'
      ? 'Connecting'
      : state === 'reconnecting'
        ? 'Reconnecting'
        : 'Offline';

  const toneClass = isLive
    ? 'border-pitch bg-pitch-soft text-pitch-text'
    : isReconnecting
      ? 'border-gold-border bg-gold-soft text-gold'
      : 'border-ball bg-ball-soft text-ball';

  const dotClass = isLive ? 'bg-pitch' : isReconnecting ? 'bg-gold' : 'bg-ball';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold ${toneClass}`}
      aria-label={`Chat connection status: ${label}`}
    >
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
      {label}
    </span>
  );
}

function FanChatPanel({
  messages,
  isLoading,
  error,
  isSending,
  sendError,
  sendErrorType,
  isAuthenticated,
  currentUserId,
  connectionState,
  onSendMessage,
  onClearSendError,
  onRetry,
}) {
  const [draft, setDraft] = useState('');
  const [hasUnreadBelow, setHasUnreadBelow] = useState(false);

  const listRef = useRef(null);
  const autoScrollRef = useRef(true);
  const prevCountRef = useRef(0);

  // Smart auto-scroll: only follow new messages if user is near the bottom
  useEffect(() => {
    const el = listRef.current;
    const countIncreased = messages.length > prevCountRef.current;
    prevCountRef.current = messages.length;

    if (!el || !countIncreased) return;

    if (autoScrollRef.current) {
      el.scrollTop = el.scrollHeight;
      setHasUnreadBelow(false);
    } else {
      setHasUnreadBelow(true);
    }
  }, [messages.length]);

  const handleScroll = () => {
    const el = listRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 80;
    autoScrollRef.current = nearBottom;
    if (nearBottom) {
      setHasUnreadBelow(false);
    }
  };

  const scrollToBottom = () => {
    const el = listRef.current;
    if (!el) return;
    autoScrollRef.current = true;
    setHasUnreadBelow(false);
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  };

  const trimmedLength = draft.trim().length;
  const remaining = MAX_CHAT_LENGTH - draft.length;
  const isNearLimit = remaining <= 50;

  const submitDraft = async () => {
    if (isSending || trimmedLength === 0 || draft.length > MAX_CHAT_LENGTH) return;
    autoScrollRef.current = true;
    const res = await onSendMessage(draft);
    if (res?.ok) {
      setDraft('');
    }
  };

  const handleFormSubmit = (event) => {
    event.preventDefault();
    submitDraft();
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submitDraft();
    }
  };

  const handleDraftChange = (event) => {
    setDraft(event.target.value);
    if (sendError && onClearSendError) {
      onClearSendError();
    }
  };

  const errorBannerTone =
    sendErrorType === 'rate_limit'
      ? 'border-gold-border bg-gold-soft text-gold'
      : 'border-ball bg-ball-soft text-ball';

  return (
    <section
      aria-labelledby="fan-chat-heading"
      className="scoreboard-card flex flex-col overflow-hidden rounded-3xl"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-muted px-6 py-4 sm:px-7">
        <div>
          <h2 id="fan-chat-heading" className="font-display text-2xl font-extrabold text-ink">
            Fan Chat
          </h2>
          <p className="text-sm font-medium text-ink-muted">
            Live match discussion &middot; AI moderated
          </p>
        </div>
        <ChatConnectionDot state={connectionState} />
      </div>

      {/* Message Stream */}
      <div className="relative">
        {isLoading ? (
          <div className="flex h-[320px] flex-col items-center justify-center px-6 text-center">
            <p className="text-base font-bold text-ink">Loading fan chat...</p>
            <p className="mt-1 text-sm text-ink-muted">
              Fetching recent approved messages.
            </p>
          </div>
        ) : error ? (
          <div className="flex h-[320px] flex-col items-center justify-center space-y-4 px-6 text-center">
            <p role="alert" className="text-base font-semibold text-ball">
              {error}
            </p>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex min-h-[42px] cursor-pointer items-center rounded-xl border-2 border-line-strong bg-surface px-5 text-sm font-bold text-ink transition hover:border-pitch hover:text-pitch-text"
            >
              Retry
            </button>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-[260px] flex-col items-center justify-center px-6 text-center">
            <p className="text-base font-bold text-ink">No messages yet</p>
            <p className="mt-1.5 max-w-xs text-sm text-ink-secondary">
              Be the first fan to share your reaction to the match.
            </p>
          </div>
        ) : (
          <div
            ref={listRef}
            onScroll={handleScroll}
            role="log"
            aria-live="polite"
            aria-relevant="additions"
            aria-label="Fan chat messages"
            className="h-[360px] space-y-3 overflow-y-auto px-5 py-4 sm:px-6"
          >
            {messages.map((msg) => {
              const isOwn =
                Boolean(currentUserId) && String(msg.userId) === String(currentUserId);
              return (
                <article
                  key={msg.id}
                  className={`rounded-2xl border px-4 py-3 ${
                    isOwn
                      ? 'border-pitch/55 bg-pitch-soft/55'
                      : 'border-line bg-surface-muted/75'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-sm font-extrabold text-ink">
                        {msg.userName}
                      </span>
                      {isOwn && (
                        <span className="shrink-0 rounded-full border border-pitch bg-surface px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-pitch-text">
                          You
                        </span>
                      )}
                    </div>
                    <time
                      dateTime={msg.createdAt}
                      className="shrink-0 text-xs font-semibold text-ink-muted"
                    >
                      {formatMessageTime(msg.createdAt)}
                    </time>
                  </div>
                  {/* Plain React text rendering — strictly immune to HTML/script injection */}
                  <p className="mt-1 whitespace-pre-wrap break-words text-base leading-snug text-ink-secondary">
                    {msg.text}
                  </p>
                </article>
              );
            })}
          </div>
        )}

        {hasUnreadBelow && (
          <button
            type="button"
            onClick={scrollToBottom}
            className="absolute bottom-3 left-1/2 -translate-x-1/2 cursor-pointer rounded-full border border-pitch bg-surface px-4 py-1.5 text-xs font-extrabold text-pitch-text shadow-md transition hover:bg-pitch-soft"
          >
            New messages &darr;
          </button>
        )}
      </div>

      {/* Composer or Guest Sign-In CTA */}
      <div className="border-t border-line bg-surface px-5 py-4 sm:px-6">
        {isAuthenticated ? (
          <form onSubmit={handleFormSubmit} className="space-y-3">
            {sendError && (
              <div
                role="alert"
                className={`rounded-xl border-2 px-3.5 py-2.5 text-sm font-semibold ${errorBannerTone}`}
              >
                {sendError}
              </div>
            )}

            <label htmlFor="fan-chat-input" className="sr-only">
              Write a fan chat message
            </label>
            <textarea
              id="fan-chat-input"
              rows={2}
              maxLength={MAX_CHAT_LENGTH}
              value={draft}
              onChange={handleDraftChange}
              onKeyDown={handleKeyDown}
              disabled={isSending}
              placeholder="Share your reaction... (Enter to send, Shift+Enter for newline)"
              className="w-full resize-none rounded-xl border-2 border-line-strong bg-surface-muted px-3.5 py-2.5 text-base text-ink placeholder:text-ink-muted focus:border-pitch disabled:opacity-60"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p
                className={`text-xs font-bold ${
                  isNearLimit ? 'text-gold' : 'text-ink-muted'
                }`}
                aria-live="polite"
              >
                {draft.length} / {MAX_CHAT_LENGTH} characters &middot; Max 5 per 10s
              </p>

              <button
                type="submit"
                disabled={isSending || trimmedLength === 0}
                className="inline-flex min-h-[42px] cursor-pointer items-center justify-center rounded-xl bg-pitch px-5 text-sm font-extrabold text-pitch-ink transition hover:bg-pitch-hover disabled:cursor-not-allowed disabled:opacity-55"
              >
                {isSending ? 'Checking & Sending...' : 'Send'}
              </button>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-pitch/40 bg-pitch-soft/45 px-4 py-3">
            <p className="text-sm font-bold text-ink">
              Log in to join the live fan chat.
            </p>
            <div className="flex shrink-0 gap-2">
              <Link
                to="/login"
                className="inline-flex min-h-[38px] items-center rounded-lg bg-pitch px-4 text-sm font-bold text-pitch-ink transition hover:bg-pitch-hover"
              >
                Log In
              </Link>
              <Link
                to="/signup"
                className="inline-flex min-h-[38px] items-center rounded-lg border border-line-strong bg-surface px-4 text-sm font-bold text-ink transition hover:border-pitch hover:text-pitch-text"
              >
                Sign Up
              </Link>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export default FanChatPanel;
