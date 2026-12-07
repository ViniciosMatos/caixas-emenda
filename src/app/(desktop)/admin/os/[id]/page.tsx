import { redirect, notFound } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { getAdminClient } from '@/utils/supabase/admin'
import AdminOSDetailClient from './AdminOSDetailClient'
import { normalizarLocalizacoes, type OSLocalizacao } from '@/lib/localizacoes'
import { MATERIAIS_SELECT_COLUMNS, extractMateriaisFromRecord, normalizarTipoServico } from '@/lib/servicos'

export interface AdminOSDetail {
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
  tecnico_id: string | null
  empresa_id: string | null
  tecnico: {
    id: string
    nome: string
  } | null
  empresa: {
    id: string
    nome: string
  } | null
  fotos: {
    id: string
    url_foto: string
    categoria: string
    created_at?: string
  }[]
}

export default async function AdminOSDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createClient()

  // 1. Verificar autenticação e papel admin
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/')

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (!profile || profile.role !== 'admin') {
    redirect('/')
  }

  const db = process.env.SUPABASE_SERVICE_ROLE_KEY ? getAdminClient() : supabase

  // 2. Buscar O.S. com joins
  let { data: os, error } = await db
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
      tecnico_id,
      empresa_id,
      tecnico:profiles!tecnico_id ( id, nome ),
      empresa:empresas!empresa_id ( id, nome )
    `)
    .eq('id', id)
    .single()

  // Se falhar (por exemplo, coluna 'bairro' ainda não adicionada no Supabase), tenta sem ela
  if (error) {
    console.warn('[AdminOS] Falha na consulta inicial, tentando sem coluna bairro:', error.message)
    const fallback = await db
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
        tecnico_id,
        empresa_id,
        tecnico:profiles!tecnico_id ( id, nome ),
        empresa:empresas!empresa_id ( id, nome )
      `)
      .eq('id', id)
      .single()

    if (!fallback.error && fallback.data) {
      os = { ...fallback.data, bairro: '', regiao: '' } as any
      error = null
    }
  }

  if (error || !os) {
    console.error('[AdminOS] Erro final ao carregar OS:', error)
    notFound()
  }

  // 3. Buscar fotos e localizações associadas
  const [{ data: fotos }, { data: locsData }] = await Promise.all([
    db
      .from('os_fotos')
      .select('id, url_foto, categoria, created_at')
      .eq('os_id', id)
      .order('created_at', { ascending: true }),
    db
      .from('os_localizacoes')
      .select('id, tipo, lat, lng, precisao_gps')
      .eq('os_id', id),
  ])

  const osLegacyLat = (os as { lat?: number | null }).lat ?? null
  const osLegacyLng = (os as { lng?: number | null }).lng ?? null
  const localizacoes = normalizarLocalizacoes(locsData, osLegacyLat, osLegacyLng, os.tipo_servico)

  // 4. Buscar todos os técnicos e empresas para os selects de edição
  const { data: tecnicos } = await db
    .from('profiles')
    .select('id, nome')
    .eq('role', 'tecnico')
    .order('nome')

  const { data: empresas } = await db
    .from('empresas')
    .select('id, nome')
    .order('nome')

  const detail: AdminOSDetail = {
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
    tecnico_id: os.tecnico_id,
    empresa_id: os.empresa_id,
    tecnico: os.tecnico as any,
    empresa: os.empresa as any,
    fotos: fotos || [],
  }

  return (
    <AdminOSDetailClient
      osInitial={detail}
      tecnicos={tecnicos || []}
      empresas={empresas || []}
    />
  )
}
