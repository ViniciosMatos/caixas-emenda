'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Card, CardHeader, CardContent } from '@/components/ui/card'
import { createClient } from '@/utils/supabase/client'
import { Calendar, MapPin, Wrench, CheckCircle, Plus, Loader2, AlertTriangle } from 'lucide-react'

interface Profile {
  nome: string
  role: string
}

interface OS {
  id: string
  cto_numero: string
  os_numero: string
  endereco: string
  status: 'aberta' | 'em_andamento' | 'pendente' | 'concluida'
  created_at: string
  closed_at: string | null
}

export default function TecnicoDashboard() {
  // Estados para gerenciar o perfil do usuário logado, lista de OS concluídas, carregamento e mensagens de erro
  const [profile, setProfile] = useState<Profile | null>(null)
  const [osListConcluidas, setOsListConcluidas] = useState<OS[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  
  const supabase = createClient()

  useEffect(() => {
    // Função assíncrona executada na montagem do componente para carregar dados do Supabase
    async function loadData() {
      try {
        setLoading(true)
        setError(null)
        
        // 1. Obter o usuário autenticado atual da sessão do cliente
        const { data: { user }, error: userError } = await supabase.auth.getUser()
        if (userError || !user) {
          setError('Usuário não autenticado.')
          return
        }

        // 2. Buscar informações adicionais do perfil (como o nome de exibição)
        const { data: profileData, error: profileError } = await supabase
          .from('profiles')
          .select('nome, role')
          .eq('id', user.id)
          .single()

        if (profileError) {
          setError('Erro ao carregar perfil do técnico.')
          return
        }
        setProfile(profileData)

        // 3. Obter ordens de serviço do técnico filtrando estritamente por status 'concluida'
        // Como o fluxo atual encerra a OS no momento da criação, listamos apenas as finalizadas.
        const { data: osConcluidasData, error: osConcluidasError } = await supabase
          .from('ordens_servico')
          .select('id, cto_numero, os_numero, endereco, status, created_at, closed_at')
          .eq('tecnico_id', user.id)
          .eq('status', 'concluida')
          .order('created_at', { ascending: false })

        if (osConcluidasError) {
          setError('Erro ao carregar Ordens de Serviço.')
          return
        }

        setOsListConcluidas(osConcluidasData || [])
      } catch (err: any) {
        setError(err.message || 'Erro inesperado.')
      } finally {
        setLoading(false)
      }
    }

    loadData()

    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel('sync-channel')
      bc.onmessage = (event) => {
        if (event.data?.type === 'sync-success') loadData()
      }
    } catch (e) {
      console.warn('BroadcastChannel não suportado')
    }

    return () => {
      if (bc) bc.close()
    }
  }, [])

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <Loader2 className="h-10 w-10 animate-spin text-cyan-400" />
        <p className="text-zinc-400 text-sm font-semibold">Carregando seus serviços...</p>
      </div>
    )
  }

  // Agrupamento de OS: Separa o que foi feito hoje do histórico de dias anteriores.
  const today = new Date()
  const todayStr = today.toLocaleDateString('pt-BR')
  
  // Filtra as OS finalizadas hoje
  const osConcluídasHoje = osListConcluidas.filter(
    (os) => new Date(os.created_at).toLocaleDateString('pt-BR') === todayStr
  )
  
  // Filtra as OS de dias anteriores
  const osConcluídasAnteriores = osListConcluidas.filter(
    (os) => new Date(os.created_at).toLocaleDateString('pt-BR') !== todayStr
  )

  return (
    <div className="space-y-6 relative min-h-[75vh]">
      {/* Mensagem de Boas-Vindas */}
      <div className="bg-zinc-900/60 p-5 rounded-2xl border border-zinc-800/80">
        <h2 className="text-zinc-400 text-xs font-bold uppercase tracking-wider">Bem-vindo de volta</h2>
        <p className="text-2xl font-black text-white mt-1">
          Olá, {profile?.nome || 'Instalador'}!
        </p>
        <div className="flex gap-4 mt-3">
          <div className="flex items-center gap-1.5 text-xs text-zinc-400">
            <CheckCircle className="h-4 w-4 text-emerald-500" />
            <span><span className="text-emerald-400 font-bold">{osConcluídasHoje.length}</span> concluída(s) hoje</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-zinc-400">
            <Wrench className="h-4 w-4 text-cyan-500" />
            <span><span className="text-cyan-400 font-bold">{osListConcluidas.length}</span> total</span>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-4 bg-red-950/20 border border-red-500/30 rounded-xl text-red-400 text-sm">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Seção: Concluídas Hoje */}
      <div className="space-y-4">
        <h3 className="text-sm font-extrabold uppercase tracking-wider text-emerald-400">
          Instalações de Hoje
        </h3>

        {osConcluídasHoje.length === 0 ? (
          <div className="text-center py-8 px-6 bg-zinc-900/20 border border-dashed border-zinc-800 rounded-2xl flex flex-col items-center gap-3">
            <div className="bg-zinc-900 p-4 rounded-full text-zinc-600">
              <Wrench className="h-7 w-7" />
            </div>
            <p className="text-zinc-400 text-sm font-medium">Nenhuma instalação concluída hoje.</p>
            <p className="text-zinc-600 text-xs">Registre uma nova instalação com o botão +</p>
          </div>
        ) : (
          <div className="grid gap-3">
            {osConcluídasHoje.map((os) => (
              <Link key={os.id} href={`/tecnico/os/${os.id}`}>
                <Card className="bg-zinc-900 border-zinc-800/80 hover:border-emerald-500/40 transition-all duration-300 active:scale-[0.98] cursor-pointer">
                  <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
                    <div className="flex items-center gap-2">
                      <span className="font-black text-base text-white">OS #{os.os_numero}</span>
                      <span className="text-[10px] font-bold text-cyan-400 bg-cyan-500/10 border border-cyan-500/20 px-1.5 py-0.5 rounded-md">CTO {os.cto_numero}</span>
                    </div>
                    <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      Concluída
                    </span>
                  </CardHeader>
                  <CardContent className="p-4 pt-0 text-sm text-zinc-400 space-y-2">
                    <div className="flex items-start gap-2.5">
                      <MapPin className="h-4.5 w-4.5 text-cyan-500 shrink-0 mt-0.5" />
                      <span className="leading-tight">{os.endereco}</span>
                    </div>
                    <div className="flex items-center gap-2.5 text-zinc-500 text-xs border-t border-zinc-850 pt-2">
                      <Calendar className="h-4 w-4" />
                      <span>{new Date(os.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Seção: Histórico de Concluídas */}
      {osConcluídasAnteriores.length > 0 && (
        <div className="space-y-4">
          <h3 className="text-sm font-extrabold uppercase tracking-wider text-zinc-400">
            Histórico
          </h3>
          <div className="grid gap-3">
            {osConcluídasAnteriores.map((os) => (
              <Link key={os.id} href={`/tecnico/os/${os.id}`}>
                <Card className="bg-zinc-900/60 border-zinc-800/60 hover:border-zinc-700/60 transition-all duration-300 active:scale-[0.98] cursor-pointer">
                  <CardHeader className="p-3.5 pb-1.5 flex flex-row items-center justify-between space-y-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-zinc-300">OS #{os.os_numero}</span>
                      <span className="text-[9px] font-bold text-cyan-400/70 bg-cyan-500/5 border border-cyan-500/10 px-1.5 py-0.5 rounded-md">CTO {os.cto_numero}</span>
                    </div>
                    <span className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-500 border border-zinc-750">
                      Concluída
                    </span>
                  </CardHeader>
                  <CardContent className="p-3.5 pt-0 text-xs text-zinc-500 space-y-1.5">
                    <div className="flex items-start gap-2">
                      <MapPin className="h-3.5 w-3.5 text-zinc-600 shrink-0 mt-0.5" />
                      <span className="leading-tight">{os.endereco}</span>
                    </div>
                    <div className="flex items-center gap-2 text-zinc-600 text-[11px]">
                      <Calendar className="h-3.5 w-3.5" />
                      <span>{new Date(os.created_at).toLocaleDateString('pt-BR')}</span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Floating Action Button (FAB) */}
      <div className="fixed bottom-20 right-6 z-40">
        <Link href="/tecnico/os/nova">
          <button className="flex h-16 w-16 items-center justify-center rounded-full bg-cyan-600 text-white shadow-xl shadow-cyan-600/40 hover:bg-cyan-500 active:scale-95 transition-all focus:outline-none focus:ring-4 focus:ring-cyan-500/35 border-2 border-zinc-950">
            <Plus className="h-8 w-8" />
          </button>
        </Link>
      </div>
    </div>
  )
}
