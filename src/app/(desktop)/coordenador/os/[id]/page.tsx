import { redirect, notFound } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { getAdminClient } from '@/utils/supabase/admin'
import OSDetailClient from './OSDetailClient'
import { normalizarLocalizacoes, type OSLocalizacao } from '@/lib/localizacoes'
import { MATERIAIS_SELECT_COLUMNS, extractMateriaisFromRecord, normalizarTipoServico } from '@/lib/servicos'

// Tipagem completa dos detalhes da O.S.
export interface OSDetail {
  id: string
  tipo_servico: string
  cto_numero: string | null
  os_numero: string | null
  endereco: string
  bairro?: string | null
  regiao?: string | null
  lat: number | null
  lng: number | null
  localizacoes: OSLocalizacao[]
  status: 'aberta' | 'em_andamento' | 'pendente' | 'concluida'
  metros_cabo_utilizados: number | null
  potencia: number | null
  observacoes: string | null
  cor_capilar_alimentacao?: string | null
  bap?: number | null
  parafuso_j?: number | null
  alca_pre_moldada?: number | null
  olhal?: number | null
  dieletrico?: number | null
  fecho_dentado?: number | null
  fita_aco?: number | null
  created_at: string
  closed_at: string | null
  tecnico: {
    nome: string
  } | null
  empresa: {
    nome: string
  } | null
  fotos: {
    id: string
    url_foto: string
    categoria: string
  }[]
}

export default async function OSDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createClient()

  // 1. Verificar autenticação
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/')

  const { data: profile } = await supabase
    .from('profiles')
    .select('empresa_id, role')
    .eq('id', user.id)
    .single()

  if (!profile || (profile.role !== 'coordenador' && profile.role !== 'admin')) {
    redirect('/')
  }

  const db = process.env.SUPABASE_SERVICE_ROLE_KEY ? getAdminClient() : supabase

  // 2. Buscar a O.S. com joins para técnico e empresa
  let query = db
    .from('ordens_servico')
    .select(`
      id,
      tipo_servico,
      cto_numero,
      os_numero,
      endereco,
      bairro,
      regiao,
      status,
      metros_cabo_utilizados,
      potencia,
      observacoes,
      cor_capilar_alimentacao,
      ${MATERIAIS_SELECT_COLUMNS},
      created_at,
      closed_at,
      tecnico:profiles!tecnico_id ( nome ),
      empresa:empresas!empresa_id ( nome )
    `)
    .eq('id', id)

  if (profile.role === 'coordenador' && profile.empresa_id) {
    query = query.eq('empresa_id', profile.empresa_id)
  }

  let { data: os, error } = await query.single()

  // Se falhar (ex: coluna bairro ainda não criada), tenta sem ela
  if (error) {
    console.warn('[CoordOS] Falha na consulta inicial, tentando sem coluna bairro:', error.message)
    let fallbackQuery = db
      .from('ordens_servico')
      .select(`
        id,
        tipo_servico,
        cto_numero,
        os_numero,
        endereco,
        status,
        metros_cabo_utilizados,
        potencia,
        observacoes,
        cor_capilar_alimentacao,
        ${MATERIAIS_SELECT_COLUMNS},
        created_at,
        closed_at,
        tecnico:profiles!tecnico_id ( nome ),
        empresa:empresas!empresa_id ( nome )
      `)
      .eq('id', id)

    if (profile.role === 'coordenador' && profile.empresa_id) {
      fallbackQuery = fallbackQuery.eq('empresa_id', profile.empresa_id)
    }

    const fallback = await fallbackQuery.single()

    if (!fallback.error && fallback.data) {
      os = { ...fallback.data, bairro: '', regiao: '' } as any
      error = null
    }
  }

  if (error || !os) {
    console.error('[CoordOS] Erro final ao carregar OS:', error)
    notFound()
  }

  // 3. Buscar fotos e localizações associadas à O.S.
  const [{ data: fotos }, { data: locsData }] = await Promise.all([
    db
      .from('os_fotos')
      .select('id, url_foto, categoria')
      .eq('os_id', id),
    db
      .from('os_localizacoes')
      .select('id, tipo, lat, lng, precisao_gps')
      .eq('os_id', id),
  ])

  const osLegacyLat = (os as { lat?: number | null }).lat ?? null
  const osLegacyLng = (os as { lng?: number | null }).lng ?? null
  const localizacoes = normalizarLocalizacoes(locsData, osLegacyLat, osLegacyLng, os.tipo_servico)

  // Montar o objeto completo
  const detail: OSDetail = {
    id: os.id,
    tipo_servico: normalizarTipoServico(os.tipo_servico),
    cto_numero: os.cto_numero,
    os_numero: os.os_numero,
    endereco: os.endereco,
    bairro: os.bairro || '',
    regiao: os.regiao || '',
    lat: localizacoes[0]?.lat ?? osLegacyLat,
    lng: localizacoes[0]?.lng ?? osLegacyLng,
    localizacoes,
    status: os.status,
    metros_cabo_utilizados: os.metros_cabo_utilizados,
    potencia: os.potencia,
    observacoes: os.observacoes,
    cor_capilar_alimentacao: os.cor_capilar_alimentacao || null,
    ...extractMateriaisFromRecord(os),
    created_at: os.created_at,
    closed_at: os.closed_at,
    tecnico: os.tecnico as any,
    empresa: os.empresa as any,
    fotos: fotos || [],
  }

  return <OSDetailClient os={detail} />
}
