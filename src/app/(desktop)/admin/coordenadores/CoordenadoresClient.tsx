'use client'

import React, { useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { Users, Plus, Search, Power, Loader2, X, Building2 } from 'lucide-react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { createCoordenador, toggleUserStatus } from '../admin-actions'
import type { CoordenadorItem, EmpresaOption } from './page'

interface Props {
  coordenadores: CoordenadorItem[]
  empresas: EmpresaOption[]
}

export default function CoordenadoresClient({ coordenadores, empresas }: Props) {
  const router = useRouter()
  const [searchText, setSearchText] = useState('')
  const [empresaFilter, setEmpresaFilter] = useState('todas')
  const [statusFilter, setStatusFilter] = useState<'todos' | 'ativos' | 'inativos'>('todos')

  // Modal
  const [createOpen, setCreateOpen] = useState(false)
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [empresaId, setEmpresaId] = useState('')
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const filtered = useMemo(() => {
    return coordenadores.filter((c) => {
      const matchesSearch = c.nome.toLowerCase().includes(searchText.toLowerCase())
      const matchesEmpresa = empresaFilter === 'todas' || c.empresa_id === empresaFilter
      const matchesStatus =
        statusFilter === 'todos' ||
        (statusFilter === 'ativos' && c.ativo) ||
        (statusFilter === 'inativos' && !c.ativo)
      return matchesSearch && matchesEmpresa && matchesStatus
    })
  }, [coordenadores, searchText, empresaFilter, statusFilter])

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setErrorMsg(null)
    setLoading(true)

    try {
      if (!nome || !email || !senha || !empresaId) {
        throw new Error('Preencha todos os campos.')
      }
      await createCoordenador(nome.trim(), email.trim(), senha, empresaId)
      setCreateOpen(false)
      setNome('')
      setEmail('')
      setSenha('')
      setEmpresaId('')
      router.refresh()
    } catch (err: any) {
      setErrorMsg(err.message || 'Erro ao cadastrar coordenador.')
    } finally {
      setLoading(false)
    }
  }

  async function handleToggle(c: CoordenadorItem) {
    const acao = c.ativo ? 'desativar' : 'ativar'
    if (confirm(`Deseja realmente ${acao} o coordenador ${c.nome}?`)) {
      try {
        await toggleUserStatus(c.id, c.ativo)
        router.refresh()
      } catch (err: any) {
        alert(err.message || 'Erro ao alterar status.')
      }
    }
  }

  return (
    <div className="space-y-6">
      {/* Topo */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-black text-white">Coordenadores</h2>
          <p className="text-zinc-500 text-sm mt-0.5">
            {coordenadores.length} cadastrados • {filtered.length} visíveis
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
          <span>Novo Coordenador</span>
        </button>
      </div>

      {/* Busca e Filtros */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
            <input
              type="text"
              placeholder="Buscar por nome..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              className="w-full h-10 pl-10 pr-3 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium"
            />
          </div>

          <select
            value={empresaFilter}
            onChange={(e) => setEmpresaFilter(e.target.value)}
            className="h-10 px-3 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium cursor-pointer"
          >
            <option value="todas">Todas as Empresas</option>
            {empresas.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.nome}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="h-10 px-3 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium cursor-pointer"
          >
            <option value="todos">Todos os Status</option>
            <option value="ativos">Apenas Ativos</option>
            <option value="inativos">Apenas Inativos</option>
          </select>
        </div>
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl flex flex-col items-center justify-center py-16 gap-3">
          <Users className="h-10 w-10 text-zinc-700" />
          <p className="text-zinc-500 text-sm font-semibold">Nenhum coordenador encontrado.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((c) => (
            <Card
              key={c.id}
              className="bg-zinc-900 border-zinc-800 hover:border-zinc-700 transition-all duration-200"
            >
              <CardHeader className="flex flex-row items-center justify-between pb-3">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 bg-cyan-950/40 border border-cyan-800/20 rounded-xl flex items-center justify-center">
                    <Users className="h-5 w-5 text-cyan-400" />
                  </div>
                  <div>
                    <CardTitle className="text-zinc-100 font-bold text-base leading-tight">
                      {c.nome}
                    </CardTitle>
                    <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider block mt-0.5">
                      Coordenador
                    </span>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                    c.ativo
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                      : 'bg-zinc-700/40 text-zinc-400 border-zinc-650'
                  }`}
                >
                  {c.ativo ? 'Ativo' : 'Inativo'}
                </span>
              </CardHeader>

              <CardContent className="space-y-4 pt-1">
                <div className="flex items-center gap-2 bg-zinc-950/40 border border-zinc-850/40 p-3 rounded-lg text-xs">
                  <Building2 className="h-4 w-4 text-amber-400 shrink-0" />
                  <div className="truncate">
                    <span className="text-zinc-500 block text-[10px] uppercase font-bold">Empresa</span>
                    <span className="text-zinc-200 font-bold truncate">{c.empresa_nome}</span>
                  </div>
                </div>

                <div className="border-t border-zinc-800 pt-3 flex justify-end">
                  <button
                    onClick={() => handleToggle(c)}
                    className={`inline-flex items-center justify-center gap-1.5 border font-bold text-xs py-1.5 px-3 rounded-lg active:scale-95 transition-all cursor-pointer ${
                      c.ativo
                        ? 'bg-red-950/10 hover:bg-red-950/30 text-red-400 border-red-500/20'
                        : 'bg-emerald-950/10 hover:bg-emerald-950/30 text-emerald-400 border-emerald-500/20'
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" />
                    <span>{c.ativo ? 'Desativar' : 'Ativar'}</span>
                  </button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Modal Criar Coordenador */}
      {createOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 shadow-2xl max-w-md w-full relative">
            <button
              onClick={() => setCreateOpen(false)}
              className="absolute top-4 right-4 text-zinc-400 hover:text-white transition-colors"
            >
              <X className="h-5 w-5" />
            </button>

            <h3 className="text-lg font-black text-white mb-4">Novo Coordenador</h3>

            {errorMsg && (
              <div className="mb-4 p-3 bg-red-950/20 border border-red-500/30 text-red-400 text-xs rounded-lg">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleCreate} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-400 uppercase">Nome Completo</label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex: Carlos Silva"
                  className="w-full h-10 px-3 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-400 uppercase">E-mail</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="carlos@provedor.com"
                  className="w-full h-10 px-3 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-400 uppercase">Senha Provisória</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full h-10 px-3 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-400 uppercase">Empresa Vinculada</label>
                <select
                  required
                  value={empresaId}
                  onChange={(e) => setEmpresaId(e.target.value)}
                  className="w-full h-10 px-3 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 cursor-pointer"
                >
                  <option value="">Selecione uma empresa...</option>
                  {empresas.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.nome} {!emp.ativa ? '(Inativa)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-lg text-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Cadastrar Coordenador'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
