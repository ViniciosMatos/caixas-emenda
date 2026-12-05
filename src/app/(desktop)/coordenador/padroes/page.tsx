import { redirect } from 'next/navigation'
import { AlertTriangle } from 'lucide-react'
import { createClient } from '@/utils/supabase/server'
import { getAdminClient } from '@/utils/supabase/admin'
import { resolveEffectiveTemplate } from '@/lib/padraoCaixa'
import CoordenadorPadroesClient from './CoordenadorPadroesClient'

export default async function CoordenadorPadroesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/')

  const { data: profile } = await supabase
    .from('profiles')
    .select('empresa_id, role')
    .eq('id', user.id)
    .single()

  if (!profile || (profile.role !== 'coordenador' && profile.role !== 'admin')) {
    redirect('/')
  }

  if (!profile.empresa_id) {
    return (
      <div className="flex items-center gap-2 p-4 bg-red-950/20 border border-red-500/35 rounded-xl text-red-400 text-sm">
        <AlertTriangle className="h-5 w-5 shrink-0" />
        <span>Coordenador não possui empresa vinculada. Contate o administrador.</span>
      </div>
    )
  }

  const db = process.env.SUPABASE_SERVICE_ROLE_KEY ? getAdminClient() : supabase

  const { data: empData } = await db
    .from('empresas')
    .select('*')
    .eq('id', profile.empresa_id)
    .single()

  const { data: regioesData } = await db
    .from('empresa_regioes')
    .select('id, nome, sigla_ceo, ordem')
    .eq('empresa_id', profile.empresa_id)
    .eq('ativa', true)
    .order('ordem', { ascending: true })
    .order('nome', { ascending: true })

  const ctoTemplate = resolveEffectiveTemplate(
    empData?.cto_template,
    empData?.cto_padrao_ativo,
    '{N}-{N}-CTO-{N}'
  )
  const ceoTemplate = resolveEffectiveTemplate(
    empData?.ceo_template,
    empData?.ceo_padrao_ativo,
    `{SIGLA}-{N}-{N}${empData?.ceo_sufixo || '-CD-1x16'}`
  )

  return (
    <CoordenadorPadroesClient
      empresaNome={empData?.nome || 'Empresa'}
      ctoTemplate={ctoTemplate}
      ceoTemplate={ceoTemplate}
      regioes={(regioesData || []).map((r: { id: string; nome: string; sigla_ceo: string | null }) => ({
        id: r.id,
        nome: r.nome,
        sigla_ceo: r.sigla_ceo || null,
      }))}
    />
  )
}
