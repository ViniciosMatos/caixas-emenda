'use client'

import React, { useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import {
  Wrench,
  Building2,
  Plus,
  Search,
  Power,
  Trash2,
  Loader2,
  X,
  AlertCircle,
} from 'lucide-react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import {
  addEmpresaToTecnico,
  removeEmpresaFromTecnico,
  toggleTecnicoEmpresaAtivo,
  toggleUserStatus,
} from '../admin-actions'
import type { AdminTecnicoItem, EmpresaOption } from './page'

interface Props {
  tecnicos: AdminTecnicoItem[]
  empresas: EmpresaOption[]
}

export default function AdminTecnicosClient({ tecnicos, empresas }: Props) {
  const router = useRouter()
  const [searchText, setSearchText] = useState('')
  const [empresaFilter, setEmpresaFilter] = useState('todas')

  // Modal para vincular empresa
  const [modalOpen, setModalOpen] = useState(false)
  const [selectedTecnico, setSelectedTecnico] = useState<AdminTecnicoItem | null>(null)
  const [selectedEmpresaId, setSelectedEmpresaId] = useState('')
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const filtered = useMemo(() => {
    return tecnicos.filter((t) => {
      const matchesSearch = t.nome.toLowerCase().includes(searchText.toLowerCase())
      const matchesEmpresa =
        empresaFilter === 'todas' ||
        t.empresas.some((e) => e.empresa_id === empresaFilter)
      return matchesSearch && matchesEmpresa
    })
  }, [tecnicos, searchText, empresaFilter])

  function openVincularModal(tecnico: AdminTecnicoItem) {
    setSelectedTecnico(tecnico)
    setSelectedEmpresaId('')
    setErrorMsg(null)
    setModalOpen(true)
  }

  async function handleAddEmpresa(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedTecnico || !selectedEmpresaId) return

    setErrorMsg(null)
    setLoading(true)

    try {
      await addEmpresaToTecnico(selectedTecnico.id, selectedEmpresaId)
      setModalOpen(false)
      setSelectedTecnico(null)
      setSelectedEmpresaId('')
      router.refresh()
    } catch (err: any) {
      setErrorMsg(err.message || 'Erro ao vincular empresa.')
    } finally {
      setLoading(false)
    }
  }

  async function handleRemoveEmpresa(tecnico: AdminTecnicoItem, empresaId: string, empresaNome: string) {
    if (confirm(`Remover vínculo do técnico ${tecnico.nome} com a empresa ${empresaNome}?`)) {
      try {
        await removeEmpresaFromTecnico(tecnico.id, empresaId)
        router.refresh()
      } catch (err: any) {
        alert(err.message || 'Erro ao remover vínculo.')
      }
    }
  }

  async function handleToggleVinculo(tecnicoId: string, empresaId: string, currentAtivo: boolean) {
    try {
      await toggleTecnicoEmpresaAtivo(tecnicoId, empresaId, currentAtivo)
      router.refresh()
    } catch (err: any) {
      alert(err.message || 'Erro ao alterar status do vínculo.')
    }
  }

  async function handleToggleUser(t: AdminTecnicoItem) {
    const acao = t.ativo ? 'desativar' : 'ativar'
    if (confirm(`Deseja realmente ${acao} a conta do técnico ${t.nome}?`)) {
      try {
        await toggleUserStatus(t.id, t.ativo)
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
          <h2 className="text-2xl font-black text-white">Técnicos & Vínculos Multi-Empresa</h2>
          <p className="text-zinc-500 text-sm mt-0.5">
            {tecnicos.length} técnicos cadastrados • Apenas administradores podem atribuir empresas adicionais
          </p>
        </div>
      </div>

      {/* Busca e Filtro */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
            <input
              type="text"
              placeholder="Buscar técnico por nome..."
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
        </div>
      </div>

      {/* Lista de Técnicos */}
      {filtered.length === 0 ? (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl flex flex-col items-center justify-center py-16 gap-3">
          <Wrench className="h-10 w-10 text-zinc-700" />
          <p className="text-zinc-500 text-sm font-semibold">Nenhum técnico encontrado.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {filtered.map((t) => (
            <Card
              key={t.id}
              className="bg-zinc-900 border-zinc-800 hover:border-zinc-700 transition-all duration-200"
            >
              <CardHeader className="flex flex-row items-center justify-between pb-3">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 bg-emerald-950/40 border border-emerald-800/20 rounded-xl flex items-center justify-center">
                    <Wrench className="h-5 w-5 text-emerald-400" />
                  </div>
                  <div>
                    <CardTitle className="text-zinc-100 font-bold text-base leading-tight">
                      {t.nome}
                    </CardTitle>
                    <span className="text-[10px] text-zinc-500 font-mono block mt-0.5">
                      Cadastrado em {new Date(t.created_at).toLocaleDateString('pt-BR')}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                      t.ativo
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                        : 'bg-zinc-700/40 text-zinc-400 border-zinc-650'
                    }`}
                  >
                    {t.ativo ? 'Conta Ativa' : 'Conta Inativa'}
                  </span>
                  <button
                    onClick={() => handleToggleUser(t)}
                    title={t.ativo ? 'Desativar técnico' : 'Ativar técnico'}
                    className="p-1 text-zinc-500 hover:text-zinc-300 transition-colors"
                  >
                    <Power className="h-4 w-4" />
                  </button>
                </div>
              </CardHeader>

              <CardContent className="space-y-4 pt-1">
                {/* Lista de Empresas Vinculadas */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
                      Empresas Vinculadas ({t.empresas.length})
                    </span>
                    <button
                      onClick={() => openVincularModal(t)}
                      className="inline-flex items-center gap-1 text-xs text-amber-400 hover:text-amber-300 font-bold bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 px-2 py-1 rounded-lg transition-all cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Adicionar Empresa</span>
                    </button>
                  </div>

                  {t.empresas.length === 0 ? (
                    <div className="p-3 bg-red-950/20 border border-red-500/30 rounded-lg text-red-400 text-xs flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>Sem empresa vinculada. Adicione uma empresa para que o técnico possa operar.</span>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {t.empresas.map((v) => (
                        <div
                          key={v.empresa_id}
                          className="flex items-center justify-between p-2.5 bg-zinc-950/60 border border-zinc-850 rounded-lg text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <Building2 className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
                            <span className="font-semibold text-zinc-200">{v.empresa_nome}</span>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleToggleVinculo(t.id, v.empresa_id, v.ativo)}
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
                                v.ativo
                                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20'
                                  : 'bg-zinc-800 text-zinc-500 border-zinc-700 hover:bg-zinc-750'
                              }`}
                            >
                              {v.ativo ? 'Ativo na Empresa' : 'Suspenso'}
                            </button>

                            {t.empresas.length > 1 && (
                              <button
                                onClick={() => handleRemoveEmpresa(t, v.empresa_id, v.empresa_nome)}
                                title="Desvincular técnico desta empresa"
                                className="text-zinc-600 hover:text-red-400 transition-colors p-1"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Modal: Vincular Empresa ao Técnico */}
      {modalOpen && selectedTecnico && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 shadow-2xl max-w-md w-full relative">
            <button
              onClick={() => setModalOpen(false)}
              className="absolute top-4 right-4 text-zinc-400 hover:text-white transition-colors"
            >
              <X className="h-5 w-5" />
            </button>

            <h3 className="text-lg font-black text-white mb-1">Vincular Empresa</h3>
            <p className="text-xs text-zinc-400 mb-4">
              Adicionar nova empresa para o técnico <strong className="text-white">{selectedTecnico.nome}</strong>.
            </p>

            {errorMsg && (
              <div className="mb-4 p-3 bg-red-950/20 border border-red-500/30 text-red-400 text-xs rounded-lg">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleAddEmpresa} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-400 uppercase">
                  Selecione a Empresa
                </label>
                <select
                  required
                  value={selectedEmpresaId}
                  onChange={(e) => setSelectedEmpresaId(e.target.value)}
                  className="w-full h-10 px-3 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 cursor-pointer"
                >
                  <option value="">Selecione...</option>
                  {empresas
                    .filter(
                      (emp) =>
                        !selectedTecnico.empresas.some((v) => v.empresa_id === emp.id)
                    )
                    .map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.nome} {!emp.ativa ? '(Inativa)' : ''}
                      </option>
                    ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={loading || !selectedEmpresaId}
                className="w-full h-11 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-lg text-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirmar Vínculo'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
