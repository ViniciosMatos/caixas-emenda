import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Card, CardHeader, CardContent } from '@/components/ui/card'
import { createClient } from '@/utils/supabase/server'
import { getAdminClient } from '@/utils/supabase/admin'
import { ClipboardList, Users, CheckCircle2, AlertTriangle, ArrowRight, Clock } from 'lucide-react'

interface Stats {
  totalConcluidas: number
  ativos: number
  hoje: number
}

interface RecentOS {
  id: string
  cto_numero: string | null
  os_numero: string | null
  status: string
  created_at: string
  tecnico: { nome: string } | null
}

export default async function CoordenadorDashboard() {
  const supabase = await createClient()

  // 1. Obter usuário logado
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    redirect('/')
  }

  // 2. Obter perfil
  const { data: profile } = await supabase
    .from('profiles')
    .select('id, nome, role, empresa_id')
    .eq('id', user.id)
    .single()

  if (!profile || (profile.role !== 'coordenador' && profile.role !== 'admin')) {
    redirect('/tecnico')
  }

  if (!profile.empresa_id) {
    return (
      <div className="flex items-center gap-2 p-4 bg-red-950/20 border border-red-500/35 rounded-xl text-red-400 text-sm">
        <AlertTriangle className="h-5 w-5 shrink-0" />
        <span>Coordenador não possui empresa vinculada. Contate o administrador.</span>
      </div>
    )
  }

  const db = process.env.SUPABASE_SERVICE_ROLE_KEY ? getAdminClient() : supabase

  // 3. Obter nome da empresa
  const { data: empresaData } = await db
    .from('empresas')
    .select('nome')
    .eq('id', profile.empresa_id)
    .single()

  const empresaNome = empresaData?.nome || 'Não vinculado'

  // 4. Buscar todas as O.S. da empresa com o nome do técnico
  const { data: osData, error: osError } = await db
    .from('ordens_servico')
    .select('id, cto_numero, os_numero, status, created_at, closed_at, tecnico:profiles!tecnico_id(nome)')
    .eq('empresa_id', profile.empresa_id)
    .order('created_at', { ascending: false })

  // 5. Buscar técnicos ativos (via tecnico_empresas com fallback para profiles)
  const { data: vinculosTecnicos } = await db
    .from('tecnico_empresas')
    .select('tecnico_id, ativo, profile:profiles!tecnico_id(id, ativo)')
    .eq('empresa_id', profile.empresa_id)
    .eq('ativo', true)

  let totalAtivos = 0
  if (vinculosTecnicos && vinculosTecnicos.length > 0) {
    totalAtivos = vinculosTecnicos.filter((v: any) => v.profile && v.profile.ativo !== false).length
  } else {
    const { data: fallbackProfiles } = await db
      .from('profiles')
      .select('id')
      .eq('empresa_id', profile.empresa_id)
      .eq('role', 'tecnico')
      .eq('ativo', true)
    totalAtivos = fallbackProfiles?.length || 0
  }

  const todayStr = new Date().toLocaleDateString('pt-BR')
  const statsCalc: Stats = {
    totalConcluidas: 0,
    ativos: totalAtivos,
    hoje: 0,
  }

  const osList = osData || []
  osList.forEach((os: any) => {
    if (os.status === 'concluida') {
      statsCalc.totalConcluidas += 1
    }
    if (os.closed_at) {
      const closedDateStr = new Date(os.closed_at).toLocaleDateString('pt-BR')
      if (closedDateStr === todayStr) {
        statsCalc.hoje += 1
      }
    }
  })

  // Pegar as 5 O.S. mais recentes para o widget
  const recentOS: RecentOS[] = osList.slice(0, 5).map((o: any) => ({
    id: o.id,
    cto_numero: o.cto_numero,
    os_numero: o.os_numero,
    status: o.status,
    created_at: o.created_at,
    tecnico: o.tecnico,
  }))

  return (
    <div className="space-y-8">
      {/* Apresentação */}
      <div>
        <h2 className="text-2xl font-black text-white">Olá, {profile.nome || 'Coordenador'}</h2>
        <p className="text-zinc-400 text-sm">Provedor: {empresaNome}</p>
      </div>

      {osError && (
        <div className="flex items-center gap-2 p-4 bg-red-950/20 border border-red-500/35 rounded-xl text-red-400 text-sm">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span>Erro ao carregar dados: {osError.message}</span>
        </div>
      )}

      {/* Grid de Estatísticas */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="bg-zinc-900 border-zinc-800 text-zinc-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <span className="text-sm font-medium text-zinc-400">Instalações Concluídas</span>
            <CheckCircle2 className="h-5 w-5 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold text-white">{statsCalc.totalConcluidas}</div>
          </CardContent>
        </Card>

        <Card className="bg-zinc-900 border-zinc-800 text-zinc-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <span className="text-sm font-medium text-zinc-400">Instalações de Hoje</span>
            <span className="h-2 w-2 rounded-full bg-cyan-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold text-white">{statsCalc.hoje}</div>
          </CardContent>
        </Card>

        <Card className="bg-zinc-900 border-zinc-800 text-zinc-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <span className="text-sm font-medium text-zinc-400">Técnicos Ativos</span>
            <Users className="h-5 w-5 text-cyan-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold text-white">{statsCalc.ativos}</div>
          </CardContent>
        </Card>
      </div>

      {/* Grid inferior: Atalhos + O.S. Recentes */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Atalhos Rápidos */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 px-1">Acesso Rápido</h3>
          <Link
            href="/coordenador/os"
            className="flex items-center justify-between p-4 bg-zinc-900 border border-zinc-800 rounded-xl hover:bg-zinc-800/50 transition-colors group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-cyan-950/30 rounded-lg">
                <ClipboardList className="h-5 w-5 text-cyan-400" />
              </div>
              <div>
                <p className="text-white font-bold text-sm">Ordens de Serviço</p>
                <p className="text-zinc-500 text-xs">Visualizar e filtrar todas as O.S.</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-zinc-600 group-hover:text-zinc-400 transition-colors" />
          </Link>

          <Link
            href="/coordenador/tecnicos"
            className="flex items-center justify-between p-4 bg-zinc-900 border border-zinc-800 rounded-xl hover:bg-zinc-800/50 transition-colors group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-cyan-950/30 rounded-lg">
                <Users className="h-5 w-5 text-cyan-400" />
              </div>
              <div>
                <p className="text-white font-bold text-sm">Técnicos</p>
                <p className="text-zinc-500 text-xs">Gerenciar equipe de campo</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-zinc-600 group-hover:text-zinc-400 transition-colors" />
          </Link>
        </div>

        {/* O.S. Recentes */}
        <div className="lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">Últimas Ordens de Serviço</h3>
            <Link href="/coordenador/os" className="text-xs text-cyan-400 font-semibold hover:underline">
              Ver todas →
            </Link>
          </div>
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
            {recentOS.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 gap-2">
                <ClipboardList className="h-8 w-8 text-zinc-700" />
                <p className="text-zinc-500 text-sm font-medium">Nenhuma O.S. registrada ainda.</p>
              </div>
            ) : (
              <div className="divide-y divide-zinc-800/50">
                {recentOS.map((os) => (
                  <Link
                    key={os.id}
                    href={`/coordenador/os/${os.id}`}
                    className="flex items-center justify-between px-5 py-3.5 hover:bg-zinc-800/30 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex flex-col">
                        <span className="text-white font-bold text-sm">OS #{os.os_numero || '—'}</span>
                        <span className="text-zinc-500 text-xs">{os.tecnico?.nome || 'Sem técnico'}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5 text-zinc-500 text-xs">
                        <Clock className="h-3 w-3" />
                        {new Date(os.created_at).toLocaleDateString('pt-BR')}
                      </div>
                      <span className="inline-flex text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border bg-emerald-500/10 text-emerald-400 border-emerald-500/20">
                        {os.status === 'concluida' ? 'Concluída' : os.status}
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
