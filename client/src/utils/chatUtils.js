/**
 * Pure helper that appends a chat message only if its `id` is not already present,
 * maintaining chronological order (createdAt ascending, id tie-breaker).
 * Used to guarantee duplicate REST/WebSocket deliveries never duplicate UI rows.
 */
export const mergeChatMessage = (messages, incoming) => {
  if (!incoming || !incoming.id) return messages;
  const incomingId = String(incoming.id);

  if (messages.some((m) => String(m.id) === incomingId)) {
    return messages;
  }

  const next = [...messages, incoming];
  next.sort((a, b) => {
    const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    if (timeA !== timeB) return timeA - timeB;
    return String(a.id).localeCompare(String(b.id));
  });
  return next;
};
