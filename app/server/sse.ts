// Server-Sent Events broadcaster
type Listener = (data: string) => void;

const listeners = new Map<string, Set<Listener>>();

export function subscribe(sessionId: string, listener: Listener): () => void {
  if (!listeners.has(sessionId)) {
    listeners.set(sessionId, new Set());
  }
  listeners.get(sessionId)!.add(listener);

  return () => {
    listeners.get(sessionId)?.delete(listener);
    if (listeners.get(sessionId)?.size === 0) {
      listeners.delete(sessionId);
    }
  };
}

export function broadcast(sessionId: string, event: object): void {
  const data = JSON.stringify(event);
  listeners.get(sessionId)?.forEach((listener) => listener(data));
}
