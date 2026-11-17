'use client'

import Link from 'next/link'
import { useRouter, usePathname } from 'next/navigation'
import { ClipboardList, LogOut, Building2 } from 'lucide-react'
import { createClient } from '@/utils/supabase/client'
import { useEffect } from 'react'
import { salvarAuthCache } from '@/lib/offlineDB'
import { clearAuthData } from '@/lib/auth'
import OfflineSyncBadge from '@/components/mobile/OfflineSyncBadge'
import { EmpresaAtivaProvider, useEmpresaAtiva } from '@/contexts/EmpresaAtivaContext'

// ─── Indicador de Empresa Ativa no Header ──────────────────────────────────────
function EmpresaHeaderIndicator() {
  const { empresaAtiva } = useEmpresaAtiva()

  if (!empresaAtiva) return null

  return (
    <div className="flex items-center gap-1.5 text-xs text-zinc-300 bg-zinc-800/80 border border-zinc-700/60 rounded-lg px-2.5 py-1">
      <Building2 className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
      <span className="font-bold truncate max-w-[180px]">
        {empresaAtiva.nome}
      </span>
    </div>
  )
}

// ─── Layout interno (precisa estar dentro do Provider) ───────────────────────
function TecnicoLayoutInner({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const supabase = createClient()

  router.prefetch('/tecnico')
  router.prefetch('/tecnico/os/nova')

  // Salva tokens e perfil no cache offline
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (session?.access_token) {
        try {
          await salvarAuthCache(
            session.access_token,
            process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? ''
          )
          if (session.user?.id) {
            localStorage.setItem('cached_tecnico_id', session.user.id)

            try {
              const { data: profile } = await supabase
                .from('profiles')
                .select('nome, role')
                .eq('id', session.user.id)
                .single()

              if (profile) {
                if (profile.nome) localStorage.setItem('cached_nome', profile.nome)
                if (profile.role) localStorage.setItem('cached_role', profile.role)
              }
            } catch {}
          }
        } catch (err) {
          console.warn('Erro ao salvar auth cache:', err)
        }
      }
    })
    return () => subscription.unsubscribe()
  }, [supabase])

  // Detecta SIGNED_OUT
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event) => {
      if (event === 'SIGNED_OUT') {
        await clearAuthData()
        router.push('/')
      }
    })
    return () => subscription.unsubscribe()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function handleLogout() {
    await supabase.auth.signOut()
    await clearAuthData()
    router.refresh()
    router.push('/')
  }

  return (
    <div className="mx-auto min-h-screen w-full max-w-md bg-zinc-950 flex flex-col pb-20 text-zinc-100 relative shadow-xl border-x border-zinc-900">

      <header className="sticky top-0 z-40 bg-zinc-900/90 backdrop-blur-md border-b border-zinc-800 px-4 py-3 flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-lg text-cyan-400 tracking-wider">CTO OS</span>
            <span className="bg-zinc-800 text-[10px] uppercase font-bold text-zinc-400 px-2 py-0.5 rounded">TÉCNICO</span>
          </div>

          <button
            onClick={handleLogout}
            className="text-zinc-400 hover:text-red-400 transition-colors p-1.5 rounded-lg bg-zinc-800/50 hover:bg-red-500/10 active:scale-95 cursor-pointer"
            title="Sair"
          >
            <LogOut className="h-5 w-5" />
          </button>
        </div>

        {/* Indicador de empresa ativa */}
        <EmpresaHeaderIndicator />

        <OfflineSyncBadge />
      </header>

      <main className="flex-1 px-4 py-4 overflow-y-auto">
        {children}
      </main>

      <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-zinc-900 border-t border-zinc-800 px-6 py-2 flex items-center justify-center z-50">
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
      </nav>
    </div>
  )
}

// ─── Export: envolve tudo no Provider ────────────────────────────────────────
export default function TecnicoClientLayout({ children }: { children: React.ReactNode }) {
  return (
    <EmpresaAtivaProvider>
      <TecnicoLayoutInner>{children}</TecnicoLayoutInner>
    </EmpresaAtivaProvider>
  )
}
