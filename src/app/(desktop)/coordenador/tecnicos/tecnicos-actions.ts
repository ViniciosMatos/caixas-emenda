'use server'

import { createClient as createBareClient } from '@supabase/supabase-js'
import { createClient } from '@/utils/supabase/server'
import { getAdminClient } from '@/utils/supabase/admin'
import { revalidatePath } from 'next/cache'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

async function requireCoordinator() {
  const userSupabase = await createClient()
  const { data: { user } } = await userSupabase.auth.getUser()
  if (!user) throw new Error('Não autenticado')

  const { data: profile } = await userSupabase
    .from('profiles')
    .select('empresa_id, role')
    .eq('id', user.id)
    .single()

  if (!profile?.empresa_id) {
    throw new Error('Usuário não possui empresa vinculada')
  }

  if (profile.role !== 'coordenador' && profile.role !== 'admin') {
    throw new Error('Apenas coordenadores podem gerenciar técnicos')
  }

  return { user, profile, userSupabase }
}

export async function createTechnician(nome: string, email: string, senhas: string) {
  const { profile } = await requireCoordinator()

  // 2. Tentar usar a Service Role Key se estiver configurada para evitar limite de e-mail e auto-confirmar
  if (serviceRoleKey) {
    const adminClient = getAdminClient()

    // Cria o usuário com confirmação de email automática (bypassa SMTP rate limits)
    const { error: adminError } = await adminClient.auth.admin.createUser({
      email,
      password: senhas,
      email_confirm: true,
      user_metadata: {
        nome,
        role: 'tecnico',
        empresa_id: profile.empresa_id,
        ativo: true
      }
    })

    if (adminError) {
      throw new Error(adminError.message)
    }
  } else {
    // Fallback: Criar cliente isolado sem cookies
    const anonClient = createBareClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    })

    const { error: signUpError } = await anonClient.auth.signUp({
      email,
      password: senhas,
      options: {
        data: {
          nome,
          role: 'tecnico',
          empresa_id: profile.empresa_id,
          ativo: true
        }
      }
    })

    if (signUpError) {
      if (signUpError.message.includes('rate limit')) {
        throw new Error('Limite de e-mails do Supabase excedido. Para resolver, desative a opção "Confirm email" em Authentication -> Providers -> Email no console do Supabase, ou adicione SUPABASE_SERVICE_ROLE_KEY no seu arquivo .env.local.')
      }
      throw new Error(signUpError.message)
    }
  }

  revalidatePath('/coordenador/tecnicos')
  revalidatePath('/coordenador')
  return { success: true }
}

export async function updateTechnician(id: string, nome: string) {
  const { userSupabase } = await requireCoordinator()
  const db = serviceRoleKey ? getAdminClient() : userSupabase

  const { error } = await db
    .from('profiles')
    .update({ nome })
    .eq('id', id)

  if (error) {
    throw new Error(error.message)
  }

  revalidatePath('/coordenador/tecnicos')
  revalidatePath('/coordenador')
  return { success: true }
}

export async function toggleTechnicianStatus(id: string, currentAtivo: boolean) {
  const { profile, userSupabase } = await requireCoordinator()
  const db = serviceRoleKey ? getAdminClient() : userSupabase

  // Atualiza vínculo em tecnico_empresas
  const { error: teError } = await db
    .from('tecnico_empresas')
    .update({ ativo: !currentAtivo })
    .eq('tecnico_id', id)
    .eq('empresa_id', profile.empresa_id)

  // Atualiza também profiles.ativo
  await db
    .from('profiles')
    .update({ ativo: !currentAtivo })
    .eq('id', id)

  if (teError) {
    throw new Error(teError.message)
  }

  revalidatePath('/coordenador/tecnicos')
  revalidatePath('/coordenador')
  return { success: true }
}
