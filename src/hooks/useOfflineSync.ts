'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { createClient } from '@/utils/supabase/client';
import { db } from '@/lib/offlineDB';
import { sincronizarPendentes, resetarOrdensTravadas } from '@/lib/syncService';

export function useOfflineSync() {
  const supabase = createClient();
  const [syncing, setSyncing] = useState(false);
  const [showSyncedMsg, setShowSyncedMsg] = useState(false);
  const isSyncingRef = useRef(false);

  // Destrava ordens que ficaram no limbo após recarregar a página
  useEffect(() => {
    resetarOrdensTravadas();
  }, []);

  // Total de ordens no IDB (pendentes, erro ou sincronizando)
  const totalCount = useLiveQuery(
    () => db.ordens_pendentes.count(),
    [],
    0
  );

  const errorCount = useLiveQuery(
    () => db.ordens_pendentes.where('status').equals('erro').count(),
    [],
    0
  );

  const syncingCount = useLiveQuery(
    () => db.ordens_pendentes.where('status').equals('sincronizando').count(),
    [],
    0
  );

  const sincronizar = useCallback(async () => {
    if (isSyncingRef.current || !navigator.onLine) return;
    isSyncingRef.current = true;
    setSyncing(true);
    try {
      const { enviadas } = await sincronizarPendentes(supabase);
      if (enviadas > 0) {
        setShowSyncedMsg(true);
        try {
          const bc = new BroadcastChannel('sync-channel');
          bc.postMessage({ type: 'sync-success' });
          bc.close();
        } catch {}
        setTimeout(() => setShowSyncedMsg(false), 3000);
      }
    } finally {
      isSyncingRef.current = false;
      setSyncing(false);
    }
  }, [supabase]);

  // Auto-sync reativo: dispara quando volta online ou quando detecta itens pendentes
  useEffect(() => {
    if (navigator.onLine && (totalCount ?? 0) > 0) {
      sincronizar();
    }
  }, [totalCount, sincronizar]);

  // Listener para evento 'online' nativo
  useEffect(() => {
    const handleOnline = () => {
      sincronizar();
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [sincronizar]);

  return {
    totalCount: totalCount ?? 0,
    pendingCount: totalCount ?? 0, // compatibilidade
    errorCount: errorCount ?? 0,
    syncingCount: syncingCount ?? 0,
    syncing: syncing || (syncingCount ?? 0) > 0,
    showSyncedMsg,
    sincronizarPendentes: sincronizar,
  };
}
