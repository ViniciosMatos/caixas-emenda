'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter, useParams } from 'next/navigation'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { createClient } from '@/utils/supabase/client'
import { MapPin, Calendar, CheckCircle, AlertTriangle, ArrowLeft, Loader2 } from 'lucide-react'

interface OSDetails {
  id: string
  cto_numero: string
  os_numero: string
  endereco: string
  bairro?: string | null
  lat: number | null
  lng: number | null
  status: 'aberta' | 'em_andamento' | 'pendente' | 'concluida'
  metros_cabo_utilizados: number | null
  observacoes: string | null
  created_at: string
  closed_at: string | null
  empresas: {
    nome: string
  }
}

interface OSFoto {
  id: string
  url_foto: string
  categoria: string
}

export default function DetalhesOS() {
  const router = useRouter()
  const params = useParams()
  const osId = params.id as string

  const supabase = createClient()

  // State
  const [os, setOs] = useState<OSDetails | null>(null)
  const [fotos, setFotos] = useState<OSFoto[]>([])
  const [loading, setLoading] = useState(true)
  const [updating, setUpdating] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  // Edit fields
  const [metrosCabo, setMetrosCabo] = useState('')
  const [observations, setObservations] = useState('')

  useEffect(() => {
    if (!osId) return

    async function loadOSDetails() {
      try {
        setLoading(true)
        setErrorMsg(null)

        // 1. Buscar os detalhes da O.S. (com a empresa relacionada)
        const { data, error } = await supabase
          .from('ordens_servico')
          .select('*, empresas(nome)')
          .eq('id', osId)
          .single()

        if (error || !data) {
          setErrorMsg('Não foi possível carregar os detalhes desta Ordem de Serviço.')
          return
        }

        setOs(data as unknown as OSDetails)
        setMetrosCabo(data.metros_cabo_utilizados != null ? String(data.metros_cabo_utilizados) : '')
        setObservations(data.observacoes || '')

        // 2. Buscar fotos
        const { data: fotosData, error: fotosError } = await supabase
          .from('os_fotos')
          .select('id, url_foto, categoria')
          .eq('os_id', osId)

        if (!fotosError && fotosData) {
          setFotos(fotosData)
        }
      } catch (err: any) {
        setErrorMsg(err.message || 'Erro inesperado.')
      } finally {
        setLoading(false)
      }
    }

    loadOSDetails()
  }, [osId])

  async function handleUpdateOS(statusParaSalvar?: 'em_andamento' | 'concluida') {
    if (!os) return
    setErrorMsg(null)
    setSuccessMsg(null)
    setUpdating(true)

    const finalStatus = statusParaSalvar || os.status
    const isConcluindo = finalStatus === 'concluida'

    try {
      const updatePayload: any = {
        metros_cabo_utilizados: metrosCabo ? parseFloat(metrosCabo) : 0,
        observacoes: observations || null,
        status: finalStatus,
      }

      if (isConcluindo) {
        updatePayload.closed_at = new Date().toISOString()
      }

      const { error } = await supabase
        .from('ordens_servico')
        .update(updatePayload)
        .eq('id', os.id)
        .select()
        .single()

      if (error) {
        throw new Error(error.message)
      }

      setOs((prev) => prev ? { ...prev, ...updatePayload } : null)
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
        <Link href="/tecnico" className="inline-flex items-center gap-1 text-zinc-400 hover:text-white font-bold text-sm bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-1.5 active:scale-95">
          <ArrowLeft className="h-4 w-4" />
          <span>Voltar</span>
        </Link>
        <div className="p-6 bg-zinc-900/30 border border-zinc-850 rounded-2xl text-center text-zinc-500">
          <AlertTriangle className="h-8 w-8 mx-auto text-amber-500 mb-2" />
          <p className="text-sm">Ordem de Serviço não encontrada.</p>
        </div>
      </div>
    )
  }

  const isFinalizada = os.status === 'concluida'

  return (
    <div className="space-y-6">
      {/* Header com botão voltar */}
      <div className="flex items-center justify-between">
        <Link
          href="/tecnico"
          className="inline-flex items-center gap-1 text-zinc-400 hover:text-white font-bold text-sm bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-1.5 active:scale-95 transition-all"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Voltar</span>
        </Link>
        <span className={`text-xs font-black uppercase tracking-wider px-3 py-1 rounded-full ${
          isFinalizada
            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
            : os.status === 'em_andamento'
            ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
            : 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20'
        }`}>
          {os.status === 'concluida' ? 'Concluída' : os.status === 'em_andamento' ? 'Em Andamento' : 'Aberta'}
        </span>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 p-4 bg-red-950/20 border border-red-500/35 rounded-xl text-red-400 text-sm">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2 p-4 bg-emerald-950/20 border border-emerald-500/35 rounded-xl text-emerald-400 text-sm font-semibold">
          <CheckCircle className="h-5 w-5 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Info Card */}
      <Card className="bg-zinc-900 border-zinc-800/80">
        <CardContent className="p-4 space-y-4">
          <div>
            <h2 className="text-zinc-500 text-xs font-bold uppercase tracking-wider">Ordem de Serviço</h2>
            <p className="text-2xl font-black text-white">OS #{os.os_numero}</p>
          </div>

          <div className="border-t border-zinc-850 pt-3">
            <h3 className="text-zinc-500 text-xs font-bold uppercase tracking-wider">Número da CTO</h3>
            <p className="text-lg font-bold text-cyan-400">CTO {os.cto_numero}</p>
          </div>

          <div className="border-t border-zinc-850 pt-3">
            <h3 className="text-zinc-500 text-xs font-bold uppercase tracking-wider">Provedor</h3>
            <p className="text-zinc-200 font-semibold">{os.empresas?.nome || 'Nenhum'}</p>
          </div>

          <div className="border-t border-zinc-850 pt-3 space-y-1">
            <h3 className="text-zinc-500 text-xs font-bold uppercase tracking-wider">Endereço</h3>
            <div className="flex items-start gap-1.5 text-zinc-300 text-sm">
              <MapPin className="h-4.5 w-4.5 text-cyan-500 shrink-0 mt-0.5" />
              <span>{os.endereco}{os.bairro ? ` - ${os.bairro}` : ''}</span>
            </div>
          </div>

          {os.lat && os.lng && (
            <div className="border-t border-zinc-850 pt-3 flex gap-4 text-xs font-mono text-zinc-500">
              <div>LAT: {os.lat.toFixed(6)}</div>
              <div>LNG: {os.lng.toFixed(6)}</div>
            </div>
          )}

          <div className="border-t border-zinc-850 pt-3 text-xs text-zinc-500 flex items-center gap-1.5">
            <Calendar className="h-4 w-4" />
            <span>Criado em {new Date(os.created_at).toLocaleString('pt-BR')}</span>
          </div>

          {os.closed_at && (
            <div className="border-t border-zinc-850 pt-3 text-xs text-emerald-500 flex items-center gap-1.5 font-semibold">
              <CheckCircle className="h-4 w-4" />
              <span>Finalizado em {new Date(os.closed_at).toLocaleString('pt-BR')}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Editor/Form Card */}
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
              disabled={isFinalizada || updating}
              placeholder="Ex: 150 ou 75.5"
              className="h-12 bg-zinc-950 border-zinc-800 text-zinc-100 placeholder:text-zinc-600 font-medium disabled:opacity-50"
            />
            <p className="text-[11px] text-zinc-500">Informe a metragem de cabo utilizada na instalação.</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="observacoes" className="text-sm font-bold text-zinc-300">
              Observações do Serviço
            </Label>
            <textarea
              id="observacoes"
              value={observations}
              onChange={(e) => setObservations(e.target.value)}
              disabled={isFinalizada || updating}
              placeholder="Qualquer detalhe extra sobre a instalação"
              rows={2}
              className="flex w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-zinc-100 placeholder:text-zinc-650 text-sm focus:outline-none focus:ring-1 focus:ring-cyan-500 font-medium disabled:opacity-50"
            />
          </div>

          {!isFinalizada && (
            <Button
              type="button"
              onClick={() => handleUpdateOS()}
              disabled={updating}
              className="w-full h-11 bg-zinc-800 hover:bg-zinc-750 text-zinc-200 border border-zinc-750 text-sm font-bold active:scale-[0.98]"
            >
              {updating ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Salvar Alterações'}
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Visualizador de Fotos registradas */}
      {fotos.length > 0 && (
        <Card className="bg-zinc-900 border-zinc-800/80">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-sm font-extrabold uppercase tracking-wider text-zinc-400">
              Fotos Comprovadas
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 grid grid-cols-3 gap-2">
            {fotos.map((foto) => (
              <div key={foto.id} className="relative aspect-square rounded-lg bg-zinc-950 border border-zinc-800 overflow-hidden group">
                <img src={foto.url_foto} alt={foto.categoria} className="h-full w-full object-cover" />
                <div className="absolute bottom-0 left-0 right-0 bg-black/75 px-1 py-0.5 text-[8px] font-bold text-center text-zinc-400 capitalize truncate">
                  {foto.categoria === 'contexto' ? 'potência da caixa' : foto.categoria.replace('_', ' ')}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Botões de Ação Final (Mudar status para Concluir) */}
      {!isFinalizada && (
        <div className="space-y-2">
          {os.status === 'aberta' && (
            <Button
              type="button"
              onClick={() => handleUpdateOS('em_andamento')}
              disabled={updating}
              className="w-full h-12 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-xl active:scale-[0.98]"
            >
              Iniciar Instalação (Em Andamento)
            </Button>
          )}
          
          <Button
            type="button"
            onClick={() => handleUpdateOS('concluida')}
            disabled={updating}
            className="w-full h-14 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-base rounded-2xl active:scale-[0.98] shadow-lg shadow-emerald-900/35"
          >
            {updating ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin mr-2" />
                Finalizando O.S...
              </>
            ) : (
              'Concluir Instalação (Finalizar O.S.)'
            )}
          </Button>
        </div>
      )}
    </div>
  )
}
