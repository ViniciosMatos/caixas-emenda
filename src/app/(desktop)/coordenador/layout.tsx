'use client'

import React from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import { LayoutDashboard, Users, ClipboardList, LogOut } from 'lucide-react'

export default function CoordenadorLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const router = useRouter()
  const supabase = createClient()

  async function handleLogout() {
    await supabase.auth.signOut()
    router.refresh()
    router.push('/')
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex">
      {/* Sidebar Lateral */}
      <aside className="w-64 bg-zinc-900 border-r border-zinc-800 flex flex-col">
        <div className="p-6 border-b border-zinc-800 flex items-center gap-3">
          <span className="font-extrabold text-xl text-cyan-400 tracking-wider">CTO Dashboard</span>
        </div>
        <nav className="flex-1 p-4 space-y-2">
          <div className="flex items-center gap-3 px-3 py-2.5 text-cyan-400 bg-cyan-950/20 rounded-xl font-semibold cursor-pointer">
            <LayoutDashboard className="h-5 w-5" />
            <span>Dashboard</span>
          </div>
          <div className="flex items-center gap-3 px-3 py-2.5 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40 rounded-xl font-semibold cursor-pointer">
            <ClipboardList className="h-5 w-5" />
            <span>Ordens de Serviço</span>
          </div>
          <div className="flex items-center gap-3 px-3 py-2.5 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40 rounded-xl font-semibold cursor-pointer">
            <Users className="h-5 w-5" />
            <span>Técnicos</span>
          </div>
        </nav>
        <div className="p-4 border-t border-zinc-800">
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 bg-red-950/20 border border-red-500/30 hover:bg-red-500/20 text-red-400 font-bold py-2 px-4 rounded-xl active:scale-[0.98] transition-all"
          >
            <LogOut className="h-4 w-4" />
            <span>Sair do Painel</span>
          </button>
        </div>
      </aside>

      {/* Área Principal */}
      <div className="flex-1 flex flex-col">
        <header className="h-16 border-b border-zinc-800 bg-zinc-900/40 backdrop-blur px-8 flex items-center justify-between">
          <h1 className="text-sm font-bold uppercase tracking-wider text-zinc-400">Visão Geral</h1>
          <div className="flex items-center gap-2">
            <span className="bg-zinc-800 text-xs font-bold text-zinc-400 px-3 py-1 rounded-full uppercase">Coordenador</span>
          </div>
        </header>
        <main className="flex-1 p-8 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  )
}
