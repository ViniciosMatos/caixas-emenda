'use server'

import { createClient as createBareClient } from '@supabase/supabase-js'
import { createClient } from '@/utils/supabase/server'
import { revalidatePath } from 'next/cache'
import { saveEmpresaPadroesInDb } from '@/lib/empresaPadroesServer'
import type { RegiaoInput } from '@/lib/padraoCaixa'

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

export async function createEmpresa(
  nome: string,
  config?: {
    cto_padrao_ativo?: boolean
    ceo_padrao_ativo?: boolean
    ceo_sufixo?: string
    cto_template?: string | null
    ceo_template?: string | null
  }
) {
  const { userSupabase } = await requireAdmin()

  if (!nome || !nome.trim()) {
    throw new Error('Nome da empresa é obrigatório.')
  }

  const client = serviceRoleKey ? getAdminClient() : userSupabase

  const ctoTpl =
    config?.cto_template !== undefined
      ? config.cto_template?.trim() || null
      : config?.cto_padrao_ativo
        ? '{N}-{N}-CTO-{N}'
        : null
  const ceoTpl =
    config?.ceo_template !== undefined
      ? config.ceo_template?.trim() || null
      : config?.ceo_padrao_ativo
        ? `{SIGLA}-{N}-{N}${config?.ceo_sufixo || '-CD-1x16'}`
        : null

  let { error } = await client
    .from('empresas')
    .insert({
      nome: nome.trim(),
      ativa: true,
      cto_padrao_ativo: Boolean(ctoTpl),
      ceo_padrao_ativo: Boolean(ceoTpl),
      ceo_sufixo: (config?.ceo_sufixo || '-CD-1x16').trim() || '-CD-1x16',
      cto_template: ctoTpl,
      ceo_template: ceoTpl,
    })

  if (error && (error.code === 'PGRST204' || error.code === '42703' || error.message?.includes('template'))) {
    const retry = await client
      .from('empresas')
      .insert({
        nome: nome.trim(),
        ativa: true,
        cto_padrao_ativo: Boolean(ctoTpl),
        ceo_padrao_ativo: Boolean(ceoTpl),
        ceo_sufixo: (config?.ceo_sufixo || '-CD-1x16').trim() || '-CD-1x16',
      })
    error = retry.error
  }

  if (error) throw new Error(error.message)

  revalidatePath('/admin')
  revalidatePath('/admin/empresas')
  return { success: true }
}

export async function saveEmpresaPadroes(payload: {
  empresaId: string
  cto_template: string | null
  ceo_template: string | null
  regioes: RegiaoInput[]
}) {
  const { userSupabase } = await requireAdmin()

  if (!payload.empresaId) {
    throw new Error('Empresa não informada.')
  }

  const client = serviceRoleKey ? getAdminClient() : userSupabase

  await saveEmpresaPadroesInDb(client, payload)

  revalidatePath('/admin/empresas')
  revalidatePath('/tecnico')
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

// ─── ATUALIZAÇÃO DE ORDEM DE SERVIÇO (ADMIN) ─────────────────────────────────

export async function updateAdminOS(input: {
  osId: string
  payload: Record<string, unknown>
  localizacoes: { tipo: string; lat: number; lng: number }[]
  fotosUpdates: { categoria: string; url_foto: string; existingFotoId?: string }[]
}) {
  const { userSupabase } = await requireAdmin()
  const client = serviceRoleKey ? getAdminClient() : userSupabase

  const { osId, payload, localizacoes, fotosUpdates } = input

  // 1. Atualizar campos da Ordem de Serviço
  let { error: osUpdateError } = await client
    .from('ordens_servico')
    .update(payload)
    .eq('id', osId)

  if (
    osUpdateError &&
    (osUpdateError.message?.toLowerCase().includes('bairro') ||
      osUpdateError.message?.toLowerCase().includes('regiao') ||
      osUpdateError.message?.includes('42703'))
  ) {
    const payloadSemExtra = { ...payload }
    delete payloadSemExtra.bairro
    delete payloadSemExtra.regiao
    const retry = await client
      .from('ordens_servico')
      .update(payloadSemExtra)
      .eq('id', osId)
    osUpdateError = retry.error
  }

  if (osUpdateError) {
    throw new Error(osUpdateError.message)
  }

  // 2. Atualizar localizações na tabela `os_localizacoes`
  const { error: delLocErr } = await client
    .from('os_localizacoes')
    .delete()
    .eq('os_id', osId)

  if (delLocErr) {
    throw new Error(delLocErr.message)
  }

  if (localizacoes.length > 0) {
    const { error: insLocErr } = await client
      .from('os_localizacoes')
      .insert(
        localizacoes.map((loc) => ({
          os_id: osId,
          tipo: loc.tipo,
          lat: loc.lat,
          lng: loc.lng,
        }))
      )

    if (insLocErr) {
      throw new Error(insLocErr.message)
    }
  }

  // 3. Persistir metadados das fotos substituídas/adicionadas
  const insertedFotos: { id: string; url_foto: string; categoria: string; created_at?: string }[] = []

  for (const foto of fotosUpdates) {
    if (foto.existingFotoId) {
      const { error: updateFotoErr } = await client
        .from('os_fotos')
        .update({ url_foto: foto.url_foto })
        .eq('id', foto.existingFotoId)

      if (updateFotoErr) {
        throw new Error(updateFotoErr.message)
      }
    } else {
      const { data: inserted, error: insertFotoErr } = await client
        .from('os_fotos')
        .insert({
          os_id: osId,
          url_foto: foto.url_foto,
          categoria: foto.categoria,
        })
        .select()
        .single()

      if (insertFotoErr) {
        throw new Error(insertFotoErr.message)
      }
      if (inserted) {
        insertedFotos.push(inserted)
      }
    }
  }

  revalidatePath('/admin/os')
  revalidatePath(`/admin/os/${osId}`)

  return { success: true, insertedFotos }
}
