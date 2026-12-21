'use client'

import { useState, useMemo, useEffect } from 'react'
import {
  Search,
  Calendar,
  ClipboardList,
  FileSpreadsheet,
  Edit3,
  Filter,
  Loader2,
} from 'lucide-react'
import type { AdminOSRow } from './page'
import { exportOrdensServicoXLSX } from '@/lib/exportOSExcel'
import {
  MATERIAIS_LANCAMENTO,
  TIPO_SERVICO_OPTIONS,
  getTipoServicoBadgeClasses,
  getTipoServicoLabel,
  isTipoLancamento,
  normalizarTipoServico,
} from '@/lib/servicos'

interface Props {
  ordens: AdminOSRow[]
  empresas: { id: string; nome: string }[]
  tecnicos: { id: string; nome: string }[]
}

export default function AdminOSTableClient({ ordens, empresas }: Props) {
  // Estado dos filtros
  const [searchText, setSearchText] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [filterTipo, setFilterTipo] = useState<string>('todos')
  const [filterStatus, setFilterStatus] = useState<string>('todos')
  const [filterEmpresa, setFilterEmpresa] = useState<string>('todos')
  const [filterRegiao, setFilterRegiao] = useState<string>('todos')
  const [filtersReady, setFiltersReady] = useState(false)
  const [exporting, setExporting] = useState(false)

  // Restaurar filtros da URL ao montar
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const q = params.get('q')
    const de = params.get('de')
    const ate = params.get('ate')
    const tipo = params.get('tipo')
    const status = params.get('status')
    const empresa = params.get('empresa')
    const regiao = params.get('regiao')
    if (q) setSearchText(q)
    if (de) setDateFrom(de)
    if (ate) setDateTo(ate)
    if (tipo) setFilterTipo(tipo)
    if (status) setFilterStatus(status)
    if (empresa) setFilterEmpresa(empresa)
    if (regiao) setFilterRegiao(regiao)
    setFiltersReady(true)
  }, [])

  // Sincronizar filtros na URL sem recarregar a página
  useEffect(() => {
    if (!filtersReady) return
    const params = new URLSearchParams()
    if (searchText) params.set('q', searchText)
    if (dateFrom) params.set('de', dateFrom)
    if (dateTo) params.set('ate', dateTo)
    if (filterTipo !== 'todos') params.set('tipo', filterTipo)
    if (filterStatus !== 'todos') params.set('status', filterStatus)
    if (filterEmpresa !== 'todos') params.set('empresa', filterEmpresa)
    if (filterRegiao !== 'todos') params.set('regiao', filterRegiao)
    const qs = params.toString()
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname
    window.history.replaceState(null, '', nextUrl)
  }, [filtersReady, searchText, dateFrom, dateTo, filterTipo, filterStatus, filterEmpresa, filterRegiao])

  const STATUS_STYLES: Record<string, { label: string; classes: string }> = {
    aberta: { label: 'Aberta', classes: 'bg-zinc-700/30 text-zinc-300 border-zinc-600/30' },
    em_andamento: { label: 'Em Andamento', classes: 'bg-amber-500/10 text-amber-400 border-amber-500/20' },
    pendente: { label: 'Pendente', classes: 'bg-orange-500/10 text-orange-400 border-orange-500/20' },
    concluida: { label: 'Concluída', classes: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' },
  }

  const regioesDisponiveis = useMemo(() => {
    const set = new Set<string>()
    ordens.forEach((os) => {
      if (os.regiao?.trim()) set.add(os.regiao.trim())
    })
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'))
  }, [ordens])

  // Filtrar ordens com base nos critérios
  const filtered = useMemo(() => {
    return ordens.filter((os) => {
      if (searchText.trim()) {
        const q = searchText.toLowerCase()
        const matchCto = os.cto_numero?.toLowerCase().includes(q)
        const matchTecnico = os.tecnico?.nome?.toLowerCase().includes(q)
        const matchOs = os.os_numero?.toLowerCase().includes(q)
        const matchEndereco = os.endereco?.toLowerCase().includes(q)
        const matchBairro = os.bairro?.toLowerCase().includes(q)
        const matchRegiao = os.regiao?.toLowerCase().includes(q)
        const matchEmpresa = os.empresa?.nome?.toLowerCase().includes(q)
        if (
          !matchCto &&
          !matchTecnico &&
          !matchOs &&
          !matchEndereco &&
          !matchBairro &&
          !matchRegiao &&
          !matchEmpresa
        ) {
          return false
        }
      }

      if (dateFrom) {
        const osDate = new Date(os.created_at).toISOString().slice(0, 10)
        if (osDate < dateFrom) return false
      }
      if (dateTo) {
        const osDate = new Date(os.created_at).toISOString().slice(0, 10)
        if (osDate > dateTo) return false
      }

      if (filterTipo !== 'todos') {
        if (normalizarTipoServico(os.tipo_servico) !== filterTipo) return false
      }

      if (filterStatus !== 'todos') {
        if (os.status !== filterStatus) return false
      }

      if (filterEmpresa !== 'todos') {
        if (os.empresa?.id !== filterEmpresa && os.empresa?.nome !== filterEmpresa) return false
      }

      if (filterRegiao !== 'todos') {
        if ((os.regiao || '').trim() !== filterRegiao) return false
      }

      return true
    })
  }, [ordens, searchText, dateFrom, dateTo, filterTipo, filterStatus, filterEmpresa, filterRegiao])

  async function handleExportExcel() {
    if (filtered.length === 0 || exporting) return
    setExporting(true)
    try {
      await exportOrdensServicoXLSX({
        rows: filtered,
        includeEmpresa: true,
        filenamePrefix: 'admin_ordens_servico',
      })
    } finally {
      setExporting(false)
    }
  }

  function handleResetFilters() {
    setSearchText('')
    setDateFrom('')
    setDateTo('')
    setFilterTipo('todos')
    setFilterStatus('todos')
    setFilterEmpresa('todos')
    setFilterRegiao('todos')
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2 py-0.5 rounded-full font-bold uppercase tracking-wider">
              Painel de Edição Global
            </span>
          </div>
          <h2 className="text-2xl font-black text-white">Ordens de Serviço do Sistema</h2>
          <p className="text-zinc-500 text-sm mt-0.5">
            {ordens.length} registros no total • {filtered.length} exibidos após filtros
          </p>
        </div>

        {filtered.length > 0 && (
          <button
            onClick={handleExportExcel}
            disabled={exporting}
            className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm px-4 py-2.5 rounded-xl transition-all active:scale-[0.98] cursor-pointer self-start sm:self-auto disabled:opacity-60"
          >
            {exporting ? (
              <>
                <Loader2 className="h-4.5 w-4.5 animate-spin" />
                <span>Gerando .xlsx...</span>
              </>
            ) : (
              <>
                <FileSpreadsheet className="h-4.5 w-4.5" />
                <span>Exportar Excel (.xlsx)</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Barra de Filtros Avançada */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-zinc-400 text-xs font-bold uppercase tracking-wider">
            <Filter className="h-4 w-4 text-amber-400" />
            <span>Filtros de Busca & Gestão</span>
          </div>
          {(searchText ||
            dateFrom ||
            dateTo ||
            filterTipo !== 'todos' ||
            filterStatus !== 'todos' ||
            filterEmpresa !== 'todos' ||
            filterRegiao !== 'todos') && (
            <button
              onClick={handleResetFilters}
              className="text-xs text-amber-400 hover:underline font-semibold cursor-pointer"
            >
              Limpar Filtros
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
          {/* Busca por texto */}
          <div className="space-y-1.5 xl:col-span-2">
            <label className="text-zinc-500 text-xs font-bold uppercase tracking-wider block">Busca Geral</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
              <input
                type="text"
                placeholder="CTO, Técnico, OS, Bairro, Região, Endereço..."
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                className="w-full h-10 pl-10 pr-3 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 placeholder:text-zinc-650 focus:outline-none focus:ring-1 focus:ring-amber-500/50 font-medium"
              />
            </div>
          </div>

          {/* Data De */}
          <div className="space-y-1.5">
            <label className="text-zinc-500 text-xs font-bold uppercase tracking-wider block">Data Inicial</label>
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full h-10 pl-10 pr-3 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500/50 font-medium [color-scheme:dark]"
              />
            </div>
          </div>

          {/* Data Até */}
          <div className="space-y-1.5">
            <label className="text-zinc-500 text-xs font-bold uppercase tracking-wider block">Data Final</label>
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full h-10 pl-10 pr-3 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500/50 font-medium [color-scheme:dark]"
              />
            </div>
          </div>

          {/* Tipo de Serviço */}
          <div className="space-y-1.5">
            <label className="text-zinc-500 text-xs font-bold uppercase tracking-wider block">Tipo de Serviço</label>
            <select
              value={filterTipo}
              onChange={(e) => setFilterTipo(e.target.value)}
              className="w-full h-10 px-3 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500/50 font-medium"
            >
              <option value="todos">Todos os tipos</option>
              {TIPO_SERVICO_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.emojiLabel}
                </option>
              ))}
            </select>
          </div>

          {/* Status */}
          <div className="space-y-1.5">
            <label className="text-zinc-500 text-xs font-bold uppercase tracking-wider block">Status</label>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="w-full h-10 px-3 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500/50 font-medium"
            >
              <option value="todos">Todos status</option>
              <option value="concluida">Concluída</option>
              <option value="em_andamento">Em Andamento</option>
              <option value="pendente">Pendente</option>
              <option value="aberta">Aberta</option>
            </select>
          </div>

          {/* Provedor / Empresa */}
          {empresas.length > 0 && (
            <div className="space-y-1.5 xl:col-span-3">
              <label className="text-zinc-500 text-xs font-bold uppercase tracking-wider block">Provedor / Empresa</label>
              <select
                value={filterEmpresa}
                onChange={(e) => setFilterEmpresa(e.target.value)}
                className="w-full h-10 px-3 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500/50 font-medium"
              >
                <option value="todos">Todos os provedores</option>
                {empresas.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.nome}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Região */}
          <div className={`space-y-1.5 ${empresas.length > 0 ? 'xl:col-span-3' : 'xl:col-span-6'}`}>
            <label className="text-zinc-500 text-xs font-bold uppercase tracking-wider block">Região</label>
            <select
              value={filterRegiao}
              onChange={(e) => setFilterRegiao(e.target.value)}
              className="w-full h-10 px-3 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500/50 font-medium"
            >
              <option value="todos">Todas as regiões</option>
              {regioesDisponiveis.map((reg) => (
                <option key={reg} value={reg}>
                  {reg}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Tabela de Dados */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <ClipboardList className="h-10 w-10 text-zinc-700" />
            <p className="text-zinc-500 text-sm font-semibold">Nenhuma O.S. encontrada com os filtros aplicados.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-900/60 whitespace-nowrap">
                  <th className="text-left px-3.5 py-3 text-[11px] font-bold uppercase tracking-wider text-zinc-500">Data</th>
                  <th className="text-left px-3.5 py-3 text-[11px] font-bold uppercase tracking-wider text-zinc-500">OS</th>
                  <th className="text-left px-3.5 py-3 text-[11px] font-bold uppercase tracking-wider text-zinc-500">Tipo</th>
                  <th className="text-left px-3.5 py-3 text-[11px] font-bold uppercase tracking-wider text-zinc-500">CTO/CEO</th>
                  <th className="text-left px-3.5 py-3 text-[11px] font-bold uppercase tracking-wider text-zinc-500">Provedor</th>
                  <th className="text-left px-3.5 py-3 text-[11px] font-bold uppercase tracking-wider text-zinc-500">Região</th>
                  <th className="text-left px-3.5 py-3 text-[11px] font-bold uppercase tracking-wider text-zinc-500">Bairro</th>
                  <th className="text-left px-3.5 py-3 text-[11px] font-bold uppercase tracking-wider text-zinc-500">Endereço</th>
                  <th className="text-left px-3.5 py-3 text-[11px] font-bold uppercase tracking-wider text-zinc-500">Técnico</th>
                  <th className="text-right px-3.5 py-3 text-[11px] font-bold uppercase tracking-wider text-zinc-500">Metros</th>
                  <th className="text-left px-3.5 py-3 text-[11px] font-bold uppercase tracking-wider text-zinc-500">Potência</th>
                  {MATERIAIS_LANCAMENTO.map((mat) => (
                    <th
                      key={mat.key}
                      className="text-right px-3 py-3 text-[11px] font-bold uppercase tracking-wider text-indigo-400/90"
                    >
                      {mat.label}
                    </th>
                  ))}
                  <th className="text-left px-3.5 py-3 text-[11px] font-bold uppercase tracking-wider text-zinc-500">Status</th>
                  <th className="text-right px-3.5 py-3 text-[11px] font-bold uppercase tracking-wider text-zinc-500">Ação</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((os) => {
                  const statusStyle = STATUS_STYLES[os.status] || STATUS_STYLES.aberta
                  const lancamento = isTipoLancamento(os.tipo_servico)
                  const osHref = `/admin/os/${os.id}`
                  return (
                    <tr
                      key={os.id}
                      onClick={(e) => {
                        if ((e.target as HTMLElement).closest('a')) return
                        window.open(osHref, '_blank', 'noopener,noreferrer')
                      }}
                      className="border-b border-zinc-800/50 hover:bg-zinc-800/30 cursor-pointer transition-colors group"
                    >
                      <td className="p-0 text-zinc-400 font-medium whitespace-nowrap">
                        <a href={osHref} target="_blank" rel="noopener noreferrer" className="block px-3.5 py-2.5">
                          {new Date(os.created_at).toLocaleDateString('pt-BR')}
                        </a>
                      </td>
                      <td className="p-0 text-zinc-200 font-bold whitespace-nowrap group-hover:text-amber-400 transition-colors">
                        <a href={osHref} target="_blank" rel="noopener noreferrer" className="block px-3.5 py-2.5">
                          {os.os_numero || '—'}
                        </a>
                      </td>
                      <td className="p-0 whitespace-nowrap">
                        <a href={osHref} target="_blank" rel="noopener noreferrer" className="block px-3.5 py-2.5">
                          <span
                            className={`inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full border ${getTipoServicoBadgeClasses(os.tipo_servico)}`}
                          >
                            {getTipoServicoLabel(os.tipo_servico)}
                          </span>
                        </a>
                      </td>
                      <td className="p-0 text-amber-400 font-bold whitespace-nowrap">
                        <a href={osHref} target="_blank" rel="noopener noreferrer" className="block px-3.5 py-2.5">
                          {os.cto_numero || '—'}
                        </a>
                      </td>
                      <td className="p-0 text-zinc-400 font-medium whitespace-nowrap">
                        <a href={osHref} target="_blank" rel="noopener noreferrer" className="block px-3.5 py-2.5">
                          {os.empresa?.nome || '—'}
                        </a>
                      </td>
                      <td className="p-0 text-zinc-300 font-medium whitespace-nowrap">
                        <a href={osHref} target="_blank" rel="noopener noreferrer" className="block px-3.5 py-2.5">
                          {os.regiao || '—'}
                        </a>
                      </td>
                      <td className="p-0 text-zinc-300 font-medium whitespace-nowrap">
                        <a href={osHref} target="_blank" rel="noopener noreferrer" className="block px-3.5 py-2.5">
                          {os.bairro || '—'}
                        </a>
                      </td>
                      <td className="p-0 text-zinc-400 font-medium max-w-[200px]" title={os.endereco}>
                        <a href={osHref} target="_blank" rel="noopener noreferrer" className="block px-3.5 py-2.5 truncate">
                          {os.endereco}
                        </a>
                      </td>
                      <td className="p-0 text-zinc-300 font-medium whitespace-nowrap">
                        <a href={osHref} target="_blank" rel="noopener noreferrer" className="block px-3.5 py-2.5">
                          {os.tecnico?.nome || 'Sem técnico'}
                        </a>
                      </td>
                      <td className="p-0 text-right text-zinc-300 font-mono font-semibold whitespace-nowrap">
                        <a href={osHref} target="_blank" rel="noopener noreferrer" className="block px-3.5 py-2.5">
                          {os.metros_cabo_utilizados != null ? `${os.metros_cabo_utilizados} m` : '—'}
                        </a>
                      </td>
                      <td className="p-0 font-semibold whitespace-nowrap text-zinc-300">
                        <a href={osHref} target="_blank" rel="noopener noreferrer" className="block px-3.5 py-2.5">
                          {os.potencia != null ? (
                            <span className="text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded text-[11px] font-mono">
                              {os.potencia} dBm
                            </span>
                          ) : (
                            <span className="text-zinc-600">—</span>
                          )}
                        </a>
                      </td>
                      {MATERIAIS_LANCAMENTO.map((mat) => {
                        const val = os[mat.key]
                        return (
                          <td
                            key={mat.key}
                            className="p-0 text-right font-mono font-bold whitespace-nowrap"
                          >
                            <a href={osHref} target="_blank" rel="noopener noreferrer" className="block px-3 py-2.5">
                              {lancamento || val != null ? (
                                <span className="text-indigo-300">{val ?? 0}</span>
                              ) : (
                                <span className="text-zinc-600">—</span>
                              )}
                            </a>
                          </td>
                        )
                      })}
                      <td className="p-0 whitespace-nowrap">
                        <a href={osHref} target="_blank" rel="noopener noreferrer" className="block px-3.5 py-2.5">
                          <span className={`inline-flex items-center text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${statusStyle.classes}`}>
                            {statusStyle.label}
                          </span>
                        </a>
                      </td>
                      <td className="p-0 text-right whitespace-nowrap">
                        <a href={osHref} target="_blank" rel="noopener noreferrer" className="block px-3.5 py-2.5">
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-400 group-hover:underline">
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Editar</span>
                          </span>
                        </a>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
