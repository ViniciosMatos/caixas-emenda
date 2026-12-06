'use server'

import { createClient as createBareClient } from '@supabase/supabase-js'
import { createClient } from '@/utils/supabase/server'
import { normalizarLocalizacoes, type OSLocalizacao } from '@/lib/localizacoes'
import {
  extractMateriaisFromRecord,
  isTipoLancamento,
  isTipoTrecho,
  normalizarTipoServico,
} from '@/lib/servicos'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

export interface EmpresaRegiao {
  id: string
  nome: string
  sigla_ceo: string | null
  ordem: number
}

export interface EmpresaVinculada {
  id: string
  nome: string
  cto_padrao_ativo: boolean
  ceo_padrao_ativo: boolean
  ceo_sufixo: string
  cto_template: string | null
  ceo_template: string | null
  regioes: EmpresaRegiao[]
}

export interface TecnicoOSItem {
  id: string
  tipo_servico?: string
  cto_numero: string | null
  os_numero: string
  endereco: string
  status: 'aberta' | 'em_andamento' | 'pendente' | 'concluida'
  created_at: string
  closed_at: string | null
  empresa_id: string | null
}

export interface TecnicoOSDetail {
  id: string
  tipo_servico: string
  cto_numero: string | null
  os_numero: string | null
  endereco: string
  bairro?: string | null
  lat: number | null
  lng: number | null
  status: 'aberta' | 'em_andamento' | 'pendente' | 'concluida'
  metros_cabo_utilizados: number | null
  potencia: number | null
  observacoes: string | null
  cor_capilar_alimentacao?: string | null
  regiao?: string | null
  bap?: number | null
  parafuso_j?: number | null
  alca_pre_moldada?: number | null
  olhal?: number | null
  dieletrico?: number | null
  fecho_dentado?: number | null
  fita_aco?: number | null
  created_at: string
  closed_at: string | null
  empresa: {
    id: string
    nome: string
  } | null
  fotos: {
    id: string
    url_foto: string
    categoria: string
  }[]
  localizacoes: OSLocalizacao[]
}

function getDbClient(supabaseServerClient: any) {
  if (serviceRoleKey) {
    return createBareClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  }
  return supabaseServerClient
}

/**
 * Retorna todas as empresas vinculadas ao técnico autenticado.
 * Une os registros de `tecnico_empresas` E o `profiles.empresa_id` original para não perder nada.
 */
export async function getMinhasEmpresas(): Promise<EmpresaVinculada[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) return []

  const client = getDbClient(supabase)

  // 1. Busca todos os vínculos em tecnico_empresas
  const { data: vinculos, error: vinculosError } = await client
    .from('tecnico_empresas')
    .select('empresa_id, ativo')
    .eq('tecnico_id', user.id)

  if (vinculosError) {
    console.warn('Erro ao consultar tecnico_empresas:', vinculosError.message)
  }

  // Considera ativo tudo que não estiver explicitamente desativado (ativo !== false)
  const empresaIds: string[] = (vinculos || [])
    .filter((v: any) => v.ativo !== false)
    .map((v: any) => v.empresa_id)
    .filter(Boolean)

  // 2. SEMPRE inclui também a empresa do profile original (se houver e não estiver na lista)
  const { data: profile } = await client
    .from('profiles')
    .select('empresa_id')
    .eq('id', user.id)
    .single()

  if (profile?.empresa_id && !empresaIds.includes(profile.empresa_id)) {
    empresaIds.push(profile.empresa_id)

    // Aproveita para sincronizar esse vínculo legado em tecnico_empresas
    try {
      await client
        .from('tecnico_empresas')
        .upsert(
          { tecnico_id: user.id, empresa_id: profile.empresa_id, ativo: true },
          { onConflict: 'tecnico_id,empresa_id' }
        )
    } catch {}
  }

  if (empresaIds.length === 0) return []

  // 3. Busca nome, configurações e regiões das empresas vinculadas (isolado por empresaIds)
  const { data: empresas, error: empresasError } = await client
    .from('empresas')
    .select('*')
    .in('id', empresaIds)
    .order('nome', { ascending: true })

  if (empresasError) {
    console.error('Erro ao buscar empresas:', empresasError.message)
    return []
  }

  const { data: regioesData, error: regioesError } = await client
    .from('empresa_regioes')
    .select('id, empresa_id, nome, sigla_ceo, ordem')
    .in('empresa_id', empresaIds)
    .eq('ativa', true)
    .order('ordem', { ascending: true })
    .order('nome', { ascending: true })

  if (regioesError) {
    console.warn('Aviso ao consultar empresa_regioes:', regioesError.message)
  }

  const regioesPorEmpresa = new Map<string, EmpresaRegiao[]>()
  ;(regioesData || []).forEach((r: any) => {
    const lista = regioesPorEmpresa.get(r.empresa_id) || []
    lista.push({
      id: r.id,
      nome: r.nome,
      sigla_ceo: r.sigla_ceo || null,
      ordem: Number(r.ordem ?? 0),
    })
    regioesPorEmpresa.set(r.empresa_id, lista)
  })

  return (empresas || []).map((e: any) => ({
    id: e.id,
    nome: e.nome,
    cto_padrao_ativo: Boolean(e.cto_padrao_ativo),
    ceo_padrao_ativo: Boolean(e.ceo_padrao_ativo),
    ceo_sufixo: e.ceo_sufixo || '-CD-1x16',
    cto_template: e.cto_template ?? (e.cto_padrao_ativo ? '{N}-{N}-CTO-{N}' : null),
    ceo_template: e.ceo_template ?? (e.ceo_padrao_ativo ? `{SIGLA}-{N}-{N}${e.ceo_sufixo || '-CD-1x16'}` : null),
    regioes: regioesPorEmpresa.get(e.id) || [],
  }))
}

