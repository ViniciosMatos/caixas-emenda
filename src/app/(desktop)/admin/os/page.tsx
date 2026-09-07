import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import AdminOSTableClient from './AdminOSTableClient'

export interface AdminOSRow {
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

  // 1. Verificar autenticação
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/')

  // 2. Buscar todas as O.S. (visão global do admin) com joins
  const { data: ordens, error } = await supabase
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
      tecnico:profiles!tecnico_id ( id, nome ),
      empresa:empresas!empresa_id ( id, nome )
    `)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Erro ao buscar ordens de serviço no admin:', error.message)
  }

  // 3. Buscar empresas e técnicos para popular filtros
  const { data: empresas } = await supabase
    .from('empresas')
    .select('id, nome')
    .order('nome')

  const { data: tecnicos } = await supabase
    .from('profiles')
    .select('id, nome')
    .eq('role', 'tecnico')
    .order('nome')

  // Normalizar os dados para o client component
  const rows: AdminOSRow[] = (ordens || []).map((os: any) => ({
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
    empresa: os.empresa,
  }))

  return (
    <AdminOSTableClient
      ordens={rows}
      empresas={empresas || []}
      tecnicos={tecnicos || []}
    />
  )
}
