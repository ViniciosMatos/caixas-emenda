'use client'


import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import { useEffect } from 'react'
import { LayoutDashboard, Users, ClipboardList, LogOut, Settings2 } from 'lucide-react'
// Função centralizada de limpeza de sessão (localStorage + IDB auth_cache)
import { clearAuthData } from '@/lib/auth'

// Itens do menu de navegação com suas rotas e ícones
const NAV_ITEMS = [
  { label: 'Dashboard', href: '/coordenador', icon: LayoutDashboard, exact: true },
  { label: 'Ordens de Serviço', href: '/coordenador/os', icon: ClipboardList, exact: false },
  { label: 'Técnicos', href: '/coordenador/tecnicos', icon: Users, exact: false },
  { label: 'Padrões e Regiões', href: '/coordenador/padroes', icon: Settings2, exact: false },
]

export default function CoordenadorClientLayout({
  children,
  nome,
}: {
  children: React.ReactNode
  nome: string
}) {
  const router = useRouter()
  const pathname = usePathname()
  const supabase = createClient()

  // Determina o título do header com base na rota ativa
  function getPageTitle(): string {
    if (pathname.startsWith('/coordenador/os')) return 'Ordens de Serviço'
    if (pathname.startsWith('/coordenador/tecnicos')) return 'Técnicos'
    if (pathname.startsWith('/coordenador/padroes')) return 'Padrões e Regiões'
    return 'Visão Geral'
  }

  // Verifica se um item do menu está ativo com base no pathname
  function isActive(href: string, exact: boolean): boolean {
    if (exact) return pathname === href
    return pathname.startsWith(href)
  }

  // Detecta expiração de sessão de forma reativa (SIGNED_OUT emitido pelo @supabase/ssr
  // quando o refresh_token é inválido ou expirou). Não dispara em erros de rede.
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event) => {
      if (event === 'SIGNED_OUT') {
        console.warn('[Auth] Evento SIGNED_OUT detectado no CoordenadorClientLayout — limpando sessão.')
        await clearAuthData()
        router.push('/')
      }
    })
    return () => subscription.unsubscribe()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function handleLogout() {
    // Encerra a sessão no Supabase Auth (dispara SIGNED_OUT → listener acima também reage)
    await supabase.auth.signOut()
    // Limpeza centralizada: localStorage + IDB auth_cache
    await clearAuthData()
    router.refresh()
    router.push('/')
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex w-full">
      
      {/* Sidebar */}
      <aside className="w-64 bg-zinc-900 border-r border-zinc-800 flex flex-col shrink-0">
        
        {/* Logo / Título */}
        <div className="p-6 border-b border-zinc-800 flex items-center gap-3">
          <span className="font-extrabold text-xl text-cyan-400 tracking-wider">CTO Dashboard</span>
        </div>
        
        {/* Links de navegação */}
        <nav className="flex-1 p-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href, item.exact)
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl font-semibold transition-all duration-150 ${
                  active
                    ? 'text-cyan-400 bg-cyan-950/30 border border-cyan-500/10'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40 border border-transparent'
                }`}
              >
                <item.icon className="h-5 w-5" />
                <span>{item.label}</span>
              </Link>
            )
          })}
        </nav>
        
        {/* Botão de Logout */}
        <div className="p-4 border-t border-zinc-800">
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 bg-red-950/20 border border-red-500/30 hover:bg-red-500/20 text-red-400 font-bold py-2 px-4 rounded-xl active:scale-[0.98] transition-all cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Sair do Painel</span>
          </button>
        </div>
      </aside>

      {/* Área principal */}
      <div className="flex-1 flex flex-col overflow-hidden">
        
        {/* Header */}
        <header className="h-16 border-b border-zinc-800 bg-zinc-900/40 backdrop-blur px-8 flex items-center justify-between shrink-0">
          <h1 className="text-sm font-bold uppercase tracking-wider text-zinc-400">{getPageTitle()}</h1>
          <div className="flex items-center gap-4">
            <span className="text-xs text-zinc-400 font-medium">Olá, <span className="text-zinc-200 font-bold">{nome}</span></span>
            <span className="bg-zinc-800 text-[10px] font-bold text-zinc-400 px-3 py-1 rounded-full uppercase">Coordenador</span>
          </div>
        </header>
        
        {/* Conteúdo da página */}
        <main className="flex-1 p-8 overflow-y-auto bg-zinc-950">
          {children}
        </main>
      </div>
    </div>
  )
}
