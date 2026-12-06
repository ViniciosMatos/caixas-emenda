'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter, useParams } from 'next/navigation'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import {
  MapPin,
  Calendar,
  CheckCircle,
  AlertTriangle,
  ArrowLeft,
  Loader2,
  ExternalLink,
  Wrench,
  Zap,
  Building2,
  MessageSquare,
  ImageIcon,
  X,
  Package,
} from 'lucide-react'
import { getTecnicoOSDetail, updateTecnicoOS, type TecnicoOSDetail } from '@/app/(mobile)/tecnico/tecnico-actions'
import { db } from '@/lib/offlineDB'
import { LOCALIZACAO_LABELS, normalizarLocalizacoes } from '@/lib/localizacoes'
import {
  MATERIAIS_LANCAMENTO,
  extractMateriaisFromRecord,
  getTipoServicoBadgeClasses,
  getTipoServicoLabel,
  isTipoLancamento,
  isTipoTrecho,
} from '@/lib/servicos'

const FOTO_LABELS: Record<string, string> = {
  poste: 'Poste',
  caixa_aberta: 'Caixa Aberta',
  caixa_fechada: 'Caixa Fechada',
  contexto: 'Potência da Caixa',
  cabo_inicial: 'Cabo Inicial',
  cabo_final: 'Cabo Final',
  antes: 'Antes do Serviço',
  depois: 'Depois do Serviço',
}

