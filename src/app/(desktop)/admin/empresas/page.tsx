import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { getAdminClient } from '@/utils/supabase/admin'
import { resolveEffectiveTemplate } from '@/lib/padraoCaixa'
import EmpresasClient from './EmpresasClient'

export interface EmpresaRegiaoItem {
  id: string
  nome: string
  sigla_ceo: string | null
  ordem: number
  ativa: boolean
}

export interface EmpresaItem {
  id: string
  nome: string
  ativa: boolean
  cto_padrao_ativo: boolean
  ceo_padrao_ativo: boolean
  ceo_sufixo: string
  cto_template: string | null
  ceo_template: string | null
  regioes: EmpresaRegiaoItem[]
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

  const db = process.env.SUPABASE_SERVICE_ROLE_KEY ? getAdminClient() : supabase

  // Buscar empresas e regiões
  const [{ data: empresasData }, { data: regioesData }] = await Promise.all([
    db
      .from('empresas')
      .select('*')
      .order('nome', { ascending: true }),
    db
      .from('empresa_regioes')
      .select('id, empresa_id, nome, sigla_ceo, ordem, ativa')
      .order('ordem', { ascending: true })
      .order('nome', { ascending: true }),
  ])

  const empresas = empresasData || []

  // Contagem de coordenadores por empresa
  const { data: coordenadoresData } = await db
    .from('profiles')
    .select('empresa_id')
    .eq('role', 'coordenador')

  // Contagem de técnicos por empresa (via tecnico_empresas)
  const { data: tecnicoVinculos } = await db
    .from('tecnico_empresas')
    .select('empresa_id')

  const regioesPorEmpresa = new Map<string, EmpresaRegiaoItem[]>()
  ;(regioesData || []).forEach((r: any) => {
    const lista = regioesPorEmpresa.get(r.empresa_id) || []
    lista.push({
      id: r.id,
      nome: r.nome,
      sigla_ceo: r.sigla_ceo || null,
      ordem: Number(r.ordem ?? 0),
      ativa: r.ativa !== false,
    })
    regioesPorEmpresa.set(r.empresa_id, lista)
  })

  const items: EmpresaItem[] = empresas.map((emp: any) => {
    const totalCoord = (coordenadoresData || []).filter((c) => c.empresa_id === emp.id).length
    const totalTec = (tecnicoVinculos || []).filter((tv) => tv.empresa_id === emp.id).length

    return {
      id: emp.id,
      nome: emp.nome,
      ativa: emp.ativa,
      cto_padrao_ativo: Boolean(emp.cto_padrao_ativo),
      ceo_padrao_ativo: Boolean(emp.ceo_padrao_ativo),
      ceo_sufixo: emp.ceo_sufixo || '-CD-1x16',
      cto_template: resolveEffectiveTemplate(emp.cto_template, emp.cto_padrao_ativo, '{N}-{N}-CTO-{N}'),
      ceo_template: resolveEffectiveTemplate(
        emp.ceo_template,
        emp.ceo_padrao_ativo,
        `{SIGLA}-{N}-{N}${emp.ceo_sufixo || '-CD-1x16'}`
      ),
      regioes: regioesPorEmpresa.get(emp.id) || [],
      created_at: emp.created_at,
      totalTecnicos: totalTec,
      totalCoordenadores: totalCoord,
    }
  })

  return <EmpresasClient empresas={items} />
}
