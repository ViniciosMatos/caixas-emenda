export type TipoServicoDB =
  | 'abertura_cto'
  | 'abertura_ceo'
  | 'validacao'
  | 'rompimento'
  | 'lancamento'
  | 'padronizacao_caixa'

export const TIPO_SERVICO_OPTIONS: ReadonlyArray<{
  value: TipoServicoDB
  label: string
  emojiLabel: string
}> = [
  { value: 'abertura_cto', label: 'Abertura de CTO', emojiLabel: '🔧 Abertura de CTO' },
  { value: 'abertura_ceo', label: 'Abertura de CEO', emojiLabel: '🏢 Abertura de CEO' },
  { value: 'validacao', label: 'Validação', emojiLabel: '✅ Validação' },
  { value: 'rompimento', label: 'Rompimento', emojiLabel: '⚡ Rompimento' },
  { value: 'lancamento', label: 'Lançamento', emojiLabel: '🧵 Lançamento' },
  { value: 'padronizacao_caixa', label: 'Padronização de Caixa', emojiLabel: '📦 Padronização de Caixa' },
]

export const TIPO_SERVICO_LABELS: Record<string, string> = {
  abertura_cto: 'Abertura de CTO',
  'Abertura de CTO': 'Abertura de CTO',
  abertura_ceo: 'Abertura de CEO',
  'Abertura de CEO': 'Abertura de CEO',
  validacao: 'Validação',
  'Validação': 'Validação',
  rompimento: 'Rompimento',
  Rompimento: 'Rompimento',
  lancamento: 'Lançamento',
  'Lançamento': 'Lançamento',
  padronizacao_caixa: 'Padronização de Caixa',
  'Padronização de Caixa': 'Padronização de Caixa',
}

export const TIPO_SERVICO_BADGE_CLASSES: Record<TipoServicoDB, string> = {
  abertura_cto: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
  abertura_ceo: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
  validacao: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  rompimento: 'bg-red-500/10 text-red-400 border-red-500/20',
  lancamento: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20',
  padronizacao_caixa: 'bg-teal-500/10 text-teal-400 border-teal-500/20',
}

const LEGACY_TO_DB_MAP: Record<string, TipoServicoDB> = {
  abertura_cto: 'abertura_cto',
  'abertura de cto': 'abertura_cto',
  abertura_ceo: 'abertura_ceo',
  'abertura de ceo': 'abertura_ceo',
  validacao: 'validacao',
  'validação': 'validacao',
  rompimento: 'rompimento',
  lancamento: 'lancamento',
  'lançamento': 'lancamento',
  padronizacao_caixa: 'padronizacao_caixa',
  'padronização de caixa': 'padronizacao_caixa',
  'padronizacao de caixa': 'padronizacao_caixa',
}

/**
 * Normaliza qualquer string de tipo de serviço (ENUM ou label legada) para a chave canônica do ENUM.
 */
export function normalizarTipoServico(valor?: string | null): TipoServicoDB {
  const key = (valor || '').trim().toLowerCase()
  return LEGACY_TO_DB_MAP[key] || 'abertura_cto'
}

export function getTipoServicoLabel(valor?: string | null): string {
  if (!valor) return 'Abertura de CTO'
  return TIPO_SERVICO_LABELS[valor] || TIPO_SERVICO_LABELS[normalizarTipoServico(valor)] || valor
}

export function getTipoServicoBadgeClasses(valor?: string | null): string {
  return TIPO_SERVICO_BADGE_CLASSES[normalizarTipoServico(valor)]
}

/**
 * Serviços de trecho (2 pontos GPS e 2 fotos: cabo_inicial e cabo_final, sem potência nem cor do capilar).
 */
export function isTipoTrecho(valor?: string | null): boolean {
  const norm = normalizarTipoServico(valor)
  return norm === 'rompimento' || norm === 'lancamento'
}

export function isTipoLancamento(valor?: string | null): boolean {
  return normalizarTipoServico(valor) === 'lancamento'
}

export function isTipoRompimento(valor?: string | null): boolean {
  return normalizarTipoServico(valor) === 'rompimento'
}

export function isTipoCeo(valor?: string | null): boolean {
  return normalizarTipoServico(valor) === 'abertura_ceo'
}

export function isTipoCto(valor?: string | null): boolean {
  return normalizarTipoServico(valor) === 'abertura_cto'
}

export function isTipoValidacao(valor?: string | null): boolean {
  return normalizarTipoServico(valor) === 'validacao'
}

export function isTipoPadronizacao(valor?: string | null): boolean {
  return normalizarTipoServico(valor) === 'padronizacao_caixa'
}

export const MATERIAIS_LANCAMENTO = [
  { key: 'bap', label: 'BAP', csvHeader: 'BAP' },
  { key: 'parafuso_j', label: 'Parafuso J', csvHeader: 'Parafuso J' },
  { key: 'alca_pre_moldada', label: 'Alça Pré-moldada', csvHeader: 'Alca Pre-moldada' },
  { key: 'olhal', label: 'Olhal', csvHeader: 'Olhal' },
  { key: 'dieletrico', label: 'Dielétrico', csvHeader: 'Dieletrico' },
  { key: 'fecho_dentado', label: 'Fecho Dentado', csvHeader: 'Fecho Dentado' },
  { key: 'fita_aco', label: 'Fita de Aço', csvHeader: 'Fita de Aco' },
] as const

export type MaterialLancamentoKey = (typeof MATERIAIS_LANCAMENTO)[number]['key']

export type MateriaisLancamento = Partial<Record<MaterialLancamentoKey, number | null>>

export const MATERIAIS_SELECT_COLUMNS =
  'bap, parafuso_j, alca_pre_moldada, olhal, dieletrico, fecho_dentado, fita_aco'

export function extractMateriaisFromRecord(
  row?: MateriaisLancamento | null
): Record<MaterialLancamentoKey, number | null> {
  return {
    bap: row?.bap != null ? Number(row.bap) : null,
    parafuso_j: row?.parafuso_j != null ? Number(row.parafuso_j) : null,
    alca_pre_moldada: row?.alca_pre_moldada != null ? Number(row.alca_pre_moldada) : null,
    olhal: row?.olhal != null ? Number(row.olhal) : null,
    dieletrico: row?.dieletrico != null ? Number(row.dieletrico) : null,
    fecho_dentado: row?.fecho_dentado != null ? Number(row.fecho_dentado) : null,
    fita_aco: row?.fita_aco != null ? Number(row.fita_aco) : null,
  }
}

export function createDefaultMateriaisFormState(): Record<MaterialLancamentoKey, string> {
  return {
    bap: '0',
    parafuso_j: '0',
    alca_pre_moldada: '0',
    olhal: '0',
    dieletrico: '0',
    fecho_dentado: '0',
    fita_aco: '0',
  }
}
