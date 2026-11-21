import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { getAdminClient } from '@/utils/supabase/admin'
import TecnicosClient from './TecnicosClient'

export interface TecnicoStats {
  id: string
  nome: string
  created_at: string
  ativo: boolean
  stats: {
    totalConcluidas: number
  }
  ultimaConclusao: string | null
}

export default async function TecnicosPage() {
  const supabase = await createClient()

  // 1. Verificar autenticação
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/')

  // 2. Obter o perfil do coordenador
  const { data: profile } = await supabase
    .from('profiles')
    .select('empresa_id, role')
    .eq('id', user.id)
    .single()

  if (!profile?.empresa_id || (profile.role !== 'coordenador' && profile.role !== 'admin')) {
    redirect('/')
  }

  const db = process.env.SUPABASE_SERVICE_ROLE_KEY ? getAdminClient() : supabase

  // 3. Buscar técnicos vinculados à empresa do coordenador via tecnico_empresas
  const { data: vinculosData, error: vinculosError } = await db
    .from('tecnico_empresas')
    .select(`
      tecnico_id,
      ativo,
      profile:profiles!tecnico_id(id, nome, created_at, ativo)
    `)
    .eq('empresa_id', profile.empresa_id)

  if (vinculosError) {
    console.error('Erro ao buscar técnicos por vinculo:', vinculosError.message)
  }

  // Mapear técnicos a partir dos vínculos (o status ativo considerado é o do vínculo na empresa)
  let tecnicos: { id: string; nome: string; created_at: string; ativo: boolean }[] = []

  if (vinculosData && vinculosData.length > 0) {
    tecnicos = vinculosData
      .filter((v: any) => v.profile)
      .map((v: any) => ({
        id: v.profile.id,
        nome: v.profile.nome,
        created_at: v.profile.created_at,
        // Ativo se a conta estiver ativa e o vínculo na empresa estiver ativo
        ativo: (v.profile.ativo ?? true) && (v.ativo ?? true),
      }))
  } else {
    // Fallback de compatibilidade caso ainda não tenha rodado o INSERT inicial em tecnico_empresas
    const { data: fallbackProfiles } = await db
      .from('profiles')
      .select('id, nome, created_at, ativo')
      .eq('role', 'tecnico')
      .eq('empresa_id', profile.empresa_id)

    tecnicos = fallbackProfiles || []
  }

  // 4. Buscar todas as O.S. concluídas da empresa para agregar as estatísticas de cada técnico
  const { data: osData, error: osError } = await db
    .from('ordens_servico')
    .select('id, status, tecnico_id, closed_at')
    .eq('empresa_id', profile.empresa_id)
    .eq('status', 'concluida')

  if (osError) {
    console.error('Erro ao buscar ordens de serviço para estatísticas:', osError.message)
  }

  const osList = osData || []

  // 5. Agrupar estatísticas por técnico
  const tecnicosStats: TecnicoStats[] = tecnicos.map((tecnico) => {
    const tecnicoOS = osList.filter((os) => os.tecnico_id === tecnico.id)
    const totalConcluidas = tecnicoOS.length

    // Obter data do último serviço fechado
    let ultimaConclusao: string | null = null
    const closedDates = tecnicoOS
      .map((os) => os.closed_at)
      .filter((date): date is string => !!date)
      .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())

    if (closedDates.length > 0) {
      ultimaConclusao = closedDates[0]
    }

    return {
      id: tecnico.id,
      nome: tecnico.nome,
      created_at: tecnico.created_at,
      ativo: tecnico.ativo ?? true,
      stats: {
        totalConcluidas,
      },
      ultimaConclusao,
    }
  })

  return <TecnicosClient tecnicos={tecnicosStats} />
}
