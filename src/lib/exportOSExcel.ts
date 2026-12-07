import { extrairParLocalizacoes, type OSLocalizacao } from './localizacoes'
import { MATERIAIS_LANCAMENTO, getTipoServicoLabel, type MaterialLancamentoKey } from './servicos'

export interface ExportableOSRow {
  id: string
  tipo_servico: string
  cto_numero: string | null
  os_numero: string | null
  endereco: string
  bairro?: string | null
  regiao?: string | null
  lat?: number | null
  lng?: number | null
  localizacoes?: OSLocalizacao[]
  metros_cabo_utilizados: number | null
  potencia?: number | null
  bap?: number | null
  parafuso_j?: number | null
  alca_pre_moldada?: number | null
  olhal?: number | null
  dieletrico?: number | null
  fecho_dentado?: number | null
  fita_aco?: number | null
  observacoes: string | null
  status: string
  created_at: string
  tecnico: { nome: string } | null
  empresa?: { nome: string } | null
}

const STATUS_LABELS: Record<string, string> = {
  aberta: 'Aberta',
  em_andamento: 'Em Andamento',
  pendente: 'Pendente',
  concluida: 'Concluída',
}

interface ColumnDef {
  header: string
  minWidth: number
  align: 'left' | 'center' | 'right'
  numFmt?: string
  getValue: (os: ExportableOSRow) => string | number | Date | null
}

function buildColumns(includeEmpresa: boolean): ColumnDef[] {
  const cols: ColumnDef[] = [
    {
      header: 'Data',
      minWidth: 12,
      align: 'center',
      numFmt: 'dd/mm/yyyy',
      getValue: (os) => new Date(os.created_at),
    },
    {
      header: 'OS',
      minWidth: 10,
      align: 'center',
      getValue: (os) => os.os_numero || '',
    },
    {
      header: 'Tipo de Serviço',
      minWidth: 18,
      align: 'left',
      getValue: (os) => getTipoServicoLabel(os.tipo_servico),
    },
    {
      header: 'CTO/CEO',
      minWidth: 16,
      align: 'left',
      getValue: (os) => os.cto_numero || '',
    },
    {
      header: 'Técnico',
      minWidth: 18,
      align: 'left',
      getValue: (os) => os.tecnico?.nome || 'Sem técnico',
    },
  ]

  if (includeEmpresa) {
    cols.push({
      header: 'Provedor',
      minWidth: 16,
      align: 'left',
      getValue: (os) => os.empresa?.nome || '',
    })
  }

  cols.push(
    {
      header: 'Região',
      minWidth: 15,
      align: 'left',
      getValue: (os) => os.regiao || '',
    },
    {
      header: 'Bairro',
      minWidth: 16,
      align: 'left',
      getValue: (os) => os.bairro || '',
    },
    {
      header: 'Endereço',
      minWidth: 26,
      align: 'left',
      getValue: (os) => os.endereco || '',
    },
    {
      header: 'Latitude',
      minWidth: 13,
      align: 'right',
      numFmt: '0.000000',
      getValue: (os) => {
        const { inicial } = extrairParLocalizacoes(os.localizacoes, os.lat, os.lng, os.tipo_servico)
        return inicial ? inicial.lat : null
      },
    },
    {
      header: 'Longitude',
      minWidth: 13,
      align: 'right',
      numFmt: '0.000000',
      getValue: (os) => {
        const { inicial } = extrairParLocalizacoes(os.localizacoes, os.lat, os.lng, os.tipo_servico)
        return inicial ? inicial.lng : null
      },
    },
    {
      header: 'Latitude Final',
      minWidth: 14,
      align: 'right',
      numFmt: '0.000000',
      getValue: (os) => {
        const { final } = extrairParLocalizacoes(os.localizacoes, os.lat, os.lng, os.tipo_servico)
        return final ? final.lat : null
      },
    },
    {
      header: 'Longitude Final',
      minWidth: 14,
      align: 'right',
      numFmt: '0.000000',
      getValue: (os) => {
        const { final } = extrairParLocalizacoes(os.localizacoes, os.lat, os.lng, os.tipo_servico)
        return final ? final.lng : null
      },
    },
    {
      header: 'Metros de Cabo',
      minWidth: 15,
      align: 'right',
      numFmt: '#,##0.##',
      getValue: (os) => (os.metros_cabo_utilizados != null ? Number(os.metros_cabo_utilizados) : null),
    },
    {
      header: 'Potência (dBm)',
      minWidth: 15,
      align: 'right',
      numFmt: '0.00',
      getValue: (os) => (os.potencia != null ? Number(os.potencia) : null),
    },
    ...MATERIAIS_LANCAMENTO.map(
      (mat): ColumnDef => ({
        header: mat.label,
        minWidth: Math.max(10, mat.label.length + 4),
        align: 'right',
        numFmt: '#,##0',
        getValue: (os) => {
          const val = os[mat.key as MaterialLancamentoKey]
          return val != null ? Number(val) : null
        },
      })
    ),
    {
      header: 'Observações',
      minWidth: 24,
      align: 'left',
      getValue: (os) => os.observacoes || '',
    },
    {
      header: 'Status',
      minWidth: 14,
      align: 'center',
      getValue: (os) => STATUS_LABELS[os.status] || os.status,
    }
  )

  return cols
}

