'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Card, CardHeader, CardContent } from '@/components/ui/card'
import { createClient } from '@/utils/supabase/client'
import {
  ClipboardList,
  Users,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ArrowRight,
  Clock,
  Building2,
  ShieldCheck,
} from 'lucide-react'

interface Stats {
  totalOS: number
  totalConcluidas: number
  totalPendentes: number
  totalTecnicos: number
  totalEmpresas: number
  hoje: number
}

interface RecentOS {
  id: string
  cto_numero: string
  os_numero: string | null
  status: string
  tipo_servico: string
  created_at: string
  tecnico: { nome: string } | null
  empresa: { nome: string } | null
}

export default function AdminDashboard() {
  const [loading, setLoading] = useState(true)
  const [profile, setProfile] = useState<any>(null)
  const [stats, setStats] = useState<Stats>({
    totalOS: 0,
    totalConcluidas: 0,
    totalPendentes: 0,
    totalTecnicos: 0,
    totalEmpresas: 0,
    hoje: 0,
  })
  const [recentOS, setRecentOS] = useState<RecentOS[]>([])
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const supabase = createClient()

  useEffect(() => {
    async function loadStats() {
      try {
        setLoading(true)
        setErrorMsg(null)

        const { data: { user }, error: userError } = await supabase.auth.getUser()
        if (userError || !user) {
          setErrorMsg('Usuário não autenticado.')
          return
        }

        const { data: profileData } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .single()

        setProfile(profileData)

        // Buscar todas as O.S. (admin tem RLS global)
        const { data: osData, error: osError } = await supabase
          .from('ordens_servico')
          .select(`
            id,
            cto_numero,
            os_numero,
            status,
            tipo_servico,
            created_at,
            closed_at,
            tecnico:profiles!tecnico_id(nome),
            empresa:empresas!empresa_id(nome)
          `)
          .order('created_at', { ascending: false })

        if (osError) throw osError

        // Buscar total de técnicos e empresas
        const { data: tecnicosData } = await supabase
          .from('profiles')
          .select('id')
          .eq('role', 'tecnico')

        const { data: empresasData } = await supabase
          .from('empresas')
          .select('id')

        const todayStr = new Date().toLocaleDateString('pt-BR')
        const statsCalc = {
          totalOS: osData?.length || 0,
          totalConcluidas: 0,
          totalPendentes: 0,
          totalTecnicos: tecnicosData?.length || 0,
          totalEmpresas: empresasData?.length || 0,
          hoje: 0,
        }

        if (osData) {
          osData.forEach((os) => {
            if (os.status === 'concluida') {
              statsCalc.totalConcluidas += 1
            } else {
              statsCalc.totalPendentes += 1
            }
            if (os.created_at) {
              const createdDateStr = new Date(os.created_at).toLocaleDateString('pt-BR')
              if (createdDateStr === todayStr) {
                statsCalc.hoje += 1
              }
            }
          })

          setStats(statsCalc)
          setRecentOS((osData as any[]).slice(0, 6))
        }
      } catch (err: any) {
        setErrorMsg(err.message || 'Erro ao carregar dados do painel.')
      } finally {
        setLoading(false)
      }
    }

    loadStats()
  }, [])

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] gap-3">
        <Loader2 className="h-10 w-10 animate-spin text-amber-400" />
        <p className="text-zinc-400 text-sm font-semibold">Carregando visão global do sistema...</p>
      </div>
    )
  }

  return (
    <div className="space-y-8">
      {/* Banner de Boas-vindas */}
      <div className="bg-gradient-to-r from-amber-500/10 via-zinc-900 to-zinc-900 border border-amber-500/20 rounded-2xl p-6 flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <ShieldCheck className="h-5 w-5 text-amber-400" />
            <span className="text-amber-400 font-bold text-xs uppercase tracking-wider">Painel Master de Administração</span>
          </div>
          <h2 className="text-2xl font-black text-white">Bem-vindo, {profile?.nome || 'Administrador'}</h2>
          <p className="text-zinc-400 text-sm mt-0.5">Controle central de Ordens de Serviço, Provedores, Técnicos e Registros do Banco de Dados.</p>
        </div>
        <Link
          href="/admin/os"
          className="hidden sm:inline-flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-sm px-5 py-2.5 rounded-xl transition-all active:scale-[0.98]"
        >
          <ClipboardList className="h-4 w-4" />
          <span>Gerenciar Todas O.S.</span>
        </Link>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 p-4 bg-red-950/20 border border-red-500/35 rounded-xl text-red-400 text-sm">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Grid de Estatísticas Gerais */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <Card className="bg-zinc-900 border-zinc-800 text-zinc-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-500">Total de O.S.</span>
            <ClipboardList className="h-5 w-5 text-amber-400" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-black text-white">{stats.totalOS}</div>
            <p className="text-xs text-zinc-500 mt-1 font-medium">{stats.hoje} criadas hoje</p>
          </CardContent>
        </Card>

        <Card className="bg-zinc-900 border-zinc-800 text-zinc-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-500">Concluídas</span>
            <CheckCircle2 className="h-5 w-5 text-emerald-400" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-black text-emerald-400">{stats.totalConcluidas}</div>
            <p className="text-xs text-zinc-500 mt-1 font-medium">Finalizadas no campo</p>
          </CardContent>
        </Card>

        <Card className="bg-zinc-900 border-zinc-800 text-zinc-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-500">Técnicos Cadastrados</span>
            <Users className="h-5 w-5 text-cyan-400" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-black text-white">{stats.totalTecnicos}</div>
            <p className="text-xs text-zinc-500 mt-1 font-medium">Perfis ativos/inativos</p>
          </CardContent>
        </Card>

        <Card className="bg-zinc-900 border-zinc-800 text-zinc-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-500">Provedores</span>
            <Building2 className="h-5 w-5 text-purple-400" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-black text-white">{stats.totalEmpresas}</div>
            <p className="text-xs text-zinc-500 mt-1 font-medium">Empresas parceiras</p>
          </CardContent>
        </Card>
      </div>

      {/* Seção Inferior: Ações e Lista Recente */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Card de Gestão Rápida */}
        <div className="space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 px-1">Acesso Direto</h3>
          <Link
            href="/admin/os"
            className="flex items-center justify-between p-4 bg-zinc-900 border border-zinc-800 rounded-xl hover:bg-zinc-800/50 hover:border-amber-500/30 transition-all group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-amber-500/10 border border-amber-500/20 rounded-xl">
                <ClipboardList className="h-5 w-5 text-amber-400" />
              </div>
              <div>
                <p className="text-white font-bold text-sm">Editar Ordens de Serviço</p>
                <p className="text-zinc-500 text-xs">Acessar listagem, filtros e edição total</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-zinc-600 group-hover:text-amber-400 transition-colors" />
          </Link>
        </div>

        {/* Últimas O.S. Cadastradas */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">Últimas O.S. Registradas</h3>
            <Link href="/admin/os" className="text-xs text-amber-400 font-semibold hover:underline">
              Ver todas com edição →
            </Link>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
            {recentOS.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 gap-2">
                <ClipboardList className="h-8 w-8 text-zinc-700" />
                <p className="text-zinc-500 text-sm font-medium">Nenhuma O.S. cadastrada no banco.</p>
              </div>
            ) : (
              <div className="divide-y divide-zinc-800/60">
                {recentOS.map((os) => (
                  <Link
                    key={os.id}
                    href={`/admin/os/${os.id}`}
                    className="flex items-center justify-between px-5 py-4 hover:bg-zinc-800/40 transition-colors group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex flex-col">
                        <span className="text-white font-bold text-sm group-hover:text-amber-400 transition-colors">
                          OS #{os.os_numero || os.cto_numero || '—'}
                        </span>
                        <div className="flex items-center gap-2 text-zinc-500 text-xs mt-0.5">
                          <span>{os.tecnico?.nome || 'Sem técnico'}</span>
                          {os.empresa?.nome && (
                            <>
                              <span>•</span>
                              <span>{os.empresa.nome}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="flex items-center gap-1.5 text-zinc-500 text-xs">
                        <Clock className="h-3.5 w-3.5" />
                        {new Date(os.created_at).toLocaleDateString('pt-BR')}
                      </div>
                      <span className="inline-flex text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border bg-amber-500/10 text-amber-400 border-amber-500/20">
                        {os.status}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