export default function DetalhesOS() {
  const router = useRouter()
  const params = useParams()
  const osId = params?.id as string

  // State
  const [os, setOs] = useState<TecnicoOSDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [updating, setUpdating] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)
  const [isOfflineRecord, setIsOfflineRecord] = useState(false)

  // Edit fields
  const [metrosCabo, setMetrosCabo] = useState('')
  const [observations, setObservations] = useState('')

  useEffect(() => {
    if (!osId) return

    async function loadData() {
      try {
        setLoading(true)
        setErrorMsg(null)

        // 1. Tenta carregar do servidor via Server Action
        const serverData = await getTecnicoOSDetail(osId)

        if (serverData) {
          setOs(serverData)
          setMetrosCabo(serverData.metros_cabo_utilizados != null ? String(serverData.metros_cabo_utilizados) : '')
          setObservations(serverData.observacoes || '')
          setIsOfflineRecord(false)
          return
        }

        // 2. Fallback: Se não encontrou no servidor (ou estava offline), busca no IndexedDB local
        try {
          const pendente = await db.ordens_pendentes.where('localId').equals(osId).first()
          if (pendente) {
            const fotosFormatadas = (pendente.fotos || []).map((f, idx) => ({
              id: `offline-${idx}`,
              url_foto: f.base64,
              categoria: f.categoria,
            }))

            const localizacoes = normalizarLocalizacoes(
              pendente.localizacoes,
              pendente.dados_os.lat,
              pendente.dados_os.lng,
              pendente.dados_os.tipo_servico
            )

            const osLocal: TecnicoOSDetail = {
              id: pendente.localId,
              tipo_servico: pendente.dados_os.tipo_servico || 'abertura_cto',
              cto_numero: pendente.dados_os.cto_numero || null,
              os_numero: pendente.dados_os.os_numero || 'Pendente',
              endereco: pendente.dados_os.endereco,
              bairro: pendente.dados_os.bairro || null,
              lat: localizacoes[0]?.lat ?? pendente.dados_os.lat ?? null,
              lng: localizacoes[0]?.lng ?? pendente.dados_os.lng ?? null,
              status: 'concluida',
              metros_cabo_utilizados: pendente.dados_os.metros_cabo_utilizados || null,
              potencia: pendente.dados_os.potencia || null,
              observacoes: pendente.dados_os.observacoes || null,
              cor_capilar_alimentacao: pendente.dados_os.cor_capilar_alimentacao || null,
              regiao: pendente.dados_os.regiao || null,
              ...extractMateriaisFromRecord(pendente.dados_os),
              created_at: pendente.created_at,
              closed_at: pendente.created_at,
              empresa: { id: pendente.dados_os.empresa_id, nome: 'Gravado no dispositivo' },
              fotos: fotosFormatadas,
              localizacoes,
            }

            setOs(osLocal)
            setMetrosCabo(osLocal.metros_cabo_utilizados != null ? String(osLocal.metros_cabo_utilizados) : '')
            setObservations(osLocal.observacoes || '')
            setIsOfflineRecord(true)
            return
          }
        } catch (idbErr) {
          console.warn('Erro ao verificar IndexedDB:', idbErr)
        }

        setErrorMsg('Ordem de Serviço não encontrada.')
      } catch (err: any) {
        console.error('Erro ao carregar detalhes da OS:', err)
        setErrorMsg(err.message || 'Erro inesperado ao abrir a Ordem de Serviço.')
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [osId])

  async function handleUpdateOS(statusParaSalvar?: 'em_andamento' | 'concluida') {
    if (!os) return
    setErrorMsg(null)
    setSuccessMsg(null)
    setUpdating(true)

    const finalStatus = statusParaSalvar || os.status
    const isConcluindo = finalStatus === 'concluida'

    try {
      const res = await updateTecnicoOS(os.id, {
        metros_cabo_utilizados: metrosCabo ? parseFloat(metrosCabo) : null,
        observacoes: observations || null,
        status: finalStatus,
      })

      if (!res.success) {
        throw new Error(res.error || 'Erro ao atualizar dados.')
      }

      setOs((prev) =>
        prev
          ? {
              ...prev,
              metros_cabo_utilizados: metrosCabo ? parseFloat(metrosCabo) : null,
              observacoes: observations || null,
              status: finalStatus,
              closed_at: isConcluindo ? new Date().toISOString() : prev.closed_at,
            }
          : null
      )

      setSuccessMsg(isConcluindo ? 'Ordem de Serviço CONCLUÍDA com sucesso!' : 'Alterações salvas com sucesso!')

      if (isConcluindo) {
        setTimeout(() => {
          router.push('/tecnico')
          router.refresh()
        }, 1500)
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Erro ao atualizar dados.')
    } finally {
      setUpdating(false)
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <Loader2 className="h-10 w-10 animate-spin text-cyan-400" />
        <p className="text-zinc-400 text-sm font-semibold">Carregando detalhes do serviço...</p>
      </div>
    )
  }

  if (!os) {
    return (
      <div className="space-y-4">
        <Link
          href="/tecnico"
          className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-white font-bold text-sm bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2 active:scale-95"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Voltar ao Início</span>
        </Link>
        <div className="p-8 bg-zinc-900/40 border border-zinc-800 rounded-2xl text-center space-y-3">
          <AlertTriangle className="h-9 w-9 mx-auto text-amber-500" />
          <h3 className="text-base font-bold text-zinc-200">Ordem de Serviço Não Encontrada</h3>
          <p className="text-xs text-zinc-500 max-w-sm mx-auto">
            {errorMsg || 'Não foi possível encontrar as informações desta O.S. Verifique sua conexão com a internet.'}
          </p>
        </div>
      </div>
    )
  }

  const isFinalizada = os.status === 'concluida'
  const tipoInfo = {
    label: getTipoServicoLabel(os.tipo_servico),
    classes: getTipoServicoBadgeClasses(os.tipo_servico),
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header com botão voltar e status */}
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/tecnico"
          className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-white font-bold text-sm bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2 active:scale-95 transition-all shadow-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Voltar</span>
        </Link>

        <div className="flex items-center gap-2">
          {isOfflineRecord && (
            <span className="text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/30">
              Salvo no Celular
            </span>
          )}
          <span
            className={`text-xs font-black uppercase tracking-wider px-3 py-1 rounded-full border ${
              isFinalizada
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                : os.status === 'em_andamento'
                ? 'bg-amber-500/10 text-amber-400 border-amber-500/25'
                : 'bg-cyan-500/10 text-cyan-400 border-cyan-500/25'
            }`}
          >
            {isFinalizada ? 'Concluída' : os.status === 'em_andamento' ? 'Em Andamento' : 'Aberta'}
          </span>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2.5 p-4 bg-red-950/20 border border-red-500/35 rounded-xl text-red-400 text-sm">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2.5 p-4 bg-emerald-950/20 border border-emerald-500/35 rounded-xl text-emerald-400 text-sm font-semibold">
          <CheckCircle className="h-5 w-5 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Card Principal: Identificação do Serviço */}
      <Card className="bg-zinc-900 border-zinc-800/80 shadow-md">
        <CardContent className="p-4 space-y-4">
          {/* Número da OS e Tipo de Serviço */}
          <div className="flex items-start justify-between gap-2 border-b border-zinc-800 pb-3">
            <div>
              <p className="text-zinc-500 text-[11px] font-bold uppercase tracking-wider">Ordem de Serviço</p>
              <h2 className="text-2xl font-black text-white mt-0.5">OS #{os.os_numero || '—'}</h2>
            </div>
            <span className={`text-[11px] font-extrabold px-3 py-1 rounded-lg border ${tipoInfo.classes}`}>
              {tipoInfo.label}
            </span>
          </div>

          {/* CTO / CEO (Oculto se não houver, como em Padronização) */}
          {os.cto_numero && (
            <div className="border-b border-zinc-800 pb-3">
              <p className="text-zinc-500 text-[11px] font-bold uppercase tracking-wider">Identificação CTO / CEO</p>
              <p className="text-lg font-black text-cyan-400 mt-0.5">{os.cto_numero}</p>
            </div>
          )}

          {/* Provedor / Empresa e Região */}
          <div className="grid grid-cols-2 gap-3 border-b border-zinc-800 pb-3">
            <div>
              <p className="text-zinc-500 text-[11px] font-bold uppercase tracking-wider flex items-center gap-1">
                <Building2 className="h-3.5 w-3.5 text-zinc-400" />
                <span>Provedor</span>
              </p>
              <p className="text-sm font-bold text-zinc-100 mt-0.5">{os.empresa?.nome || 'Não vinculado'}</p>
            </div>

            {os.regiao && (
              <div>
                <p className="text-zinc-500 text-[11px] font-bold uppercase tracking-wider">Região</p>
                <p className="text-sm font-bold text-zinc-100 mt-0.5">{os.regiao}</p>
              </div>
            )}
          </div>

          {/* Endereço e Bairro */}
          <div className="border-b border-zinc-800 pb-3 space-y-1">
            <p className="text-zinc-500 text-[11px] font-bold uppercase tracking-wider flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-cyan-400" />
              <span>Endereço de Instalação</span>
            </p>
            <p className="text-sm font-medium text-zinc-200">
              {os.endereco}
              {os.bairro ? ` • Bairro ${os.bairro}` : ''}
            </p>
          </div>

          {/* GPS Coordenadas e Link Google Maps */}
          {os.localizacoes && os.localizacoes.length > 0 && (
            <div className="border-b border-zinc-800 pb-3 space-y-2.5">
              {os.localizacoes.map((loc) => (
                <div key={loc.id || loc.tipo} className="flex items-center justify-between gap-2">
                  <div>
                    {os.localizacoes.length > 1 && (
                      <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                        {LOCALIZACAO_LABELS[loc.tipo] || loc.tipo}
                      </p>
                    )}
                    <div className="text-xs font-mono text-zinc-400">
                      LAT: {loc.lat.toFixed(6)} • LNG: {loc.lng.toFixed(6)}
                    </div>
                  </div>
                  <a
                    href={`https://www.google.com/maps?q=${loc.lat},${loc.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-cyan-400 hover:text-cyan-300 font-bold bg-cyan-950/40 border border-cyan-800/40 px-2.5 py-1 rounded-lg shrink-0"
                  >
                    <span>Ver no Mapa</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              ))}
            </div>
          )}

          {/* Metragem e Potência (se informados) */}
          {(os.metros_cabo_utilizados != null || os.potencia != null) && (
            <div className="grid grid-cols-2 gap-3 border-b border-zinc-800 pb-3">
              {os.metros_cabo_utilizados != null && (
                <div>
                  <p className="text-zinc-500 text-[11px] font-bold uppercase tracking-wider flex items-center gap-1">
                    <Wrench className="h-3.5 w-3.5 text-zinc-400" />
                    <span>{isTipoTrecho(os.tipo_servico) ? 'Metragem do Trecho' : 'Cabo Utilizado'}</span>
                  </p>
                  <p className="text-sm font-bold text-zinc-200 mt-0.5">
                    {os.metros_cabo_utilizados} metros
                  </p>
                </div>
              )}

              {os.potencia != null && (
                <div>
                  <p className="text-zinc-500 text-[11px] font-bold uppercase tracking-wider flex items-center gap-1">
                    <Zap className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Potência</span>
                  </p>
                  <p className="text-sm font-bold text-emerald-400 mt-0.5">
                    {os.potencia} dBm
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Cor do Capilar (se informado) */}
          {os.cor_capilar_alimentacao && (
            <div className="border-b border-zinc-800 pb-3">
              <p className="text-zinc-500 text-[11px] font-bold uppercase tracking-wider">Cor do Capilar</p>
              <p className="text-sm font-bold text-zinc-200 mt-0.5 capitalize">
                {os.cor_capilar_alimentacao}
              </p>
            </div>
          )}

          {/* Materiais Utilizados (Lançamento) */}
          {isTipoLancamento(os.tipo_servico) && (
            <div className="border-b border-zinc-800 pb-3 space-y-2">
              <p className="text-zinc-500 text-[11px] font-bold uppercase tracking-wider flex items-center gap-1">
                <Package className="h-3.5 w-3.5 text-indigo-400" />
                <span>Materiais Utilizados</span>
              </p>
              <div className="grid grid-cols-2 gap-2">
                {MATERIAIS_LANCAMENTO.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between bg-zinc-950/60 border border-zinc-800 rounded-lg px-2.5 py-1.5"
                  >
                    <span className="text-xs text-zinc-400 font-medium">{item.label}</span>
                    <span className="text-xs font-black text-indigo-300 font-mono">
                      {os[item.key] ?? 0}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Observações */}
          {os.observacoes && (
            <div className="border-b border-zinc-800 pb-3 space-y-1">
              <p className="text-zinc-500 text-[11px] font-bold uppercase tracking-wider flex items-center gap-1">
                <MessageSquare className="h-3.5 w-3.5 text-zinc-400" />
                <span>Observações do Serviço</span>
              </p>
              <p className="text-xs text-zinc-300 font-medium whitespace-pre-wrap bg-zinc-950/60 p-2.5 rounded-lg border border-zinc-800">
                {os.observacoes}
              </p>
            </div>
          )}

          {/* Datas */}
          <div className="pt-1 flex flex-col gap-1.5 text-xs text-zinc-500">
            <div className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-zinc-400" />
              <span>Criado em: {new Date(os.created_at).toLocaleString('pt-BR')}</span>
            </div>
            {os.closed_at && (
              <div className="flex items-center gap-1.5 text-emerald-500/90 font-medium">
                <CheckCircle className="h-3.5 w-3.5" />
                <span>Finalizado em: {new Date(os.closed_at).toLocaleString('pt-BR')}</span>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Galeria de Fotos Comprovatórias */}
      <Card className="bg-zinc-900 border-zinc-800/80 shadow-md">
        <CardHeader className="p-4 pb-2">
          <CardTitle className="text-xs font-black uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
            <ImageIcon className="h-4 w-4 text-cyan-400" />
            <span>Fotos Comprobatórias ({os.fotos?.length || 0})</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-2">
          {(!os.fotos || os.fotos.length === 0) ? (
            <div className="p-6 text-center text-zinc-600 text-xs font-semibold">
              Nenhuma foto registrada nesta Ordem de Serviço.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {os.fotos.map((foto) => (
                <button
                  type="button"
                  key={foto.id}
                  onClick={() => setLightboxUrl(foto.url_foto)}
                  className="relative aspect-square rounded-xl bg-zinc-950 border border-zinc-800 overflow-hidden group active:scale-95 transition-all cursor-pointer text-left"
                >
                  <img
                    src={foto.url_foto}
                    alt={foto.categoria}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                    crossOrigin="anonymous"
                  />
                  <div className="absolute bottom-0 inset-x-0 bg-black/75 px-2 py-1 text-[9px] font-bold text-center text-zinc-200 capitalize truncate">
                    {FOTO_LABELS[foto.categoria] || foto.categoria.replace('_', ' ')}
                  </div>
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Editor se ainda não estiver finalizada */}
      {!isFinalizada && (
        <Card className="bg-zinc-900 border-zinc-800/80">
          <CardContent className="p-4 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="metros_cabo" className="text-sm font-bold text-zinc-300">
                Cabos Utilizados (Metros)
              </Label>
              <Input
                id="metros_cabo"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                value={metrosCabo}
                onChange={(e) => setMetrosCabo(e.target.value)}
                disabled={updating}
                placeholder="Ex: 150 ou 75.5"
                className="h-12 bg-zinc-950 border-zinc-800 text-zinc-100 placeholder:text-zinc-600 font-medium"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="observacoes" className="text-sm font-bold text-zinc-300">
                Observações do Serviço
              </Label>
              <textarea
                id="observacoes"
                value={observations}
                onChange={(e) => setObservations(e.target.value)}
                disabled={updating}
                placeholder="Observações complementares"
                rows={2}
                className="flex w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-zinc-100 placeholder:text-zinc-650 text-sm focus:outline-none focus:ring-1 focus:ring-cyan-500 font-medium"
              />
            </div>

            <Button
              type="button"
              onClick={() => handleUpdateOS()}
              disabled={updating}
              className="w-full h-11 bg-zinc-800 hover:bg-zinc-750 text-zinc-200 border border-zinc-750 text-sm font-bold active:scale-[0.98]"
            >
              {updating ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Salvar Alterações'}
            </Button>

            <Button
              type="button"
              onClick={() => handleUpdateOS('concluida')}
              disabled={updating}
              className="w-full h-13 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-base rounded-2xl active:scale-[0.98] shadow-lg shadow-emerald-900/35"
            >
              {updating ? <Loader2 className="h-5 w-5 animate-spin mr-2" /> : 'Concluir Instalação (Finalizar O.S.)'}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Lightbox para ampliar imagem */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 bg-black/90 backdrop-blur-md z-50 flex items-center justify-center p-4 cursor-pointer"
          onClick={() => setLightboxUrl(null)}
        >
          <img
            src={lightboxUrl}
            alt="Foto ampliada"
            className="max-w-full max-h-[90vh] rounded-xl object-contain shadow-2xl"
          />
          <button
            type="button"
            className="absolute top-5 right-5 p-2 bg-zinc-900/80 rounded-full text-white/80 hover:text-white"
            onClick={() => setLightboxUrl(null)}
          >
            <X className="h-6 w-6" />
          </button>
        </div>
      )}
    </div>
  )
}
