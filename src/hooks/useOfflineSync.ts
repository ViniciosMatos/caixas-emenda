'use client';

import { useEffect, useState, useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { createClient } from '@/utils/supabase/client';
import { db } from '@/lib/offlineDB';
import { sincronizarPendentes } from '@/lib/syncService';

export function useOfflineSync() {
  const supabase = createClient();
  const [syncing, setSyncing] = useState(false);
  const [showSyncedMsg, setShowSyncedMsg] = useState(false);

  // Contagem reativa via Dexie live query
  const pendingCount = useLiveQuery(
    () => db.ordens_pendentes.where('status').anyOf(['pendente', 'erro']).count(),
    [],
    0
  );

  const errorCount = useLiveQuery(
    () => db.ordens_pendentes.where('status').equals('erro').count(),
    [],
    0
  );

  const sincronizar = useCallback(async () => {
    if (syncing || !navigator.onLine) return;
    setSyncing(true);
    try {
      const { enviadas } = await sincronizarPendentes(supabase);
      if (enviadas > 0) {
        setShowSyncedMsg(true);
        try {
          const bc = new BroadcastChannel('sync-channel');
          bc.postMessage({ type: 'sync-success' });
          bc.close();
        } catch (e) {}
        setTimeout(() => setShowSyncedMsg(false), 3000);
      }
    } finally {
      setSyncing(false);
    }
  }, [syncing, supabase]);

  // Auto-sync quando volta online
  useEffect(() => {
    const handleOnline = () => {
      sincronizar();
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [sincronizar]);

  // Tenta sincronizar no mount se já estiver online com pendentes
  useEffect(() => {
    if (navigator.onLine && pendingCount && pendingCount > 0) {
      sincronizar();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    pendingCount: pendingCount ?? 0,
    errorCount: errorCount ?? 0,
    syncing,
    showSyncedMsg,
    sincronizarPendentes: sincronizar,
  };
}
