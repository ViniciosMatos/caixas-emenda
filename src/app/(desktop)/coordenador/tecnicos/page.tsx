import React from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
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
    .select('empresa_id')
    .eq('id', user.id)
    .single()

  if (!profile?.empresa_id) redirect('/')

  // 3. Buscar perfis com role = 'tecnico' vinculados à mesma empresa, trazendo a coluna 'ativo'
  const { data: tecnicosData, error: profilesError } = await supabase
    .from('profiles')
    .select('id, nome, created_at, ativo')
    .eq('role', 'tecnico')
    .eq('empresa_id', profile.empresa_id)

  if (profilesError) {
    console.error('Erro ao buscar técnicos:', profilesError.message)
  }

  const tecnicos = tecnicosData || []

  // 4. Buscar todas as O.S. concluídas da empresa para agregar as estatísticas de cada técnico
  const { data: osData, error: osError } = await supabase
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
