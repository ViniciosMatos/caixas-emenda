'use client'

import { MapPin, Route } from 'lucide-react'
import { LOCALIZACAO_LABELS, type OSLocalizacao } from '@/lib/localizacoes'

interface OSLocalizacoesMapProps {
  localizacoes: OSLocalizacao[]
  accent?: 'cyan' | 'amber'
  externalLinkLabel?: string
}

export function OSLocalizacoesMap({
  localizacoes,
  accent = 'cyan',
  externalLinkLabel = 'Abrir no Google Maps',
}: OSLocalizacoesMapProps) {
  if (!localizacoes || localizacoes.length === 0) return null

  const iconClass = accent === 'amber' ? 'text-amber-400' : 'text-cyan-400'
  const linkClass = accent === 'amber' ? 'text-amber-400' : 'text-cyan-400'

  const caboInicial = localizacoes.find((l) => l.tipo === 'cabo_inicial')
  const caboFinal = localizacoes.find((l) => l.tipo === 'cabo_final')

  return (
    <div data-html2canvas-ignore className="space-y-4">
      {localizacoes.map((loc) => {
        const title =
          loc.tipo !== 'principal' || localizacoes.length > 1
            ? LOCALIZACAO_LABELS[loc.tipo] || 'Localização no Mapa'
            : 'Localização no Mapa'

        return (
          <div
            key={loc.id || loc.tipo}
            className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapPin className={`h-4 w-4 ${iconClass}`} />
                <h3 className="text-zinc-500 text-xs font-bold uppercase tracking-wider">
                  {title}
                </h3>
              </div>
              <span className="text-[11px] font-mono text-zinc-500">
                {loc.lat.toFixed(5)}, {loc.lng.toFixed(5)}
              </span>
            </div>
            <div className="rounded-lg overflow-hidden border border-zinc-800">
              <iframe
                title={title}
                width="100%"
                height="260"
                style={{ border: 0 }}
                loading="lazy"
                src={`https://maps.google.com/maps?q=${loc.lat},${loc.lng}&z=15&output=embed`}
              />
            </div>
            <a
              href={`https://www.google.com/maps?q=${loc.lat},${loc.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1.5 text-xs ${linkClass} font-semibold hover:underline`}
            >
              <MapPin className="h-3 w-3" />
              {externalLinkLabel}
            </a>
          </div>
        )
      })}

      {caboInicial && caboFinal && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Route className={`h-4 w-4 ${iconClass}`} />
              <h3 className="text-zinc-500 text-xs font-bold uppercase tracking-wider">
                Trajeto do Rompimento (Início → Final)
              </h3>
            </div>
          </div>
          <div className="rounded-lg overflow-hidden border border-zinc-800">
            <iframe
              title="Trajeto do Rompimento"
              width="100%"
              height="260"
              style={{ border: 0 }}
              loading="lazy"
              src={`https://maps.google.com/maps?saddr=${caboInicial.lat},${caboInicial.lng}&daddr=${caboFinal.lat},${caboFinal.lng}&output=embed`}
            />
          </div>
          <a
            href={`https://www.google.com/maps/dir/?api=1&origin=${caboInicial.lat},${caboInicial.lng}&destination=${caboFinal.lat},${caboFinal.lng}`}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-1.5 text-xs ${linkClass} font-semibold hover:underline`}
          >
            <Route className="h-3 w-3" />
            Abrir Trajeto no Google Maps
          </a>
        </div>
      )}
    </div>
  )
}