/**
 * Busca as Ordens de Serviço do técnico logado.
 * Se informado empresaId, filtra por essa empresa.
 * Se não informado empresaId, traz as OS do técnico.
 */
export async function getTecnicoOrdensServico(empresaId?: string): Promise<TecnicoOSItem[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) return []

  const client = getDbClient(supabase)

  let query = client
    .from('ordens_servico')
    .select('id, tipo_servico, cto_numero, os_numero, endereco, status, created_at, closed_at, empresa_id')
    .eq('tecnico_id', user.id)
    .order('created_at', { ascending: false })

  if (empresaId) {
    query = query.eq('empresa_id', empresaId)
  }

  const { data, error } = await query

  if (error) {
    console.error('Erro ao carregar OS do técnico:', error.message)
    return []
  }

  return (data || []) as TecnicoOSItem[]
}

/**
 * Busca todos os detalhes de uma OS específica para o técnico.
 */
export async function getTecnicoOSDetail(osId: string): Promise<TecnicoOSDetail | null> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) return null

  const client = getDbClient(supabase)

  // 1. Busca os dados da OS
  const { data: osData, error: osError } = await client
    .from('ordens_servico')
    .select('*')
    .eq('id', osId)
    .single()

  if (osError || !osData) {
    console.error('Erro ao buscar detalhes da OS:', osError?.message)
    return null
  }

  // 2. Busca o nome da empresa
  let empresa = null
  if (osData.empresa_id) {
    const { data: empData } = await client
      .from('empresas')
      .select('id, nome')
      .eq('id', osData.empresa_id)
      .single()

    if (empData) {
      empresa = { id: empData.id, nome: empData.nome }
    }
  }

  // 3. Busca fotos e localizações cadastradas
  const [{ data: fotosData }, { data: localizacoesData }] = await Promise.all([
    client
      .from('os_fotos')
      .select('id, url_foto, categoria')
      .eq('os_id', osId),
    client
      .from('os_localizacoes')
      .select('id, tipo, lat, lng, precisao_gps')
      .eq('os_id', osId),
  ])

  const localizacoes = normalizarLocalizacoes(
    localizacoesData,
    osData.lat != null ? Number(osData.lat) : null,
    osData.lng != null ? Number(osData.lng) : null,
    osData.tipo_servico
  )

  return {
    id: osData.id,
    tipo_servico: normalizarTipoServico(osData.tipo_servico),
    cto_numero: osData.cto_numero || null,
    os_numero: osData.os_numero || null,
    endereco: osData.endereco || '',
    bairro: osData.bairro || null,
    lat: localizacoes[0]?.lat ?? (osData.lat != null ? Number(osData.lat) : null),
    lng: localizacoes[0]?.lng ?? (osData.lng != null ? Number(osData.lng) : null),
    status: osData.status,
    metros_cabo_utilizados: osData.metros_cabo_utilizados != null ? Number(osData.metros_cabo_utilizados) : null,
    potencia: osData.potencia != null ? Number(osData.potencia) : null,
    observacoes: osData.observacoes || null,
    cor_capilar_alimentacao: osData.cor_capilar_alimentacao || null,
    regiao: osData.regiao || null,
    ...extractMateriaisFromRecord(osData),
    created_at: osData.created_at,
    closed_at: osData.closed_at || null,
    empresa,
    fotos: fotosData || [],
    localizacoes,
  }
}

/**
 * Atualiza status, metragem ou observações da OS pelo técnico.
 */
export async function updateTecnicoOS(
  osId: string,
  payload: {
    metros_cabo_utilizados?: number | null
    observacoes?: string | null
    status?: 'aberta' | 'em_andamento' | 'pendente' | 'concluida'
  }
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) return { success: false, error: 'Usuário não autenticado' }

  const client = getDbClient(supabase)

  const updateData: Record<string, any> = { ...payload }
  if (payload.status === 'concluida') {
    updateData.closed_at = new Date().toISOString()
  }

  const { error } = await client
    .from('ordens_servico')
    .update(updateData)
    .eq('id', osId)
    .eq('tecnico_id', user.id)

  if (error) {
    return { success: false, error: error.message }
  }

  return { success: true }
}

