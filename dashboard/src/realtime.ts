import {useEffect, useRef, useState} from 'react';
import {createClient, type RealtimePostgresChangesPayload} from '@supabase/supabase-js';
import type {Session} from '../../shared/client';

export type RealtimeEventInfo = {
  table: 'time_entries' | 'breaks';
  eventType: 'INSERT' | 'UPDATE' | 'DELETE';
  userId?: string;
  entryId?: string;
  timestamp: string;
};

export function useSupabaseRealtime(
  session: Session | null,
  enabled: boolean,
  onEvent: (event: RealtimeEventInfo) => void
): {connected: boolean} {
  const [connected, setConnected] = useState(false);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    const url = import.meta.env.VITE_SUPABASE_URL?.trim();
    const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
    const realtimeJwt = session?.realtimeToken ?? session?.accessToken;

    if (!enabled || !realtimeJwt || !url || !anonKey) {
      setConnected(false);
      return;
    }

    let active = true;
    const supabase = createClient(url, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });

    const handleChange =
      (table: 'time_entries' | 'breaks') =>
      (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => {
        if (!active) return;
        const record = (payload.new && Object.keys(payload.new).length ? payload.new : payload.old) as Record<
          string,
          unknown
        >;
        const userId = typeof record?.user_id === 'string' ? record.user_id : undefined;
        const entryId =
          table === 'time_entries'
            ? typeof record?.id === 'string'
              ? record.id
              : undefined
            : typeof record?.time_entry_id === 'string'
              ? record.time_entry_id
              : undefined;
        onEventRef.current({
          table,
          eventType: payload.eventType,
          userId,
          entryId,
          timestamp: new Date().toISOString(),
        });
      };

    const channel = supabase
      .channel('shiftline-attendance-live')
      .on('postgres_changes', {event: '*', schema: 'public', table: 'time_entries'}, handleChange('time_entries'))
      .on('postgres_changes', {event: '*', schema: 'public', table: 'breaks'}, handleChange('breaks'));

    void supabase.realtime.setAuth(realtimeJwt).then(() => {
      if (!active) return;
      channel.subscribe(status => {
        if (active) setConnected(status === 'SUBSCRIBED');
      });
    }).catch(() => {
      if (active) setConnected(false);
    });

    return () => {
      active = false;
      setConnected(false);
      void supabase.removeChannel(channel);
    };
  }, [enabled, session?.realtimeToken, session?.accessToken]);

  return {connected};
}
