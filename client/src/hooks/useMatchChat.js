import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchMatchChat, sendMatchChatMessage } from '../services/chatService.js';
import { mergeChatMessage } from '../utils/chatUtils.js';

export const useMatchChat = ({ matchId, isAuthenticated }) => {
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [sendErrorType, setSendErrorType] = useState(''); // 'moderation' | 'rate_limit' | 'unavailable' | 'generic'

  const mountedRef = useRef(true);
  const activeMatchRef = useRef(matchId);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadHistory = useCallback(async () => {
    if (!matchId) {
      setMessages([]);
      setIsLoading(false);
      setError('');
      return;
    }

    setIsLoading(true);
    setError('');
    try {
      const data = await fetchMatchChat(matchId, { limit: 50 });
      if (!mountedRef.current || activeMatchRef.current !== matchId) return;
      const list = Array.isArray(data.messages) ? data.messages : [];
      setMessages((prev) => {
        let merged = [];
        for (const msg of list) {
          merged = mergeChatMessage(merged, msg);
        }
        // Preserve any live WS message that arrived while history was in flight
        for (const msg of prev) {
          if (String(msg.matchId || '').toLowerCase() === String(matchId).toLowerCase()) {
            merged = mergeChatMessage(merged, msg);
          }
        }
        return merged;
      });
    } catch (err) {
      if (!mountedRef.current || activeMatchRef.current !== matchId) return;
      setError(err.message || 'Unable to load fan chat.');
    } finally {
      if (mountedRef.current && activeMatchRef.current === matchId) {
        setIsLoading(false);
      }
    }
  }, [matchId]);

  useEffect(() => {
    activeMatchRef.current = matchId;
    setMessages([]);
    setSendError('');
    setSendErrorType('');
    loadHistory();
  }, [matchId, loadHistory]);

  const handleIncomingChat = useCallback((incomingMessage) => {
    if (!mountedRef.current || !incomingMessage) return;
    if (
      String(incomingMessage.matchId || '').toLowerCase() !==
      String(activeMatchRef.current || '').toLowerCase()
    ) {
      return;
    }
    setMessages((prev) => mergeChatMessage(prev, incomingMessage));
  }, []);

  const sendMessage = useCallback(
    async (rawText) => {
      if (!matchId || !isAuthenticated) {
        return { ok: false, error: 'Please log in to send messages.' };
      }

      const text = String(rawText || '').trim();
      if (!text) {
        setSendError('Please enter a message before sending.');
        setSendErrorType('generic');
        return { ok: false };
      }
      if (text.length > 500) {
        setSendError('Messages must be 500 characters or fewer.');
        setSendErrorType('generic');
        return { ok: false };
      }

      setIsSending(true);
      setSendError('');
      setSendErrorType('');

      try {
        const data = await sendMatchChatMessage(matchId, text);
        if (!mountedRef.current) return { ok: false };
        if (data?.message) {
          setMessages((prev) => mergeChatMessage(prev, data.message));
        }
        return { ok: true, message: data?.message };
      } catch (err) {
        if (!mountedRef.current) return { ok: false };
        const status = err.status;
        if (status === 422) {
          setSendErrorType('moderation');
          setSendError(
            err.message || 'Your message was blocked by moderation for violating community guidelines.'
          );
        } else if (status === 429) {
          setSendErrorType('rate_limit');
          setSendError(err.message || 'Too many messages. Please slow down and try again.');
        } else if (status === 503) {
          setSendErrorType('unavailable');
          setSendError(
            err.message || 'Chat moderation is temporarily unavailable. Please try again shortly.'
          );
        } else {
          setSendErrorType('generic');
          setSendError(err.message || 'Unable to send message. Please check your connection.');
        }
        return { ok: false, status, error: err.message };
      } finally {
        if (mountedRef.current) {
          setIsSending(false);
        }
      }
    },
    [matchId, isAuthenticated]
  );

  const clearSendError = useCallback(() => {
    setSendError('');
    setSendErrorType('');
  }, []);

  return {
    messages,
    isLoading,
    error,
    isSending,
    sendError,
    sendErrorType,
    sendMessage,
    clearSendError,
    handleIncomingChat,
    retry: loadHistory,
  };
};
