import {useEffect, useRef, useState} from 'react';
import type {Session} from '../../shared/client';

export type RealtimeEventInfo = {
  table: 'time_entries' | 'breaks';
  eventType: 'INSERT' | 'UPDATE' | 'DELETE';
  userId?: string;
  entryId?: string;
  timestamp: string;
};

/**
 * Connects to the backend cookie-authenticated SSE stream (/events) so no raw JWT
 * is ever exposed to dashboard JavaScript.
 */
export function useSupabaseRealtime(
  session: Session | null,
  enabled: boolean,
  onEvent: (event: RealtimeEventInfo) => void
): {connected: boolean} {
  const [connected, setConnected] = useState(false);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    const base = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
    if (!enabled || !session || !base || typeof EventSource === 'undefined') {
      setConnected(false);
      return;
    }

    const source = new EventSource(`${base}/events`, {withCredentials: true});
    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false);
    source.onmessage = message => {
      try {
        const parsed = JSON.parse(message.data) as RealtimeEventInfo;
        if (parsed && (parsed.table === 'time_entries' || parsed.table === 'breaks')) {
          onEventRef.current(parsed);
        }
      } catch {
        // ignore heartbeats or malformed frames
      }
    };

    return () => {
      setConnected(false);
      source.close();
    };
  }, [enabled, session]);

  return {connected};
}
