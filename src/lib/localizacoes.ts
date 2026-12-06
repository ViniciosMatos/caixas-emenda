import { isTipoTrecho } from './servicos'

export type LocalizacaoTipo = 'principal' | 'cabo_inicial' | 'cabo_final'

export interface OSLocalizacao {
  id?: string
  tipo: LocalizacaoTipo
  lat: number
  lng: number
  precisao_gps?: number | null
}

export const LOCALIZACAO_LABELS: Record<LocalizacaoTipo, string> = {
  principal: 'Localização do Serviço',
  cabo_inicial: 'Localização Inicial do Cabo',
  cabo_final: 'Localização Final do Cabo',
}

const ORDEM_TIPO: Record<LocalizacaoTipo, number> = {
  cabo_inicial: 0,
  principal: 1,
  cabo_final: 2,
}

/**
 * Normaliza as localizações vindas de `os_localizacoes` com fallback para `lat`/`lng` legados
 * de `ordens_servico`, ordenando `cabo_inicial` antes de `cabo_final`.
 */
export function normalizarLocalizacoes(
  localizacoes?: Array<{
    id?: string
    tipo: string
    lat: number | string
    lng: number | string
    precisao_gps?: number | string | null
  }> | null,
  fallbackLat?: number | null,
  fallbackLng?: number | null,
  tipoServico?: string | null
): OSLocalizacao[] {
  if (localizacoes && localizacoes.length > 0) {
    return localizacoes
      .filter((loc) => loc.lat != null && loc.lng != null)
      .map((loc) => ({
        id: loc.id,
        tipo: (loc.tipo as LocalizacaoTipo) || 'principal',
        lat: Number(loc.lat),
        lng: Number(loc.lng),
        precisao_gps: loc.precisao_gps != null ? Number(loc.precisao_gps) : null,
      }))
      .sort((a, b) => (ORDEM_TIPO[a.tipo] ?? 9) - (ORDEM_TIPO[b.tipo] ?? 9))
  }

  if (fallbackLat != null && fallbackLng != null) {
    const isTrecho = isTipoTrecho(tipoServico)
    return [
      {
        tipo: isTrecho ? 'cabo_inicial' : 'principal',
        lat: Number(fallbackLat),
        lng: Number(fallbackLng),
      },
    ]
  }

  return []
}

/**
 * Extrai coordenadas inicial/principal e final para tabelas e exportação CSV.
 */
export function extrairParLocalizacoes(
  localizacoes?: Array<{ tipo: string; lat: number | string; lng: number | string }> | null,
  fallbackLat?: number | null,
  fallbackLng?: number | null,
  tipoServico?: string | null
): {
  inicial: { lat: number; lng: number } | null
  final: { lat: number; lng: number } | null
} {
  const lista = normalizarLocalizacoes(localizacoes, fallbackLat, fallbackLng, tipoServico)
  const caboInicial = lista.find((l) => l.tipo === 'cabo_inicial')
  const principal = lista.find((l) => l.tipo === 'principal')
  const caboFinal = lista.find((l) => l.tipo === 'cabo_final')

  const primeiro = caboInicial || principal || null
  return {
    inicial: primeiro ? { lat: primeiro.lat, lng: primeiro.lng } : null,
    final: caboFinal ? { lat: caboFinal.lat, lng: caboFinal.lng } : null,
  }
}
