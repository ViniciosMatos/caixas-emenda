'use client'

import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { createClient } from '@/utils/supabase/client'
import { Camera, Loader2, CheckCircle2, AlertTriangle, ArrowLeft, WifiOff, Building2, Minus, Plus, Package } from 'lucide-react'
import { db, fileToBase64, type LocalizacaoOffline } from '@/lib/offlineDB'
import { useEmpresaAtiva } from '@/contexts/EmpresaAtivaContext'
import { GpsLocationPicker } from '@/components/mobile/GpsLocationPicker'
import { createTecnicoOS, registerTecnicoOSFoto, type EmpresaRegiao } from '@/app/(mobile)/tecnico/tecnico-actions'
import {
  buildValueFromTemplate,
  formatTemplateExample,
  parseTemplateTokens,
  parseValueWithTemplate,
  resolveEffectiveTemplate,
  templateUsesSigla,
  validateTemplateInputs,
} from '@/lib/padraoCaixa'
import {
  MATERIAIS_LANCAMENTO,
  TIPO_SERVICO_OPTIONS,
  createDefaultMateriaisFormState,
  isTipoCeo as checkIsCeo,
  isTipoCto as checkIsCto,
  isTipoLancamento as checkIsLancamento,
  isTipoPadronizacao as checkIsPadronizacao,
  isTipoRompimento as checkIsRompimento,
  isTipoTrecho as checkIsTrecho,
  isTipoValidacao as checkIsValidacao,
  normalizarTipoServico,
  type MaterialLancamentoKey,
  type TipoServicoDB,
} from '@/lib/servicos'

interface PhotoState {
  file: File | null
  preview: string | null
  uploading: boolean
  url: string | null
}

// IndexedDB Helper for draft persistence
const DB_NAME = 'NovaOS_DraftDB';
const STORE_NAME = 'drafts';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') {
      reject('Not in browser');
      return;
    }
    const request = window.indexedDB.open(DB_NAME, 1);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = (e: any) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
  });
}

async function saveDraft(key: string, value: any) {
  try {
    const db = await openDB();
    return new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.put(value, key);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.error('Error saving draft to IndexedDB:', err);
  }
}

async function getDraft(key: string): Promise<any> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.error('Error reading draft from IndexedDB:', err);
    return null;
  }
}

async function clearDraft(key: string) {
  try {
    const db = await openDB();
    return new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.delete(key);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.error('Error clearing draft from IndexedDB:', err);
  }
}

function generateUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

function compressImage(file: File, maxWidth = 1280, maxHeight = 1280, quality = 0.8): Promise<File> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(file);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve(file);
              return;
            }
            const compressedFile = new File([blob], file.name, {
              type: 'image/jpeg',
              lastModified: Date.now(),
            });
            resolve(compressedFile);
          },
          'image/jpeg',
          quality
        );
      };
      img.onerror = (err) => reject(err);
    };
    reader.onerror = (err) => reject(err);
  });
}

