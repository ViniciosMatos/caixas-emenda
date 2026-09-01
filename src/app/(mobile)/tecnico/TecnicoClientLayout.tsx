// Indica que este arquivo é executado estritamente no lado do cliente (Client Component)
// Permite o uso de hooks do React e manipuladores de eventos em dispositivos móveis
'use client'


// Importa o componente de Link do Next.js para navegação rápida sem recarregamento de página (HMR)
import Link from 'next/link'

// Importa os hooks useRouter (para redirecionar) e usePathname (para detectar a página ativa) da biblioteca Next.js
import { useRouter, usePathname } from 'next/navigation'

// Importa ícones do Lucide para botões e abas do aplicativo móvel
import { ClipboardList, LogOut } from 'lucide-react'

// Importa a função de criação do cliente do Supabase específico para execução no lado do Cliente
import { createClient } from '@/utils/supabase/client'
import { useEffect } from 'react'
import { salvarAuthCache } from '@/lib/offlineDB'
// Função centralizada de limpeza de sessão (localStorage + IDB auth_cache)
import { clearAuthData } from '@/lib/auth'
import OfflineSyncBadge from '@/components/mobile/OfflineSyncBadge'

// Componente visual do layout do técnico para dispositivos móveis (rodando no lado do cliente)
// Lida com a barra de navegação inferior (bottom navigation) e ação de logout.
export default function TecnicoClientLayout({
  children, // Recebe os componentes filhos (páginas e subrotas)
}: {
  children: React.ReactNode // Tipagem padrão do React para filhos
}) {
  // Hooks para manipulação do roteador, verificação da aba ativa via pathname e Supabase Auth
  const router = useRouter()
  const pathname = usePathname()
  const supabase = createClient()

  // Prefetch proativo de todas as rotas do técnico para garantir disponibilidade offline
  useEffect(() => {
    router.prefetch('/tecnico')
    router.prefetch('/tecnico/os/nova')
  }, [router])

  // Salva sessão + perfil completo no localStorage/IDB para uso offline
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (session?.access_token) {
        try {
          // Salva tokens no IDB para o Service Worker (Background Sync)
          await salvarAuthCache(
            session.access_token,
            process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? ''
          )

          if (session.user?.id) {
            localStorage.setItem('cached_tecnico_id', session.user.id)

            // Busca e cacheia perfil completo do técnico para uso offline
            try {
              const { data: profile } = await supabase
                .from('profiles')
                .select('nome, empresa_id, role')
                .eq('id', session.user.id)
                .single()

              if (profile) {
                if (profile.nome) localStorage.setItem('cached_nome', profile.nome)
                if (profile.empresa_id) localStorage.setItem('cached_empresa_id', profile.empresa_id)
                if (profile.role) localStorage.setItem('cached_role', profile.role)
              }
            } catch {
              // Silencia erros de rede — dados anteriores permanecem no cache
            }
          }
        } catch (err) {
          console.warn('Erro ao salvar auth cache:', err)
        }
      }
    })
    return () => subscription.unsubscribe()
  }, [supabase])

  // Detecta expiração de sessão de forma reativa (SIGNED_OUT emitido pelo @supabase/ssr
  // quando o refresh_token é inválido ou expirou). Não dispara em erros de rede.
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event) => {
      if (event === 'SIGNED_OUT') {
        console.warn('[Auth] Evento SIGNED_OUT detectado no TecnicoClientLayout — limpando sessão.')
        await clearAuthData()
        router.push('/')
      }
    })
    return () => subscription.unsubscribe()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Desloga o técnico de forma limpa, limpando todo o cache de autenticação
  async function handleLogout() {
    // Encerra a sessão atual no Supabase Auth (dispara SIGNED_OUT → listener acima também reage)
    await supabase.auth.signOut()

    // Limpeza centralizada: localStorage + IDB auth_cache
    await clearAuthData()

    // Atualiza os componentes do servidor para aplicar a proteção de rota
    router.refresh()

    // Redireciona o usuário para a página de entrada (login)
    router.push('/')
  }

  return (
    // Estrutura em coluna do aplicativo móvel simulando visual nativo com bordas laterais centralizadas
    <div className="mx-auto min-h-screen w-full max-w-md bg-zinc-950 flex flex-col pb-20 text-zinc-100 relative shadow-xl border-x border-zinc-900">
      
      {/* Header Fixo no topo do aplicativo */}
      <header className="sticky top-0 z-40 bg-zinc-900/90 backdrop-blur-md border-b border-zinc-800 px-4 py-3 flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {/* Título do Aplicativo */}
            <span className="font-extrabold text-lg text-cyan-400 tracking-wider">CTO OS</span>
            {/* Badge para destacar o perfil logado como Técnico */}
            <span className="bg-zinc-800 text-[10px] uppercase font-bold text-zinc-400 px-2 py-0.5 rounded">TÉCNICO</span>
          </div>
          
          {/* Botão de Logout rápido no header */}
          <button
            onClick={handleLogout} // Associa a desconexão ao clique
            className="text-zinc-400 hover:text-red-400 transition-colors p-1.5 rounded-lg bg-zinc-800/50 hover:bg-red-500/10 active:scale-95 cursor-pointer"
            title="Sair"
          >
            <LogOut className="h-5 w-5" />
          </button>
        </div>

        {/* Badge de sincronização offline */}
        <OfflineSyncBadge />
      </header>

      {/* Área central com rolagem onde as páginas dinâmicas são injetadas */}
      <main className="flex-1 px-4 py-4 overflow-y-auto">
        {children}
      </main>

      {/* Menu de Navegação Inferior — apenas "Serviços". Botão + (FAB) na página para criar nova O.S. */}
      <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-zinc-900 border-t border-zinc-800 px-6 py-2 flex items-center justify-center z-50">
        
        {/* Link para o Dashboard de Serviços concluídos */}
        <Link
          href="/tecnico"
          // Destaca o link mudando as cores se a rota for exatamente a página inicial do técnico
          className={`flex flex-col items-center gap-1 py-1 px-3 rounded-xl transition-all active:scale-95 ${
            pathname === '/tecnico'
              ? 'text-cyan-400 bg-cyan-950/20'
              : 'text-zinc-500 hover:text-zinc-300'
          }`}
        >
          <ClipboardList className="h-6 w-6" />
          <span className="text-[10px] font-bold uppercase tracking-wider">Serviços</span>
        </Link>
      </nav>
    </div>
  )
}
