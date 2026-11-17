'use server'

import { createClient as createBareClient } from '@supabase/supabase-js'
import { createClient } from '@/utils/supabase/server'
import { revalidatePath } from 'next/cache'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

// Helper para garantir que quem chama é admin
async function requireAdmin() {
  const userSupabase = await createClient()
  const { data: { user } } = await userSupabase.auth.getUser()
  if (!user) throw new Error('Não autenticado')

  const { data: profile } = await userSupabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'admin') {
    throw new Error('Acesso negado: requer privilégios de administrador.')
  }

  return { userSupabase, user }
}

function getAdminClient() {
  if (!serviceRoleKey) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY não configurada no servidor.')
  }
  return createBareClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  })
}

// ─── GESTÃO DE EMPRESAS ───────────────────────────────────────────────────────

export async function createEmpresa(nome: string) {
  const { userSupabase } = await requireAdmin()

  if (!nome || !nome.trim()) {
    throw new Error('Nome da empresa é obrigatório.')
  }

  const client = serviceRoleKey ? getAdminClient() : userSupabase

  const { error } = await client
    .from('empresas')
    .insert({ nome: nome.trim(), ativa: true })

  if (error) throw new Error(error.message)

  revalidatePath('/admin')
  revalidatePath('/admin/empresas')
  return { success: true }
}

export async function toggleEmpresaStatus(id: string, currentAtiva: boolean) {
  const { userSupabase } = await requireAdmin()

  const client = serviceRoleKey ? getAdminClient() : userSupabase

  const { error } = await client
    .from('empresas')
    .update({ ativa: !currentAtiva })
    .eq('id', id)

  if (error) throw new Error(error.message)

  revalidatePath('/admin')
  revalidatePath('/admin/empresas')
  return { success: true }
}

// ─── GESTÃO DE COORDENADORES ──────────────────────────────────────────────────

export async function createCoordenador(
  nome: string,
  email: string,
  senha: string,
  empresaId: string
) {
  await requireAdmin()

  if (!nome || !email || !senha || !empresaId) {
    throw new Error('Todos os campos são obrigatórios.')
  }

  const adminClient = getAdminClient()

  const { error: adminError } = await adminClient.auth.admin.createUser({
    email: email.trim(),
    password: senha,
    email_confirm: true,
    user_metadata: {
      nome: nome.trim(),
      role: 'coordenador',
      empresa_id: empresaId,
      ativo: true,
    },
  })

  if (adminError) throw new Error(adminError.message)

  revalidatePath('/admin/coordenadores')
  return { success: true }
}

export async function toggleUserStatus(id: string, currentAtivo: boolean) {
  const { userSupabase } = await requireAdmin()

  const client = serviceRoleKey ? getAdminClient() : userSupabase

  const { error } = await client
    .from('profiles')
    .update({ ativo: !currentAtivo })
    .eq('id', id)

  if (error) throw new Error(error.message)

  revalidatePath('/admin/coordenadores')
  revalidatePath('/admin/tecnicos')
  return { success: true }
}

// ─── GESTÃO DE EMPRESAS DE TÉCNICOS (APENAS ADMIN) ───────────────────────────

export async function addEmpresaToTecnico(tecnicoId: string, empresaId: string) {
  const { userSupabase } = await requireAdmin()

  if (!tecnicoId || !empresaId) {
    throw new Error('Técnico e Empresa são obrigatórios.')
  }

  // Verifica se o usuário é realmente um técnico e captura empresa legada
  const { data: tecnico } = await userSupabase
    .from('profiles')
    .select('role, empresa_id')
    .eq('id', tecnicoId)
    .single()

  if (tecnico?.role !== 'tecnico') {
    throw new Error('O usuário selecionado não é um técnico.')
  }

  // Usa Service Role para bypassar RLS em operação administrativa autorizada
  const client = serviceRoleKey ? getAdminClient() : userSupabase

  // Se o técnico já tinha uma empresa legada em profiles, migra ela para tecnico_empresas também
  if (tecnico.empresa_id && tecnico.empresa_id !== empresaId) {
    try {
      await client
        .from('tecnico_empresas')
        .upsert(
          { tecnico_id: tecnicoId, empresa_id: tecnico.empresa_id, ativo: true },
          { onConflict: 'tecnico_id,empresa_id' }
        )
    } catch {}
  }

  const { error } = await client
    .from('tecnico_empresas')
    .upsert(
      { tecnico_id: tecnicoId, empresa_id: empresaId, ativo: true },
      { onConflict: 'tecnico_id,empresa_id' }
    )

  if (error) throw new Error(error.message)

  revalidatePath('/admin/tecnicos')
  return { success: true }
}

export async function removeEmpresaFromTecnico(tecnicoId: string, empresaId: string) {
  const { userSupabase } = await requireAdmin()

  const client = serviceRoleKey ? getAdminClient() : userSupabase

  // Não permitir remover se for a única empresa do técnico
  const { data: vinculos } = await client
    .from('tecnico_empresas')
    .select('empresa_id')
    .eq('tecnico_id', tecnicoId)

  if (vinculos && vinculos.length <= 1) {
    throw new Error('O técnico precisa permanecer vinculado a pelo menos uma empresa.')
  }

  const { error } = await client
    .from('tecnico_empresas')
    .delete()
    .eq('tecnico_id', tecnicoId)
    .eq('empresa_id', empresaId)

  if (error) throw new Error(error.message)

  revalidatePath('/admin/tecnicos')
  return { success: true }
}

export async function toggleTecnicoEmpresaAtivo(
  tecnicoId: string,
  empresaId: string,
  currentAtivo: boolean
) {
  const { userSupabase } = await requireAdmin()

  const client = serviceRoleKey ? getAdminClient() : userSupabase

  const { error } = await client
    .from('tecnico_empresas')
    .update({ ativo: !currentAtivo })
    .eq('tecnico_id', tecnicoId)
    .eq('empresa_id', empresaId)

  if (error) throw new Error(error.message)

  revalidatePath('/admin/tecnicos')
  return { success: true }
}