function PhotoCaptureField({
  id,
  label,
  alt,
  state,
  buttonLabel,
  withBorder = true,
  onChange,
}: {
  id: string
  label: string
  alt: string
  state: PhotoState
  buttonLabel: string
  withBorder?: boolean
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void
}) {
  return (
    <div className={withBorder ? 'space-y-2 border-b border-zinc-800 pb-4' : 'space-y-2'}>
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <Label className="text-sm font-bold text-zinc-300 leading-snug">{label}</Label>
        {state.preview && (
          <span className="text-[10px] text-emerald-400 font-bold uppercase shrink-0">Processada</span>
        )}
      </div>
      <div className="flex gap-3 items-center min-w-0">
        <div className="relative h-16 w-16 min-[380px]:h-20 min-[380px]:w-20 shrink-0 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-center overflow-hidden">
          {state.preview ? (
            <img src={state.preview} alt={alt} className="h-full w-full object-cover" />
          ) : (
            <Camera className="h-6 w-6 text-zinc-700" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <Button
            type="button"
            onClick={() => document.getElementById(id)?.click()}
            className="w-full h-auto min-h-11 py-2.5 px-3 bg-zinc-800 hover:bg-zinc-750 text-zinc-300 text-xs font-bold rounded-xl border border-zinc-750 active:scale-[0.98] transition-all whitespace-normal text-center leading-tight"
          >
            {state.uploading ? (
              <Loader2 className="h-4 w-4 animate-spin mr-1.5 shrink-0" />
            ) : (
              <Camera className="h-4 w-4 mr-1.5 shrink-0" />
            )}
            <span>{buttonLabel}</span>
          </Button>
          <input
            id={id}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={onChange}
            className="hidden"
          />
        </div>
      </div>
    </div>
  )
}

export default function NovaOS() {
  const router = useRouter()
  const supabase = createClient()

  // Empresa ativa vinda do contexto global (selecionada no header)
  const { empresaAtiva } = useEmpresaAtiva()

  // Configurações isoladas da empresa ativa
  const ctoTemplate = resolveEffectiveTemplate(
    empresaAtiva?.cto_template,
    empresaAtiva?.cto_padrao_ativo,
    '{N}-{N}-CTO-{N}'
  )
  const ceoTemplate = resolveEffectiveTemplate(
    empresaAtiva?.ceo_template,
    empresaAtiva?.ceo_padrao_ativo,
    `{SIGLA}-{N}-{N}${empresaAtiva?.ceo_sufixo || '-CD-1x16'}`
  )
  const regioesDisponiveis = empresaAtiva?.regioes ?? []
  const regioesCeo = regioesDisponiveis.filter((r) => Boolean(r.sigla_ceo))

  // Form Fields — empresaId agora é derivado do contexto, não de estado local
  const [ctoNumero, setCtoNumero] = useState('')
  const [slotNums, setSlotNums] = useState<string[]>([])
  const [selectedCeoRegiaoId, setSelectedCeoRegiaoId] = useState<string>('')

  const [endereco, setEndereco] = useState('')
  const [bairro, setBairro] = useState('')
  const [lat, setLat] = useState<number | null>(null)
  const [lng, setLng] = useState<number | null>(null)
  const [latFinal, setLatFinal] = useState<number | null>(null)
  const [lngFinal, setLngFinal] = useState<number | null>(null)
  const [metrosCabo, setMetrosCabo] = useState('')
  const [potencia, setPotencia] = useState('')
  const [corCapilar, setCorCapilar] = useState('')
  const [observations, setObservations] = useState('')
  const [regiao, setRegiao] = useState<string>('')
  const [materiais, setMateriais] = useState<Record<MaterialLancamentoKey, string>>(createDefaultMateriaisFormState)
  const [tipoServico, setTipoServico] = useState<TipoServicoDB>('abertura_cto')

  // Helpers de verificação do tipo de serviço
  const isRompimento = checkIsRompimento(tipoServico)
  const isLancamento = checkIsLancamento(tipoServico)
  const isTrecho = checkIsTrecho(tipoServico)
  const isCeo = checkIsCeo(tipoServico)
  const isValidacao = checkIsValidacao(tipoServico)
  const isCto = checkIsCto(tipoServico)
  const isPadronizacao = checkIsPadronizacao(tipoServico)

  const activeTemplate = isCeo ? ceoTemplate : ctoTemplate
  const activeUsesSigla = templateUsesSigla(activeTemplate)
  const usaBotaoRegiaoCeo = isCeo && Boolean(ceoTemplate) && templateUsesSigla(ceoTemplate) && regioesCeo.length > 0
  const selectedCeoRegiao = regioesCeo.find((r) => r.id === selectedCeoRegiaoId) || regioesCeo[0] || null
  const regiaoSelecionadaObj = regioesDisponiveis.find((r) => r.nome === regiao) || null
  const activeSigla = usaBotaoRegiaoCeo
    ? (selectedCeoRegiao?.sigla_ceo || '')
    : (regiaoSelecionadaObj?.sigla_ceo || selectedCeoRegiao?.sigla_ceo || '')
  const prevEmpresaIdRef = React.useRef<string>('')

  // GPS Accuracy
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null)
  const [gpsAccuracyFinal, setGpsAccuracyFinal] = useState<number | null>(null)

  // Imagens obrigatórias
  const [fotoPoste, setFotoPoste] = useState<PhotoState>({ file: null, preview: null, uploading: false, url: null })
  const [fotoAberta, setFotoAberta] = useState<PhotoState>({ file: null, preview: null, uploading: false, url: null })
  const [fotoFechada, setFotoFechada] = useState<PhotoState>({ file: null, preview: null, uploading: false, url: null })
  const [fotoContexto, setFotoContexto] = useState<PhotoState>({ file: null, preview: null, uploading: false, url: null })
  // Imagens para Rompimento
  const [fotoCaboInicial, setFotoCaboInicial] = useState<PhotoState>({ file: null, preview: null, uploading: false, url: null })
  const [fotoCaboFinal, setFotoCaboFinal] = useState<PhotoState>({ file: null, preview: null, uploading: false, url: null })
  // Imagens para Padronização de Caixa
  const [fotoAntes, setFotoAntes] = useState<PhotoState>({ file: null, preview: null, uploading: false, url: null })
  const [fotoDepois, setFotoDepois] = useState<PhotoState>({ file: null, preview: null, uploading: false, url: null })

  // Status de submissão do formulário
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  function handleSelectCeoRegiao(reg: EmpresaRegiao) {
    setSelectedCeoRegiaoId(reg.id)
    if (activeTemplate) {
      setCtoNumero(buildValueFromTemplate(activeTemplate, slotNums, reg.sigla_ceo || ''))
    }
  }

  function updateTemplateSlot(index: number, rawVal: string) {
    const val = rawVal.replace(/\D/g, '')
    const nextNums = [...slotNums]
    nextNums[index] = val
    setSlotNums(nextNums)
    if (activeTemplate) {
      setCtoNumero(buildValueFromTemplate(activeTemplate, nextNums, activeSigla))
    }
  }

  function updateMaterial(key: MaterialLancamentoKey, rawVal: string) {
    const clean = rawVal.replace(/\D/g, '')
    setMateriais((prev) => ({ ...prev, [key]: clean === '' ? '' : String(parseInt(clean, 10)) }))
  }

  function stepMaterial(key: MaterialLancamentoKey, delta: number) {
    setMateriais((prev) => {
      const current = parseInt(prev[key] || '0', 10) || 0
      return { ...prev, [key]: String(Math.max(0, current + delta)) }
    })
  }

  // Limpa campos dependentes de empresa ao alternar entre provedores
  useEffect(() => {
    const currentId = empresaAtiva?.id || ''
    if (!currentId) return
    if (prevEmpresaIdRef.current && prevEmpresaIdRef.current !== currentId) {
      setRegiao('')
      setCtoNumero('')
      setSlotNums([])
      setSelectedCeoRegiaoId(regioesCeo[0]?.id || '')
    } else if (!selectedCeoRegiaoId && regioesCeo.length > 0) {
      setSelectedCeoRegiaoId(regioesCeo[0].id)
    }
    prevEmpresaIdRef.current = currentId
  }, [empresaAtiva?.id, regioesCeo, selectedCeoRegiaoId])

  // empresa_id vem do contexto EmpresaAtiva (selecionada no header pelo técnico).
  // O cache localStorage é mantido pelo próprio contexto — não precisa de useEffect aqui.
  const empresaId = empresaAtiva?.id ?? (typeof window !== 'undefined' ? localStorage.getItem('cached_empresa_id') : null) ?? ''

  // Load draft from IndexedDB on mount
  useEffect(() => {
    async function restoreDraft() {
      const draft = await getDraft('current_draft');
      if (draft) {
        if (draft.empresaId && empresaId && draft.empresaId !== empresaId) {
          return;
        }
        const restoredTipo = draft.tipoServico
          ? normalizarTipoServico(draft.tipoServico)
          : tipoServico
        if (draft.tipoServico) {
          setTipoServico(restoredTipo)
        }
        if (draft.selectedCeoRegiaoId) {
          setSelectedCeoRegiaoId(draft.selectedCeoRegiaoId)
        }
        if (Array.isArray(draft.slotNums)) {
          setSlotNums(draft.slotNums)
        }
        if (draft.ctoNumero) {
          setCtoNumero(draft.ctoNumero);
          const tpl = restoredTipo === 'abertura_ceo' ? ceoTemplate : ctoTemplate
          if (!Array.isArray(draft.slotNums) && tpl) {
            const parsed = parseValueWithTemplate(tpl, draft.ctoNumero)
            if (parsed) {
              setSlotNums(parsed.nums)
              if (parsed.sigla) {
                const matchedReg = regioesCeo.find((r) => r.sigla_ceo?.toUpperCase() === parsed.sigla?.toUpperCase())
                if (matchedReg) setSelectedCeoRegiaoId(matchedReg.id)
              }
            }
          }
        }
        if (draft.endereco) setEndereco(draft.endereco);
        if (draft.bairro) setBairro(draft.bairro);
        if (draft.lat !== undefined) setLat(draft.lat);
        if (draft.lng !== undefined) setLng(draft.lng);
        if (draft.latFinal !== undefined) setLatFinal(draft.latFinal);
        if (draft.lngFinal !== undefined) setLngFinal(draft.lngFinal);
        if (draft.metrosCabo) setMetrosCabo(draft.metrosCabo);
        if (draft.potencia !== undefined) setPotencia(draft.potencia);
        if (draft.corCapilar !== undefined) setCorCapilar(draft.corCapilar);
        if (draft.regiao !== undefined) setRegiao(draft.regiao);
        if (draft.observations) setObservations(draft.observations);
        if (draft.materiais && typeof draft.materiais === 'object') {
          setMateriais({ ...createDefaultMateriaisFormState(), ...draft.materiais });
        }
        if (draft.fotoPosteFile) setFotoPoste({ file: draft.fotoPosteFile, preview: URL.createObjectURL(draft.fotoPosteFile), uploading: false, url: null });
        if (draft.fotoAbertaFile) setFotoAberta({ file: draft.fotoAbertaFile, preview: URL.createObjectURL(draft.fotoAbertaFile), uploading: false, url: null });
        if (draft.fotoFechadaFile) setFotoFechada({ file: draft.fotoFechadaFile, preview: URL.createObjectURL(draft.fotoFechadaFile), uploading: false, url: null });
        if (draft.fotoContextoFile) setFotoContexto({ file: draft.fotoContextoFile, preview: URL.createObjectURL(draft.fotoContextoFile), uploading: false, url: null });
        if (draft.fotoCaboInicialFile) setFotoCaboInicial({ file: draft.fotoCaboInicialFile, preview: URL.createObjectURL(draft.fotoCaboInicialFile), uploading: false, url: null });
        if (draft.fotoCaboFinalFile) setFotoCaboFinal({ file: draft.fotoCaboFinalFile, preview: URL.createObjectURL(draft.fotoCaboFinalFile), uploading: false, url: null });
        if (draft.fotoAntesFile) setFotoAntes({ file: draft.fotoAntesFile, preview: URL.createObjectURL(draft.fotoAntesFile), uploading: false, url: null });
        if (draft.fotoDepoisFile) setFotoDepois({ file: draft.fotoDepoisFile, preview: URL.createObjectURL(draft.fotoDepoisFile), uploading: false, url: null });
      }
    }
    restoreDraft();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-save draft to IndexedDB when fields change
  useEffect(() => {
    const hasMateriaisChanged = Object.values(materiais).some((v) => v !== '0' && v !== '');
    if (!tipoServico && !ctoNumero && !endereco && !bairro && !lat && !lng && !latFinal && !lngFinal && !metrosCabo && !potencia && !corCapilar && !observations && !regiao && !hasMateriaisChanged && !fotoPoste.file && !fotoAberta.file && !fotoFechada.file && !fotoContexto.file && !fotoCaboInicial.file && !fotoCaboFinal.file && !fotoAntes.file && !fotoDepois.file) {
      return;
    }

    const draftData = {
      empresaId,
      tipoServico,
      selectedCeoRegiaoId,
      slotNums,
      ctoNumero,
      endereco,
      bairro,
      lat,
      lng,
      latFinal,
      lngFinal,
      metrosCabo,
      potencia,
      corCapilar,
      regiao,
      observations,
      materiais,
      fotoPosteFile: fotoPoste.file,
      fotoAbertaFile: fotoAberta.file,
      fotoFechadaFile: fotoFechada.file,
      fotoContextoFile: fotoContexto.file,
      fotoCaboInicialFile: fotoCaboInicial.file,
      fotoCaboFinalFile: fotoCaboFinal.file,
      fotoAntesFile: fotoAntes.file,
      fotoDepoisFile: fotoDepois.file,
    };

    saveDraft('current_draft', draftData);
  }, [empresaId, tipoServico, selectedCeoRegiaoId, slotNums, ctoNumero, endereco, bairro, lat, lng, latFinal, lngFinal, metrosCabo, potencia, corCapilar, regiao, observations, materiais, fotoPoste.file, fotoAberta.file, fotoFechada.file, fotoContexto.file, fotoCaboInicial.file, fotoCaboFinal.file, fotoAntes.file, fotoDepois.file]);

  // Compressão e preview da imagem
  async function handlePhotoChange(
    e: React.ChangeEvent<HTMLInputElement>,
    setPhotoState: React.Dispatch<React.SetStateAction<PhotoState>>
  ) {
    const file = e.target.files?.[0]
    if (!file) return

    setPhotoState((prev) => ({ ...prev, uploading: true }))

    try {
      const compressedFile = await compressImage(file, 1280, 1280, 0.8)
      const previewUrl = URL.createObjectURL(compressedFile)
      setPhotoState({
        file: compressedFile,
        preview: previewUrl,
        uploading: false,
        url: null,
      })
    } catch (error) {
      console.error('Erro ao processar imagem:', error)
      alert('Erro ao processar imagem.')
      setPhotoState((prev) => ({ ...prev, uploading: false }))
    }
  }

  // Função para fazer o upload da foto no Storage do Supabase
  async function uploadPhotoToStorage(file: File, osId: string, typeName: string): Promise<string> {
    const fileExt = file.name.split('.').pop() || 'jpg'
    const fileName = `${osId}/${typeName}_${Date.now()}.${fileExt}`

    // Bucket 'os-fotos' deve estar configurado no Supabase
    const { error } = await supabase.storage
      .from('os-fotos')
      .upload(fileName, file, {
        cacheControl: '3600',
        upsert: true
      })

    if (error) {
      throw new Error(`Erro no upload da foto ${typeName}: ${error.message}`)
    }

    // Obter URL pública do arquivo
    const { data: publicUrlData } = supabase.storage
      .from('os-fotos')
      .getPublicUrl(fileName)

    return publicUrlData.publicUrl
  }

  function resetForm() {
    setTipoServico('abertura_cto')
    setSelectedCeoRegiaoId(regioesCeo[0]?.id || '')
    setCtoNumero('')
    setSlotNums([])
    setEndereco('')
    setBairro('')
    setLat(null)
    setLng(null)
    setLatFinal(null)
    setLngFinal(null)
    setMetrosCabo('')
    setPotencia('')
    setCorCapilar('')
    setRegiao('')
    setObservations('')
    setMateriais(createDefaultMateriaisFormState())
    setGpsAccuracy(null)
    setGpsAccuracyFinal(null)
    setFotoPoste({ file: null, preview: null, uploading: false, url: null })
    setFotoAberta({ file: null, preview: null, uploading: false, url: null })
    setFotoFechada({ file: null, preview: null, uploading: false, url: null })
    setFotoContexto({ file: null, preview: null, uploading: false, url: null })
    setFotoCaboInicial({ file: null, preview: null, uploading: false, url: null })
    setFotoCaboFinal({ file: null, preview: null, uploading: false, url: null })
    setFotoAntes({ file: null, preview: null, uploading: false, url: null })
    setFotoDepois({ file: null, preview: null, uploading: false, url: null })
    setErrorMsg(null)
    setSuccessMsg(null)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErrorMsg(null)
    setSuccessMsg(null)

    // CTO/CEO obrigatória apenas para abertura e validação
    let finalCtoNumero = ctoNumero.trim()
    if (!isTrecho && !isPadronizacao) {
      if (activeTemplate) {
        if (activeUsesSigla && !activeSigla) {
          setErrorMsg('Selecione uma região com sigla configurada para montar o código.')
          return
        }
        const check = validateTemplateInputs(activeTemplate, slotNums, activeSigla)
        if (!check.valid) {
          setErrorMsg(
            `Preencha todos os números no padrão ${formatTemplateExample(activeTemplate, activeSigla || 'SIGLA')}.`
          )
          return
        }
        finalCtoNumero = check.value
      } else if (!finalCtoNumero) {
        setErrorMsg(
          isCeo
            ? 'Informe o número ou identificação da CEO (obrigatório).'
            : 'Informe o número ou identificação da CTO (obrigatório).'
        )
        return
      }
    } else if (isTrecho && activeTemplate) {
      if (slotNums.some((v) => v.trim().length > 0)) {
        finalCtoNumero = buildValueFromTemplate(activeTemplate, slotNums, activeSigla)
      }
    }

    if (!endereco.trim()) {
      setErrorMsg('Preencha o endereço de instalação.')
      return
    }

    if (!bairro.trim()) {
      setErrorMsg('Preencha o bairro de instalação (obrigatório).')
      return
    }

    if (!empresaId) {
      setErrorMsg('Erro: conta sem empresa vinculada. Abra o app online uma vez para sincronizar.')
      return
    }

    if (lat == null || lng == null) {
      setErrorMsg(
        isTrecho
          ? 'É obrigatório capturar a localização inicial do cabo por GPS.'
          : 'É obrigatório capturar a geolocalização por GPS.'
      )
      return
    }

    if (isTrecho && (latFinal == null || lngFinal == null)) {
      setErrorMsg(`Para ${isLancamento ? 'lançamento' : 'rompimento'}, é obrigatório capturar a localização final do cabo por GPS.`)
      return
    }

    // Metragem obrigatória apenas para CTO, Rompimento e Lançamento (não para CEO, Validação nem Padronização)
    if (!isCeo && !isValidacao && !isPadronizacao) {
      if (!metrosCabo || parseFloat(metrosCabo) < 0) {
        setErrorMsg('Informe a metragem de cabo utilizada (obrigatório).')
        return
      }
    }

    // Potência obrigatória apenas quando NÃO for CEO, Padronização, Rompimento nem Lançamento
    if (!isCeo && !isPadronizacao && !isTrecho) {
      const parsedPotencia = parseFloat(potencia.replace(',', '.'))
      if (!potencia.trim() || isNaN(parsedPotencia) || parsedPotencia < 0) {
        setErrorMsg('Informe o valor da potência aferida (obrigatório e deve ser maior ou igual a 0).')
        return
      }
    }

    // Validação dos 7 materiais inteiros para Lançamento
    const materiaisPayload: Record<MaterialLancamentoKey, number | null> = {
      bap: null,
      parafuso_j: null,
      alca_pre_moldada: null,
      olhal: null,
      dieletrico: null,
      fecho_dentado: null,
      fita_aco: null,
    }
    if (isLancamento) {
      for (const item of MATERIAIS_LANCAMENTO) {
        const raw = (materiais[item.key] ?? '').trim()
        const parsed = raw === '' ? 0 : Number(raw)
        if (!Number.isInteger(parsed) || parsed < 0) {
          setErrorMsg(`Quantidade inválida para "${item.label}". Informe um número inteiro maior ou igual a 0.`)
          return
        }
        materiaisPayload[item.key] = parsed
      }
    }

    // Validação de fotos por tipo
    if (isPadronizacao) {
      if (!fotoAntes.file || !fotoDepois.file) {
        setErrorMsg('Para Padronização de Caixa, informe as fotos de Antes e Depois do serviço.')
        return
      }
    } else if (isTrecho) {
      if (!fotoCaboInicial.file || !fotoCaboFinal.file) {
        setErrorMsg(`Para ${isLancamento ? 'lançamento' : 'rompimento'}, informe as fotos do Cabo Inicial e Cabo Final.`)
        return
      }
    } else if (isCeo) {
      if (!fotoPoste.file || !fotoFechada.file) {
        setErrorMsg('Para abertura de CEO, informe as fotos do Poste e Caixa Fechada.')
        return
      }
    } else if (isValidacao) {
      if (!fotoPoste.file || !fotoFechada.file || !fotoContexto.file) {
        setErrorMsg('Para validação, informe as fotos do Poste, Caixa Fechada e Potência da Caixa.')
        return
      }
    } else {
      if (!fotoPoste.file || !fotoAberta.file || !fotoFechada.file || !fotoContexto.file) {
        setErrorMsg('Todas as 4 fotos (Poste, Caixa Aberta, Caixa Fechada e Potência da Caixa) são obrigatórias.')
        return
      }
    }

    if (!usaBotaoRegiaoCeo && !regiao.trim()) {
      setErrorMsg('Selecione a região de instalação (obrigatório).')
      return
    }

    const finalRegiao = usaBotaoRegiaoCeo
      ? (selectedCeoRegiao?.nome || '')
      : regiao.trim()

    setSubmitting(true)

    const finalCorCapilar = (!isPadronizacao && !isTrecho && corCapilar && corCapilar !== 'sem_cor' && corCapilar.toLowerCase() !== 'sem cor')
      ? corCapilar.trim()
      : null
    const finalPotencia = (!isCeo && !isPadronizacao && !isTrecho && potencia)
      ? parseFloat(potencia.replace(',', '.'))
      : null

    const localizacoesToSave: LocalizacaoOffline[] = isTrecho
      ? [
          { tipo: 'cabo_inicial', lat: lat!, lng: lng!, precisao_gps: gpsAccuracy },
          { tipo: 'cabo_final', lat: latFinal!, lng: lngFinal!, precisao_gps: gpsAccuracyFinal },
        ]
      : [{ tipo: 'principal', lat: lat!, lng: lng!, precisao_gps: gpsAccuracy }]

    // ── PATH OFFLINE ─────────────────────────────────────────────────────────
    if (!navigator.onLine) {
      try {
        const osId = generateUUID()
        const osNumeroAuto = String(Date.now()).slice(-5)
        const now = new Date()

        // Obter tecnico_id do cache (pode estar em cache da session Supabase)
        let tecnicoId = localStorage.getItem('cached_tecnico_id') || 'offline'

        // Tentar pegar da sessão local do Supabase (sem rede)
        try {
          const { data: { session } } = await supabase.auth.getSession()
          if (session?.user?.id) {
            tecnicoId = session.user.id
            localStorage.setItem('cached_tecnico_id', tecnicoId)
          }
        } catch { /* usa cache */ }

        // Comprimir e converter fotos para base64
        const fotosOffline: any[] = []
        const fotosList: { file: File; categoria: string }[] =
          isPadronizacao
            ? [
              { file: fotoAntes.file!, categoria: 'antes' },
              { file: fotoDepois.file!, categoria: 'depois' },
            ]
            : isTrecho
            ? [
              { file: fotoCaboInicial.file!, categoria: 'cabo_inicial' },
              { file: fotoCaboFinal.file!, categoria: 'cabo_final' },
            ]
            : isCeo
              ? [
                { file: fotoPoste.file!, categoria: 'poste' },
                { file: fotoFechada.file!, categoria: 'caixa_fechada' },
              ]
              : isValidacao
                ? [
                  { file: fotoPoste.file!, categoria: 'poste' },
                  { file: fotoFechada.file!, categoria: 'caixa_fechada' },
                  { file: fotoContexto.file!, categoria: 'contexto' },
                ]
                : [
                  { file: fotoPoste.file!, categoria: 'poste' },
                  { file: fotoAberta.file!, categoria: 'caixa_aberta' },
                  { file: fotoFechada.file!, categoria: 'caixa_fechada' },
                  { file: fotoContexto.file!, categoria: 'contexto' },
                ]

        for (const { file, categoria } of fotosList) {
          const base64 = await fileToBase64(file)
          fotosOffline.push({ categoria, base64, nome: file.name })
        }

        // Salvar no IndexedDB
        await db.ordens_pendentes.add({
          localId: osId,
          dados_os: {
            tipo_servico: normalizarTipoServico(tipoServico),
            cto_numero: isPadronizacao ? null : (finalCtoNumero || null),
            os_numero: osNumeroAuto,
            empresa_id: empresaId,
            endereco: endereco.trim(),
            bairro: bairro.trim(),
            tecnico_id: tecnicoId,
            metros_cabo_utilizados: (isCeo || isValidacao || isPadronizacao) ? 0 : parseFloat(metrosCabo),
            potencia: finalPotencia,
            cor_capilar_alimentacao: finalCorCapilar,
            ...materiaisPayload,
            observacoes: observations || null,
            regiao: finalRegiao,
          },
          localizacoes: localizacoesToSave,
          fotos: fotosOffline,
          created_at: now.toISOString(),
          status: 'pendente',
        })

        // Registrar Background Sync
        if ('serviceWorker' in navigator && 'SyncManager' in window) {
          try {
            const reg = await navigator.serviceWorker.ready
            await (reg as any).sync.register('enviar-os-pendentes')
          } catch (syncErr) {
            console.warn('Background Sync não suportado:', syncErr)
          }
        }

        await clearDraft('current_draft')
        resetForm()
        setSuccessMsg('O.S. salva no celular! Será enviada automaticamente ao recuperar a conexão.')

        setTimeout(() => {
          router.push('/tecnico')
        }, 2000)
      } catch (err: any) {
        console.error('Erro ao salvar offline:', err)
        setErrorMsg('Erro ao salvar offline: ' + (err.message || String(err)))
      } finally {
        setSubmitting(false)
      }
      return
    }

    // ── PATH ONLINE ──────────────────────────────────────────────────────────
    try {
      // 1. Pegar técnico logado — com fallback offline se sessão falhar
      let userId: string | null = null

      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (user) {
          userId = user.id
          localStorage.setItem('cached_tecnico_id', user.id)
        }
      } catch {
        // getUser falhou (provavelmente sem rede mesmo com navigator.onLine=true)
      }

      // Se não conseguiu o user da rede, tenta sessão local (sem rede)
      if (!userId) {
        try {
          const { data: { session } } = await supabase.auth.getSession()
          if (session?.user?.id) {
            userId = session.user.id
          }
        } catch { /* ignora */ }
      }

      // Último recurso: perfil cacheado no localStorage
      if (!userId) {
        userId = localStorage.getItem('cached_tecnico_id')
      }

      // Se nem o cache tem o id, força erro claro
      if (!userId) {
        setSubmitting(false)
        navigator.onLine
          ? (() => { throw new Error('Sessão expirada. Reconecte-se para enviar esta O.S.') })()
          : (() => { throw new Error('Usuário não identificado offline.') })()
      }

      // 2. Gerar UUID e número sequencial da OS (apenas dígitos)
      // O os_numero usa os últimos 5 dígitos do timestamp para garantir unicidade.
      // O cto_numero agora é digitado manualmente pelo técnico (número inteiro da caixa).
      const osId = generateUUID()
      const osNumeroAuto = String(Date.now()).slice(-5)
      const now = new Date()

      // 3. Criar a Ordem de Serviço + localizações no servidor (atômico com rollback)
      const createRes = await createTecnicoOS({
        os: {
          id: osId,
          tipo_servico: normalizarTipoServico(tipoServico),
          cto_numero: isPadronizacao ? null : (finalCtoNumero || null),
          os_numero: osNumeroAuto,
          empresa_id: empresaId,
          endereco: endereco.trim(),
          bairro: bairro.trim(),
          status: 'concluida',
          closed_at: now.toISOString(),
          metros_cabo_utilizados: (isCeo || isValidacao || isPadronizacao) ? 0 : parseFloat(metrosCabo),
          potencia: finalPotencia,
          cor_capilar_alimentacao: finalCorCapilar,
          ...materiaisPayload,
          observacoes: observations || null,
          regiao: finalRegiao,
        },
        localizacoes: localizacoesToSave,
      })

      if (!createRes.success) {
        throw new Error(createRes.error || 'Erro ao criar O.S.')
      }

      // 4. Fazer uploads de fotos no Storage e salvar na tabela `os_fotos`
      // IMPORTANTE: Erros de upload de foto NÃO impedem a criação da OS.
      // Se a conexão oscilar no envio das imagens, a O.S. principal continua gravada.
      const fotoErrors: string[] = []
      const fotos: { state: PhotoState; category: string }[] =
        isPadronizacao
          ? [
            { state: fotoAntes, category: 'antes' },
            { state: fotoDepois, category: 'depois' },
          ]
          : isTrecho
          ? [
            { state: fotoCaboInicial, category: 'cabo_inicial' },
            { state: fotoCaboFinal, category: 'cabo_final' },
          ]
          : isCeo
            ? [
              { state: fotoPoste, category: 'poste' },
              { state: fotoFechada, category: 'caixa_fechada' },
            ]
            : isValidacao
              ? [
                { state: fotoPoste, category: 'poste' },
                { state: fotoFechada, category: 'caixa_fechada' },
                { state: fotoContexto, category: 'contexto' },
              ]
              : [
                { state: fotoPoste, category: 'poste' },
                { state: fotoAberta, category: 'caixa_aberta' },
                { state: fotoFechada, category: 'caixa_fechada' },
                { state: fotoContexto, category: 'contexto' },
              ]

      for (const { state, category } of fotos) {
        try {
          // Faz upload do binário para o bucket 'os-fotos' do Supabase Storage
          const url = await uploadPhotoToStorage(state.file!, osId, category)

          // Registra o link público e a categoria correspondente no banco via Server Action
          const fotoReg = await registerTecnicoOSFoto({
            os_id: osId,
            url_foto: url,
            categoria: category,
          })
          if (!fotoReg.success) {
            fotoErrors.push(`Registro da foto ${category}: ${fotoReg.error}`)
          }
        } catch (uploadErr: any) {
          console.warn(`Falha no upload da foto ${category}:`, uploadErr)
          fotoErrors.push(`Upload ${category}: ${uploadErr.message}`)
        }
      }

      // 5. Limpar rascunho temporário do IndexedDB para evitar que os campos permaneçam preenchidos
      await clearDraft('current_draft')

      // 6. Limpar todo o estado em memória (inputs, fotos anexadas e o mapa)
      resetForm()

      // Exibe mensagem de feedback adequada para o técnico
      if (fotoErrors.length > 0) {
        console.warn('Erros parciais no upload de fotos:', fotoErrors)
        setSuccessMsg(`O.S. criada! (${fotoErrors.length} foto(s) não foram enviadas — podem ser reenviadas depois.)`)
      } else {
        setSuccessMsg('Ordem de Serviço criada com sucesso!')
      }

      // Redireciona o instalador de volta para a tela inicial
      setTimeout(() => {
        router.push('/tecnico')
        router.refresh()
      }, 1800)
    } catch (err: any) {
      console.error(err)
      setErrorMsg(err.message || 'Erro inesperado ao salvar O.S.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6 w-full min-w-0">
      {/* Botão Voltar */}
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <Link
          href="/tecnico"
          className="inline-flex items-center gap-1 text-zinc-400 hover:text-white font-bold text-sm bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-1.5 active:scale-95 transition-all shrink-0"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Voltar</span>
        </Link>
        <h2 className="text-lg font-black text-white min-w-0 leading-tight">
          {isPadronizacao
            ? 'Padronização de Caixa'
            : isLancamento
              ? 'Registrar Lançamento'
              : isRompimento
                ? 'Registrar Rompimento'
                : isValidacao
                  ? 'Registrar Validação'
                  : isCeo
                    ? 'Abertura de CEO'
                    : 'Nova Instalação'}
        </h2>
      </div>

      {/* Empresa Ativa vinculada à O.S. */}
      <div className="flex items-center gap-2.5 p-3 bg-zinc-900/90 border border-zinc-800 rounded-xl min-w-0">
        <Building2 className="h-4 w-4 text-cyan-400 shrink-0" />
        <span className="text-xs text-zinc-400 min-w-0 truncate">
          Empresa da O.S.: <strong className="text-zinc-100 font-bold">{empresaAtiva?.nome || 'Carregando...'}</strong>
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
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <Card className="bg-zinc-900 border-zinc-800/80">
          <CardContent className="p-4 space-y-4">

            {/* Tipo de Serviço */}
            <div className="space-y-2">
              <Label htmlFor="tipo_servico" className="text-sm font-bold text-zinc-300">
                Tipo de Serviço *
              </Label>
              <select
                id="tipo_servico"
                value={tipoServico}
                onChange={(e) => {
                  const val = normalizarTipoServico(e.target.value)
                  setTipoServico(val)
                  setCtoNumero('')
                  setSlotNums([])
                  setRegiao('')
                  if (!checkIsTrecho(val)) {
                    setLatFinal(null)
                    setLngFinal(null)
                    setGpsAccuracyFinal(null)
                  } else {
                    setPotencia('')
                    setCorCapilar('')
                  }
                  if (val !== 'lancamento') {
                    setMateriais(createDefaultMateriaisFormState())
                  }
                  if (val === 'abertura_ceo') {
                    setPotencia('')
                    setMetrosCabo('')
                    setCorCapilar('')
                    setFotoContexto({ file: null, preview: null, uploading: false, url: null })
                  } else if (val === 'validacao') {
                    setMetrosCabo('')
                  } else if (val === 'padronizacao_caixa') {
                    setCtoNumero('')
                    setSlotNums([])
                    setPotencia('')
                    setMetrosCabo('')
                    setCorCapilar('')
                    setFotoPoste({ file: null, preview: null, uploading: false, url: null })
                    setFotoAberta({ file: null, preview: null, uploading: false, url: null })
                    setFotoFechada({ file: null, preview: null, uploading: false, url: null })
                    setFotoContexto({ file: null, preview: null, uploading: false, url: null })
                  }
                }}
                className="flex h-12 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-zinc-100 text-sm font-medium focus:outline-none focus:ring-1 focus:ring-cyan-500"
              >
                {TIPO_SERVICO_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Número da CTO/CEO com fixos à mostra */}

            {/* Região - Oculta apenas quando CEO padronizada usa botões de região+sigla */}
            {!usaBotaoRegiaoCeo && (
              <div className="space-y-2">
                <Label htmlFor="regiao" className="text-sm font-bold text-zinc-300">
                  Selecione a região *
                </Label>
                {regioesDisponiveis.length > 0 ? (
                  <select
                    id="regiao"
                    value={regiao}
                    onChange={(e) => {
                      const nextRegiao = e.target.value
                      setRegiao(nextRegiao)
                      if (activeTemplate && activeUsesSigla) {
                        const regObj = regioesDisponiveis.find((r) => r.nome === nextRegiao)
                        setCtoNumero(buildValueFromTemplate(activeTemplate, slotNums, regObj?.sigla_ceo || ''))
                      }
                    }}
                    className="flex h-12 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-zinc-100 text-sm font-medium focus:outline-none focus:ring-1 focus:ring-cyan-500"
                  >
                    <option value="">Selecione a região...</option>
                    {regioesDisponiveis.map((r) => (
                      <option key={r.id} value={r.nome}>
                        {r.nome}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input
                    id="regiao"
                    value={regiao}
                    onChange={(e) => setRegiao(e.target.value)}
                    placeholder="Digite a região"
                    className="h-12 bg-zinc-950 border-zinc-800 text-zinc-100 placeholder:text-zinc-600 font-medium text-sm"
                  />
                )}
              </div>
            )}

            {!isPadronizacao && (<div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <Label className="text-sm font-bold text-zinc-300">
                  {isCeo ? 'Número / Nome da CEO' : 'Número / Nome da CTO'}{!isTrecho ? ' *' : ' (opcional)'}
                </Label>
                {activeTemplate && (
                  <span className="text-[11px] font-mono font-bold text-cyan-400 bg-cyan-950/60 border border-cyan-800/40 px-2 py-0.5 rounded-md break-all">
                    Padrão: {formatTemplateExample(activeTemplate, activeSigla || 'SIGLA')}
                  </span>
                )}
              </div>

              {/* Botões dinâmicos de região+sigla quando CEO padronizada usa {SIGLA} */}
              {usaBotaoRegiaoCeo && (
                <div className="space-y-1.5 pb-1">
                  <Label className="text-xs font-semibold text-zinc-400">
                    Local da CEO *
                  </Label>
                  <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2 p-1 bg-zinc-950 border border-zinc-800 rounded-xl">
                    {regioesCeo.map((regItem) => {
                      const active = selectedCeoRegiao?.id === regItem.id
                      return (
                        <button
                          key={regItem.id}
                          type="button"
                          onClick={() => handleSelectCeoRegiao(regItem)}
                          className={`min-h-10 py-1.5 px-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center min-w-0 w-full ${
                            active
                              ? 'bg-cyan-600 text-white shadow-md shadow-cyan-900/40'
                              : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900'
                          }`}
                        >
                          <span className="truncate">{regItem.nome} ({regItem.sigla_ceo})</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {activeTemplate ? (
                <div className="flex flex-wrap items-center gap-1.5 p-2 bg-zinc-950 border border-zinc-800 rounded-xl">
                  {parseTemplateTokens(activeTemplate).map((tok, tokIdx) => {
                    if (tok.type === 'sigla') {
                      return (
                        <span
                          key={`sigla-${tokIdx}`}
                          className="bg-zinc-900 border border-zinc-750 text-cyan-400 font-mono font-black text-sm px-2.5 py-2.5 rounded-lg select-none shrink-0 shadow-inner"
                        >
                          {activeSigla || 'SIGLA'}
                        </span>
                      )
                    }
                    if (tok.type === 'text') {
                      const isSep = tok.value === '-' || tok.value === '/' || tok.value === '_'
                      return isSep ? (
                        <span
                          key={`txt-${tokIdx}`}
                          className="text-zinc-500 font-mono font-black text-base select-none shrink-0"
                        >
                          {tok.value}
                        </span>
                      ) : (
                        <span
                          key={`txt-${tokIdx}`}
                          className="bg-zinc-900 border border-zinc-750 text-cyan-400 font-mono font-black text-xs sm:text-sm px-2.5 py-2.5 rounded-lg select-none shrink-0 shadow-inner"
                        >
                          {tok.value}
                        </span>
                      )
                    }
                    return (
                      <Input
                        key={`num-${tok.index}`}
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        placeholder="0"
                        value={slotNums[tok.index] || ''}
                        onChange={(e) => updateTemplateSlot(tok.index, e.target.value)}
                        className="flex-1 min-w-[45px] h-11 text-center bg-zinc-900 border-zinc-750 text-cyan-300 placeholder:text-zinc-650 font-mono font-black text-lg focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 rounded-lg p-0"
                      />
                    )
                  })}
                </div>
              ) : (
                <Input
                  type="text"
                  value={ctoNumero}
                  onChange={(e) => setCtoNumero(e.target.value)}
                  placeholder={isCeo ? 'Digite a identificação da CEO' : 'Digite a identificação da CTO'}
                  className="h-12 bg-zinc-950 border-zinc-800 text-zinc-100 placeholder:text-zinc-600 font-medium text-sm"
                />
              )}

              <p className="text-[11px] text-zinc-500">
                {activeTemplate
                  ? 'Digite apenas números nos campos "0". As partes fixas e sigla são preenchidas automaticamente.'
                  : `Digite livremente o código ou nome da ${isCeo ? 'CEO' : 'CTO'} para este provedor.`}
              </p>
            </div>)}

            {/* Endereço e Bairro */}
            <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5">
              <div className="space-y-2 min-w-0">
                <Label htmlFor="endereco" className="text-sm font-bold text-zinc-300">
                  Endereço *
                </Label>
                <Input
                  id="endereco"
                  value={endereco}
                  onChange={(e) => setEndereco(e.target.value)}
                  placeholder="Rua e Número"
                  required
                  className="h-12 bg-zinc-950 border-zinc-800 text-zinc-100 placeholder:text-zinc-600 font-medium text-sm"
                />
              </div>

              <div className="space-y-2 min-w-0">
                <Label htmlFor="bairro" className="text-sm font-bold text-zinc-300">
                  Bairro *
                </Label>
                <Input
                  id="bairro"
                  value={bairro}
                  onChange={(e) => setBairro(e.target.value)}
                  placeholder="Bairro"
                  required
                  className="h-12 bg-zinc-950 border-zinc-800 text-zinc-100 placeholder:text-zinc-600 font-medium text-sm"
                />
              </div>
            </div>

            {/* GPS Localização */}
            {isTrecho ? (
              <div className="space-y-4 border-t border-zinc-800/80 pt-2">
                <GpsLocationPicker
                  mapId="map-inicial"
                  label="GPS Localização Inicial do Cabo *"
                  buttonLabel="Capturar Localização Inicial"
                  lat={lat}
                  lng={lng}
                  accuracy={gpsAccuracy}
                  onChange={(newLat, newLng, newAcc) => {
                    setLat(newLat)
                    setLng(newLng)
                    setGpsAccuracy(newAcc)
                  }}
                />
                <div className="border-t border-zinc-800/80 pt-2">
                  <GpsLocationPicker
                    mapId="map-final"
                    label="GPS Localização Final do Cabo *"
                    buttonLabel="Capturar Localização Final"
                    lat={latFinal}
                    lng={lngFinal}
                    accuracy={gpsAccuracyFinal}
                    onChange={(newLat, newLng, newAcc) => {
                      setLatFinal(newLat)
                      setLngFinal(newLng)
                      setGpsAccuracyFinal(newAcc)
                    }}
                  />
                </div>
              </div>
            ) : (
              <GpsLocationPicker
                mapId="map-principal"
                label="GPS Coordenadas *"
                lat={lat}
                lng={lng}
                accuracy={gpsAccuracy}
                onChange={(newLat, newLng, newAcc) => {
                  setLat(newLat)
                  setLng(newLng)
                  setGpsAccuracy(newAcc)
                }}
              />
            )}

            {/* Cabos Utilizados (Metros) - Oculto para CEO, Validação e Padronização */}
            {!isCeo && !isValidacao && !isPadronizacao && (
              <div className="space-y-2">
                <Label htmlFor="metros_cabo" className="text-sm font-bold text-zinc-300">
                  {isTrecho ? 'Metragem do Trecho (Metros) *' : 'Cabos Utilizados (Metros) *'}
                </Label>
                <Input
                  id="metros_cabo"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={metrosCabo}
                  onChange={(e) => setMetrosCabo(e.target.value)}
                  placeholder="Ex: 150 ou 75.5"
                  required
                  className="h-12 bg-zinc-950 border-zinc-800 text-zinc-100 placeholder:text-zinc-600 font-medium"
                />
                <p className="text-[11px] text-zinc-500">
                  {isLancamento
                    ? 'Informe a metragem total do trecho lançado.'
                    : isRompimento
                      ? 'Informe a metragem total do trecho rompido.'
                      : 'Informe a metragem de cabo utilizada na instalação.'}
                </p>
              </div>
            )}

            {/* Materiais Utilizados (Apenas Lançamento) */}
            {isLancamento && (
              <div className="space-y-3 border-t border-zinc-800/80 pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label className="text-sm font-bold text-zinc-300 flex items-center gap-1.5 min-w-0">
                    <Package className="h-4 w-4 text-indigo-400 shrink-0" />
                    <span>Materiais Utilizados (Contagem Individual)</span>
                  </Label>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 px-2 py-0.5 rounded-md shrink-0">
                    Unidades
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {MATERIAIS_LANCAMENTO.map((item) => {
                    const currentVal = parseInt(materiais[item.key] || '0', 10) || 0
                    return (
                      <div
                        key={item.key}
                        className="flex items-center justify-between gap-2 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 min-w-0"
                      >
                        <Label
                          htmlFor={`mat-${item.key}`}
                          className="text-xs font-bold text-zinc-200 leading-tight flex-1 min-w-0"
                        >
                          {item.label}
                        </Label>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => stepMaterial(item.key, -1)}
                            disabled={currentVal <= 0}
                            className="h-9 w-9 shrink-0 rounded-lg bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 text-zinc-300 flex items-center justify-center active:scale-95 disabled:opacity-35"
                            aria-label={`Diminuir ${item.label}`}
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <Input
                            id={`mat-${item.key}`}
                            type="number"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            min={0}
                            step={1}
                            value={materiais[item.key]}
                            onChange={(e) => updateMaterial(item.key, e.target.value)}
                            className="w-14 h-9 text-center bg-zinc-900 border-zinc-750 text-zinc-100 font-mono font-bold text-sm p-0 rounded-lg shrink-0"
                          />
                          <button
                            type="button"
                            onClick={() => stepMaterial(item.key, 1)}
                            className="h-9 w-9 shrink-0 rounded-lg bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 text-indigo-400 flex items-center justify-center active:scale-95"
                            aria-label={`Aumentar ${item.label}`}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Potência do Sinal (dBm) - Oculto para CEO, Padronização, Rompimento e Lançamento */}
            {!isCeo && !isPadronizacao && !isTrecho && (
              <div className="space-y-2">
                <Label htmlFor="potencia" className="text-sm font-bold text-zinc-300">
                  Potência (dBm) *
                </Label>
                <Input
                  id="potencia"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={potencia}
                  onChange={(e) => setPotencia(e.target.value)}
                  placeholder="Ex: 19.50 ou 22.3"
                  required={!isCeo && !isPadronizacao && !isTrecho}
                  className="h-12 bg-zinc-950 border-zinc-800 text-zinc-100 placeholder:text-zinc-600 font-medium"
                />
                <p className="text-[11px] text-zinc-500">
                  Informe o valor da potência aferida (obrigatório, maior ou igual a 0).
                </p>
              </div>
            )}

            {/* Cor do Capilar de Alimentação - Oculto para Padronização, Rompimento e Lançamento */}
            {!isPadronizacao && !isTrecho && (<div className="space-y-2">
              <Label htmlFor="cor_capilar" className="text-sm font-bold text-zinc-300">
                Cor do Capilar de Alimentação
              </Label>
              <select
                id="cor_capilar"
                value={corCapilar}
                onChange={(e) => setCorCapilar(e.target.value)}
                className="w-full h-12 px-3.5 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 font-medium focus:outline-none focus:ring-1 focus:ring-cyan-500"
              >
                <option value="">Selecione a cor...</option>
                <option value="sem_cor">⚪ Sem cor</option>
                <option value="verde">🟢 Verde</option>
                <option value="amarelo">🟡 Amarelo</option>
                <option value="branco">⚪ Branco</option>
                <option value="azul">🔵 Azul</option>
                <option value="vermelho">🔴 Vermelho</option>
                <option value="violeta">🟣 Violeta</option>
                <option value="marrom">🟤 Marrom</option>
                <option value="rosa">🌸 Rosa</option>
                <option value="preto">⚫ Preto</option>
                <option value="cinza">🔘 Cinza</option>
                <option value="laranja">🟠 Laranja</option>
                <option value="aqua">🌐 Aqua</option>
              </select>
            </div>)}

            {/* Observações */}
            <div className="space-y-2">
              <Label htmlFor="observacoes" className="text-sm font-bold text-zinc-300">
                Observações do Serviço
              </Label>
              <textarea
                id="observacoes"
                value={observations}
                onChange={(e) => setObservations(e.target.value)}
                placeholder="Qualquer detalhe extra sobre a instalação"
                rows={2}
                className="flex w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100 placeholder:text-zinc-650 text-sm focus:outline-none focus:ring-1 focus:ring-cyan-500 font-medium"
              />
            </div>

          </CardContent>
        </Card>

        {/* FOTOS OBRIGATÓRIAS */}
        <Card className="bg-zinc-900 border-zinc-800/80">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-sm font-extrabold uppercase tracking-wider text-zinc-400">
              Fotos Comprobatórias (Obrigatórias)
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-4">

            {isPadronizacao ? (
              <>
                <PhotoCaptureField
                  id="input-foto-antes"
                  label="1. Foto Antes do Serviço *"
                  alt="Antes"
                  state={fotoAntes}
                  buttonLabel="Foto Antes do Serviço"
                  onChange={(e) => handlePhotoChange(e, setFotoAntes)}
                />
                <PhotoCaptureField
                  id="input-foto-depois"
                  label="2. Foto Depois do Serviço *"
                  alt="Depois"
                  state={fotoDepois}
                  buttonLabel="Foto Depois do Serviço"
                  withBorder={false}
                  onChange={(e) => handlePhotoChange(e, setFotoDepois)}
                />
              </>
            ) : isTrecho ? (
              <>
                <PhotoCaptureField
                  id="input-foto-cabo-inicial"
                  label="1. Foto do Cabo Inicial *"
                  alt="Cabo Inicial"
                  state={fotoCaboInicial}
                  buttonLabel="Foto do Cabo Inicial"
                  onChange={(e) => handlePhotoChange(e, setFotoCaboInicial)}
                />
                <PhotoCaptureField
                  id="input-foto-cabo-final"
                  label="2. Foto do Cabo Final *"
                  alt="Cabo Final"
                  state={fotoCaboFinal}
                  buttonLabel="Foto do Cabo Final"
                  withBorder={false}
                  onChange={(e) => handlePhotoChange(e, setFotoCaboFinal)}
                />
              </>
            ) : (
              <>
                <PhotoCaptureField
                  id="input-foto-poste"
                  label="1. Foto do Poste *"
                  alt="Poste"
                  state={fotoPoste}
                  buttonLabel="Tirar Foto do Poste"
                  onChange={(e) => handlePhotoChange(e, setFotoPoste)}
                />
                {isCto && (
                  <PhotoCaptureField
                    id="input-foto-aberta"
                    label="2. Foto da Caixa Aberta (Fusão/Splitter) *"
                    alt="Caixa Aberta"
                    state={fotoAberta}
                    buttonLabel="Tirar Foto Interna"
                    onChange={(e) => handlePhotoChange(e, setFotoAberta)}
                  />
                )}
                <PhotoCaptureField
                  id="input-foto-fechada"
                  label={`${isCto ? '3.' : '2.'} Foto da Caixa Fechada (Identificação) *`}
                  alt="Caixa Fechada"
                  state={fotoFechada}
                  buttonLabel="Tirar Foto Externa"
                  withBorder={!isCeo}
                  onChange={(e) => handlePhotoChange(e, setFotoFechada)}
                />
                {!isCeo && (
                  <PhotoCaptureField
                    id="input-foto-contexto"
                    label={`${isCto ? '4.' : '3.'} Foto da Potência da Caixa *`}
                    alt="Potência da Caixa"
                    state={fotoContexto}
                    buttonLabel="Tirar Foto da Potência"
                    withBorder={false}
                    onChange={(e) => handlePhotoChange(e, setFotoContexto)}
                  />
                )}
              </>
            )}

          </CardContent>
        </Card>

        {/* Indicador offline */}
        {typeof window !== 'undefined' && !navigator.onLine && (
          <div className="flex items-center gap-2 p-3 bg-amber-950/30 border border-amber-700/30 rounded-xl text-amber-300 text-xs font-semibold">
            <WifiOff className="h-4 w-4 shrink-0 text-amber-400" />
            <span>Sem conexão — a O.S. será salva no celular e enviada automaticamente quando recuperar sinal.</span>
          </div>
        )}

        {/* Salvar Ordem de Serviço */}
        <Button
          type="submit"
          disabled={submitting}
          className="w-full h-auto min-h-14 py-3 px-4 bg-cyan-600 hover:bg-cyan-500 text-white font-black text-base min-[380px]:text-lg rounded-2xl active:scale-[0.98] transition-all shadow-lg shadow-cyan-900/30 disabled:opacity-50 whitespace-normal text-center leading-snug"
        >
          {submitting ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin mr-2" />
              Salvando...
            </>
          ) : (
            isPadronizacao
              ? 'Registrar Padronização'
              : isLancamento
                ? 'Registrar Lançamento'
                : isRompimento
                  ? 'Registrar Rompimento'
                  : isValidacao
                    ? 'Registrar Validação'
                    : 'Salvar e Iniciar Instalação'
          )}
        </Button>
      </form>
    </div>
  )
}
