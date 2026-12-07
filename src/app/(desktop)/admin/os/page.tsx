import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { getAdminClient } from '@/utils/supabase/admin'
import AdminOSTableClient from './AdminOSTableClient'
import { normalizarLocalizacoes, type OSLocalizacao } from '@/lib/localizacoes'
import { MATERIAIS_SELECT_COLUMNS, extractMateriaisFromRecord, normalizarTipoServico } from '@/lib/servicos'

export interface AdminOSRow {
  id: string
  tipo_servico: string
  cto_numero: string | null
  os_numero: string | null
  endereco: string
  bairro?: string | null
  regiao?: string | null
  lat?: number | null
  lng?: number | null
  localizacoes?: OSLocalizacao[]
  metros_cabo_utilizados: number | null
  potencia?: number | null
  bap?: number | null
  parafuso_j?: number | null
  alca_pre_moldada?: number | null
  olhal?: number | null
  dieletrico?: number | null
  fecho_dentado?: number | null
  fita_aco?: number | null
  observacoes: string | null
  status: 'aberta' | 'em_andamento' | 'pendente' | 'concluida'
  created_at: string
  closed_at: string | null
  tecnico: {
    id?: string
    nome: string
  } | null
  empresa: {
    id?: string
    nome: string
  } | null
}

export default async function AdminOrdensDeServicoPage() {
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

  // 2. Buscar todas as O.S. (visão global do admin) com joins
  const { data: ordens, error } = await db
    .from('ordens_servico')
    .select(`
      id,
      tipo_servico,
      cto_numero,
      os_numero,
      endereco,
      bairro,
      regiao,
      metros_cabo_utilizados,
      potencia,
      ${MATERIAIS_SELECT_COLUMNS},
      observacoes,
      status,
      created_at,
      closed_at,
      tecnico:profiles!tecnico_id ( id, nome ),
      empresa:empresas!empresa_id ( id, nome )
    `)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Erro ao buscar ordens de serviço no admin:', error.message)
  }

  // 3. Buscar empresas e técnicos para popular filtros
  const { data: empresas } = await db
    .from('empresas')
    .select('id, nome')
    .order('nome')

  const { data: tecnicos } = await db
    .from('profiles')
    .select('id, nome')
    .eq('role', 'tecnico')
    .order('nome')

  // 4. Buscar localizações em os_localizacoes (tolerante antes da migration)
  const osIds = (ordens || []).map((o: any) => o.id)
  const locsByOs = new Map<string, any[]>()
  if (osIds.length > 0) {
    const { data: locsData } = await db
      .from('os_localizacoes')
      .select('id, os_id, tipo, lat, lng, precisao_gps')
      .in('os_id', osIds)

    ;(locsData || []).forEach((loc: any) => {
      const arr = locsByOs.get(loc.os_id) || []
      arr.push(loc)
      locsByOs.set(loc.os_id, arr)
    })
  }

  // Normalizar os dados para o client component
  const rows: AdminOSRow[] = (ordens || []).map((os: any) => {
    const legacyLat = (os as { lat?: number | null }).lat ?? null
    const legacyLng = (os as { lng?: number | null }).lng ?? null
    const localizacoes = normalizarLocalizacoes(
      locsByOs.get(os.id),
      legacyLat,
      legacyLng,
      os.tipo_servico
    )
    return {
      id: os.id,
      tipo_servico: normalizarTipoServico(os.tipo_servico),
      cto_numero: os.cto_numero,
      os_numero: os.os_numero,
      endereco: os.endereco,
      bairro: os.bairro || null,
      regiao: os.regiao || null,
      lat: localizacoes[0]?.lat ?? legacyLat,
      lng: localizacoes[0]?.lng ?? legacyLng,
      localizacoes,
      metros_cabo_utilizados: os.metros_cabo_utilizados,
      potencia: os.potencia,
      ...extractMateriaisFromRecord(os),
      observacoes: os.observacoes,
      status: os.status,
      created_at: os.created_at,
      closed_at: os.closed_at,
      tecnico: os.tecnico,
      empresa: os.empresa,
    }
  })

  return (
    <AdminOSTableClient
      ordens={rows}
      empresas={empresas || []}
      tecnicos={tecnicos || []}
    />
  )
}
