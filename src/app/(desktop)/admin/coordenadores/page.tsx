import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import CoordenadoresClient from './CoordenadoresClient'

export interface CoordenadorItem {
  id: string
  nome: string
  ativo: boolean
  created_at: string
  empresa_id: string | null
  empresa_nome: string
}

export interface EmpresaOption {
  id: string
  nome: string
  ativa: boolean
}

export default async function AdminCoordenadoresPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/')

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'admin') redirect('/')

  // Buscar todos os coordenadores com dados da empresa
  const { data: coordenadoresData } = await supabase
    .from('profiles')
    .select(`
      id,
      nome,
      ativo,
      created_at,
      empresa_id,
      empresa:empresas!empresa_id(nome)
    `)
    .eq('role', 'coordenador')
    .order('nome', { ascending: true })

  // Buscar lista de empresas ativas para o select do modal de criação
  const { data: empresasData } = await supabase
    .from('empresas')
    .select('id, nome, ativa')
    .order('nome', { ascending: true })

  const coordenadores: CoordenadorItem[] = (coordenadoresData || []).map((c: any) => ({
    id: c.id,
    nome: c.nome,
    ativo: c.ativo,
    created_at: c.created_at,
    empresa_id: c.empresa_id,
    empresa_nome: c.empresa?.nome || 'Sem empresa',
  }))

  const empresas: EmpresaOption[] = empresasData || []

  return <CoordenadoresClient coordenadores={coordenadores} empresas={empresas} />
}
