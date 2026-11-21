'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Card, CardHeader, CardContent } from '@/components/ui/card'
import { createClient } from '@/utils/supabase/client'
import {
  Calendar,
  MapPin,
  Wrench,
  CheckCircle,
  Plus,
  Loader2,
  AlertTriangle,
  Building2,
  ChevronDown,
} from 'lucide-react'
import { useEmpresaAtiva } from '@/contexts/EmpresaAtivaContext'
import { getTecnicoOrdensServico } from '@/app/(mobile)/tecnico/tecnico-actions'

interface Profile {
  nome: string
  role: string
}

interface OS {
  id: string
  tipo_servico?: string
  cto_numero: string | null
  os_numero: string
  endereco: string
  status: 'aberta' | 'em_andamento' | 'pendente' | 'concluida'
  created_at: string
  closed_at: string | null
}

export default function TecnicoDashboard() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [osListConcluidas, setOsListConcluidas] = useState<OS[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const { empresaAtiva, empresas, setEmpresaAtiva, loading: empresaLoading } = useEmpresaAtiva()
  const supabase = createClient()

  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true)
        setError(null)

        const { data: { user }, error: userError } = await supabase.auth.getUser()
        if (userError || !user) {
          setError('Usuário não autenticado.')
          return
        }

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

        // Busca as Ordens de Serviço do técnico para a empresa selecionada
        const osData = await getTecnicoOrdensServico(empresaAtiva?.id)
        setOsListConcluidas(osData as any)
      } catch (err: any) {
        setError(err.message || 'Erro inesperado.')
      } finally {
        setLoading(false)
      }
    }

    if (!empresaLoading) {
      loadData()
    }

    let bc: BroadcastChannel | null = null
    try {
      bc = new BroadcastChannel('sync-channel')
      bc.onmessage = (event) => {
        if (event.data?.type === 'sync-success') loadData()
      }
    } catch {
      console.warn('BroadcastChannel não suportado')
    }

    return () => { if (bc) bc.close() }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresaAtiva?.id, empresaLoading])

  if (loading || empresaLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <Loader2 className="h-10 w-10 animate-spin text-cyan-400" />
        <p className="text-zinc-400 text-sm font-semibold">Carregando seus serviços...</p>
      </div>
    )
  }

  const today = new Date()
  const todayStr = today.toLocaleDateString('pt-BR')

  const osConcluídasHoje = osListConcluidas.filter(
    (os) => new Date(os.created_at).toLocaleDateString('pt-BR') === todayStr
  )
  const osConcluídasAnteriores = osListConcluidas.filter(
    (os) => new Date(os.created_at).toLocaleDateString('pt-BR') !== todayStr
  )

  return (
    <div className="space-y-6 relative min-h-[75vh]">
      {/* Boas-Vindas */}
      <div className="bg-zinc-900/60 p-5 rounded-2xl border border-zinc-800/80">
        <h2 className="text-zinc-400 text-xs font-bold uppercase tracking-wider">Painel do Instalador</h2>
        <p className="text-2xl font-black text-white mt-1">
          Olá, {profile?.nome || 'Instalador'}!
        </p>
        <div className="flex gap-4 mt-3">
          <div className="flex items-center gap-1.5 text-xs text-zinc-400">
            <CheckCircle className="h-4 w-4 text-emerald-500" />
            <span><span className="text-emerald-400 font-bold">{osConcluídasHoje.length}</span> hoje</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-zinc-400">
            <Wrench className="h-4 w-4 text-cyan-500" />
            <span><span className="text-cyan-400 font-bold">{osListConcluidas.length}</span> total na empresa</span>
          </div>
        </div>
      </div>

      {/* Seletor de Empresa Ativa */}
      <div className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <label
            htmlFor="empresa-select"
            className="text-xs font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-1.5"
          >
            <Building2 className="h-4 w-4 text-cyan-400" />
            <span>Trabalhando para:</span>
          </label>
          {empresas.length > 1 && (
            <span className="text-[10px] bg-cyan-950/60 text-cyan-400 font-extrabold px-2 py-0.5 rounded-full border border-cyan-800/40">
              {empresas.length} empresas
            </span>
          )}
        </div>

        {empresas.length === 0 ? (
          <div className="p-3 bg-zinc-950/60 border border-zinc-850 rounded-xl text-xs text-zinc-500">
            Nenhuma empresa vinculada ao seu usuário. Contate o administrador.
          </div>
        ) : (
          <div className="relative">
            <select
              id="empresa-select"
              value={empresaAtiva?.id || ''}
              onChange={(e) => {
                const selecionada = empresas.find((emp) => emp.id === e.target.value)
                if (selecionada) setEmpresaAtiva(selecionada)
              }}
              className="w-full h-11 pl-3.5 pr-10 bg-zinc-950 border border-zinc-700/80 rounded-xl text-sm font-extrabold text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/50 appearance-none cursor-pointer"
            >
              {empresas.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.nome}
                </option>
              ))}
            </select>
            <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400 pointer-events-none" />
          </div>
        )}

        <p className="text-[11px] text-zinc-500">
          Exibindo tarefas e histórico exclusivos de <strong className="text-zinc-300">{empresaAtiva?.nome || 'sua empresa'}</strong>.
        </p>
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
          Instalações de Hoje ({empresaAtiva?.nome || 'Empresa'})
        </h3>

        {osConcluídasHoje.length === 0 ? (
          <div className="text-center py-8 px-6 bg-zinc-900/20 border border-dashed border-zinc-800 rounded-2xl flex flex-col items-center gap-3">
            <div className="bg-zinc-900 p-4 rounded-full text-zinc-600">
              <Wrench className="h-7 w-7" />
            </div>
            <p className="text-zinc-400 text-sm font-medium">Nenhuma instalação concluída hoje nesta empresa.</p>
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
                      <span className="text-[10px] font-bold text-cyan-400 bg-cyan-500/10 border border-cyan-500/20 px-1.5 py-0.5 rounded-md">
                        {os.cto_numero || (os.tipo_servico === 'padronizacao_caixa' ? 'Padronização' : os.tipo_servico === 'rompimento' ? 'Rompimento' : 'Serviço')}
                      </span>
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
                    <div className="flex items-center gap-2.5 text-zinc-500 text-xs border-t border-zinc-800 pt-2">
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
            Histórico Anterior ({empresaAtiva?.nome || 'Empresa'})
          </h3>
          <div className="grid gap-3">
            {osConcluídasAnteriores.map((os) => (
              <Link key={os.id} href={`/tecnico/os/${os.id}`}>
                <Card className="bg-zinc-900/60 border-zinc-800/60 hover:border-zinc-700/60 transition-all duration-300 active:scale-[0.98] cursor-pointer">
                  <CardHeader className="p-3.5 pb-1.5 flex flex-row items-center justify-between space-y-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-zinc-300">OS #{os.os_numero}</span>
                      <span className="text-[9px] font-bold text-cyan-400/70 bg-cyan-500/5 border border-cyan-500/10 px-1.5 py-0.5 rounded-md">
                        {os.cto_numero || (os.tipo_servico === 'padronizacao_caixa' ? 'Padronização' : os.tipo_servico === 'rompimento' ? 'Rompimento' : 'Serviço')}
                      </span>
                    </div>
                    <span className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-500 border border-zinc-700">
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
          <button className="flex h-16 w-16 items-center justify-center rounded-full bg-cyan-600 text-white shadow-xl shadow-cyan-600/40 hover:bg-cyan-500 active:scale-95 transition-all focus:outline-none focus:ring-4 focus:ring-cyan-500/35 border-2 border-zinc-950 cursor-pointer">
            <Plus className="h-8 w-8" />
          </button>
        </Link>
      </div>
    </div>
  )
}
