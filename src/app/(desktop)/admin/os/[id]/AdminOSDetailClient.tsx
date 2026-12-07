'use client'

import { useRef, useState, useMemo } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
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
  Edit3,
  Save,
  X,
  AlertTriangle,
  Check,
  RefreshCw,
  RotateCcw,
  Package,
} from 'lucide-react'
import type { AdminOSDetail } from './page'
import { extrairParLocalizacoes, LOCALIZACAO_LABELS, type OSLocalizacao } from '@/lib/localizacoes'
import { OSLocalizacoesMap } from '@/components/desktop/OSLocalizacoesMap'
import {
  MATERIAIS_LANCAMENTO,
  TIPO_SERVICO_OPTIONS,
  getTipoServicoBadgeClasses,
  getTipoServicoLabel,
  isTipoLancamento,
  isTipoTrecho,
  normalizarTipoServico,
} from '@/lib/servicos'

interface Props {
  osInitial: AdminOSDetail
  tecnicos: { id: string; nome: string }[]
  empresas: { id: string; nome: string }[]
}

interface StagedPhoto {
  file: File
  previewUrl: string
}

interface SlotConfig {
  categoria: string
  label: string
  descricao: string
}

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

const STATUS_STYLES: Record<string, { label: string; classes: string }> = {
  aberta: { label: 'Aberta', classes: 'bg-zinc-700/40 text-zinc-300 border-zinc-600/40' },
  em_andamento: { label: 'Em Andamento', classes: 'bg-amber-500/10 text-amber-400 border-amber-500/20' },
  pendente: { label: 'Pendente', classes: 'bg-orange-500/10 text-orange-400 border-orange-500/20' },
  concluida: { label: 'Concluída', classes: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' },
}

// Retorna os slots fixos e obrigatórios de fotos com base no tipo de serviço
function getRequiredSlots(tipoServico: string): SlotConfig[] {
  const norm = normalizarTipoServico(tipoServico)
  if (norm === 'rompimento' || norm === 'lancamento') {
    const acao = norm === 'lancamento' ? 'lançamento' : 'rompimento'
    return [
      { categoria: 'cabo_inicial', label: 'Cabo Inicial', descricao: `Ponto inicial do trecho de ${acao}` },
      { categoria: 'cabo_final', label: 'Cabo Final', descricao: `Ponto final do trecho de ${acao}` },
    ]
  }
  if (norm === 'padronizacao_caixa') {
    return [
      { categoria: 'antes', label: 'Antes', descricao: 'Foto da caixa antes da padronização' },
      { categoria: 'depois', label: 'Depois', descricao: 'Foto da caixa depois da padronização' },
    ]
  }
  if (norm === 'abertura_ceo' || norm === 'validacao') {
    return [
      { categoria: 'poste', label: 'Poste', descricao: 'Foto geral do poste de ancoragem' },
      { categoria: 'caixa_fechada', label: 'Caixa Fechada', descricao: 'Foto da caixa lacrada com identificação' },
      { categoria: 'contexto', label: 'Potência da Caixa', descricao: 'Medição no Power Meter' },
    ]
  }
  // Padrão: Abertura de CTO (4 fotos)
  return [
    { categoria: 'poste', label: 'Poste', descricao: 'Foto geral do poste' },
    { categoria: 'caixa_aberta', label: 'Caixa Aberta', descricao: 'Distribuição interna e fusões' },
    { categoria: 'caixa_fechada', label: 'Caixa Fechada', descricao: 'Foto da caixa lacrada com identificação' },
    { categoria: 'contexto', label: 'Potência da Caixa', descricao: 'Medição no Power Meter' },
  ]
}

function compressImage(file: File, maxWidth = 1280, maxHeight = 1280, quality = 0.8): Promise<File> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.readAsDataURL(file)
    reader.onload = (event) => {
      const img = new Image()
      img.src = event.target?.result as string
      img.onload = () => {
        const canvas = document.createElement('canvas')
        let width = img.width
        let height = img.height

        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width)
            width = maxWidth
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height)
            height = maxHeight
          }
        }

        canvas.width = width
        canvas.height = height

        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(file)
          return
        }

        ctx.drawImage(img, 0, 0, width, height)
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve(file)
              return
            }
            const compressedFile = new File([blob], file.name, {
              type: 'image/jpeg',
              lastModified: Date.now(),
            })
            resolve(compressedFile)
          },
          'image/jpeg',
          quality
        )
      }
      img.onerror = (err) => reject(err)
    }
    reader.onerror = (err) => reject(err)
  })
}

