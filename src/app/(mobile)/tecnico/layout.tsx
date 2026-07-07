// Importa o módulo React básico necessário para o funcionamento do componente
import React from 'react'

// Importa a função utilitária de redirecionamento do Next.js para controle de fluxo no servidor
import { redirect } from 'next/navigation'

// Importa a função de criação do cliente do Supabase específico para execução no Servidor (Server-Side)
import { createClient } from '@/utils/supabase/server'

// Importa o componente visual do layout do técnico que roda no lado do cliente
import TecnicoClientLayout from './TecnicoClientLayout'

// Define a assinatura do componente de Layout do Técnico como uma função assíncrona (Server Component)
export default async function TecnicoLayout({
  children, // Recebe os componentes filhos (páginas e subrotas) que serão renderizados dentro deste layout
}: {
  children: React.ReactNode // Tipagem obrigatória do React para os elementos filhos
}) {
  // Inicializa o cliente do Supabase no lado do servidor para acessar cookies e sessões de forma segura
  const supabase = await createClient()

  // 1. Consulta as informações do usuário logado na sessão ativa atual
  const { data: { user } } = await supabase.auth.getUser()
  
  // Se não existir um usuário logado (sessão expirada ou não autenticado)
  if (!user) {
    // Redireciona o navegador do cliente imediatamente para a tela raiz de login
    redirect('/')
  }

  // 2. Busca o perfil correspondente na tabela "profiles" para verificar o cargo e status do usuário
  const { data: profile } = await supabase
    .from('profiles')
    .select('role, ativo') // Seleciona a role de privilégio e status ativo
    .eq('id', user.id) // Filtra pelo ID do usuário autenticado
    .single()

  // 3. Aplica a Regra de Negócio de Controle de Acesso (RBAC)
  // Se o usuário não possuir o perfil, cargo correspondente a técnico ou estiver desativado:
  if (!profile || profile.role !== 'tecnico' || profile.ativo === false) {
    if (profile?.role === 'coordenador' || profile?.role === 'admin') {
      redirect('/coordenador')
    } else {
      redirect('/')
    }
  }

  // Se o usuário passar em todos os critérios de segurança (é de fato um técnico ativo):
  // Renderiza o layout estrutural do cliente correspondente para dispositivos móveis
  return (
    <TecnicoClientLayout>
      {children} {/* Renderiza a página filha requisitada dentro da casca visual */}
    </TecnicoClientLayout>
  )
}
