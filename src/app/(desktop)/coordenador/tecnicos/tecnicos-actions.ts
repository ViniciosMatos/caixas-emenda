'use server'

import { createClient as createBareClient } from '@supabase/supabase-js'
import { createClient } from '@/utils/supabase/server'
import { revalidatePath } from 'next/cache'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

export async function createTechnician(nome: string, email: string, senhas: string) {
  // 1. Obter a empresa do coordenador logado
  const userSupabase = await createClient()
  const { data: { user } } = await userSupabase.auth.getUser()
  if (!user) {
    throw new Error('Não autenticado')
  }

  const { data: profile } = await userSupabase
    .from('profiles')
    .select('empresa_id, role')
    .eq('id', user.id)
    .single()

  if (!profile?.empresa_id) {
    throw new Error('Usuário não possui empresa vinculada')
  }

  if (profile.role !== 'coordenador') {
    throw new Error('Apenas coordenadores podem criar novos técnicos')
  }

  // 2. Tentar usar a Service Role Key se estiver configurada para evitar limite de e-mail e auto-confirmar
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (serviceRoleKey) {
    const adminClient = createBareClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    })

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
    // 3. Fallback: Criar cliente isolado sem cookies (pode esbarrar no SMTP rate limit se a confirmação estiver ativada no painel)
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
  return { success: true }
}

export async function updateTechnician(id: string, nome: string) {
  const userSupabase = await createClient()
  const { error } = await userSupabase
    .from('profiles')
    .update({ nome })
    .eq('id', id)

  if (error) {
    throw new Error(error.message)
  }

  revalidatePath('/coordenador/tecnicos')
  return { success: true }
}

export async function toggleTechnicianStatus(id: string, currentAtivo: boolean) {
  const userSupabase = await createClient()
  const { error } = await userSupabase
    .from('profiles')
    .update({ ativo: !currentAtivo })
    .eq('id', id)

  if (error) {
    throw new Error(error.message)
  }

  revalidatePath('/coordenador/tecnicos')
  return { success: true }
}