export default function AdminOSDetailClient({ osInitial, tecnicos, empresas }: Props) {
  const router = useRouter()
  const supabase = createClient()
  const printRef = useRef<HTMLDivElement>(null)

  const [os, setOs] = useState<AdminOSDetail>(osInitial)
  const [isEditing, setIsEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  const initialPar = extrairParLocalizacoes(os.localizacoes, os.lat, os.lng, os.tipo_servico)

  // Estado dos campos em edição
  const [formData, setFormData] = useState({
    os_numero: os.os_numero || '',
    cto_numero: os.cto_numero || '',
    tipo_servico: normalizarTipoServico(os.tipo_servico),
    endereco: os.endereco || '',
    bairro: os.bairro || '',
    regiao: os.regiao || '',
    lat: initialPar.inicial ? String(initialPar.inicial.lat) : '',
    lng: initialPar.inicial ? String(initialPar.inicial.lng) : '',
    lat_final: initialPar.final ? String(initialPar.final.lat) : '',
    lng_final: initialPar.final ? String(initialPar.final.lng) : '',
    status: os.status,
    metros_cabo_utilizados: os.metros_cabo_utilizados != null ? String(os.metros_cabo_utilizados) : '',
    potencia: os.potencia != null ? String(os.potencia) : '',
    observacoes: os.observacoes || '',
    tecnico_id: os.tecnico_id || '',
    empresa_id: os.empresa_id || '',
    created_at: os.created_at ? new Date(os.created_at).toISOString().slice(0, 16) : '',
    closed_at: os.closed_at ? new Date(os.closed_at).toISOString().slice(0, 16) : '',
    cor_capilar_alimentacao: os.cor_capilar_alimentacao || '',
    bap: os.bap != null ? String(os.bap) : '0',
    parafuso_j: os.parafuso_j != null ? String(os.parafuso_j) : '0',
    alca_pre_moldada: os.alca_pre_moldada != null ? String(os.alca_pre_moldada) : '0',
    olhal: os.olhal != null ? String(os.olhal) : '0',
    dieletrico: os.dieletrico != null ? String(os.dieletrico) : '0',
    fecho_dentado: os.fecho_dentado != null ? String(os.fecho_dentado) : '0',
    fita_aco: os.fita_aco != null ? String(os.fita_aco) : '0',
  })

  // Fotos substituídas em memória (staged) durante a edição
  const [stagedPhotos, setStagedPhotos] = useState<Record<string, StagedPhoto>>({})

  const statusInfo = STATUS_STYLES[os.status] || STATUS_STYLES.aberta

  // Slots obrigatórios calculados dinamicamente com base no tipo de serviço selecionado
  const activeSlots = useMemo(() => {
    return getRequiredSlots(formData.tipo_servico)
  }, [formData.tipo_servico])

  // Entrar no modo edição
  function handleStartEdit() {
    const par = extrairParLocalizacoes(os.localizacoes, os.lat, os.lng, os.tipo_servico)
    setFormData({
      os_numero: os.os_numero || '',
      cto_numero: os.cto_numero || '',
      tipo_servico: normalizarTipoServico(os.tipo_servico),
      endereco: os.endereco || '',
      bairro: os.bairro || '',
      regiao: os.regiao || '',
      lat: par.inicial ? String(par.inicial.lat) : '',
      lng: par.inicial ? String(par.inicial.lng) : '',
      lat_final: par.final ? String(par.final.lat) : '',
      lng_final: par.final ? String(par.final.lng) : '',
      status: os.status,
      metros_cabo_utilizados: os.metros_cabo_utilizados != null ? String(os.metros_cabo_utilizados) : '',
      potencia: os.potencia != null ? String(os.potencia) : '',
      observacoes: os.observacoes || '',
      tecnico_id: os.tecnico_id || '',
      empresa_id: os.empresa_id || '',
      created_at: os.created_at ? new Date(os.created_at).toISOString().slice(0, 16) : '',
      closed_at: os.closed_at ? new Date(os.closed_at).toISOString().slice(0, 16) : '',
      cor_capilar_alimentacao: os.cor_capilar_alimentacao || '',
      bap: os.bap != null ? String(os.bap) : '0',
      parafuso_j: os.parafuso_j != null ? String(os.parafuso_j) : '0',
      alca_pre_moldada: os.alca_pre_moldada != null ? String(os.alca_pre_moldada) : '0',
      olhal: os.olhal != null ? String(os.olhal) : '0',
      dieletrico: os.dieletrico != null ? String(os.dieletrico) : '0',
      fecho_dentado: os.fecho_dentado != null ? String(os.fecho_dentado) : '0',
      fita_aco: os.fita_aco != null ? String(os.fita_aco) : '0',
    })
    setStagedPhotos({})
    setIsEditing(true)
    setFeedback(null)
  }

  // Cancelar modo edição e descartar alterações locais
  function handleCancelEdit() {
    // Revoga URLs de preview para evitar vazamento de memória
    Object.values(stagedPhotos).forEach((p) => URL.revokeObjectURL(p.previewUrl))
    setStagedPhotos({})
    setIsEditing(false)
    setFeedback(null)
  }

  // Selecionar arquivo para substituir foto de uma categoria específica (apenas em memória)
  async function handleFileSelectedForSlot(categoria: string, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    try {
      const compressed = await compressImage(file)
      const previewUrl = URL.createObjectURL(compressed)

      setStagedPhotos((prev) => {
        // Se já havia um preview anterior staged para essa categoria, revoga a URL antiga
        if (prev[categoria]) {
          URL.revokeObjectURL(prev[categoria].previewUrl)
        }
        return {
          ...prev,
          [categoria]: {
            file: compressed,
            previewUrl,
          },
        }
      })
    } catch (err) {
      console.error('Erro ao processar imagem:', err)
      alert('Erro ao carregar e comprimir a imagem selecionada.')
    } finally {
      // Limpa o valor do input para permitir selecionar o mesmo arquivo se desejar
      e.target.value = ''
    }
  }

  // Desfazer substituição de uma foto específica
  function handleRevertSlotPhoto(categoria: string) {
    setStagedPhotos((prev) => {
      if (prev[categoria]) {
        URL.revokeObjectURL(prev[categoria].previewUrl)
      }
      const updated = { ...prev }
      delete updated[categoria]
      return updated
    })
  }

  // Salvar TODAS as alterações (dados cadastrais + upload das fotos substituídas) no Supabase
  async function handleSaveAll(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setFeedback(null)

    try {
      const latNumber = formData.lat.trim() !== '' ? parseFloat(formData.lat) : null
      const lngNumber = formData.lng.trim() !== '' ? parseFloat(formData.lng) : null
      const latFinalNumber = formData.lat_final.trim() !== '' ? parseFloat(formData.lat_final) : null
      const lngFinalNumber = formData.lng_final.trim() !== '' ? parseFloat(formData.lng_final) : null
      const metrosNumber = formData.metros_cabo_utilizados.trim() !== '' ? parseFloat(formData.metros_cabo_utilizados) : null
      const potenciaNumber = formData.potencia.trim() !== '' ? parseFloat(formData.potencia) : null
      const tipoNormalizado = normalizarTipoServico(formData.tipo_servico)
      const isTrechoEdit = isTipoTrecho(tipoNormalizado)
      const isLancamentoEdit = isTipoLancamento(tipoNormalizado)

      const updatedLocalizacoes: OSLocalizacao[] = []
      if (latNumber != null && lngNumber != null && !Number.isNaN(latNumber) && !Number.isNaN(lngNumber)) {
        updatedLocalizacoes.push({
          tipo: isTrechoEdit ? 'cabo_inicial' : 'principal',
          lat: latNumber,
          lng: lngNumber,
        })
      }
      if (isTrechoEdit && latFinalNumber != null && lngFinalNumber != null && !Number.isNaN(latFinalNumber) && !Number.isNaN(lngFinalNumber)) {
        updatedLocalizacoes.push({
          tipo: 'cabo_final',
          lat: latFinalNumber,
          lng: lngFinalNumber,
        })
      }

      // 1. Atualizar campos da Ordem de Serviço
      const payload: Record<string, any> = {
        os_numero: formData.os_numero.trim() || null,
        cto_numero: formData.cto_numero.trim() || null,
        tipo_servico: tipoNormalizado,
        endereco: formData.endereco.trim(),
        bairro: formData.bairro.trim(),
        regiao: formData.regiao.trim() || null,
        status: formData.status,
        metros_cabo_utilizados: metrosNumber,
        potencia: isTrechoEdit ? null : potenciaNumber,
        observacoes: formData.observacoes.trim() || null,
        tecnico_id: formData.tecnico_id || null,
        empresa_id: formData.empresa_id || null,
        cor_capilar_alimentacao: isTrechoEdit ? null : (formData.cor_capilar_alimentacao || null),
        bap: isLancamentoEdit ? Math.max(0, parseInt(formData.bap || '0', 10) || 0) : null,
        parafuso_j: isLancamentoEdit ? Math.max(0, parseInt(formData.parafuso_j || '0', 10) || 0) : null,
        alca_pre_moldada: isLancamentoEdit ? Math.max(0, parseInt(formData.alca_pre_moldada || '0', 10) || 0) : null,
        olhal: isLancamentoEdit ? Math.max(0, parseInt(formData.olhal || '0', 10) || 0) : null,
        dieletrico: isLancamentoEdit ? Math.max(0, parseInt(formData.dieletrico || '0', 10) || 0) : null,
        fecho_dentado: isLancamentoEdit ? Math.max(0, parseInt(formData.fecho_dentado || '0', 10) || 0) : null,
        fita_aco: isLancamentoEdit ? Math.max(0, parseInt(formData.fita_aco || '0', 10) || 0) : null,
      }

      if (formData.created_at) {
        payload.created_at = new Date(formData.created_at).toISOString()
      }
      if (formData.closed_at) {
        payload.closed_at = new Date(formData.closed_at).toISOString()
      } else {
        payload.closed_at = null
      }

      let { error: osUpdateError } = await supabase
        .from('ordens_servico')
        .update(payload)
        .eq('id', os.id)

      if (osUpdateError && (osUpdateError.message?.toLowerCase().includes('bairro') || osUpdateError.message?.toLowerCase().includes('regiao') || osUpdateError.message?.includes('42703'))) {
        console.warn('Coluna bairro/regiao não encontrada no Supabase, tentando update sem elas:', osUpdateError.message)
        const payloadSemExtra = { ...payload }
        delete payloadSemExtra.bairro
        delete payloadSemExtra.regiao
        const retry = await supabase
          .from('ordens_servico')
          .update(payloadSemExtra)
          .eq('id', os.id)
        osUpdateError = retry.error
      }

      if (osUpdateError) throw osUpdateError

      // 1b. Atualizar localizações na tabela `os_localizacoes`
      const { error: delLocErr } = await supabase
        .from('os_localizacoes')
        .delete()
        .eq('os_id', os.id)

      if (delLocErr) throw delLocErr

      if (updatedLocalizacoes.length > 0) {
        const { error: insLocErr } = await supabase
          .from('os_localizacoes')
          .insert(
            updatedLocalizacoes.map((loc) => ({
              os_id: os.id,
              tipo: loc.tipo,
              lat: loc.lat,
              lng: loc.lng,
            }))
          )
        if (insLocErr) throw insLocErr
      }

      // 2. Fazer upload e persistir fotos que foram substituídas
      const updatedFotos = [...os.fotos]
      const categoriesToUpload = Object.keys(stagedPhotos)

      for (const categoria of categoriesToUpload) {
        const staged = stagedPhotos[categoria]
        if (!staged) continue

        const fileExt = staged.file.name.split('.').pop() || 'jpg'
        const fileName = `${os.id}/${categoria}_${Date.now()}.${fileExt}`

        // Upload no bucket do Supabase Storage
        const { error: uploadError } = await supabase.storage
          .from('os-fotos')
          .upload(fileName, staged.file, {
            cacheControl: '3600',
            upsert: true,
          })

        if (uploadError) {
          throw new Error(`Erro no upload da foto (${categoria}): ${uploadError.message}`)
        }

        // Obter URL pública
        const { data: { publicUrl } } = supabase.storage
          .from('os-fotos')
          .getPublicUrl(fileName)

        // Verificar se já existia registro dessa categoria no banco
        const existingFoto = updatedFotos.find((f) => f.categoria === categoria)

        if (existingFoto) {
          // Atualiza a URL da foto existente no banco
          const { error: updateFotoErr } = await supabase
            .from('os_fotos')
            .update({ url_foto: publicUrl })
            .eq('id', existingFoto.id)

          if (updateFotoErr) throw updateFotoErr
          existingFoto.url_foto = publicUrl
        } else {
          // Insere novo registro para a categoria
          const { data: inserted, error: insertFotoErr } = await supabase
            .from('os_fotos')
            .insert({
              os_id: os.id,
              url_foto: publicUrl,
              categoria: categoria,
            })
            .select()
            .single()

          if (insertFotoErr) throw insertFotoErr
          if (inserted) {
            updatedFotos.push(inserted)
          }
        }
      }

      // 3. Atualizar estado local
      const selectedTecnico = tecnicos.find((t) => t.id === formData.tecnico_id)
      const selectedEmpresa = empresas.find((e) => e.id === formData.empresa_id)

      setOs((prev) => ({
        ...prev,
        ...payload,
        lat: latNumber,
        lng: lngNumber,
        localizacoes: updatedLocalizacoes,
        tecnico: selectedTecnico ? { id: selectedTecnico.id, nome: selectedTecnico.nome } : null,
        empresa: selectedEmpresa ? { id: selectedEmpresa.id, nome: selectedEmpresa.nome } : null,
        fotos: updatedFotos,
      }))

      // Limpar staged photos
      Object.values(stagedPhotos).forEach((p) => URL.revokeObjectURL(p.previewUrl))
      setStagedPhotos({})
      setIsEditing(false)
      setFeedback({ type: 'success', message: 'Alterações e fotos salvas com sucesso no banco de dados!' })
      router.refresh()
    } catch (err: any) {
      console.error('Erro ao salvar alterações:', err)
      setFeedback({ type: 'error', message: err.message || 'Erro ao persistir dados no banco de dados.' })
    } finally {
      setSaving(false)
    }
  }

  // Exportar PDF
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
      pdf.save(`ADMIN_OS_${os.os_numero || os.cto_numero || os.id.slice(0, 8)}.pdf`)
    } catch (err) {
      console.error('Erro ao exportar PDF:', err)
      alert('Erro ao gerar o PDF.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <>
      <div className="space-y-6">
        {/* Banner de Feedback */}
        {feedback && (
          <div
            className={`flex items-center justify-between p-4 rounded-xl text-sm font-medium border ${feedback.type === 'success'
                ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-400'
                : 'bg-red-950/30 border-red-500/40 text-red-400'
              }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === 'success' ? <Check className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
              <span>{feedback.message}</span>
            </div>
            <button onClick={() => setFeedback(null)} className="text-zinc-500 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Header com navegação e ações */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <Link
            href="/admin/os"
            className="inline-flex items-center gap-2 text-zinc-400 hover:text-white font-bold text-sm bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-2 transition-all hover:bg-zinc-800/60 self-start"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Voltar para Lista</span>
          </Link>

          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center text-xs font-bold uppercase tracking-wider px-3 py-1.5 rounded-full border ${statusInfo.classes}`}
            >
              {statusInfo.label}
            </span>

            {!isEditing ? (
              <>
                <button
                  onClick={handleStartEdit}
                  className="inline-flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-sm px-4 py-2 rounded-xl transition-all active:scale-[0.98] cursor-pointer shadow-lg shadow-amber-500/10"
                >
                  <Edit3 className="h-4 w-4" />
                  <span>Editar</span>
                </button>

                <button
                  onClick={handleExportPDF}
                  disabled={exporting}
                  className="inline-flex items-center gap-2 bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-sm px-4 py-2 rounded-xl transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer"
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
              </>
            ) : (
              <button
                type="button"
                onClick={handleCancelEdit}
                className="inline-flex items-center gap-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-bold text-sm px-4 py-2 rounded-xl transition-all cursor-pointer"
              >
                <X className="h-4 w-4" />
                <span>Cancelar Edição</span>
              </button>
            )}
          </div>
        </div>

        {/* MODO EDIÇÃO (ATIVADO APENAS APÓS CLICAR EM "EDITAR") */}
        {isEditing ? (
          <form onSubmit={handleSaveAll} className="space-y-6">
            <div className="bg-zinc-900 border border-amber-500/30 rounded-2xl p-6 space-y-8 shadow-xl">
              {/* Cabeçalho do Modo Edição */}
              <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
                <div className="flex items-center gap-2">
                  <Edit3 className="h-5 w-5 text-amber-400" />
                  <h3 className="text-lg font-black text-white">Editar Ordem de Serviço</h3>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-zinc-400 font-medium hidden sm:inline">
                    As alterações só serão gravadas ao clicar em &quot;Salvar Alterações&quot;
                  </span>
                  <span className="text-xs font-bold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-3 py-1 rounded-full uppercase">
                    Admin
                  </span>
                </div>
              </div>

              {/* Seção 1: Dados Cadastrais */}
              <div className="space-y-4">
                <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Informações Gerais</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {/* Número da OS */}
                  <div className="space-y-1.5">
                    <label className="text-zinc-400 text-xs font-bold uppercase tracking-wider block">Número da O.S.</label>
                    <input
                      type="text"
                      value={formData.os_numero}
                      onChange={(e) => setFormData({ ...formData, os_numero: e.target.value })}
                      placeholder="Ex: OS-12345"
                      className="w-full h-11 px-3.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium"
                    />
                  </div>

                  {/* Número da CTO/CEO */}
                  <div className="space-y-1.5">
                    <label className="text-zinc-400 text-xs font-bold uppercase tracking-wider block">CTO / CEO</label>
                    <input
                      type="text"
                      value={formData.cto_numero}
                      onChange={(e) => setFormData({ ...formData, cto_numero: e.target.value })}
                      placeholder="Ex: CTO-04"
                      className="w-full h-11 px-3.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium"
                    />
                  </div>

                  {/* Tipo de Serviço */}
                  <div className="space-y-1.5">
                    <label className="text-zinc-400 text-xs font-bold uppercase tracking-wider block">Tipo de Serviço</label>
                    <select
                      value={formData.tipo_servico}
                      onChange={(e) => setFormData({ ...formData, tipo_servico: normalizarTipoServico(e.target.value) })}
                      className="w-full h-11 px-3.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium"
                    >
                      {TIPO_SERVICO_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.emojiLabel}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Status */}
                  <div className="space-y-1.5">
                    <label className="text-zinc-400 text-xs font-bold uppercase tracking-wider block">Status</label>
                    <select
                      value={formData.status}
                      onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                      className="w-full h-11 px-3.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium"
                    >
                      <option value="aberta">Aberta</option>
                      <option value="em_andamento">Em Andamento</option>
                      <option value="pendente">Pendente</option>
                      <option value="concluida">Concluída</option>
                    </select>
                  </div>

                  {/* Técnico Responsável */}
                  <div className="space-y-1.5">
                    <label className="text-zinc-400 text-xs font-bold uppercase tracking-wider block">Técnico Responsável</label>
                    <select
                      value={formData.tecnico_id}
                      onChange={(e) => setFormData({ ...formData, tecnico_id: e.target.value })}
                      className="w-full h-11 px-3.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium"
                    >
                      <option value="">Nenhum técnico vinculado</option>
                      {tecnicos.map((tec) => (
                        <option key={tec.id} value={tec.id}>
                          {tec.nome}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Empresa / Provedor */}
                  <div className="space-y-1.5">
                    <label className="text-zinc-400 text-xs font-bold uppercase tracking-wider block">Empresa / Provedor</label>
                    <select
                      value={formData.empresa_id}
                      onChange={(e) => setFormData({ ...formData, empresa_id: e.target.value })}
                      className="w-full h-11 px-3.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium"
                    >
                      <option value="">Nenhum provedor vinculado</option>
                      {empresas.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.nome}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Potência (dBm) — oculta para Rompimento e Lançamento */}
                  {!isTipoTrecho(formData.tipo_servico) && (
                    <div className="space-y-1.5">
                      <label className="text-zinc-400 text-xs font-bold uppercase tracking-wider block">Potência Aferida (dBm)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={formData.potencia}
                        onChange={(e) => setFormData({ ...formData, potencia: e.target.value })}
                        placeholder="Ex: -19.45"
                        className="w-full h-11 px-3.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium"
                      />
                    </div>
                  )}

                  {/* Cor do Capilar de Alimentação — oculta para Rompimento e Lançamento */}
                  {!isTipoTrecho(formData.tipo_servico) && (
                    <div className="space-y-1.5">
                      <label className="text-zinc-400 text-xs font-bold uppercase tracking-wider block">Cor do Capilar de Alimentação</label>
                      <select
                        value={formData.cor_capilar_alimentacao}
                        onChange={(e) => setFormData({ ...formData, cor_capilar_alimentacao: e.target.value })}
                        className="w-full h-11 px-3.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium"
                      >
                        <option value="">Nenhum / Selecione a cor...</option>
                        <option value="verde">🟢 Verde</option>
                        <option value="amarelo">🟡 Amarelo</option>
                        <option value="branco">⚪ Branco</option>
                        <option value="azul">🔵 Azul</option>
                        <option value="vermelho">🔴 Vermelho</option>
                        <option value="violeta">🟣 Violeta</option>
                        <option value="marrom">🟤 Marrom</option>
                        <option value="rosa">🩷 Rosa</option>
                        <option value="preto">⚫ Preto</option>
                        <option value="cinza">🔘 Cinza</option>
                        <option value="laranja">🟠 Laranja</option>
                        <option value="aqua">🩵 Aqua</option>
                      </select>
                    </div>
                  )}

                  {/* Metros de Cabo */}
                  <div className="space-y-1.5">
                    <label className="text-zinc-400 text-xs font-bold uppercase tracking-wider block">Metros de Cabo Utilizados</label>
                    <input
                      type="number"
                      step="0.1"
                      value={formData.metros_cabo_utilizados}
                      onChange={(e) => setFormData({ ...formData, metros_cabo_utilizados: e.target.value })}
                      placeholder="Ex: 85"
                      className="w-full h-11 px-3.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium"
                    />
                  </div>

                  {/* Data de Criação */}
                  <div className="space-y-1.5">
                    <label className="text-zinc-400 text-xs font-bold uppercase tracking-wider block">Data de Criação</label>
                    <input
                      type="datetime-local"
                      value={formData.created_at}
                      onChange={(e) => setFormData({ ...formData, created_at: e.target.value })}
                      className="w-full h-11 px-3.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium [color-scheme:dark]"
                    />
                  </div>

                  {/* Data de Fechamento */}
                  <div className="space-y-1.5">
                    <label className="text-zinc-400 text-xs font-bold uppercase tracking-wider block">Data de Finalização</label>
                    <input
                      type="datetime-local"
                      value={formData.closed_at}
                      onChange={(e) => setFormData({ ...formData, closed_at: e.target.value })}
                      className="w-full h-11 px-3.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium [color-scheme:dark]"
                    />
                  </div>

                  {/* Latitude */}
                  <div className="space-y-1.5">
                    <label className="text-zinc-400 text-xs font-bold uppercase tracking-wider block">
                      {isTipoTrecho(formData.tipo_servico) ? 'Latitude Inicial (GPS)' : 'Latitude (GPS)'}
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={formData.lat}
                      onChange={(e) => setFormData({ ...formData, lat: e.target.value })}
                      placeholder="Ex: -23.550520"
                      className="w-full h-11 px-3.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-mono"
                    />
                  </div>

                  {/* Longitude */}
                  <div className="space-y-1.5">
                    <label className="text-zinc-400 text-xs font-bold uppercase tracking-wider block">
                      {isTipoTrecho(formData.tipo_servico) ? 'Longitude Inicial (GPS)' : 'Longitude (GPS)'}
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={formData.lng}
                      onChange={(e) => setFormData({ ...formData, lng: e.target.value })}
                      placeholder="Ex: -46.633308"
                      className="w-full h-11 px-3.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-mono"
                    />
                  </div>

                  {isTipoTrecho(formData.tipo_servico) && (
                    <>
                      {/* Latitude Final */}
                      <div className="space-y-1.5">
                        <label className="text-zinc-400 text-xs font-bold uppercase tracking-wider block">Latitude Final (GPS)</label>
                        <input
                          type="number"
                          step="any"
                          value={formData.lat_final}
                          onChange={(e) => setFormData({ ...formData, lat_final: e.target.value })}
                          placeholder="Ex: -23.551520"
                          className="w-full h-11 px-3.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-mono"
                        />
                      </div>

                      {/* Longitude Final */}
                      <div className="space-y-1.5">
                        <label className="text-zinc-400 text-xs font-bold uppercase tracking-wider block">Longitude Final (GPS)</label>
                        <input
                          type="number"
                          step="any"
                          value={formData.lng_final}
                          onChange={(e) => setFormData({ ...formData, lng_final: e.target.value })}
                          placeholder="Ex: -46.634308"
                          className="w-full h-11 px-3.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-mono"
                        />
                      </div>
                    </>
                  )}

                  {/* Endereço Completo */}
                  <div className="space-y-1.5 md:col-span-2 lg:col-span-2">
                    <label className="text-zinc-400 text-xs font-bold uppercase tracking-wider block">Endereço Completo *</label>
                    <input
                      type="text"
                      required
                      value={formData.endereco}
                      onChange={(e) => setFormData({ ...formData, endereco: e.target.value })}
                      placeholder="Rua, Número"
                      className="w-full h-11 px-3.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium"
                    />
                  </div>

                  {/* Bairro */}
                  <div className="space-y-1.5 md:col-span-1 lg:col-span-1">
                    <label className="text-zinc-400 text-xs font-bold uppercase tracking-wider block">Bairro *</label>
                    <input
                      type="text"
                      required
                      value={formData.bairro}
                      onChange={(e) => setFormData({ ...formData, bairro: e.target.value })}
                      placeholder="Bairro"
                      className="w-full h-11 px-3.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium"
                    />
                  </div>

                  {/* Região */}
                  <div className="space-y-1.5 md:col-span-1 lg:col-span-1">
                    <label className="text-zinc-400 text-xs font-bold uppercase tracking-wider block">Região</label>
                    <input
                      type="text"
                      value={formData.regiao}
                      onChange={(e) => setFormData({ ...formData, regiao: e.target.value })}
                      placeholder="Ex: Região Sul"
                      className="w-full h-11 px-3.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium"
                    />
                  </div>

                  {/* Materiais Utilizados (Lançamento) */}
                  {isTipoLancamento(formData.tipo_servico) && (
                    <div className="space-y-3 md:col-span-2 lg:col-span-3 border-t border-zinc-800 pt-4">
                      <label className="text-zinc-400 text-xs font-bold uppercase tracking-wider flex items-center gap-2">
                        <Package className="h-4 w-4 text-indigo-400" />
                        <span>Materiais Utilizados — Lançamento (Inteiros)</span>
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                        {MATERIAIS_LANCAMENTO.map((item) => (
                          <div key={item.key} className="space-y-1">
                            <label className="text-[11px] font-bold text-zinc-400 block">{item.label}</label>
                            <input
                              type="number"
                              min={0}
                              step={1}
                              value={formData[item.key]}
                              onChange={(e) =>
                                setFormData({ ...formData, [item.key]: e.target.value.replace(/\D/g, '') })
                              }
                              className="w-full h-10 px-3 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-zinc-100 font-mono focus:outline-none focus:ring-1 focus:ring-indigo-500"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Observações */}
                  <div className="space-y-1.5 md:col-span-2 lg:col-span-3">
                    <label className="text-zinc-400 text-xs font-bold uppercase tracking-wider block">Observações Técnicas</label>
                    <textarea
                      rows={3}
                      value={formData.observacoes}
                      onChange={(e) => setFormData({ ...formData, observacoes: e.target.value })}
                      placeholder="Detalhes ou anotações adicionais..."
                      className="w-full p-3.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium"
                    />
                  </div>
                </div>
              </div>

              {/* Seção 2: Substituição de Fotos por Slot Fixo */}
              <div className="space-y-4 border-t border-zinc-800 pt-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-wider">
                      Substituição de Fotos do Serviço ({activeSlots.length} slots permitidos para {getTipoServicoLabel(formData.tipo_servico)})
                    </h4>
                    <p className="text-zinc-500 text-xs mt-0.5">
                      As fotos são estritamente vinculadas aos slots do serviço. Clique em &quot;Substituir&quot; para escolher uma nova imagem.
                    </p>
                  </div>
                  {Object.keys(stagedPhotos).length > 0 && (
                    <span className="text-xs font-bold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 rounded-full self-start sm:self-auto">
                      {Object.keys(stagedPhotos).length} foto(s) alterada(s)
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {activeSlots.map((slot) => {
                    const originalFoto = os.fotos.find((f) => f.categoria === slot.categoria)
                    const staged = stagedPhotos[slot.categoria]
                    const displayUrl = staged ? staged.previewUrl : originalFoto?.url_foto

                    return (
                      <div
                        key={slot.categoria}
                        className={`bg-zinc-950 border rounded-xl p-3.5 space-y-3 flex flex-col justify-between ${staged
                            ? 'border-amber-500/60 ring-1 ring-amber-500/30 shadow-lg shadow-amber-500/5'
                            : 'border-zinc-800'
                          }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <span className="text-xs font-bold text-zinc-200">{slot.label}</span>
                            {staged ? (
                              <span className="text-[9px] font-bold uppercase tracking-wider text-amber-400 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded">
                                Substituída
                              </span>
                            ) : originalFoto ? (
                              <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded">
                                Atual
                              </span>
                            ) : (
                              <span className="text-[9px] font-bold uppercase tracking-wider text-zinc-500 bg-zinc-800 px-1.5 py-0.5 rounded">
                                Vazio
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-zinc-500 truncate" title={slot.descricao}>
                            {slot.descricao}
                          </p>
                        </div>

                        {/* Visualizador de Imagem do Slot */}
                        <div className="relative aspect-video rounded-lg bg-zinc-900 border border-zinc-800 overflow-hidden flex items-center justify-center">
                          {displayUrl ? (
                            <img
                              src={displayUrl}
                              alt={slot.label}
                              className="h-full w-full object-cover"
                              crossOrigin="anonymous"
                            />
                          ) : (
                            <div className="flex flex-col items-center justify-center text-zinc-600 gap-1">
                              <ImageIcon className="h-6 w-6" />
                              <span className="text-[10px] font-medium">Sem imagem</span>
                            </div>
                          )}
                        </div>

                        {/* Ações do Slot */}
                        <div className="flex items-center gap-2 pt-1">
                          <label className="flex-1 inline-flex items-center justify-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-xs py-2 px-3 rounded-lg transition-all cursor-pointer">
                            <RefreshCw className="h-3.5 w-3.5 text-amber-400" />
                            <span>{staged ? 'Trocar Nova' : 'Substituir'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => handleFileSelectedForSlot(slot.categoria, e)}
                            />
                          </label>

                          {staged && (
                            <button
                              type="button"
                              onClick={() => handleRevertSlotPhoto(slot.categoria)}
                              title="Desfazer alteração desta foto"
                              className="p-2 bg-zinc-800 hover:bg-red-950/40 text-zinc-400 hover:text-red-400 border border-zinc-700/50 hover:border-red-500/30 rounded-lg transition-all cursor-pointer"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Botões de Ação do Formulário */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="px-5 py-2.5 rounded-xl border border-zinc-800 hover:bg-zinc-800 text-zinc-300 font-bold text-sm transition-all cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-sm px-6 py-2.5 rounded-xl transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer shadow-lg shadow-amber-500/20"
                >
                  {saving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Salvando Alterações...</span>
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" />
                      <span>Salvar Alterações</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        ) : null}

        {/* MODO LEITURA / VISUALIZAÇÃO PURA (Capturável para PDF) */}
        {!isEditing && (
          <div ref={printRef} className="space-y-6">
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
                      <p className="text-zinc-500 text-xs font-bold uppercase tracking-wider">CTO / CEO</p>
                      <p className="text-xl font-black text-amber-400 mt-1">{os.cto_numero ? `${os.cto_numero}` : '—'}</p>
                    </div>
                  </div>

                  <div className="border-t border-zinc-800 pt-4 grid grid-cols-2 gap-4">
                    {/* Técnico */}
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-zinc-800 rounded-lg shrink-0">
                        <User className="h-4 w-4 text-amber-400" />
                      </div>
                      <div>
                        <p className="text-zinc-500 text-[11px] font-bold uppercase tracking-wider">Técnico</p>
                        <p className="text-zinc-200 font-semibold text-sm">{os.tecnico?.nome || 'Sem técnico'}</p>
                      </div>
                    </div>

                    {/* Empresa / Provedor */}
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-zinc-800 rounded-lg shrink-0">
                        <Building2 className="h-4 w-4 text-amber-400" />
                      </div>
                      <div>
                        <p className="text-zinc-500 text-[11px] font-bold uppercase tracking-wider">Provedor</p>
                        <p className="text-zinc-200 font-semibold text-sm">{os.empresa?.nome || 'N/A'}</p>
                      </div>
                    </div>

                    {/* Data de Criação */}
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-zinc-800 rounded-lg shrink-0">
                        <Calendar className="h-4 w-4 text-amber-400" />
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

                    {/* Potência Aferida */}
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
                    <MapPin className="h-4 w-4 text-amber-400" />
                    <h3 className="text-zinc-500 text-xs font-bold uppercase tracking-wider">Endereço</h3>
                  </div>
                  <p className="text-zinc-200 font-medium">{os.endereco}{os.bairro ? ` - ${os.bairro}` : ''}</p>
                  {os.regiao && (
                    <p className="text-zinc-400 text-xs">
                      Região: <span className="text-amber-400 font-semibold">{os.regiao}</span>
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
                      <Wrench className="h-4 w-4 text-amber-400" />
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
                      <MessageSquare className="h-4 w-4 text-amber-400" />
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
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <ImageIcon className="h-4 w-4 text-amber-400" />
                      <h3 className="text-zinc-500 text-xs font-bold uppercase tracking-wider">Fotos Comprobatórias</h3>
                    </div>
                    <span className="text-xs text-zinc-500 font-bold">{os.fotos.length} fotos</span>
                  </div>

                  {os.fotos.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-8 gap-2 border border-dashed border-zinc-800 rounded-xl">
                      <ImageIcon className="h-8 w-8 text-zinc-700" />
                      <p className="text-zinc-500 text-sm font-medium">Nenhuma foto anexada.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3">
                      {os.fotos.map((foto) => (
                        <div
                          key={foto.id}
                          onClick={() => setLightboxUrl(foto.url_foto)}
                          className="relative aspect-square rounded-xl bg-zinc-950 border border-zinc-800 overflow-hidden group cursor-pointer"
                        >
                          <img
                            src={foto.url_foto}
                            alt={foto.categoria}
                            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                            crossOrigin="anonymous"
                          />
                          <div className="absolute bottom-0 left-0 right-0 bg-black/80 px-2 py-1.5 text-[10px] font-bold text-center text-zinc-300 capitalize pointer-events-none">
                            {FOTO_LABELS[foto.categoria] || foto.categoria.replace('_', ' ')}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Mapas Google Maps */}
                <OSLocalizacoesMap
                  localizacoes={os.localizacoes}
                  accent="amber"
                  externalLinkLabel="Abrir no Google Maps Externo"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Lightbox de Foto */}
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