export async function buildOSWorkbookBuffer(options: {
  rows: ExportableOSRow[]
  includeEmpresa: boolean
}): Promise<ArrayBuffer> {
  const ExcelJSModule = await import('exceljs')
  const ExcelJS = ExcelJSModule.default || ExcelJSModule

  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'CTO OS'
  workbook.created = new Date()

  const ws = workbook.addWorksheet('Ordens de Serviço', {
    views: [{ state: 'frozen', ySplit: 1 }],
  })

  const columns = buildColumns(options.includeEmpresa)
  const maxLengths = columns.map((c) => c.header.length + 4)

  // Cabeçalho estilizado com filtro automático
  const headerRow = ws.addRow(columns.map((c) => c.header))
  headerRow.height = 15
  headerRow.eachCell((cell, colNumber) => {
    const colDef = columns[colNumber - 1]
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } }
    cell.alignment = {
      vertical: 'middle',
      horizontal: colDef.align === 'right' ? 'center' : colDef.align,
      wrapText: false,
    }
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF334155' } },
      bottom: { style: 'thin', color: { argb: 'FF334155' } },
      left: { style: 'thin', color: { argb: 'FF334155' } },
      right: { style: 'thin', color: { argb: 'FF334155' } },
    }
  })

  // Linhas de dados com altura fixa 15 e estilo alternado
  options.rows.forEach((os, rowIdx) => {
    const values = columns.map((c) => c.getValue(os))
    const row = ws.addRow(values)
    row.height = 15
    const isEven = rowIdx % 2 === 1

    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const colDef = columns[colNumber - 1]
      const rawVal = values[colNumber - 1]
      const textLen = rawVal instanceof Date ? 10 : rawVal != null ? String(rawVal).length : 0
      if (textLen + 3 > maxLengths[colNumber - 1]) {
        maxLengths[colNumber - 1] = Math.min(42, textLen + 3)
      }

      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF1E293B' } }
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: isEven ? 'FFF8FAFC' : 'FFFFFFFF' },
      }
      cell.alignment = {
        vertical: 'middle',
        horizontal: colDef.align,
        wrapText: false,
      }
      if (colDef.numFmt && rawVal != null && rawVal !== '') {
        cell.numFmt = colDef.numFmt
      }
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      }
    })
  })

  columns.forEach((col, idx) => {
    ws.getColumn(idx + 1).width = Math.max(col.minWidth, Math.min(42, maxLengths[idx]))
  })

  ws.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: options.rows.length + 1, column: columns.length },
  }

  return (await workbook.xlsx.writeBuffer()) as ArrayBuffer
}

export async function exportOrdensServicoXLSX(options: {
  rows: ExportableOSRow[]
  includeEmpresa: boolean
  filenamePrefix: string
}): Promise<void> {
  if (options.rows.length === 0) return

  const buffer = await buildOSWorkbookBuffer({
    rows: options.rows,
    includeEmpresa: options.includeEmpresa,
  })

  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.setAttribute('href', url)
  link.setAttribute('download', `${options.filenamePrefix}_${new Date().toISOString().slice(0, 10)}.xlsx`)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
