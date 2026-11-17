'use server'

import { createClient as createBareClient } from '@supabase/supabase-js'
import { createClient } from '@/utils/supabase/server'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

export interface EmpresaVinculada {
  id: string
  nome: string
}

export interface TecnicoOSItem {
  id: string
  cto_numero: string
  os_numero: string
  endereco: string
  status: 'aberta' | 'em_andamento' | 'pendente' | 'concluida'
  created_at: string
  closed_at: string | null
  empresa_id: string | null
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

  // 3. Busca nome e dados das empresas
  const { data: empresas, error: empresasError } = await client
    .from('empresas')
    .select('id, nome')
    .in('id', empresaIds)
    .order('nome', { ascending: true })

  if (empresasError) {
    console.error('Erro ao buscar empresas:', empresasError.message)
    return []
  }

  return (empresas || []).map((e: any) => ({
    id: e.id,
    nome: e.nome,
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
    .select('id, cto_numero, os_numero, endereco, status, created_at, closed_at, empresa_id')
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
