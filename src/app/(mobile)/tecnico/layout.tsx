'use client'

import React from 'react'
import Link from 'next/link'
import { useRouter, usePathname } from 'next/navigation'
import { ClipboardList, PlusCircle, LogOut } from 'lucide-react'
import { createClient } from '@/utils/supabase/client'

export default function TecnicoLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const router = useRouter()
  const pathname = usePathname()
  const supabase = createClient()

  async function handleLogout() {
    await supabase.auth.signOut()
    router.refresh()
    router.push('/')
  }

  return (
    <div className="mx-auto min-h-screen w-full max-w-md bg-zinc-950 flex flex-col pb-20 text-zinc-100 relative shadow-xl border-x border-zinc-900">
      {/* Header Fixo */}
      <header className="sticky top-0 z-40 bg-zinc-900/90 backdrop-blur-md border-b border-zinc-800 px-4 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="font-extrabold text-lg text-cyan-400 tracking-wider">CTO OS</span>
          <span className="bg-zinc-800 text-[10px] uppercase font-bold text-zinc-400 px-2 py-0.5 rounded">TÉCNICO</span>
        </div>
        <button
          onClick={handleLogout}
          className="text-zinc-400 hover:text-red-400 transition-colors p-1.5 rounded-lg bg-zinc-800/50 hover:bg-red-500/10 active:scale-95"
          title="Sair"
        >
          <LogOut className="h-5 w-5" />
        </button>
      </header>

      {/* Conteúdo Principal */}
      <main className="flex-1 px-4 py-4 overflow-y-auto">
        {children}
      </main>

      {/* Bottom Navigation para Mobile */}
      <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-zinc-900 border-t border-zinc-800 px-6 py-2 flex items-center justify-around z-50">
        <Link
          href="/tecnico"
          className={`flex flex-col items-center gap-1 py-1 px-3 rounded-xl transition-all active:scale-95 ${
            pathname === '/tecnico'
              ? 'text-cyan-400 bg-cyan-950/20'
              : 'text-zinc-500 hover:text-zinc-300'
          }`}
        >
          <ClipboardList className="h-6 w-6" />
          <span className="text-[10px] font-bold uppercase tracking-wider">Serviços</span>
        </Link>

        <Link
          href="/tecnico/os/nova"
          className={`flex flex-col items-center gap-1 py-1 px-3 rounded-xl transition-all active:scale-95 ${
            pathname === '/tecnico/os/nova'
              ? 'text-cyan-400 bg-cyan-950/20'
              : 'text-zinc-500 hover:text-zinc-300'
          }`}
        >
          <PlusCircle className="h-6 w-6" />
          <span className="text-[10px] font-bold uppercase tracking-wider">Nova O.S.</span>
        </Link>
      </nav>
    </div>
  )
}
