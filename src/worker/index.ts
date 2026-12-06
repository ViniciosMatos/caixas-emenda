/**
 * Custom Service Worker code — bundled by @ducanh2912/next-pwa (customWorkerSrc).
 * Handles Background Sync event 'enviar-os-pendentes'.
 * Runs in SW context: no window/document, but has indexedDB + fetch.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
// SW global scope — typed as any to avoid tsconfig lib conflicts
const swSelf = self as any;

// ─── Tipos (inline — sem import de módulos externos no SW) ────────────────────

interface FotoOffline {
  categoria: string;
  base64: string;
  nome: string;
}

interface LocalizacaoOffline {
  tipo: 'principal' | 'cabo_inicial' | 'cabo_final';
  lat: number;
  lng: number;
  precisao_gps?: number | null;
}

interface DadosOS {
  tipo_servico?: string | null;
  cto_numero: string | null;
  os_numero: string;
  empresa_id: string;
  endereco: string;
  bairro?: string;
  lat?: number | null;
  lng?: number | null;
  tecnico_id: string;
  metros_cabo_utilizados: number;
  potencia?: number | null;
  cor_capilar_alimentacao?: string | null;
  regiao?: string | null;
  bap?: number | null;
  parafuso_j?: number | null;
  alca_pre_moldada?: number | null;
  olhal?: number | null;
  dieletrico?: number | null;
  fecho_dentado?: number | null;
  fita_aco?: number | null;
  observacoes: string | null;
  status: string;
  closed_at: string;
}

function normalizarTipoServicoSW(valor?: string | null): string {
  const key = (valor || '').trim().toLowerCase();
  const map: Record<string, string> = {
    abertura_cto: 'abertura_cto',
    'abertura de cto': 'abertura_cto',
    abertura_ceo: 'abertura_ceo',
    'abertura de ceo': 'abertura_ceo',
    validacao: 'validacao',
    'validação': 'validacao',
    rompimento: 'rompimento',
    lancamento: 'lancamento',
    'lançamento': 'lancamento',
    padronizacao_caixa: 'padronizacao_caixa',
    'padronização de caixa': 'padronizacao_caixa',
    'padronizacao de caixa': 'padronizacao_caixa',
  };
  return map[key] || 'abertura_cto';
}

interface OrdemPendente {
  id: number;
  localId: string;
  dados_os: DadosOS;
  localizacoes?: LocalizacaoOffline[];
  fotos: FotoOffline[];
  created_at: string;
  status: string;
}

// ─── IDB raw helpers (Dexie não disponível aqui — webpack não bundleia) ───────

function abrirIDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('os_offline_db', 1);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function idbGetAll(db: IDBDatabase, store: string): Promise<OrdemPendente[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function idbPut(db: IDBDatabase, store: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    const req = tx.objectStore(store).put(value);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function idbDelete(db: IDBDatabase, store: string, key: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    const req = tx.objectStore(store).delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function idbGet(db: IDBDatabase, store: string, key: string): Promise<{ key: string; value: string } | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// ─── Conversão base64 → Blob ──────────────────────────────────────────────────

function base64ToBlob(base64: string, mimeType = 'image/jpeg'): Blob {
  const [, data] = base64.split(',');
  const bytes = atob(data);
  const buf = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) buf[i] = bytes.charCodeAt(i);
  return new Blob([buf], { type: mimeType });
}

// ─── Processamento da fila ────────────────────────────────────────────────────

async function processarFilaOffline(): Promise<void> {
  const idb = await abrirIDB();

  // Lê credenciais do cache
  const [urlRow, keyRow, tokenRow] = await Promise.all([
    idbGet(idb, 'auth_cache', 'supabase_url'),
    idbGet(idb, 'auth_cache', 'supabase_anon_key'),
    idbGet(idb, 'auth_cache', 'session_token'),
  ]);

  if (!urlRow || !keyRow || !tokenRow) {
    console.warn('[SW] auth_cache vazio — abortando sync');
    return;
  }

  const SUPABASE_URL = urlRow.value;
  const ANON_KEY = keyRow.value;
  const TOKEN = tokenRow.value;

  const headers = {
    Authorization: `Bearer ${TOKEN}`,
    apikey: ANON_KEY,
    'Content-Type': 'application/json',
    Prefer: 'resolution=merge-duplicates,return=minimal',
  };

  const pendentes = (await idbGetAll(idb, 'ordens_pendentes')).filter(
    (o) => o.status === 'pendente' || o.status === 'erro' || o.status === 'sincronizando'
  );

  for (const ordem of pendentes) {
    try {
      // Upload fotos
      const fotoUrls: { categoria: string; url: string }[] = [];

      for (const foto of ordem.fotos) {
        const blob = base64ToBlob(foto.base64);
        const ext = foto.nome.split('.').pop() || 'jpg';
        const path = `${ordem.localId}/${foto.categoria}_${Date.now()}.${ext}`;

        const uploadRes = await fetch(
          `${SUPABASE_URL}/storage/v1/object/os-fotos/${path}`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${TOKEN}`,
              apikey: ANON_KEY,
              'Content-Type': 'image/jpeg',
              'x-upsert': 'true',
            },
            body: blob,
          }
        );

        if (!uploadRes.ok) {
          throw new Error(`Upload foto ${foto.categoria}: ${uploadRes.status}`);
        }

        const publicUrl = `${SUPABASE_URL}/storage/v1/object/public/os-fotos/${path}`;
        fotoUrls.push({ categoria: foto.categoria, url: publicUrl });
      }

      // Insert OS (remove lat/lng legados antes de enviar ao Supabase)
      const { lat: legacyLat, lng: legacyLng, ...osPayload } = ordem.dados_os;
      const tipoNormalizado = normalizarTipoServicoSW(osPayload.tipo_servico);
      const osRes = await fetch(`${SUPABASE_URL}/rest/v1/ordens_servico`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          id: ordem.localId,
          ...osPayload,
          tipo_servico: tipoNormalizado,
          status: 'concluida',
          closed_at: ordem.created_at,
        }),
      });

      if (!osRes.ok) {
        const err = await osRes.text();
        throw new Error(`Insert OS: ${err}`);
      }

      // Insert localizações em os_localizacoes (com fallback legado)
      const isTrecho = tipoNormalizado === 'rompimento' || tipoNormalizado === 'lancamento';
      const localizacoes: LocalizacaoOffline[] =
        ordem.localizacoes && ordem.localizacoes.length > 0
          ? ordem.localizacoes
          : legacyLat != null && legacyLng != null
            ? [
                {
                  tipo: isTrecho ? 'cabo_inicial' : 'principal',
                  lat: legacyLat,
                  lng: legacyLng,
                  precisao_gps: null,
                },
              ]
            : [];

      if (localizacoes.length > 0) {
        const locRes = await fetch(
          `${SUPABASE_URL}/rest/v1/os_localizacoes?on_conflict=os_id,tipo`,
          {
            method: 'POST',
            headers,
            body: JSON.stringify(
              localizacoes.map((loc) => ({
                os_id: ordem.localId,
                tipo: loc.tipo,
                lat: loc.lat,
                lng: loc.lng,
                precisao_gps: loc.precisao_gps ?? null,
              }))
            ),
          }
        );

        if (!locRes.ok) {
          const locErr = await locRes.text();
          throw new Error(`Insert Localizações: ${locErr}`);
        }
      }

      // Insert fotos
      for (const { categoria, url } of fotoUrls) {
        await fetch(`${SUPABASE_URL}/rest/v1/os_fotos`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ os_id: ordem.localId, url_foto: url, categoria }),
        });
      }

      // Sucesso → remove do IDB
      await idbDelete(idb, 'ordens_pendentes', ordem.id);

      try {
        const bc = new BroadcastChannel('sync-channel');
        bc.postMessage({ type: 'sync-success' });
        bc.close();
      } catch (bcErr) {
        console.warn('[SW] BroadcastChannel falhou', bcErr);
      }

      // Notificação nativa (se permissão concedida)
      if (swSelf.registration?.showNotification) {
        await swSelf.registration.showNotification('CTO OS', {
          body: `O.S. ${ordem.dados_os.cto_numero || '#' + ordem.dados_os.os_numero} enviada com sucesso!`,
          icon: '/icons/icon-192x192.png',
          badge: '/icons/icon-192x192.png',
        });
      }
    } catch (err) {
      console.error('[SW] Falha sync OS:', err);
      await idbPut(idb, 'ordens_pendentes', {
        ...ordem,
        status: 'erro',
        erro_msg: String(err),
      });
    }
  }
}

// ─── Listener Background Sync ─────────────────────────────────────────────────

swSelf.addEventListener('sync', (event: any) => {
  if (event.tag === 'enviar-os-pendentes') {
    event.waitUntil(processarFilaOffline());
  }
});

export {};
