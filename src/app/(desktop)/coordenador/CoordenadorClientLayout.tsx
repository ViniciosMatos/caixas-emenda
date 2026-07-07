'use client'

import React from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import { LayoutDashboard, Users, ClipboardList, LogOut } from 'lucide-react'

// Itens do menu de navegação com suas rotas e ícones
const NAV_ITEMS = [
  { label: 'Dashboard', href: '/coordenador', icon: LayoutDashboard, exact: true },
  { label: 'Ordens de Serviço', href: '/coordenador/os', icon: ClipboardList, exact: false },
  { label: 'Técnicos', href: '/coordenador/tecnicos', icon: Users, exact: false },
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
    return 'Visão Geral'
  }

  // Verifica se um item do menu está ativo com base no pathname
  function isActive(href: string, exact: boolean): boolean {
    if (exact) return pathname === href
    return pathname.startsWith(href)
  }

  async function handleLogout() {
    await supabase.auth.signOut()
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
