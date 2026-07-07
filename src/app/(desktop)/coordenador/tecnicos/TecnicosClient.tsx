'use client'

import React, { useState, useMemo } from 'react'
import { Search, Users, Clock, Plus, Edit2, Loader2, X, Power, CheckCircle2 } from 'lucide-react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import type { TecnicoStats } from './page'
import { createTechnician, updateTechnician, toggleTechnicianStatus } from './tecnicos-actions'
import { useRouter } from 'next/navigation'

interface Props {
  tecnicos: TecnicoStats[]
}

export default function TecnicosClient({ tecnicos }: Props) {
  const router = useRouter()
  const [searchText, setSearchText] = useState('')
  const [statusFilter, setStatusFilter] = useState<'todos' | 'ativos' | 'inativos'>('ativos')

  // Estados dos Modais
  const [createOpen, setCreateOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [selectedTecnico, setSelectedTecnico] = useState<TecnicoStats | null>(null)

  // Estados dos Formulários
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const filtered = useMemo(() => {
    return tecnicos.filter((t) => {
      const matchesSearch = t.nome.toLowerCase().includes(searchText.toLowerCase())
      const matchesStatus =
        statusFilter === 'todos' ||
        (statusFilter === 'ativos' && t.ativo) ||
        (statusFilter === 'inativos' && !t.ativo)
      return matchesSearch && matchesStatus
    })
  }, [tecnicos, searchText, statusFilter])

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setErrorMsg(null)
    setLoading(true)

    try {
      if (!nome || !email || !senha) {
        throw new Error('Preencha todos os campos.')
      }
      await createTechnician(nome.trim(), email.trim(), senha)
      setCreateOpen(false)
      setNome('')
      setEmail('')
      setSenha('')
      router.refresh()
    } catch (err: any) {
      setErrorMsg(err.message || 'Erro ao cadastrar técnico.')
    } finally {
      setLoading(false)
    }
  }

  async function handleEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedTecnico) return
    setErrorMsg(null)
    setLoading(true)

    try {
      if (!nome) {
        throw new Error('O nome não pode estar vazio.')
      }
      await updateTechnician(selectedTecnico.id, nome.trim())
      setEditOpen(false)
      setNome('')
      setSelectedTecnico(null)
      router.refresh()
    } catch (err: any) {
      setErrorMsg(err.message || 'Erro ao atualizar técnico.')
    } finally {
      setLoading(false)
    }
  }

  async function handleToggleStatus(tecnico: TecnicoStats) {
    const acao = tecnico.ativo ? 'desativar' : 'ativar'
    if (confirm(`Tem certeza de que deseja ${acao} o técnico ${tecnico.nome}?`)) {
      try {
        await toggleTechnicianStatus(tecnico.id, tecnico.ativo)
        router.refresh()
      } catch (err: any) {
        alert(err.message || 'Erro ao alterar status do técnico.')
      }
    }
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-black text-white">Equipe de Técnicos</h2>
          <p className="text-zinc-500 text-sm mt-0.5">
            {tecnicos.length} cadastrados • {filtered.length} filtrados
          </p>
        </div>
        <button
          onClick={() => {
            setErrorMsg(null)
            setCreateOpen(true)
          }}
          className="inline-flex items-center gap-2 bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-sm px-4 py-2.5 rounded-xl transition-all active:scale-[0.98] cursor-pointer"
        >
          <Plus className="h-4.5 w-4.5" />
          <span>Cadastrar Técnico</span>
        </button>
      </div>

      {/* Filtros e Busca */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Busca por texto */}
          <div className="relative md:col-span-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
            <input
              type="text"
              placeholder="Buscar técnico por nome..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              className="w-full h-10 pl-10 pr-3 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 placeholder:text-zinc-650 focus:outline-none focus:ring-1 focus:ring-cyan-500/50 font-medium"
            />
          </div>

          {/* Filtro de Status */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="h-10 px-3 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-cyan-500/50 font-medium cursor-pointer"
          >
            <option value="ativos">Apenas Ativos</option>
            <option value="inativos">Apenas Inativos</option>
            <option value="todos">Todos</option>
          </select>
        </div>
      </div>

      {/* Grid de Técnicos */}
      {filtered.length === 0 ? (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl flex flex-col items-center justify-center py-16 gap-3">
          <Users className="h-10 w-10 text-zinc-700" />
          <p className="text-zinc-500 text-sm font-semibold">Nenhum técnico encontrado.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((t) => {
            const hasRecentActivity = !!t.ultimaConclusao
            return (
              <Card key={t.id} className="bg-zinc-900 border-zinc-800 hover:border-zinc-750 transition-all duration-200">
                <CardHeader className="flex flex-row items-center justify-between pb-3">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 bg-cyan-950/40 border border-cyan-850/20 rounded-xl flex items-center justify-center">
                      <Users className="h-5 w-5 text-cyan-400" />
                    </div>
                    <div>
                      <CardTitle className="text-zinc-100 font-bold text-base leading-tight">
                        {t.nome}
                      </CardTitle>
                      <p className="text-zinc-500 text-[10px] uppercase font-bold tracking-wider mt-0.5">
                        Técnico
                      </p>
                    </div>
                  </div>
                  <span className={`inline-flex items-center text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                    t.ativo
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                      : 'bg-zinc-700/40 text-zinc-400 border-zinc-650'
                  }`}>
                    {t.ativo ? 'Ativo' : 'Inativo'}
                  </span>
                </CardHeader>
                
                <CardContent className="space-y-4 pt-1">
                  {/* Stats de O.S. */}
                  <div className="flex items-center justify-between bg-zinc-950/40 border border-zinc-850/40 p-3 rounded-lg">
                    <span className="text-xs text-zinc-400 font-medium">Instalações Concluídas</span>
                    <div className="flex items-center gap-1.5 text-white font-extrabold">
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      <span>{t.stats.totalConcluidas}</span>
                    </div>
                  </div>

                  {/* Último serviço */}
                  <div className="flex items-center justify-between text-xs text-zinc-400">
                    <span className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-zinc-500" />
                      Último Serviço:
                    </span>
                    <span className="font-semibold text-zinc-300">
                      {t.ultimaConclusao
                        ? new Date(t.ultimaConclusao).toLocaleDateString('pt-BR')
                        : 'Nenhum'}
                    </span>
                  </div>

                  {/* Ações */}
                  <div className="border-t border-zinc-800/80 pt-3 flex gap-2">
                    <button
                      onClick={() => {
                        setSelectedTecnico(t)
                        setNome(t.nome)
                        setErrorMsg(null)
                        setEditOpen(true)
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 bg-zinc-800 hover:bg-zinc-750 text-zinc-200 border border-zinc-700/60 font-bold text-xs py-2 px-3 rounded-lg active:scale-95 transition-all cursor-pointer"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                      <span>Editar</span>
                    </button>
                    
                    <button
                      onClick={() => handleToggleStatus(t)}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 border font-bold text-xs py-2 px-3 rounded-lg active:scale-95 transition-all cursor-pointer ${
                        t.ativo
                          ? 'bg-red-950/10 hover:bg-red-950/30 text-red-400 border-red-500/20'
                          : 'bg-emerald-950/10 hover:bg-emerald-950/30 text-emerald-400 border-emerald-500/20'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                      <span>{t.ativo ? 'Desativar' : 'Ativar'}</span>
                    </button>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Modal: Cadastrar Técnico */}
      {createOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 shadow-2xl max-w-md w-full relative animate-in fade-in zoom-in-95 duration-150">
            <button
              onClick={() => setCreateOpen(false)}
              className="absolute top-4 right-4 text-zinc-400 hover:text-white transition-colors"
            >
              <X className="h-5 w-5" />
            </button>

            <h3 className="text-lg font-black text-white mb-4">Cadastrar Novo Técnico</h3>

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
                  placeholder="Ex: João da Silva"
                  className="w-full h-10 px-3 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-400 uppercase">E-mail</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Ex: joao@provedor.com"
                  className="w-full h-10 px-3 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-400 uppercase">Senha Provisória</label>
                <input
                  type="password"
                  required
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  placeholder="No mínimo 6 caracteres"
                  minLength={6}
                  className="w-full h-10 px-3 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 bg-cyan-600 hover:bg-cyan-500 text-white font-bold rounded-lg text-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirmar Cadastro'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Editar Técnico */}
      {editOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 shadow-2xl max-w-md w-full relative animate-in fade-in zoom-in-95 duration-150">
            <button
              onClick={() => setEditOpen(false)}
              className="absolute top-4 right-4 text-zinc-400 hover:text-white transition-colors"
            >
              <X className="h-5 w-5" />
            </button>

            <h3 className="text-lg font-black text-white mb-4">Editar Técnico</h3>

            {errorMsg && (
              <div className="mb-4 p-3 bg-red-950/20 border border-red-500/30 text-red-400 text-xs rounded-lg">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleEdit} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-400 uppercase">Nome Completo</label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  className="w-full h-10 px-3 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 bg-cyan-600 hover:bg-cyan-500 text-white font-bold rounded-lg text-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Salvar Alterações'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
