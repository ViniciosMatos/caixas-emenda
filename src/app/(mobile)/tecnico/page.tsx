'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { createClient } from '@/utils/supabase/client'
import { Calendar, MapPin, Wrench, AlertTriangle, Plus, Loader2 } from 'lucide-react'

interface Profile {
  nome: string
  role: string
}

interface OS {
  id: string
  cto_numero: string
  endereco: string
  status: 'aberta' | 'em_andamento' | 'pendente' | 'concluida'
  created_at: string
}

export default function TecnicoDashboard() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [osList, setOsList] = useState<OS[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  
  const supabase = createClient()

  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true)
        setError(null)
        
        // 1. Obter usuário autenticado
        const { data: { user }, error: userError } = await supabase.auth.getUser()
        if (userError || !user) {
          setError('Usuário não autenticado.')
          return
        }

        // 2. Obter perfil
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

        // 3. Obter ordens de serviço (abertas ou em_andamento)
        const { data: osData, error: osError } = await supabase
          .from('ordens_servico')
          .select('id, cto_numero, endereco, status, created_at')
          .eq('tecnico_id', user.id)
          .in('status', ['aberta', 'em_andamento'])
          .order('created_at', { ascending: false })

        if (osError) {
          setError('Erro ao carregar Ordens de Serviço.')
          return
        }

        setOsList(osData || [])
      } catch (err: any) {
        setError(err.message || 'Erro inesperado.')
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [])

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <Loader2 className="h-10 w-10 animate-spin text-cyan-400" />
        <p className="text-zinc-400 text-sm font-semibold">Carregando seus serviços...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 relative min-h-[75vh]">
      {/* Mensagem de Boas-Vindas */}
      <div className="bg-zinc-900/60 p-5 rounded-2xl border border-zinc-800/80">
        <h2 className="text-zinc-400 text-xs font-bold uppercase tracking-wider">Bem-vindo de volta</h2>
        <p className="text-2xl font-black text-white mt-1">
          Olá, {profile?.nome || 'Instalador'}!
        </p>
        <p className="text-zinc-500 text-xs mt-2">
          Você tem <span className="text-cyan-400 font-bold">{osList.length}</span> serviços ativos hoje.
        </p>
      </div>

      {/* Lista de Ordens de Serviço */}
      <div className="space-y-4">
        <h3 className="text-sm font-extrabold uppercase tracking-wider text-zinc-400">
          Ordens de Serviço Ativas
        </h3>

        {error && (
          <div className="flex items-center gap-2 p-4 bg-red-950/20 border border-red-500/30 rounded-xl text-red-400 text-sm">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {osList.length === 0 ? (
          <div className="text-center py-12 px-6 bg-zinc-900/20 border border-dashed border-zinc-800 rounded-2xl flex flex-col items-center gap-3">
            <div className="bg-zinc-900 p-4 rounded-full text-zinc-600">
              <Wrench className="h-8 w-8" />
            </div>
            <p className="text-zinc-400 text-sm font-medium">Nenhuma O.S. ativa no momento!</p>
            <p className="text-zinc-600 text-xs">Crie uma nova ou aguarde atribuição.</p>
          </div>
        ) : (
          <div className="grid gap-4">
            {osList.map((os) => (
              <Link key={os.id} href={`/tecnico/os/${os.id}`}>
                <Card className="bg-zinc-900 border-zinc-800/80 hover:border-cyan-500/50 transition-all duration-300 active:scale-[0.98] cursor-pointer">
                  <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
                    <div className="flex items-center gap-2">
                      <span className="font-black text-lg text-white">CTO #{os.cto_numero}</span>
                    </div>
                    <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full ${
                      os.status === 'em_andamento'
                        ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                        : 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20'
                    }`}>
                      {os.status === 'em_andamento' ? 'Em Andamento' : 'Aberta'}
                    </span>
                  </CardHeader>
                  <CardContent className="p-4 pt-0 text-sm text-zinc-400 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <MapPin className="h-4.5 w-4.5 text-cyan-500 shrink-0 mt-0.5" />
                      <span className="leading-tight">{os.endereco}</span>
                    </div>
                    <div className="flex items-center gap-2.5 text-zinc-500 text-xs border-t border-zinc-850 pt-2.5">
                      <Calendar className="h-4 w-4" />
                      <span>{new Date(os.created_at).toLocaleDateString('pt-BR')}</span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Floating Action Button (FAB) Gigante */}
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
