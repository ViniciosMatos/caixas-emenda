'use client'

import { useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { Search, Calendar, ClipboardList, FileSpreadsheet } from 'lucide-react'
import type { OSRow } from './page'
import { extrairParLocalizacoes } from '@/lib/localizacoes'

interface Props {
  ordens: OSRow[]
}

export default function OSTableClient({ ordens }: Props) {
  const router = useRouter()
  // Estado dos filtros
  const [searchText, setSearchText] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [filterTipo, setFilterTipo] = useState<string>('todos')

  const TIPO_LABELS: Record<string, string> = {
    'abertura_ceo': 'Abertura de CEO',
    'Abertura de CEO': 'Abertura de CEO',
    'abertura_cto': 'Abertura de CTO',
    'Abertura de CTO': 'Abertura de CTO',
    'validacao': 'Validação',
    'Validação': 'Validação',
    'rompimento': 'Rompimento',
    'Rompimento': 'Rompimento',
    'padronizacao_caixa': 'Padronização de Caixa',
    'Padronização de Caixa': 'Padronização de Caixa',
  }

  // Filtrar ordens com base nos critérios
  const filtered = useMemo(() => {
    return ordens.filter((os) => {
      // Filtro de texto (CTO ou nome do técnico ou número da O.S.)
      if (searchText.trim()) {
        const q = searchText.toLowerCase()
        const matchCto = os.cto_numero?.toLowerCase().includes(q)
        const matchTecnico = os.tecnico?.nome?.toLowerCase().includes(q)
        const matchOs = os.os_numero?.toLowerCase().includes(q)
        if (!matchCto && !matchTecnico && !matchOs) return false
      }

      // Filtro de período
      if (dateFrom) {
        const osDate = new Date(os.created_at).toISOString().slice(0, 10)
        if (osDate < dateFrom) return false
      }
      if (dateTo) {
        const osDate = new Date(os.created_at).toISOString().slice(0, 10)
        if (osDate > dateTo) return false
      }

      // Filtro de tipo de serviço
      if (filterTipo !== 'todos') {
        const tipoFormatado = TIPO_LABELS[os.tipo_servico] || os.tipo_servico
        if (tipoFormatado !== filterTipo) return false
      }

      return true
    })
  }, [ordens, searchText, dateFrom, dateTo, filterTipo])

  function handleExportExcel() {
    if (filtered.length === 0) return

    const headers = [
      'Data',
      'OS Numero',
      'Tipo de Servico',
      'CTO',
      'Tecnico',
      'Endereco',
      'Latitude',
      'Longitude',
      'Latitude Final',
      'Longitude Final',
      'Metros de Cabo Utilizados',
      'Potencia (dBm)',
      'Observacoes',
      'Status'
    ]

    const rows = filtered.map(os => {
      const { inicial, final } = extrairParLocalizacoes(os.localizacoes, os.lat, os.lng, os.tipo_servico)
      return [
        new Date(os.created_at).toLocaleDateString('pt-BR'),
        os.os_numero || '',
        TIPO_LABELS[os.tipo_servico] || os.tipo_servico,
        os.cto_numero ? `${os.cto_numero}` : '',
        os.tecnico?.nome || 'Sem técnico',
        os.endereco || '',
        inicial ? inicial.lat.toString() : '',
        inicial ? inicial.lng.toString() : '',
        final ? final.lat.toString() : '',
        final ? final.lng.toString() : '',
        os.metros_cabo_utilizados != null ? os.metros_cabo_utilizados.toString() : '',
        os.potencia != null ? os.potencia.toString() : '',
        os.observacoes || '',
        'Concluída'
      ]
    })

    const csvContent = [
      headers.join(';'),
      ...rows.map(row => 
        row.map(val => {
          const cleaned = String(val).replace(/"/g, '""')
          return `"${cleaned}"`
        }).join(';')
      )
    ].join('\n')

    const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csvContent], {
      type: 'text/csv;charset=utf-8;'
    })

    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.setAttribute('href', url)
    link.setAttribute('download', `ordens_de_servico_${new Date().toISOString().slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-white">Ordens de Serviço</h2>
          <p className="text-zinc-500 text-sm mt-0.5">{ordens.length} registros no total • {filtered.length} exibidos</p>
        </div>
        {filtered.length > 0 && (
          <button
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm px-4 py-2.5 rounded-xl transition-all active:scale-[0.98] cursor-pointer self-start sm:self-auto"
          >
            <FileSpreadsheet className="h-4.5 w-4.5" />
            <span>Exportar Excel</span>
          </button>
        )}
      </div>

      {/* Barra de Filtros */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          {/* Busca por texto */}
          <div className="space-y-1.5">
            <label className="text-zinc-500 text-xs font-bold uppercase tracking-wider block">Filtro Geral</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
              <input
                type="text"
                placeholder="Buscar CTO, Técnico ou OS..."
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                className="w-full h-10 pl-10 pr-3 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 placeholder:text-zinc-650 focus:outline-none focus:ring-1 focus:ring-cyan-500/50 font-medium"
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
                className="w-full h-10 pl-10 pr-3 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-cyan-500/50 font-medium [color-scheme:dark]"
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
                className="w-full h-10 pl-10 pr-3 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-cyan-500/50 font-medium [color-scheme:dark]"
              />
            </div>
          </div>

          {/* Tipo de Serviço */}
          <div className="space-y-1.5">
            <label className="text-zinc-500 text-xs font-bold uppercase tracking-wider block">Tipo de Serviço</label>
            <select
              value={filterTipo}
              onChange={(e) => setFilterTipo(e.target.value)}
              className="w-full h-10 px-3 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-cyan-500/50 font-medium"
            >
              <option value="todos">Todos</option>
              <option value="Abertura de CTO">🔧 Abertura de CTO</option>
              <option value="Abertura de CEO">🏢 Abertura de CEO</option>
              <option value="Validação">✅ Validação</option>
              <option value="Rompimento">⚡ Rompimento</option>
              <option value="Padronização de Caixa">📦 Padronização de Caixa</option>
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
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-900/60">
                  <th className="text-left px-5 py-3.5 text-[11px] font-bold uppercase tracking-wider text-zinc-500">Data</th>
                  <th className="text-left px-5 py-3.5 text-[11px] font-bold uppercase tracking-wider text-zinc-500">OS</th>
                  <th className="text-left px-5 py-3.5 text-[11px] font-bold uppercase tracking-wider text-zinc-500">Tipo</th>
                  <th className="text-left px-5 py-3.5 text-[11px] font-bold uppercase tracking-wider text-zinc-500">CTO/CEO</th>
                  <th className="text-left px-5 py-3.5 text-[11px] font-bold uppercase tracking-wider text-zinc-500">Potência</th>
                  <th className="text-left px-5 py-3.5 text-[11px] font-bold uppercase tracking-wider text-zinc-500">Técnico</th>
                  <th className="text-left px-5 py-3.5 text-[11px] font-bold uppercase tracking-wider text-zinc-500">Local</th>
                  <th className="text-left px-5 py-3.5 text-[11px] font-bold uppercase tracking-wider text-zinc-500">Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((os) => (
                  <tr
                    key={os.id}
                    onClick={() => router.push(`/coordenador/os/${os.id}`)}
                    className="border-b border-zinc-800/50 hover:bg-zinc-800/30 cursor-pointer transition-colors"
                  >
                    <td className="px-5 py-3.5 text-zinc-400 font-medium whitespace-nowrap">
                      {new Date(os.created_at).toLocaleDateString('pt-BR')}
                    </td>
                    <td className="px-5 py-3.5 text-zinc-200 font-bold whitespace-nowrap">
                      {os.os_numero || '—'}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className={`inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        os.tipo_servico === 'rompimento' || os.tipo_servico === 'Rompimento'
                          ? 'bg-red-500/10 text-red-400 border-red-500/20'
                          : os.tipo_servico === 'validacao' || os.tipo_servico === 'Validação'
                          ? 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                          : os.tipo_servico === 'abertura_ceo' || os.tipo_servico === 'Abertura de CEO'
                          ? 'bg-purple-500/10 text-purple-400 border-purple-500/20'
                          : os.tipo_servico === 'padronizacao_caixa' || os.tipo_servico === 'Padronização de Caixa'
                          ? 'bg-teal-500/10 text-teal-400 border-teal-500/20'
                          : 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20'
                      }`}>
                        {TIPO_LABELS[os.tipo_servico] || os.tipo_servico}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-cyan-400 font-bold whitespace-nowrap">
                      {os.cto_numero ? `${os.cto_numero}` : '—'}
                    </td>
                    <td className="px-5 py-3.5 font-semibold whitespace-nowrap text-zinc-300">
                      {os.potencia != null ? (
                        <span className="text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded text-xs">
                          {os.potencia} dBm
                        </span>
                      ) : (
                        <span className="text-zinc-600">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-zinc-300 font-medium whitespace-nowrap">
                      {os.tecnico?.nome || 'Sem técnico'}
                    </td>
                    <td className="px-5 py-3.5 text-zinc-400 font-medium max-w-[250px] truncate" title={os.endereco}>
                      {os.endereco}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className="inline-flex items-center text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border bg-emerald-500/10 text-emerald-400 border-emerald-500/20">
                        Concluída
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
