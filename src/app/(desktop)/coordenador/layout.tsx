// Importa o módulo React básico necessário para o funcionamento do componente
import React from 'react'

// Importa a função utilitária de redirecionamento do Next.js para controle de fluxo no servidor
import { redirect } from 'next/navigation'

// Importa a função de criação do cliente do Supabase específico para execução no Servidor (Server-Side)
import { createClient } from '@/utils/supabase/server'

// Importa o componente visual do layout do coordenador que roda no lado do cliente
import CoordenadorClientLayout from './CoordenadorClientLayout'

// Define a assinatura do componente de Layout do Coordenador como uma função assíncrona (Server Component)
export default async function CoordenadorLayout({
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

  // 2. Busca o perfil correspondente na tabela "profiles" para verificar as permissões do usuário
  const { data: profile } = await supabase
    .from('profiles')
    .select('nome, role') // Seleciona apenas o nome e o nível de acesso (role)
    .eq('id', user.id) // Filtra pelo ID do usuário autenticado
    .single() // Garante o retorno de uma única linha de registro

  // 3. Aplica a Regra de Negócio de Controle de Acesso (RBAC)
  // Se o usuário não tiver perfil ou o cargo (role) dele não for 'coordenador' e nem 'admin':
  if (!profile || (profile.role !== 'coordenador' && profile.role !== 'admin')) {
    // Expulsa o usuário sem privilégios administrativos e o redireciona para a área técnica móvel
    redirect('/tecnico')
  }

  // Se o usuário passar em todos os critérios de segurança:
  // Renderiza o layout estrutural do cliente passando o nome do coordenador
  return (
    <CoordenadorClientLayout nome={profile.nome}>
      {children} {/* Exibe a página filha solicitada dentro do layout administrativo */}
    </CoordenadorClientLayout>
  )
}
