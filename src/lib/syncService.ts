/**
 * syncService — Sincronização de OSes pendentes com o Supabase.
 * Usado pelo hook useOfflineSync (foreground) e pelo SW (background).
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { db, base64ToBlob, type OrdemPendente } from './offlineDB';
import { normalizarLocalizacoes } from './localizacoes';
import { normalizarTipoServico } from './servicos';

// ─── Upload de fotos ──────────────────────────────────────────────────────────

async function uploadFoto(
  supabase: SupabaseClient,
  base64: string,
  nome: string,
  osId: string,
  categoria: string
): Promise<string> {
  const blob = base64ToBlob(base64, 'image/jpeg');
  const ext = nome.split('.').pop() || 'jpg';
  const path = `${osId}/${categoria}_${Date.now()}.${ext}`;

  const { error } = await supabase.storage
    .from('os-fotos')
    .upload(path, blob, { cacheControl: '3600', upsert: true });

  if (error) throw new Error(`Upload ${categoria}: ${error.message}`);

  const { data } = supabase.storage.from('os-fotos').getPublicUrl(path);
  return data.publicUrl;
}

// ─── Sincronização de uma OS ──────────────────────────────────────────────────

async function sincronizarUmaOS(
  supabase: SupabaseClient,
  ordem: OrdemPendente
): Promise<void> {
  // 1. Upload das fotos
  const urlsFotos: { categoria: string; url: string }[] = [];
  for (const foto of ordem.fotos) {
    const url = await uploadFoto(
      supabase,
      foto.base64,
      foto.nome,
      ordem.localId,
      foto.categoria
    );
    urlsFotos.push({ categoria: foto.categoria, url });
  }

  // 2. Inserir/Atualizar OS principal (upsert idempotente para suportar reconexão/retry)
  const { lat: legacyLat, lng: legacyLng, ...osPayload } = ordem.dados_os;
  const tipoNormalizado = normalizarTipoServico(osPayload.tipo_servico);
  const { error: osError } = await supabase
    .from('ordens_servico')
    .upsert({
      id: ordem.localId,
      ...osPayload,
      tipo_servico: tipoNormalizado,
      status: 'concluida',
      closed_at: ordem.created_at,
    }, { onConflict: 'id' });

  if (osError) throw new Error(`Insert OS: ${osError.message}`);

  // 2b. Inserir/Atualizar localizações em os_localizacoes (com fallback legado)
  const locs = normalizarLocalizacoes(
    ordem.localizacoes,
    legacyLat,
    legacyLng,
    ordem.dados_os.tipo_servico
  );

  if (locs.length > 0) {
    await supabase.from('os_localizacoes').delete().eq('os_id', ordem.localId);
    const { error: locError } = await supabase
      .from('os_localizacoes')
      .insert(
        locs.map((loc) => ({
          os_id: ordem.localId,
          tipo: loc.tipo,
          lat: loc.lat,
          lng: loc.lng,
          precisao_gps: loc.precisao_gps ?? null,
        }))
      );
    if (locError) {
      throw new Error(`Insert Localizações: ${locError.message}`);
    }
  }

  // 3. Inserir registros de fotos (remove antigas antes para idempotência)
  await supabase.from('os_fotos').delete().eq('os_id', ordem.localId);

  for (const { categoria, url } of urlsFotos) {
    const { error: fotoError } = await supabase
      .from('os_fotos')
      .insert({ os_id: ordem.localId, url_foto: url, categoria });
    if (fotoError) {
      console.warn(`Registro foto ${categoria}:`, fotoError.message);
    }
  }
}

// ─── Trava em memória & Helpers ──────────────────────────────────────────────

let isSyncInProgress = false;

/** Destrava OSes que ficaram presas em status 'sincronizando' após refresh/queda */
export async function resetarOrdensTravadas(): Promise<void> {
  try {
    await db.ordens_pendentes
      .where('status')
      .equals('sincronizando')
      .modify({ status: 'pendente' });
  } catch (err) {
    console.warn('Erro ao resetar ordens travadas no IDB:', err);
  }
}

// ─── Sincronização em lote ────────────────────────────────────────────────────

export interface SyncResult {
  enviadas: number;
  erros: number;
}

export async function sincronizarPendentes(
  supabase: SupabaseClient
): Promise<SyncResult> {
  if (isSyncInProgress) {
    return { enviadas: 0, erros: 0 };
  }
  isSyncInProgress = true;

  try {
    // 1. Destrava qualquer OS que tenha ficado em 'sincronizando'
    await resetarOrdensTravadas();

    const pendentes = await db.ordens_pendentes
      .where('status')
      .anyOf(['pendente', 'erro'])
      .toArray();

    let enviadas = 0;
    let erros = 0;

    for (const ordem of pendentes) {
      if (ordem.id === undefined) continue;

      // Marca como sincronizando
      await db.ordens_pendentes.update(ordem.id, { status: 'sincronizando' });

      try {
        await sincronizarUmaOS(supabase, ordem);
        // Sucesso → remove do IDB
        await db.ordens_pendentes.delete(ordem.id);
        enviadas++;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`Falha ao sincronizar OS ${ordem.localId}:`, msg);
        await db.ordens_pendentes.update(ordem.id, {
          status: 'erro',
          erro_msg: msg,
        });
        erros++;
      }
    }

    return { enviadas, erros };
  } finally {
    isSyncInProgress = false;
  }
}

// ─── Criar cliente Supabase a partir do auth_cache (para uso no SW) ──────────

export async function criarClienteDoCache(): Promise<SupabaseClient | null> {
  try {
    const [urlRow, keyRow, tokenRow] = await Promise.all([
      db.auth_cache.get('supabase_url'),
      db.auth_cache.get('supabase_anon_key'),
      db.auth_cache.get('session_token'),
    ]);

    if (!urlRow || !keyRow || !tokenRow) return null;

    const client = createClient(urlRow.value, keyRow.value, {
      global: {
        headers: { Authorization: `Bearer ${tokenRow.value}` },
      },
    });

    return client;
  } catch {
    return null;
  }
}
