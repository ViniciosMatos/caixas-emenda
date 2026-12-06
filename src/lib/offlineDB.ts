/**
 * os_offline_db — Dexie (IndexedDB) para OSes criadas offline.
 * Compatível com Service Worker (sem dependência de window/document).
 */
import Dexie, { type Table } from 'dexie';

// ─── Tipos ────────────────────────────────────────────────────────────────────

export interface FotoOffline {
  categoria: 'poste' | 'caixa_aberta' | 'caixa_fechada' | 'contexto' | 'cabo_inicial' | 'cabo_final' | 'antes' | 'depois';
  /** data:image/jpeg;base64,... */
  base64: string;
  nome: string;
}

export interface LocalizacaoOffline {
  tipo: 'principal' | 'cabo_inicial' | 'cabo_final';
  lat: number;
  lng: number;
  precisao_gps?: number | null;
}

export interface DadosOS {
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
  observacoes: string | null;
  cor_capilar_alimentacao?: string | null;
  regiao?: string | null;
  bap?: number | null;
  parafuso_j?: number | null;
  alca_pre_moldada?: number | null;
  olhal?: number | null;
  dieletrico?: number | null;
  fecho_dentado?: number | null;
  fita_aco?: number | null;
}

export interface OrdemPendente {
  id?: number;
  /** UUID gerado offline */
  localId: string;
  dados_os: DadosOS;
  localizacoes?: LocalizacaoOffline[];
  fotos: FotoOffline[];
  created_at: string;
  status: 'pendente' | 'sincronizando' | 'erro';
  erro_msg?: string;
}

export interface AuthCache {
  key: string;
  value: string;
}

// ─── DB ───────────────────────────────────────────────────────────────────────

class OsOfflineDB extends Dexie {
  ordens_pendentes!: Table<OrdemPendente, number>;
  auth_cache!: Table<AuthCache, string>;

  constructor() {
    super('os_offline_db');
    this.version(1).stores({
      ordens_pendentes: '++id, localId, status, created_at',
      auth_cache: 'key',
    });
  }
}

export const db = new OsOfflineDB();

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** File → base64 data-URL */
export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
  });
}

/** base64 data-URL → Blob */
export function base64ToBlob(base64: string, mimeType = 'image/jpeg'): Blob {
  const [, data] = base64.split(',');
  const bytes = atob(data);
  const buf = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) buf[i] = bytes.charCodeAt(i);
  return new Blob([buf], { type: mimeType });
}

/** Salva credenciais de auth no IDB para uso do Service Worker */
export async function salvarAuthCache(
  sessionToken: string,
  supabaseUrl: string,
  supabaseAnonKey: string
) {
  await db.auth_cache.bulkPut([
    { key: 'session_token', value: sessionToken },
    { key: 'supabase_url', value: supabaseUrl },
    { key: 'supabase_anon_key', value: supabaseAnonKey },
  ]);
}
