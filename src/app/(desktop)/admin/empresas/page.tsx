import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import EmpresasClient from './EmpresasClient'

export interface EmpresaItem {
  id: string
  nome: string
  ativa: boolean
  created_at: string
  totalTecnicos: number
  totalCoordenadores: number
}

export default async function AdminEmpresasPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/')

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'admin') redirect('/')

  // Buscar empresas
  const { data: empresasData } = await supabase
    .from('empresas')
    .select('*')
    .order('nome', { ascending: true })

  const empresas = empresasData || []

  // Contagem de coordenadores por empresa
  const { data: coordenadoresData } = await supabase
    .from('profiles')
    .select('empresa_id')
    .eq('role', 'coordenador')

  // Contagem de técnicos por empresa (via tecnico_empresas)
  const { data: tecnicoVinculos } = await supabase
    .from('tecnico_empresas')
    .select('empresa_id')

  const items: EmpresaItem[] = empresas.map((emp) => {
    const totalCoord = (coordenadoresData || []).filter((c) => c.empresa_id === emp.id).length
    const totalTec = (tecnicoVinculos || []).filter((tv) => tv.empresa_id === emp.id).length

    return {
      id: emp.id,
      nome: emp.nome,
      ativa: emp.ativa,
      created_at: emp.created_at,
      totalTecnicos: totalTec,
      totalCoordenadores: totalCoord,
    }
  })

  return <EmpresasClient empresas={items} />
}
