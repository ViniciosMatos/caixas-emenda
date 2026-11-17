import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import AdminTecnicosClient from './AdminTecnicosClient'

export interface VinculoEmpresa {
  empresa_id: string
  empresa_nome: string
  ativo: boolean
}

export interface AdminTecnicoItem {
  id: string
  nome: string
  ativo: boolean
  created_at: string
  empresas: VinculoEmpresa[]
}

export interface EmpresaOption {
  id: string
  nome: string
  ativa: boolean
}

export default async function AdminTecnicosPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/')

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'admin') redirect('/')

  // Buscar todos os técnicos (incluindo empresa_id legada se houver)
  const { data: tecnicosData } = await supabase
    .from('profiles')
    .select('id, nome, ativo, created_at, empresa_id')
    .eq('role', 'tecnico')
    .order('nome', { ascending: true })

  // Buscar vínculos da tabela tecnico_empresas
  const { data: vinculosData } = await supabase
    .from('tecnico_empresas')
    .select(`
      tecnico_id,
      empresa_id,
      ativo,
      empresa:empresas!empresa_id(id, nome)
    `)

  // Buscar todas as empresas ativas
  const { data: empresasData } = await supabase
    .from('empresas')
    .select('id, nome, ativa')
    .order('nome', { ascending: true })

  const vinculos = vinculosData || []

  const tecnicos: AdminTecnicoItem[] = (tecnicosData || []).map((t: any) => {
    const meusVinculos: VinculoEmpresa[] = vinculos
      .filter((v: any) => v.tecnico_id === t.id)
      .map((v: any) => ({
        empresa_id: v.empresa_id,
        empresa_nome: v.empresa?.nome || 'Empresa desconhecida',
        ativo: v.ativo,
      }))

    // Se o técnico tiver empresa_id legada em profiles que ainda não está em tecnico_empresas, inclui
    if (t.empresa_id && !meusVinculos.some((v) => v.empresa_id === t.empresa_id)) {
      const empLegada = (empresasData || []).find((e) => e.id === t.empresa_id)
      if (empLegada) {
        meusVinculos.unshift({
          empresa_id: empLegada.id,
          empresa_nome: empLegada.nome,
          ativo: true,
        })
      }
    }

    return {
      id: t.id,
      nome: t.nome,
      ativo: t.ativo,
      created_at: t.created_at,
      empresas: meusVinculos,
    }
  })

  const empresas: EmpresaOption[] = empresasData || []

  return <AdminTecnicosClient tecnicos={tecnicos} empresas={empresas} />
}
