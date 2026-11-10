'use client';

import { Loader2, Wifi, WifiOff, RefreshCw } from 'lucide-react';
import { useOfflineSync } from '@/hooks/useOfflineSync';

export default function OfflineSyncBadge() {
  const {
    totalCount,
    errorCount,
    syncing,
    showSyncedMsg,
    sincronizarPendentes,
  } = useOfflineSync();

  // Nada para mostrar — tudo sincronizado e msg já sumiu
  if (totalCount === 0 && !showSyncedMsg) return null;

  // Mensagem de "tudo sincronizado" (por 3s)
  if (totalCount === 0 && showSyncedMsg) {
    return (
      <div className="flex items-center gap-1.5 text-emerald-400 text-[11px] font-bold px-2 py-1 bg-emerald-950/30 border border-emerald-800/30 rounded-full">
        <Wifi className="h-3 w-3" />
        <span>Todas sincronizadas</span>
      </div>
    );
  }

  // Badge com pendentes ou sincronizando
  return (
    <div className="flex items-center gap-2 px-2 py-1 bg-amber-950/40 border border-amber-700/40 rounded-xl">
      <div className="flex items-center gap-1.5">
        {errorCount > 0 && !syncing ? (
          <WifiOff className="h-3.5 w-3.5 text-red-400 shrink-0" />
        ) : syncing ? (
          <Loader2 className="h-3.5 w-3.5 text-cyan-400 animate-spin shrink-0" />
        ) : (
          <div className="h-2 w-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
        )}
        <span className="text-[11px] font-bold text-amber-300 whitespace-nowrap">
          {syncing
            ? `Sincronizando ${totalCount} O.S....`
            : `${totalCount} O.S. pendente${totalCount !== 1 ? 's' : ''}`}
          {errorCount > 0 && !syncing && (
            <span className="text-red-400 ml-1">({errorCount} erro{errorCount !== 1 ? 's' : ''})</span>
          )}
        </span>
      </div>

      <button
        onClick={sincronizarPendentes}
        disabled={syncing || !navigator?.onLine}
        className="flex items-center gap-1 text-[10px] font-bold text-amber-200 bg-amber-800/40 hover:bg-amber-700/50 border border-amber-600/30 rounded-lg px-2 py-0.5 disabled:opacity-40 disabled:cursor-not-allowed transition-all active:scale-95 whitespace-nowrap"
        title={!navigator?.onLine ? 'Sem conexão' : 'Sincronizar agora'}
      >
        {syncing ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <RefreshCw className="h-3 w-3" />
        )}
        {syncing ? 'Enviando...' : 'Sincronizar'}
      </button>
    </div>
  );
}
