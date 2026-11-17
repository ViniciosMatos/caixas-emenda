'use client'

import React, { useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { Building2, Plus, Search, Power, Loader2, X, Users, Wrench } from 'lucide-react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { createEmpresa, toggleEmpresaStatus } from '../admin-actions'
import type { EmpresaItem } from './page'

interface Props {
  empresas: EmpresaItem[]
}

export default function EmpresasClient({ empresas }: Props) {
  const router = useRouter()
  const [searchText, setSearchText] = useState('')
  const [statusFilter, setStatusFilter] = useState<'todas' | 'ativas' | 'inativas'>('todas')

  // Modal de criação
  const [createOpen, setCreateOpen] = useState(false)
  const [nome, setNome] = useState('')
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const filtered = useMemo(() => {
    return empresas.filter((emp) => {
      const matchesSearch = emp.nome.toLowerCase().includes(searchText.toLowerCase())
      const matchesStatus =
        statusFilter === 'todas' ||
        (statusFilter === 'ativas' && emp.ativa) ||
        (statusFilter === 'inativas' && !emp.ativa)
      return matchesSearch && matchesStatus
    })
  }, [empresas, searchText, statusFilter])

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setErrorMsg(null)
    setLoading(true)

    try {
      if (!nome.trim()) {
        throw new Error('Informe o nome da empresa.')
      }
      await createEmpresa(nome.trim())
      setCreateOpen(false)
      setNome('')
      router.refresh()
    } catch (err: any) {
      setErrorMsg(err.message || 'Erro ao criar empresa.')
    } finally {
      setLoading(false)
    }
  }

  async function handleToggle(empresa: EmpresaItem) {
    const acao = empresa.ativa ? 'desativar' : 'ativar'
    if (confirm(`Deseja realmente ${acao} a empresa ${empresa.nome}?`)) {
      try {
        await toggleEmpresaStatus(empresa.id, empresa.ativa)
        router.refresh()
      } catch (err: any) {
        alert(err.message || 'Erro ao alterar status da empresa.')
      }
    }
  }

  return (
    <div className="space-y-6">
      {/* Topo */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-black text-white">Empresas (Provedores)</h2>
          <p className="text-zinc-500 text-sm mt-0.5">
            {empresas.length} cadastradas • {filtered.length} visíveis
          </p>
        </div>
        <button
          onClick={() => {
            setErrorMsg(null)
            setCreateOpen(true)
          }}
          className="inline-flex items-center gap-2 bg-amber-600 hover:bg-amber-500 text-white font-bold text-sm px-4 py-2.5 rounded-xl transition-all active:scale-[0.98] cursor-pointer"
        >
          <Plus className="h-4.5 w-4.5" />
          <span>Nova Empresa</span>
        </button>
      </div>

      {/* Busca e Filtro */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="relative md:col-span-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
            <input
              type="text"
              placeholder="Buscar por nome da empresa..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              className="w-full h-10 pl-10 pr-3 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="h-10 px-3 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium cursor-pointer"
          >
            <option value="todas">Todas as Empresas</option>
            <option value="ativas">Apenas Ativas</option>
            <option value="inativas">Apenas Inativas</option>
          </select>
        </div>
      </div>

      {/* Lista / Grid */}
      {filtered.length === 0 ? (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl flex flex-col items-center justify-center py-16 gap-3">
          <Building2 className="h-10 w-10 text-zinc-700" />
          <p className="text-zinc-500 text-sm font-semibold">Nenhuma empresa encontrada.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((emp) => (
            <Card
              key={emp.id}
              className="bg-zinc-900 border-zinc-800 hover:border-zinc-700 transition-all duration-200"
            >
              <CardHeader className="flex flex-row items-center justify-between pb-3">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 bg-amber-950/40 border border-amber-800/20 rounded-xl flex items-center justify-center">
                    <Building2 className="h-5 w-5 text-amber-400" />
                  </div>
                  <div>
                    <CardTitle className="text-zinc-100 font-bold text-base leading-tight">
                      {emp.nome}
                    </CardTitle>
                    <p className="text-zinc-500 text-[10px] font-mono mt-0.5">
                      Desde {new Date(emp.created_at).toLocaleDateString('pt-BR')}
                    </p>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                    emp.ativa
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                      : 'bg-zinc-700/40 text-zinc-400 border-zinc-650'
                  }`}
                >
                  {emp.ativa ? 'Ativa' : 'Inativa'}
                </span>
              </CardHeader>

              <CardContent className="space-y-4 pt-1">
                <div className="grid grid-cols-2 gap-2 bg-zinc-950/40 border border-zinc-850/40 p-3 rounded-lg text-xs">
                  <div className="flex items-center gap-2 text-zinc-400">
                    <Users className="h-4 w-4 text-cyan-400" />
                    <span>
                      <strong className="text-white">{emp.totalCoordenadores}</strong> coord.
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-zinc-400">
                    <Wrench className="h-4 w-4 text-emerald-400" />
                    <span>
                      <strong className="text-white">{emp.totalTecnicos}</strong> técnicos
                    </span>
                  </div>
                </div>

                <div className="border-t border-zinc-800 pt-3 flex justify-end">
                  <button
                    onClick={() => handleToggle(emp)}
                    className={`inline-flex items-center justify-center gap-1.5 border font-bold text-xs py-1.5 px-3 rounded-lg active:scale-95 transition-all cursor-pointer ${
                      emp.ativa
                        ? 'bg-red-950/10 hover:bg-red-950/30 text-red-400 border-red-500/20'
                        : 'bg-emerald-950/10 hover:bg-emerald-950/30 text-emerald-400 border-emerald-500/20'
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" />
                    <span>{emp.ativa ? 'Desativar' : 'Ativar'}</span>
                  </button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Modal Criar Empresa */}
      {createOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 shadow-2xl max-w-md w-full relative">
            <button
              onClick={() => setCreateOpen(false)}
              className="absolute top-4 right-4 text-zinc-400 hover:text-white transition-colors"
            >
              <X className="h-5 w-5" />
            </button>

            <h3 className="text-lg font-black text-white mb-4">Nova Empresa (Provedor)</h3>

            {errorMsg && (
              <div className="mb-4 p-3 bg-red-950/20 border border-red-500/30 text-red-400 text-xs rounded-lg">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleCreate} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-400 uppercase">
                  Nome da Empresa / Provedor
                </label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex: NetFibra Telecom"
                  className="w-full h-10 px-3 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-lg text-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Cadastrar Empresa'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
