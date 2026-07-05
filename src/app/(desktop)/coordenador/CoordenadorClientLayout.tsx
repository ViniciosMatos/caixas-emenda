// Indica que este arquivo é executado estritamente no lado do cliente (Client Component)
// Permite o uso de hooks do React (como estados, rotas e efeitos) e manipuladores de eventos (onClick, etc)
'use client'

// Importa o módulo React básico necessário para o funcionamento do componente
import React from 'react'

// Importa o hook useRouter da biblioteca Next.js para manipulação de navegação e atualizações de rotas
import { useRouter } from 'next/navigation'

// Importa a função de criação do cliente do Supabase específico para execução no lado do Cliente
import { createClient } from '@/utils/supabase/client'

// Importa os componentes de ícones da biblioteca lucide-react para compor a interface visual
import { LayoutDashboard, Users, ClipboardList, LogOut } from 'lucide-react'

// Define o componente de Layout do Coordenador no lado do cliente
export default function CoordenadorClientLayout({
  children, // Recebe os elementos das páginas filhas
  nome, // Recebe o nome do coordenador logado obtido no servidor
}: {
  children: React.ReactNode // Tipagem padrão do React para filhos
  nome: string // Tipagem do nome recebido
}) {
  // Inicializa o roteador do Next.js para navegação e redirecionamento de páginas
  const router = useRouter()

  // Inicializa o cliente do Supabase no cliente para realizar requisições e ações de autenticação
  const supabase = createClient()

  // Função assíncrona responsável por desconectar o usuário e redirecioná-lo
  async function handleLogout() {
    // Chama o método signOut do Supabase Auth para encerrar a sessão do usuário
    await supabase.auth.signOut()
    
    // Força a atualização dos componentes no lado do servidor para garantir que a segurança bloqueie novas rotas
    router.refresh()
    
    // Redireciona o navegador do cliente de volta para a tela inicial de login
    router.push('/')
  }

  return (
    // Container principal do painel usando flexbox horizontal e ocupando toda a altura/largura da tela
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex w-full">
      
      {/* Barra Lateral de Navegação (Sidebar) */}
      <aside className="w-64 bg-zinc-900 border-r border-zinc-800 flex flex-col shrink-0">
        
        {/* Cabeçalho da Barra Lateral com o título do sistema */}
        <div className="p-6 border-b border-zinc-800 flex items-center gap-3">
          <span className="font-extrabold text-xl text-cyan-400 tracking-wider">CTO Dashboard</span>
        </div>
        
        {/* Links do Menu de Navegação */}
        <nav className="flex-1 p-4 space-y-2">
          {/* Link para a visão geral do Dashboard (selecionado por padrão) */}
          <div className="flex items-center gap-3 px-3 py-2.5 text-cyan-400 bg-cyan-950/20 rounded-xl font-semibold cursor-pointer">
            <LayoutDashboard className="h-5 w-5" />
            <span>Dashboard</span>
          </div>
          {/* Link para listagem de Ordens de Serviço */}
          <div className="flex items-center gap-3 px-3 py-2.5 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40 rounded-xl font-semibold cursor-pointer">
            <ClipboardList className="h-5 w-5" />
            <span>Ordens de Serviço</span>
          </div>
          {/* Link para gestão da lista de Técnicos */}
          <div className="flex items-center gap-3 px-3 py-2.5 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40 rounded-xl font-semibold cursor-pointer">
            <Users className="h-5 w-5" />
            <span>Técnicos</span>
          </div>
        </nav>
        
        {/* Rodapé da Barra Lateral contendo o botão de Logout */}
        <div className="p-4 border-t border-zinc-800">
          <button
            onClick={handleLogout} // Associa a função de desconexão ao clique do botão
            className="w-full flex items-center justify-center gap-2 bg-red-950/20 border border-red-500/30 hover:bg-red-500/20 text-red-400 font-bold py-2 px-4 rounded-xl active:scale-[0.98] transition-all cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Sair do Painel</span>
          </button>
        </div>
      </aside>

      {/* Área Principal de Conteúdo */}
      <div className="flex-1 flex flex-col overflow-hidden">
        
        {/* Barra superior (Header) com informações do perfil logado */}
        <header className="h-16 border-b border-zinc-800 bg-zinc-900/40 backdrop-blur px-8 flex items-center justify-between shrink-0">
          <h1 className="text-sm font-bold uppercase tracking-wider text-zinc-400">Visão Geral</h1>
          <div className="flex items-center gap-4">
            {/* Exibe o nome do coordenador dinamicamente */}
            <span className="text-xs text-zinc-400 font-medium">Olá, <span className="text-zinc-200 font-bold">{nome}</span></span>
            {/* Badge indicando o perfil de acesso */}
            <span className="bg-zinc-800 text-[10px] font-bold text-zinc-400 px-3 py-1 rounded-full uppercase">Coordenador</span>
          </div>
        </header>
        
        {/* Container que envolve as páginas filhas renderizadas dentro do layout */}
        <main className="flex-1 p-8 overflow-y-auto bg-zinc-950">
          {children} {/* Local onde a página ativa é exibida */}
        </main>
      </div>
    </div>
  )
}