/**
 * Cria uma Ordem de Serviço e suas localizações no servidor (atômico com rollback se falhar).
 */
export async function createTecnicoOS(payload: {
  os: {
    id: string
    tipo_servico: string
    cto_numero: string | null
    os_numero: string
    empresa_id: string
    endereco: string
    bairro?: string
    status: 'aberta' | 'em_andamento' | 'pendente' | 'concluida'
    closed_at: string
    metros_cabo_utilizados: number
    potencia: number | null
    cor_capilar_alimentacao: string | null
    observacoes: string | null
    regiao: string
    bap?: number | null
    parafuso_j?: number | null
    alca_pre_moldada?: number | null
    olhal?: number | null
    dieletrico?: number | null
    fecho_dentado?: number | null
    fita_aco?: number | null
  }
  localizacoes: {
    tipo: 'principal' | 'cabo_inicial' | 'cabo_final'
    lat: number
    lng: number
    precisao_gps?: number | null
  }[]
}): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return { success: false, error: 'Sessão expirada. Reconecte-se para enviar esta O.S.' }
  }

  const client = getDbClient(supabase)

  const tipoNormalizado = normalizarTipoServico(payload.os.tipo_servico)
  const trecho = isTipoTrecho(tipoNormalizado)
  const lancamento = isTipoLancamento(tipoNormalizado)

  const insertPayload: Record<string, any> = {
    ...payload.os,
    tipo_servico: tipoNormalizado,
    potencia: trecho ? null : payload.os.potencia,
    cor_capilar_alimentacao: trecho ? null : payload.os.cor_capilar_alimentacao,
    bap: lancamento ? (payload.os.bap ?? 0) : null,
    parafuso_j: lancamento ? (payload.os.parafuso_j ?? 0) : null,
    alca_pre_moldada: lancamento ? (payload.os.alca_pre_moldada ?? 0) : null,
    olhal: lancamento ? (payload.os.olhal ?? 0) : null,
    dieletrico: lancamento ? (payload.os.dieletrico ?? 0) : null,
    fecho_dentado: lancamento ? (payload.os.fecho_dentado ?? 0) : null,
    fita_aco: lancamento ? (payload.os.fita_aco ?? 0) : null,
    tecnico_id: user.id,
  }

  let { error: osError } = await client
    .from('ordens_servico')
    .insert(insertPayload)

  if (
    osError &&
    (osError.code === '42703' ||
      osError.code === 'PGRST204' ||
      osError.message?.toLowerCase().includes('bairro'))
  ) {
    console.warn('Coluna bairro não encontrada no Supabase, tentando insert sem ela:', osError.message)
    const payloadSemBairro = { ...insertPayload }
    delete payloadSemBairro.bairro
    const retry = await client.from('ordens_servico').insert(payloadSemBairro)
    osError = retry.error
  }

  if (osError) {
    return { success: false, error: `Erro ao criar O.S.: ${osError.message}` }
  }

  if (payload.localizacoes.length > 0) {
    const { error: locError } = await client
      .from('os_localizacoes')
      .insert(
        payload.localizacoes.map((loc) => ({
          os_id: payload.os.id,
          tipo: loc.tipo,
          lat: loc.lat,
          lng: loc.lng,
          precisao_gps: loc.precisao_gps ?? null,
        }))
      )

    if (locError) {
      // Rollback da O.S. recém-criada para não deixar registro órfão sem localização/fotos
      await client.from('ordens_servico').delete().eq('id', payload.os.id)
      return { success: false, error: `Erro ao salvar localizações da O.S.: ${locError.message}` }
    }
  }

  return { success: true }
}

/**
 * Registra uma foto enviada ao Storage na tabela `os_fotos`.
 */
export async function registerTecnicoOSFoto(payload: {
  os_id: string
  url_foto: string
  categoria: string
}): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return { success: false, error: 'Usuário não autenticado' }
  }

  const client = getDbClient(supabase)

  // Garante que a O.S. pertence ao técnico autenticado
  const { data: osRow } = await client
    .from('ordens_servico')
    .select('id, tecnico_id')
    .eq('id', payload.os_id)
    .single()

  if (!osRow || osRow.tecnico_id !== user.id) {
    return { success: false, error: 'Permissão negada para anexar foto nesta O.S.' }
  }

  const { error } = await client
    .from('os_fotos')
    .insert({
      os_id: payload.os_id,
      url_foto: payload.url_foto,
      categoria: payload.categoria,
    })

  if (error) {
    return { success: false, error: error.message }
  }

  return { success: true }
}
