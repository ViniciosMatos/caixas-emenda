'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  Download,
  MapPin,
  Calendar,
  Wrench,
  MessageSquare,
  User,
  Building2,
  CheckCircle,
  Loader2,
  ImageIcon,
  Zap,
  Package,
} from 'lucide-react'
import type { OSDetail } from './page'
import { LOCALIZACAO_LABELS } from '@/lib/localizacoes'
import { OSLocalizacoesMap } from '@/components/desktop/OSLocalizacoesMap'
import {
  MATERIAIS_LANCAMENTO,
  getTipoServicoBadgeClasses,
  getTipoServicoLabel,
  isTipoLancamento,
  isTipoTrecho,
} from '@/lib/servicos'

// Labels para categorias de foto
const FOTO_LABELS: Record<string, string> = {
  poste: 'Poste',
  caixa_aberta: 'Caixa Aberta',
  caixa_fechada: 'Caixa Fechada',
  contexto: 'Potência da Caixa',
  cabo_inicial: 'Cabo Inicial',
  cabo_final: 'Cabo Final',
  antes: 'Antes',
  depois: 'Depois',
}

// Estilos dos badges de status
const STATUS_STYLES: Record<string, { label: string; classes: string }> = {
  aberta: { label: 'Aberta', classes: 'bg-zinc-700/40 text-zinc-300 border-zinc-600/40' },
  em_andamento: { label: 'Em Andamento', classes: 'bg-amber-500/10 text-amber-400 border-amber-500/20' },
  pendente: { label: 'Pendente', classes: 'bg-orange-500/10 text-orange-400 border-orange-500/20' },
  concluida: { label: 'Concluída', classes: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' },
}

interface Props {
  os: OSDetail
}

export default function OSDetailClient({ os }: Props) {
  const printRef = useRef<HTMLDivElement>(null)
  const [exporting, setExporting] = useState(false)
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)

  const statusInfo = STATUS_STYLES[os.status] || STATUS_STYLES.aberta

  // Gerar PDF via jspdf + html2canvas
  async function handleExportPDF() {
    if (!printRef.current) return
    setExporting(true)

    try {
      const html2canvas = (await import('html2canvas')).default
      const { jsPDF } = await import('jspdf')

      const canvas = await html2canvas(printRef.current, {
        backgroundColor: '#09090b',
        scale: 2,
        useCORS: true,
        logging: false,
      })

      const imgData = canvas.toDataURL('image/png')
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      })

      const pdfWidth = pdf.internal.pageSize.getWidth()
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width

      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight)
      pdf.save(`OS_${os.os_numero || os.cto_numero}_${os.id.slice(0, 8)}.pdf`)
    } catch (err) {
      console.error('Erro ao exportar PDF:', err)
      alert('Erro ao gerar o PDF. Tente novamente.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <>
      <div className="space-y-6">
        {/* Header com navegação e ações */}
        <div className="flex items-center justify-between">
          <Link
            href="/coordenador/os"
            className="inline-flex items-center gap-2 text-zinc-400 hover:text-white font-bold text-sm bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-2 transition-all hover:bg-zinc-800/60"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Voltar para Lista</span>
          </Link>

          <div className="flex items-center gap-3">
            <span className={`inline-flex items-center text-xs font-bold uppercase tracking-wider px-3 py-1.5 rounded-full border ${statusInfo.classes}`}>
              {statusInfo.label}
            </span>
            <button
              onClick={handleExportPDF}
              disabled={exporting}
              className="inline-flex items-center gap-2 bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-sm px-4 py-2 rounded-xl transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {exporting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Gerando PDF...</span>
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  <span>Exportar PDF</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Conteúdo capturável para PDF */}
        <div ref={printRef} className="space-y-6">
          {/* Grid principal de 2 colunas */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            {/* Coluna esquerda — Informações (3/5) */}
            <div className="lg:col-span-3 space-y-5">
              {/* Card de Identificação */}
              <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 space-y-5">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <p className="text-zinc-500 text-xs font-bold uppercase tracking-wider">Ordem de Serviço</p>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${getTipoServicoBadgeClasses(os.tipo_servico)}`}>
                        {getTipoServicoLabel(os.tipo_servico)}
                      </span>
                    </div>
                    <h2 className="text-3xl font-black text-white mt-1">OS #{os.os_numero || '—'}</h2>
                  </div>
                  <div className="text-right">
                    <p className="text-zinc-500 text-xs font-bold uppercase tracking-wider">CTO</p>
                    <p className="text-xl font-black text-cyan-400 mt-1">{os.cto_numero ? `CTO ${os.cto_numero}` : '—'}</p>
                  </div>
                </div>

                <div className="border-t border-zinc-800 pt-4 grid grid-cols-2 gap-4">
                  {/* Técnico */}
                  <div className="flex items-start gap-3">
                    <div className="p-2 bg-zinc-800 rounded-lg shrink-0">
                      <User className="h-4 w-4 text-cyan-400" />
                    </div>
                    <div>
                      <p className="text-zinc-500 text-[11px] font-bold uppercase tracking-wider">Técnico</p>
                      <p className="text-zinc-200 font-semibold text-sm">{os.tecnico?.nome || 'Sem técnico'}</p>
                    </div>
                  </div>

                  {/* Empresa */}
                  <div className="flex items-start gap-3">
                    <div className="p-2 bg-zinc-800 rounded-lg shrink-0">
                      <Building2 className="h-4 w-4 text-cyan-400" />
                    </div>
                    <div>
                      <p className="text-zinc-500 text-[11px] font-bold uppercase tracking-wider">Provedor</p>
                      <p className="text-zinc-200 font-semibold text-sm">{os.empresa?.nome || 'N/A'}</p>
                    </div>
                  </div>

                  {/* Data de Criação */}
                  <div className="flex items-start gap-3">
                    <div className="p-2 bg-zinc-800 rounded-lg shrink-0">
                      <Calendar className="h-4 w-4 text-cyan-400" />
                    </div>
                    <div>
                      <p className="text-zinc-500 text-[11px] font-bold uppercase tracking-wider">Criado em</p>
                      <p className="text-zinc-200 font-semibold text-sm">{new Date(os.created_at).toLocaleString('pt-BR')}</p>
                    </div>
                  </div>

                  {/* Data de Fechamento */}
                  <div className="flex items-start gap-3">
                    <div className="p-2 bg-zinc-800 rounded-lg shrink-0">
                      <CheckCircle className="h-4 w-4 text-emerald-400" />
                    </div>
                    <div>
                      <p className="text-zinc-500 text-[11px] font-bold uppercase tracking-wider">Finalizado em</p>
                      <p className="text-zinc-200 font-semibold text-sm">
                        {os.closed_at ? new Date(os.closed_at).toLocaleString('pt-BR') : '—'}
                      </p>
                    </div>
                  </div>

                  {/* Potência Aferida (se informada) */}
                  {os.potencia != null && (
                    <div className="flex items-start gap-3 col-span-2 border-t border-zinc-800 pt-3">
                      <div className="p-2 bg-zinc-800 rounded-lg shrink-0">
                        <Zap className="h-4 w-4 text-emerald-400" />
                      </div>
                      <div>
                        <p className="text-zinc-500 text-[11px] font-bold uppercase tracking-wider">Potência Aferida</p>
                        <p className="text-emerald-400 font-bold text-sm">{os.potencia} dBm</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Card de Endereço */}
              <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 space-y-3">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-cyan-400" />
                  <h3 className="text-zinc-500 text-xs font-bold uppercase tracking-wider">Endereço</h3>
                </div>
                <p className="text-zinc-200 font-medium">{os.endereco}{os.bairro ? ` - ${os.bairro}` : ''}</p>
                {os.regiao && (
                  <p className="text-zinc-400 text-xs">
                    Região: <span className="text-cyan-400 font-semibold">{os.regiao}</span>
                  </p>
                )}
                {os.localizacoes.length > 0 && (
                  <div className="space-y-1">
                    {os.localizacoes.map((loc) => (
                      <p key={loc.id || loc.tipo} className="text-zinc-500 text-xs font-mono">
                        {os.localizacoes.length > 1 && (
                          <span className="text-zinc-400 font-sans font-semibold mr-2">
                            {LOCALIZACAO_LABELS[loc.tipo] || loc.tipo}:
                          </span>
                        )}
                        LAT: {loc.lat.toFixed(6)} &nbsp;•&nbsp; LNG: {loc.lng.toFixed(6)}
                      </p>
                    ))}
                  </div>
                )}
              </div>

              {/* Card de Cabos e Observações */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 space-y-3">
                  <div className="flex items-center gap-2">
                    <Wrench className="h-4 w-4 text-cyan-400" />
                    <h3 className="text-zinc-500 text-xs font-bold uppercase tracking-wider">
                      {isTipoTrecho(os.tipo_servico) ? 'Metragem do Trecho' : 'Cabos Utilizados'}
                    </h3>
                  </div>
                  <p className="text-zinc-300 text-sm font-medium whitespace-pre-wrap">
                    {os.metros_cabo_utilizados != null ? `${os.metros_cabo_utilizados} metros registrados` : 'Nenhuma metragem registrada.'}
                  </p>
                </div>

                <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 space-y-3">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-cyan-400" />
                    <h3 className="text-zinc-500 text-xs font-bold uppercase tracking-wider">Observações</h3>
                  </div>
                  <p className="text-zinc-300 text-sm font-medium whitespace-pre-wrap">
                    {os.observacoes || 'Nenhuma observação registrada.'}
                  </p>
                </div>

                {os.cor_capilar_alimentacao && (
                  <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 space-y-3 md:col-span-2">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">🔌</span>
                      <h3 className="text-zinc-500 text-xs font-bold uppercase tracking-wider">Cor do Capilar de Alimentação</h3>
                    </div>
                    <p className="text-zinc-200 font-semibold text-sm capitalize">{os.cor_capilar_alimentacao}</p>
                  </div>
                )}

                {isTipoLancamento(os.tipo_servico) && (
                  <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 space-y-4 md:col-span-2">
                    <div className="flex items-center gap-2">
                      <Package className="h-4 w-4 text-indigo-400" />
                      <h3 className="text-zinc-500 text-xs font-bold uppercase tracking-wider">
                        Materiais Utilizados (Lançamento)
                      </h3>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                      {MATERIAIS_LANCAMENTO.map((item) => (
                        <div
                          key={item.key}
                          className="bg-zinc-950/80 border border-zinc-800 rounded-xl p-3 flex flex-col gap-1"
                        >
                          <span className="text-[11px] font-bold text-zinc-400">{item.label}</span>
                          <span className="text-lg font-black text-indigo-400 font-mono">
                            {os[item.key] ?? 0}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Coluna direita — Fotos e Mapa (2/5) */}
            <div className="lg:col-span-2 space-y-5">
              {/* Galeria de Fotos */}
              <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <ImageIcon className="h-4 w-4 text-cyan-400" />
                  <h3 className="text-zinc-500 text-xs font-bold uppercase tracking-wider">Fotos Comprobatórias</h3>
                </div>

                {os.fotos.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-8 gap-2">
                    <ImageIcon className="h-8 w-8 text-zinc-700" />
                    <p className="text-zinc-500 text-sm font-medium">Nenhuma foto registrada.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    {os.fotos.map((foto) => (
                      <button
                        key={foto.id}
                        onClick={() => setLightboxUrl(foto.url_foto)}
                        className="relative aspect-square rounded-lg bg-zinc-950 border border-zinc-800 overflow-hidden group cursor-pointer"
                      >
                        <img
                          src={foto.url_foto}
                          alt={foto.categoria}
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                          crossOrigin="anonymous"
                        />
                        <div className="absolute bottom-0 left-0 right-0 bg-black/70 px-2 py-1.5 text-[10px] font-bold text-center text-zinc-300 capitalize">
                          {FOTO_LABELS[foto.categoria] || foto.categoria.replace('_', ' ')}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Mapas */}
              <OSLocalizacoesMap
                localizacoes={os.localizacoes}
                accent="cyan"
                externalLinkLabel="Abrir no Google Maps"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Lightbox de Foto (fullscreen overlay) */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 bg-black/90 backdrop-blur-sm z-50 flex items-center justify-center p-8 cursor-pointer"
          onClick={() => setLightboxUrl(null)}
        >
          <img
            src={lightboxUrl}
            alt="Foto ampliada"
            className="max-w-full max-h-full rounded-lg object-contain shadow-2xl"
          />
          <button
            className="absolute top-6 right-6 text-white/70 hover:text-white font-bold text-2xl transition-colors"
            onClick={() => setLightboxUrl(null)}
          >
            ✕
          </button>
        </div>
      )}
    </>
  )
}
