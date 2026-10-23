import { redirect, notFound } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import AdminOSDetailClient from './AdminOSDetailClient'

export interface AdminOSDetail {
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

  // 1. Verificar autenticação
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/')

  // 2. Buscar O.S. com joins
  let { data: os, error } = await supabase
    .from('ordens_servico')
    .select(`
      id,
      tipo_servico,
      cto_numero,
      os_numero,
      endereco,
      bairro,
      lat,
      lng,
      status,
      metros_cabo_utilizados,
      potencia,
      observacoes,
      cor_capilar_alimentacao,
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
    const fallback = await supabase
      .from('ordens_servico')
      .select(`
        id,
        tipo_servico,
        cto_numero,
        os_numero,
        endereco,
        lat,
        lng,
        status,
        metros_cabo_utilizados,
        potencia,
        observacoes,
        cor_capilar_alimentacao,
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
      os = { ...fallback.data, bairro: '' } as any
      error = null
    }
  }

  if (error || !os) {
    console.error('[AdminOS] Erro final ao carregar OS:', error)
    notFound()
  }

  // 3. Buscar fotos associadas
  const { data: fotos } = await supabase
    .from('os_fotos')
    .select('id, url_foto, categoria, created_at')
    .eq('os_id', id)
    .order('created_at', { ascending: true })

  // 4. Buscar todos os técnicos e empresas para os selects de edição
  const { data: tecnicos } = await supabase
    .from('profiles')
    .select('id, nome')
    .eq('role', 'tecnico')
    .order('nome')

  const { data: empresas } = await supabase
    .from('empresas')
    .select('id, nome')
    .order('nome')

  const detail: AdminOSDetail = {
    id: os.id,
    tipo_servico: os.tipo_servico || 'Abertura de CTO',
    cto_numero: os.cto_numero,
    os_numero: os.os_numero,
    endereco: os.endereco,
    bairro: os.bairro || '',
    lat: os.lat,
    lng: os.lng,
    status: os.status,
    metros_cabo_utilizados: os.metros_cabo_utilizados,
    potencia: os.potencia,
    observacoes: os.observacoes,
    cor_capilar_alimentacao: os.cor_capilar_alimentacao || null,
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
