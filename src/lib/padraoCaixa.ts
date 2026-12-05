export type TemplateToken =
  | { type: 'sigla' }
  | { type: 'num'; index: number }
  | { type: 'text'; value: string }

export interface RegiaoInput {
  nome: string
  sigla_ceo: string | null
  ordem?: number
  ativa?: boolean
}

export const CTO_PRESETS = [
  { id: 'livre', label: 'Digitação Livre (sem padrão)', template: '' },
  { id: 'padrao_cto', label: '0-0-CTO-0', template: '{N}-{N}-CTO-{N}' },
  { id: 'sigla_cto', label: '<SIGLA>-0-0-CTO-0', template: '{SIGLA}-{N}-{N}-CTO-{N}' },
] as const

export const CEO_PRESETS = [
  { id: 'livre', label: 'Digitação Livre (sem padrão)', template: '' },
  { id: 'padrao_cd_1x16', label: '<SIGLA>-0-0-CD-1x16', template: '{SIGLA}-{N}-{N}-CD-1x16' },
  { id: 'padrao_cd_16', label: '<SIGLA>-0-0-cd-16', template: '{SIGLA}-{N}-{N}-cd-16' },
] as const

/**
 * Resolve o template efetivo a partir das colunas `*_template` e flags legadas.
 * Retorna `null` quando a caixa usa digitação livre.
 */
export function resolveEffectiveTemplate(
  explicitTemplate: string | null | undefined,
  legacyActive: boolean | undefined,
  legacyDefaultTemplate: string
): string | null {
  if (explicitTemplate !== undefined && explicitTemplate !== null) {
    const trimmed = explicitTemplate.trim()
    return trimmed.length > 0 ? trimmed : null
  }
  return legacyActive ? legacyDefaultTemplate : null
}

/**
 * Verifica se o template utiliza o token `{SIGLA}` (sigla da região).
 */
export function templateUsesSigla(template: string | null | undefined): boolean {
  return Boolean(template && template.includes('{SIGLA}'))
}

/**
 * Divide um template (ex: `{SIGLA}-{N}-{N}-cd-16`) em tokens ordenados.
 */
export function parseTemplateTokens(template: string): TemplateToken[] {
  const parts = template.split(/(\{SIGLA\}|\{N\})/g)
  const tokens: TemplateToken[] = []
  let numIndex = 0

  for (const part of parts) {
    if (!part) continue
    if (part === '{SIGLA}') {
      tokens.push({ type: 'sigla' })
    } else if (part === '{N}') {
      tokens.push({ type: 'num', index: numIndex++ })
    } else {
      tokens.push({ type: 'text', value: part })
    }
  }

  return tokens
}

/**
 * Conta quantos campos numéricos `{N}` o template exige.
 */
export function countTemplateNumSlots(template: string): number {
  return parseTemplateTokens(template).filter((t) => t.type === 'num').length
}

/**
 * Gera um texto de exemplo para exibição/prévia (ex: `AKS-0-0-cd-16`).
 */
export function formatTemplateExample(
  template: string | null | undefined,
  siglaExemplo = 'SIGLA'
): string {
  if (!template || !template.trim()) return 'Digitação livre'
  return parseTemplateTokens(template)
    .map((tok) => {
      if (tok.type === 'sigla') return siglaExemplo || 'SIGLA'
      if (tok.type === 'num') return '0'
      return tok.value
    })
    .join('')
}

/**
 * Monta a string final a partir dos dígitos preenchidos e da sigla da região.
 * Retorna `''` se nenhum campo numérico foi preenchido.
 */
export function buildValueFromTemplate(
  template: string,
  nums: string[],
  sigla: string
): string {
  const tokens = parseTemplateTokens(template)
  const numCount = tokens.filter((t) => t.type === 'num').length
  const hasAnyNum = nums.slice(0, numCount).some((v) => v.trim().length > 0)

  if (numCount > 0 && !hasAnyNum) {
    return ''
  }

  return tokens
    .map((tok) => {
      if (tok.type === 'sigla') return sigla.trim()
      if (tok.type === 'num') return (nums[tok.index] || '').trim()
      return tok.value
    })
    .join('')
}

/**
 * Valida se todos os campos `{N}` (e `{SIGLA}`, se presente) estão preenchidos.
 */
export function validateTemplateInputs(
  template: string,
  nums: string[],
  sigla: string
): { valid: boolean; value: string } {
  const tokens = parseTemplateTokens(template)
  const needsSigla = tokens.some((t) => t.type === 'sigla')
  if (needsSigla && !sigla.trim()) {
    return { valid: false, value: '' }
  }

  for (const tok of tokens) {
    if (tok.type === 'num' && !(nums[tok.index] || '').trim()) {
      return { valid: false, value: '' }
    }
  }

  return {
    valid: true,
    value: buildValueFromTemplate(template, nums, sigla),
  }
}

/**
 * Extrai `{ nums, sigla }` de um valor salvo compatível com o template (para rascunhos).
 */
export function parseValueWithTemplate(
  template: string,
  value: string
): { nums: string[]; sigla: string | null } | null {
  if (!template || !value) return null
  const tokens = parseTemplateTokens(template)
  const captureOrder: Array<'sigla' | 'num'> = []

  const pattern = tokens
    .map((tok) => {
      if (tok.type === 'sigla') {
        captureOrder.push('sigla')
        return '([A-Za-z0-9_-]+)'
      }
      if (tok.type === 'num') {
        captureOrder.push('num')
        return '(\\d+)'
      }
      return tok.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    })
    .join('')

  const match = value.match(new RegExp(`^${pattern}$`, 'i'))
  if (!match) return null

  const nums: string[] = []
  let sigla: string | null = null

  captureOrder.forEach((kind, idx) => {
    const val = match[idx + 1] || ''
    if (kind === 'sigla') {
      sigla = val
    } else {
      nums.push(val)
    }
  })

  return { nums, sigla }
}
