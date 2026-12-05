'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import { getAdminClient } from '@/utils/supabase/admin'
import { saveEmpresaPadroesInDb } from '@/lib/empresaPadroesServer'
import type { RegiaoInput } from '@/lib/padraoCaixa'

const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

export async function saveCoordenadorEmpresaPadroes(payload: {
  cto_template: string | null
  ceo_template: string | null
  regioes: RegiaoInput[]
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Não autenticado')

  const { data: profile } = await supabase
    .from('profiles')
    .select('empresa_id, role')
    .eq('id', user.id)
    .single()

  if (!profile?.empresa_id) {
    throw new Error('Usuário não possui empresa vinculada.')
  }

  if (profile.role !== 'coordenador' && profile.role !== 'admin') {
    throw new Error('Permissão negada.')
  }

  const client = serviceRoleKey ? getAdminClient() : supabase

  await saveEmpresaPadroesInDb(client, {
    empresaId: profile.empresa_id,
    cto_template: payload.cto_template,
    ceo_template: payload.ceo_template,
    regioes: payload.regioes,
  })

  revalidatePath('/coordenador/padroes')
  revalidatePath('/admin/empresas')
  revalidatePath('/tecnico')
  return { success: true }
}
