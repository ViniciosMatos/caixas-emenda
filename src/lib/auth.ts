/**
 * auth.ts — Utilitários centralizados de autenticação (client-side).
 *
 * clearAuthData() deve ser chamada em TODO ponto de logout/expiração,
 * garantindo que localStorage e IDB estejam sempre limpos juntos.
 */
import { db } from './offlineDB'

/** Chaves do localStorage relacionadas ao perfil cacheado do técnico */
const LOCAL_STORAGE_AUTH_KEYS = [
  'cached_tecnico_id',
  'cached_empresa_id',
  'cached_empresa_nome',
  'cached_empresa_ids_list',
  'cached_nome',
  'cached_role',
]

/**
 * Limpa todos os dados de autenticação do cliente:
 * - localStorage (perfil cacheado)
 * - IndexedDB Dexie (auth_cache: session_token, supabase_url, supabase_anon_key)
 *
 * Não lança exceções — falhas individuais são logadas e ignoradas
 * para garantir que a limpeza continue mesmo em ambiente restrito (ex: modo privado).
 */
export async function clearAuthData(): Promise<void> {
  console.warn('[Auth] Iniciando limpeza de dados de sessão...')

  // 1. localStorage
  try {
    LOCAL_STORAGE_AUTH_KEYS.forEach((key) => localStorage.removeItem(key))
    console.warn('[Auth] localStorage limpo:', LOCAL_STORAGE_AUTH_KEYS)
  } catch (err) {
    console.error('[Auth] Erro ao limpar localStorage:', err)
  }

  // 2. IDB auth_cache (Dexie) — tokens usados pelo Service Worker
  try {
    await db.auth_cache.clear()
    console.warn('[Auth] IDB auth_cache limpo.')
  } catch (err) {
    console.error('[Auth] Erro ao limpar IDB auth_cache:', err)
  }

  console.warn('[Auth] Limpeza de sessão concluída.')
}
