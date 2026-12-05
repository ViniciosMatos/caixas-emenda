import type { SupabaseClient } from '@supabase/supabase-js'
import { templateUsesSigla, type RegiaoInput } from './padraoCaixa'

export interface SavePadroesParams {
  empresaId: string
  cto_template: string | null
  ceo_template: string | null
  regioes: RegiaoInput[]
}

/**
 * Persiste templates de CTO/CEO e regiões de uma empresa no Supabase.
 * Compartilhado entre Admin e Coordenador após autorização específica de cada rota.
 */
export async function saveEmpresaPadroesInDb(
  client: SupabaseClient,
  payload: SavePadroesParams
): Promise<void> {
  const ctoTpl = payload.cto_template?.trim() || null
  const ceoTpl = payload.ceo_template?.trim() || null

  let { error: empErr } = await client
    .from('empresas')
    .update({
      cto_template: ctoTpl,
      ceo_template: ceoTpl,
      cto_padrao_ativo: Boolean(ctoTpl),
      ceo_padrao_ativo: Boolean(ceoTpl),
    })
    .eq('id', payload.empresaId)

  // Fallback se cto_template/ceo_template ainda não estiverem no schema cache do Supabase
  if (
    empErr &&
    (empErr.code === 'PGRST204' ||
      empErr.code === '42703' ||
      empErr.message?.includes('ceo_template') ||
      empErr.message?.includes('cto_template'))
  ) {
    const isCustomCto = Boolean(ctoTpl && ctoTpl !== '{N}-{N}-CTO-{N}')
    const isStandardCeo = !ceoTpl || ceoTpl.startsWith('{SIGLA}-{N}-{N}')
    if (isCustomCto || !isStandardCeo) {
      throw new Error(
        'Execute a migration supabase/migrations/20261204_add_empresa_padroes_regioes.sql no Supabase SQL Editor para habilitar templates personalizados.'
      )
    }
    const ceoSufixo = ceoTpl ? ceoTpl.replace('{SIGLA}-{N}-{N}', '') || '-CD-1x16' : '-CD-1x16'
    const retry = await client
      .from('empresas')
      .update({
        cto_padrao_ativo: Boolean(ctoTpl),
        ceo_padrao_ativo: Boolean(ceoTpl),
        ceo_sufixo: ceoSufixo,
      })
      .eq('id', payload.empresaId)
    empErr = retry.error
  }

  if (empErr) throw new Error(empErr.message)

  const vistos = new Set<string>()
  const regioesLimpas = payload.regioes
    .map((r, idx) => ({
      empresa_id: payload.empresaId,
      nome: r.nome.trim(),
      sigla_ceo: r.sigla_ceo ? r.sigla_ceo.trim().toUpperCase() : null,
      ordem: idx + 1,
      ativa: r.ativa !== false,
    }))
    .filter((r) => {
      if (!r.nome) return false
      const key = r.nome.toLowerCase()
      if (vistos.has(key)) return false
      vistos.add(key)
      return true
    })

  if (templateUsesSigla(ctoTpl) || templateUsesSigla(ceoTpl)) {
    const semSigla = regioesLimpas.find((r) => !r.sigla_ceo)
    if (semSigla) {
      throw new Error(
        `Informe a sigla da região "${semSigla.nome}" pois o padrão configurado usa {SIGLA}.`
      )
    }
  }

  const { error: delErr } = await client
    .from('empresa_regioes')
    .delete()
    .eq('empresa_id', payload.empresaId)

  if (delErr) throw new Error(delErr.message)

  if (regioesLimpas.length > 0) {
    const { error: insErr } = await client
      .from('empresa_regioes')
      .insert(regioesLimpas)

    if (insErr) throw new Error(insErr.message)
  }
}
