'use server'

import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'

// Server Action do Next.js executada diretamente no servidor para autenticação de usuários
export async function login(formData: FormData) {
  // Extrai as credenciais enviadas via formulário
  const email = formData.get('email') as string
  const password = formData.get('password') as string

  // Validação preliminar dos campos de entrada
  if (!email || !password) {
    return { error: 'Preencha todos os campos.' }
  }

  // Cria o cliente de servidor do Supabase
  const supabase = await createClient()

  // Realiza a autenticação de login utilizando Supabase Auth
  const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  // Se houver algum erro de credenciais (ex: senha incorreta ou usuário inexistente), retorna o erro
  if (authError) {
    return { error: authError.message }
  }

  // Busca o perfil do usuário logado na tabela profiles para identificar seu cargo (role) e status (ativo)
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role, ativo')
    .eq('id', authData.user.id)
    .single()

  // Se não houver perfil cadastrado na tabela de profiles, redireciona por padrão para a área técnica
  if (profileError || !profile) {
    redirect('/tecnico')
  }

  // Verifica se a conta do usuário está ativa (soft delete)
  if (profile.ativo === false) {
    // Força sign out se a conta estiver inativa
    await supabase.auth.signOut()
    return { error: 'Sua conta está desativada. Contate o administrador.' }
  }

  // Redireciona o usuário para o layout correto baseado na role atribuída
  if (profile.role === 'tecnico') {
    redirect('/tecnico') // Técnico vai para o painel móvel
  } else if (profile.role === 'admin') {
    redirect('/admin') // Administrador vai para o painel global de admin
  } else {
    redirect('/coordenador') // Coordenadores vão para o painel administrativo desktop
  }
}

