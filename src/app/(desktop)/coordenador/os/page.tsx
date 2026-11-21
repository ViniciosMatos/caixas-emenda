import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { getAdminClient } from '@/utils/supabase/admin'
import OSTableClient from './OSTableClient'

// Tipagem dos dados que chegam do Supabase para a tabela
export interface OSRow {
  id: string
  tipo_servico: string
  cto_numero: string | null
  os_numero: string | null
  endereco: string
  lat?: number | null
  lng?: number | null
  metros_cabo_utilizados: number | null
  potencia?: number | null
  observacoes: string | null
  status: 'aberta' | 'em_andamento' | 'pendente' | 'concluida'
  created_at: string
  closed_at: string | null
  tecnico: {
    nome: string
  } | null
}

export default async function OrdensDeServicoPage() {
  const supabase = await createClient()

  // 1. Verificar autenticação
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/')

  // 2. Obter o empresa_id do coordenador
  const { data: profile } = await supabase
    .from('profiles')
    .select('empresa_id, role')
    .eq('id', user.id)
    .single()

  if (!profile?.empresa_id || (profile.role !== 'coordenador' && profile.role !== 'admin')) {
    redirect('/')
  }

  const db = process.env.SUPABASE_SERVICE_ROLE_KEY ? getAdminClient() : supabase

  // 3. Buscar todas as O.S. da empresa com o nome do técnico
  const { data: ordens, error } = await db
    .from('ordens_servico')
    .select(`
      id,
      tipo_servico,
      cto_numero,
      os_numero,
      endereco,
      lat,
      lng,
      metros_cabo_utilizados,
      potencia,
      observacoes,
      status,
      created_at,
      closed_at,
      tecnico:profiles!tecnico_id ( nome )
    `)
    .eq('empresa_id', profile.empresa_id)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Erro ao buscar ordens de serviço:', error.message)
  }

  // Normalizar os dados para o client component
  const rows: OSRow[] = (ordens || []).map((os: any) => ({
    id: os.id,
    tipo_servico: os.tipo_servico || 'Abertura de CTO',
    cto_numero: os.cto_numero,
    os_numero: os.os_numero,
    endereco: os.endereco,
    lat: os.lat,
    lng: os.lng,
    metros_cabo_utilizados: os.metros_cabo_utilizados,
    potencia: os.potencia,
    observacoes: os.observacoes,
    status: os.status,
    created_at: os.created_at,
    closed_at: os.closed_at,
    tecnico: os.tecnico,
  }))

  return <OSTableClient ordens={rows} />
}
