'use client'

import React, { useEffect, useState } from 'react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { createClient } from '@/utils/supabase/client'
import { ClipboardList, Users, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react'

interface Stats {
  total: number
  abertas: number
  emAndamento: number
  concluidas: number
}

export default function CoordenadorDashboard() {
  const [loading, setLoading] = useState(true)
  const [profile, setProfile] = useState<any>(null)
  const [stats, setStats] = useState<Stats>({ total: 0, abertas: 0, emAndamento: 0, concluidas: 0 })
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const supabase = createClient()

  useEffect(() => {
    async function loadStats() {
      try {
        setLoading(true)
        setErrorMsg(null)

        // 1. Obter usuário logado
        const { data: { user }, error: userError } = await supabase.auth.getUser()
        if (userError || !user) {
          setErrorMsg('Usuário não autenticado.')
          return
        }

        // 2. Obter perfil
        const { data: profileData, error: profileError } = await supabase
          .from('profiles')
          .select('*, empresas(nome)')
          .eq('id', user.id)
          .single()

        if (profileError) {
          setErrorMsg('Erro ao carregar perfil do coordenador.')
          return
        }
        setProfile(profileData)

        // 3. Carregar estatísticas básicas das ordens de serviço da empresa do coordenador
        const { data: osData, error: osError } = await supabase
          .from('ordens_servico')
          .select('status')
          .eq('empresa_id', profileData.empresa_id)

        if (!osError && osData) {
          const statsCalc = osData.reduce(
            (acc, curr) => {
              acc.total += 1
              if (curr.status === 'aberta') acc.abertas += 1
              else if (curr.status === 'em_andamento') acc.emAndamento += 1
              else if (curr.status === 'concluida') acc.concluidas += 1
              return acc
            },
            { total: 0, abertas: 0, emAndamento: 0, concluidas: 0 }
          )
          setStats(statsCalc)
        }
      } catch (err: any) {
        setErrorMsg(err.message || 'Erro inesperado.')
      } finally {
        setLoading(false)
      }
    }

    loadStats()
  }, [])

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] gap-3">
        <Loader2 className="h-10 w-10 animate-spin text-cyan-400" />
        <p className="text-zinc-400 text-sm font-semibold">Carregando painel...</p>
      </div>
    )
  }

  return (
    <div className="space-y-8">
      {/* Apresentação */}
      <div>
        <h2 className="text-2xl font-black text-white">Olá, {profile?.nome || 'Coordenador'}</h2>
        <p className="text-zinc-400 text-sm">Provedor: {profile?.empresas?.nome || 'Não vinculado'}</p>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 p-4 bg-red-950/20 border border-red-500/35 rounded-xl text-red-400 text-sm">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Grid de Estatísticas */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <Card className="bg-zinc-900 border-zinc-800 text-zinc-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <span className="text-sm font-medium text-zinc-400">Total de O.S.</span>
            <ClipboardList className="h-5 w-5 text-cyan-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold text-white">{stats.total}</div>
          </CardContent>
        </Card>

        <Card className="bg-zinc-900 border-zinc-800 text-zinc-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <span className="text-sm font-medium text-zinc-400">Abertas</span>
            <span className="h-2 w-2 rounded-full bg-cyan-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold text-white">{stats.abertas}</div>
          </CardContent>
        </Card>

        <Card className="bg-zinc-900 border-zinc-800 text-zinc-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <span className="text-sm font-medium text-zinc-400">Em Andamento</span>
            <span className="h-2 w-2 rounded-full bg-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold text-white">{stats.emAndamento}</div>
          </CardContent>
        </Card>

        <Card className="bg-zinc-900 border-zinc-800 text-zinc-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <span className="text-sm font-medium text-zinc-400">Concluídas</span>
            <CheckCircle2 className="h-5 w-5 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold text-white">{stats.concluidas}</div>
          </CardContent>
        </Card>
      </div>

      {/* Conteúdo Placeholder Adicional */}
      <div className="grid grid-cols-1 gap-6">
        <Card className="bg-zinc-900 border-zinc-800 p-6 flex flex-col gap-2">
          <h3 className="font-extrabold text-lg text-white">Próximos Passos da Fase Coordenador</h3>
          <p className="text-zinc-400 text-sm">
            Nesta área, na próxima fase, você poderá criar novas Ordens de Serviço, acompanhar a localização em tempo real de cada técnico de campo no mapa e aprovar os relatórios de instalação e fotos coletadas.
          </p>
        </Card>
      </div>
    </div>
  )
}
