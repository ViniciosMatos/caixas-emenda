'use client'

import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { createClient } from '@/utils/supabase/client'
import { MapPin, Camera, Loader2, CheckCircle2, AlertTriangle, ArrowLeft, WifiOff, Building2 } from 'lucide-react'
import 'leaflet/dist/leaflet.css'
import { db, fileToBase64 } from '@/lib/offlineDB'
import { useEmpresaAtiva } from '@/contexts/EmpresaAtivaContext'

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

export default function NovaOS() {
  const router = useRouter()
  const supabase = createClient()

  // Empresa ativa vinda do contexto global (selecionada no header)
  const { empresaAtiva } = useEmpresaAtiva()

  // Map and Marker refs
  const mapRef = React.useRef<any>(null)
  const markerRef = React.useRef<any>(null)

  // Form Fields — empresaId agora é derivado do contexto, não de estado local
  const [ctoNumero, setCtoNumero] = useState('')
  // Slots numéricos para CTO (0-0-CTO-0) e CEO (RD-0-0-CD-1x16 ou AKS-0-0-CD-1x16)
  const [ctoSlots, setCtoSlots] = useState({ p1: '', p2: '', p3: '' })
  const [ceoSlots, setCeoSlots] = useState({ p1: '', p2: '' })
  const [localCeo, setLocalCeo] = useState<'rondinha' | 'arroio_do_sal'>('rondinha')

  const [endereco, setEndereco] = useState('')
  const [bairro, setBairro] = useState('')
  const [lat, setLat] = useState<number | null>(null)
  const [lng, setLng] = useState<number | null>(null)
  const [metrosCabo, setMetrosCabo] = useState('')
  const [potencia, setPotencia] = useState('')
  const [corCapilar, setCorCapilar] = useState('')
  const [observations, setObservations] = useState('')
  const [regiao, setRegiao] = useState<'Arroio do Sal' | 'Rondinha' | ''>('')
  const TIPO_SERVICO_DB_MAP: Record<string, string> = {
    'Abertura de CTO': 'abertura_cto',
    'abertura_cto': 'abertura_cto',
    'Abertura de CEO': 'abertura_ceo',
    'abertura_ceo': 'abertura_ceo',
    'Validação': 'validacao',
    'validacao': 'validacao',
    'Rompimento': 'rompimento',
    'rompimento': 'rompimento',
    'Padronização de Caixa': 'padronizacao_caixa',
    'padronizacao_caixa': 'padronizacao_caixa',
  }

  const [tipoServico, setTipoServico] = useState<string>('abertura_cto')

  // Helpers de verificação do tipo de serviço
  const isRompimento = tipoServico === 'Rompimento' || tipoServico === 'rompimento'
  const isCeo = tipoServico === 'Abertura de CEO' || tipoServico === 'abertura_ceo'
  const isValidacao = tipoServico === 'Validação' || tipoServico === 'validacao'
  const isCto = tipoServico === 'Abertura de CTO' || tipoServico === 'abertura_cto'
  const isPadronizacao = tipoServico === 'Padronização de Caixa' || tipoServico === 'padronizacao_caixa'

  // GPS Accuracy
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null)
  const [gpsLoading, setGpsLoading] = useState(false)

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

  function updateCtoSlot(slot: 'p1' | 'p2' | 'p3', rawVal: string) {
    const val = rawVal.replace(/\D/g, '')
    const newSlots = { ...ctoSlots, [slot]: val }
    setCtoSlots(newSlots)
    if (newSlots.p1 && newSlots.p2 && newSlots.p3) {
      setCtoNumero(`${newSlots.p1}-${newSlots.p2}-CTO-${newSlots.p3}`)
    } else if (newSlots.p1 || newSlots.p2 || newSlots.p3) {
      setCtoNumero(`${newSlots.p1}-${newSlots.p2}-CTO-${newSlots.p3}`)
    } else {
      setCtoNumero('')
    }
  }

  function handleLocalCeoChange(newLocal: 'rondinha' | 'arroio_do_sal') {
    setLocalCeo(newLocal)
    const prefix = newLocal === 'arroio_do_sal' ? 'AKS' : 'RD'
    if (ceoSlots.p1 || ceoSlots.p2) {
      setCtoNumero(`${prefix}-${ceoSlots.p1}-${ceoSlots.p2}-CD-1x16`)
    } else {
      setCtoNumero('')
    }
  }

  function updateCeoSlot(slot: 'p1' | 'p2', rawVal: string) {
    const val = rawVal.replace(/\D/g, '')
    const newSlots = { ...ceoSlots, [slot]: val }
    setCeoSlots(newSlots)
    const prefix = localCeo === 'arroio_do_sal' ? 'AKS' : 'RD'
    if (newSlots.p1 || newSlots.p2) {
      setCtoNumero(`${prefix}-${newSlots.p1}-${newSlots.p2}-CD-1x16`)
    } else {
      setCtoNumero('')
    }
  }

  // Load draft from IndexedDB on mount
  useEffect(() => {
    async function restoreDraft() {
      const draft = await getDraft('current_draft');
      if (draft) {
        if (draft.tipoServico) {
          setTipoServico(TIPO_SERVICO_DB_MAP[draft.tipoServico] || draft.tipoServico)
        }
        if (draft.localCeo) {
          setLocalCeo(draft.localCeo)
        }
        if (draft.ctoNumero) {
          setCtoNumero(draft.ctoNumero);
          const ctoM = draft.ctoNumero.match(/^(\d+)-(\d+)-CTO-(\d+)$/i);
          if (ctoM) {
            setCtoSlots({ p1: ctoM[1], p2: ctoM[2], p3: ctoM[3] });
          }
          const ceoM = draft.ctoNumero.match(/^(RD|AKS)-(\d+)-(\d+)-CD-1x16$/i);
          if (ceoM) {
            const prefix = ceoM[1].toUpperCase();
            setLocalCeo(prefix === 'AKS' ? 'arroio_do_sal' : 'rondinha');
            setCeoSlots({ p1: ceoM[2], p2: ceoM[3] });
          }
        }
        if (draft.endereco) setEndereco(draft.endereco);
        if (draft.bairro) setBairro(draft.bairro);
        if (draft.lat !== undefined) setLat(draft.lat);
        if (draft.lng !== undefined) setLng(draft.lng);
        if (draft.metrosCabo) setMetrosCabo(draft.metrosCabo);
        if (draft.potencia !== undefined) setPotencia(draft.potencia);
        if (draft.corCapilar !== undefined) setCorCapilar(draft.corCapilar);
        if (draft.regiao !== undefined) setRegiao(draft.regiao);
        if (draft.observations) setObservations(draft.observations);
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
  }, []);

  // Auto-save draft to IndexedDB when fields change
  useEffect(() => {
    if (!tipoServico && !ctoNumero && !endereco && !bairro && !lat && !lng && !metrosCabo && !potencia && !corCapilar && !observations && !regiao && !fotoPoste.file && !fotoAberta.file && !fotoFechada.file && !fotoContexto.file && !fotoCaboInicial.file && !fotoCaboFinal.file && !fotoAntes.file && !fotoDepois.file) {
      return;
    }

    const draftData = {
      tipoServico,
      localCeo,
      ctoNumero,
      endereco,
      bairro,
      lat,
      lng,
      metrosCabo,
      potencia,
      corCapilar,
      regiao,
      observations,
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
  }, [tipoServico, localCeo, ctoNumero, endereco, bairro, lat, lng, metrosCabo, potencia, corCapilar, regiao, observations, fotoPoste.file, fotoAberta.file, fotoFechada.file, fotoContexto.file, fotoCaboInicial.file, fotoCaboFinal.file, fotoAntes.file, fotoDepois.file]);

  // empresa_id vem do contexto EmpresaAtiva (selecionada no header pelo técnico).
  // O cache localStorage é mantido pelo próprio contexto — não precisa de useEffect aqui.
  const empresaId = empresaAtiva?.id ?? localStorage.getItem('cached_empresa_id') ?? ''

  // Leaflet Map Initialization and Update
  useEffect(() => {
    if (typeof window === 'undefined' || lat === null || lng === null) return

    // If map container doesn't exist yet, wait
    const mapContainer = document.getElementById('map')
    if (!mapContainer) return

    // If map is already initialized, just update view and marker if position changed significantly
    if (mapRef.current) {
      const currentMarkerLatLng = markerRef.current?.getLatLng()
      if (currentMarkerLatLng && (Math.abs(currentMarkerLatLng.lat - lat) > 0.00001 || Math.abs(currentMarkerLatLng.lng - lng) > 0.00001)) {
        markerRef.current.setLatLng([lat, lng])
        mapRef.current.setView([lat, lng], 16)
      }
      return
    }

    import('leaflet').then((L) => {
      // Fix default marker icon issues in Leaflet with Next.js/Webpack
      delete (L.Icon.Default.prototype as any)._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
        iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
        shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
      });

      const map = L.map('map').setView([lat, lng], 16)
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
      }).addTo(map)

      const marker = L.marker([lat, lng], { draggable: true }).addTo(map)

      marker.on('dragend', () => {
        const newLatLng = marker.getLatLng()
        setLat(newLatLng.lat)
        setLng(newLatLng.lng)
        setGpsAccuracy(null) // Reset accuracy flag since it was manually adjusted
      })

      mapRef.current = map
      markerRef.current = marker
    })

    return () => {
      // Clean up map on unmount
      if (mapRef.current) {
        mapRef.current.remove()
        mapRef.current = null
        markerRef.current = null
      }
    }
  }, [lat, lng])

  // Geolocation API
  function handleCaptureLocation() {
    if (!navigator.geolocation) {
      if (typeof window !== 'undefined' && window.location.protocol !== 'https:' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
        alert('Erro: A geolocalização exige uma conexão segura (HTTPS). Por favor, acesse o site utilizando HTTPS ou verifique as configurações do seu servidor.')
      } else {
        alert('Seu navegador não suporta geolocalização.')
      }
      return
    }

    setGpsLoading(true)

    const optionsHigh = {
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 0,
    }

    const optionsLow = {
      enableHighAccuracy: false,
      timeout: 15000,
      maximumAge: 0,
    }

    // Try first with high accuracy
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLat(position.coords.latitude)
        setLng(position.coords.longitude)
        setGpsAccuracy(position.coords.accuracy)
        setGpsLoading(false)
      },
      (error) => {
        console.warn('Falha ao obter localização com alta precisão. Tentando modo de baixa precisão...', error)

        // If high accuracy fails (or times out/unavailable), try with enableHighAccuracy: false
        if (error.code === error.TIMEOUT || error.code === error.POSITION_UNAVAILABLE) {
          navigator.geolocation.getCurrentPosition(
            (lowPos) => {
              setLat(lowPos.coords.latitude)
              setLng(lowPos.coords.longitude)
              setGpsAccuracy(lowPos.coords.accuracy)
              setGpsLoading(false)
            },
            (lowError) => {
              handleGeoError(lowError)
            },
            optionsLow
          )
        } else {
          handleGeoError(error)
        }
      },
      optionsHigh
    )
  }

  function handleGeoError(error: GeolocationPositionError) {
    console.error('Erro na geolocalização:', error)
    setGpsLoading(false)

    if (error.code === error.PERMISSION_DENIED) {
      alert('Permissão de GPS negada. Por favor, ative a permissão de localização para este site nas configurações do seu navegador ou dispositivo.')
    } else if (error.code === error.POSITION_UNAVAILABLE) {
      alert('Localização indisponível. Certifique-se de que o GPS/localização do seu celular ou computador está ativo.')
    } else if (error.code === error.TIMEOUT) {
      alert('Tempo esgotado ao obter localização. Tente novamente em um local mais aberto ou com melhor sinal de GPS.')
    } else {
      alert(`Erro ao capturar localização (${error.code}): ${error.message}. Por favor, tente novamente.`)
    }
  }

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
    setLocalCeo('rondinha')
    setCtoNumero('')
    setCtoSlots({ p1: '', p2: '', p3: '' })
    setCeoSlots({ p1: '', p2: '' })
    setEndereco('')
    setBairro('')
    setLat(null)
    setLng(null)
    setMetrosCabo('')
    setPotencia('')
    setCorCapilar('')
    setRegiao('')
    setObservations('')
    setGpsAccuracy(null)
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
    if (mapRef.current) {
      mapRef.current.remove()
      mapRef.current = null
      markerRef.current = null
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErrorMsg(null)
    setSuccessMsg(null)

    // CTO/CEO obrigatória apenas para abertura e validação
    let finalCtoNumero = ctoNumero.trim()
    const ceoPrefix = localCeo === 'arroio_do_sal' ? 'AKS' : 'RD'
    if (!isRompimento && !isPadronizacao) {
      if (isCeo) {
        if (!ceoSlots.p1.trim() || !ceoSlots.p2.trim()) {
          setErrorMsg(`Preencha os números da CEO no padrão ${ceoPrefix}-0-0-CD-1x16.`)
          return
        }
        finalCtoNumero = `${ceoPrefix}-${ceoSlots.p1.trim()}-${ceoSlots.p2.trim()}-CD-1x16`
      } else {
        if (!ctoSlots.p1.trim() || !ctoSlots.p2.trim() || !ctoSlots.p3.trim()) {
          setErrorMsg('Preencha todos os números da CTO no padrão 0-0-CTO-0.')
          return
        }
        finalCtoNumero = `${ctoSlots.p1.trim()}-${ctoSlots.p2.trim()}-CTO-${ctoSlots.p3.trim()}`
      }
    } else {
      if (isCeo && ceoSlots.p1 && ceoSlots.p2) {
        finalCtoNumero = `${ceoPrefix}-${ceoSlots.p1.trim()}-${ceoSlots.p2.trim()}-CD-1x16`
      } else if (!isCeo && ctoSlots.p1 && ctoSlots.p2 && ctoSlots.p3) {
        finalCtoNumero = `${ctoSlots.p1.trim()}-${ctoSlots.p2.trim()}-CTO-${ctoSlots.p3.trim()}`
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

    if (!lat || !lng) {
      setErrorMsg('É obrigatório capturar a geolocalização por GPS.')
      return
    }

    // Metragem obrigatória apenas para CTO e Rompimento (não para CEO, Validação nem Padronização)
    if (!isCeo && !isValidacao && !isPadronizacao) {
      if (!metrosCabo || parseFloat(metrosCabo) < 0) {
        setErrorMsg('Informe a metragem de cabo utilizada (obrigatório).')
        return
      }
    }

    // Potência obrigatória apenas quando NÃO for CEO nem Padronização
    if (!isCeo && !isPadronizacao) {
      const parsedPotencia = parseFloat(potencia.replace(',', '.'))
      if (!potencia.trim() || isNaN(parsedPotencia) || parsedPotencia < 0) {
        setErrorMsg('Informe o valor da potência aferida (obrigatório e deve ser maior ou igual a 0).')
        return
      }
    }

    // Validação de fotos por tipo
    if (isPadronizacao) {
      if (!fotoAntes.file || !fotoDepois.file) {
        setErrorMsg('Para Padronização de Caixa, informe as fotos de Antes e Depois do serviço.')
        return
      }
    } else if (isRompimento) {
      if (!fotoCaboInicial.file || !fotoCaboFinal.file) {
        setErrorMsg('Para rompimento, informe as fotos do Cabo Inicial e Cabo Final.')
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

    if (!isCeo && !regiao) {
      setErrorMsg('Selecione a região de instalação (obrigatório).')
      return
    }

    const finalRegiao = isCeo
      ? (localCeo === 'arroio_do_sal' ? 'Arroio do Sal' : 'Rondinha')
      : regiao

    setSubmitting(true)

    const finalCorCapilar = (corCapilar && corCapilar !== 'sem_cor' && corCapilar.toLowerCase() !== 'sem cor') ? corCapilar.trim() : null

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
            : isRompimento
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
            tipo_servico: TIPO_SERVICO_DB_MAP[tipoServico] || tipoServico,
            cto_numero: isPadronizacao ? null : (finalCtoNumero || null),
            os_numero: osNumeroAuto,
            empresa_id: empresaId,
            endereco: endereco.trim(),
            bairro: bairro.trim(),
            lat: lat!,
            lng: lng!,
            tecnico_id: tecnicoId,
            metros_cabo_utilizados: (isCeo || isValidacao || isPadronizacao) ? 0 : parseFloat(metrosCabo),
            potencia: (isCeo || isPadronizacao) ? null : (potencia ? parseFloat(potencia.replace(',', '.')) : null),
            cor_capilar_alimentacao: isPadronizacao ? null : finalCorCapilar,
            observacoes: observations || null,
            regiao: finalRegiao,
          },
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

      // Se nem o cache tem o id, força path offline
      if (!userId) {
        setSubmitting(false)
        // Redireciona para path offline (navigator.onLine pode estar errado)
        navigator.onLine
          ? (() => { throw new Error('Sessão expirada. Reconecte-se para enviar esta O.S.') })()
          : (() => { throw new Error('Usuário não identificado offline.') })()
      }

      const user = { id: userId! }


      // 2. Gerar UUID e número sequencial da OS (apenas dígitos)
      // O os_numero usa os últimos 5 dígitos do timestamp para garantir unicidade.
      // O cto_numero agora é digitado manualmente pelo técnico (número inteiro da caixa).
      const osId = generateUUID()
      const osNumeroAuto = String(Date.now()).slice(-5)
      const now = new Date()

      // 3. Criar a Ordem de Serviço (status: concluida)
      // Como o fluxo exige que a OS encerre imediatamente ao ser aberta, definimos o status
      // diretamente como 'concluida' e populamos closed_at.
      const insertPayload: Record<string, any> = {
        id: osId,
        tipo_servico: TIPO_SERVICO_DB_MAP[tipoServico] || tipoServico,
        cto_numero: isPadronizacao ? null : (finalCtoNumero || null),
        os_numero: osNumeroAuto,
        empresa_id: empresaId,
        endereco: endereco.trim(),
        bairro: bairro.trim(),
        lat,
        lng,
        tecnico_id: user.id,
        status: 'concluida',
        closed_at: now.toISOString(),
        metros_cabo_utilizados: (isCeo || isValidacao || isPadronizacao) ? 0 : parseFloat(metrosCabo),
        potencia: (isCeo || isPadronizacao) ? null : (potencia ? parseFloat(potencia.replace(',', '.')) : null),
        cor_capilar_alimentacao: isPadronizacao ? null : finalCorCapilar,
        observacoes: observations || null,
        regiao: finalRegiao,
      }

      let { error: osError } = await supabase
        .from('ordens_servico')
        .insert(insertPayload)

      if (osError && (osError.message?.toLowerCase().includes('bairro') || osError.message?.includes('42703'))) {
        console.warn('Coluna bairro não encontrada no Supabase, tentando insert sem ela:', osError.message)
        const payloadSemBairro = { ...insertPayload }
        delete payloadSemBairro.bairro
        const retry = await supabase.from('ordens_servico').insert(payloadSemBairro)
        osError = retry.error
      }

      if (osError) {
        throw new Error(`Erro ao criar O.S.: ${osError.message}`)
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
          : isRompimento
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

          // Registra o link público e a categoria correspondente no banco
          const { error: dbError } = await supabase
            .from('os_fotos')
            .insert({
              os_id: osId,
              url_foto: url,
              categoria: category,
            })
          if (dbError) {
            fotoErrors.push(`Registro da foto ${category}: ${dbError.message}`)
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
    <div className="space-y-6">
      {/* Botão Voltar */}
      <div className="flex items-center gap-2">
        <Link
          href="/tecnico"
          className="inline-flex items-center gap-1 text-zinc-400 hover:text-white font-bold text-sm bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-1.5 active:scale-95 transition-all"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Voltar</span>
        </Link>
        <h2 className="text-lg font-black text-white">
          {isPadronizacao ? 'Padronização de Caixa' : isRompimento ? 'Registrar Rompimento' : isValidacao ? 'Registrar Validação' : isCeo ? 'Abertura de CEO' : 'Nova Instalação'}
        </h2>
      </div>

      {/* Empresa Ativa vinculada à O.S. */}
      <div className="flex items-center gap-2.5 p-3 bg-zinc-900/90 border border-zinc-800 rounded-xl">
        <Building2 className="h-4 w-4 text-cyan-400 shrink-0" />
        <span className="text-xs text-zinc-400">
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
                  const val = e.target.value
                  setTipoServico(val)
                  setCtoNumero('')
                  setCtoSlots({ p1: '', p2: '', p3: '' })
                  setCeoSlots({ p1: '', p2: '' })
                  setRegiao('')
                  if (val === 'abertura_ceo' || val === 'Abertura de CEO') {
                    setPotencia('')
                    setMetrosCabo('')
                    setCorCapilar('')
                    setFotoContexto({ file: null, preview: null, uploading: false, url: null })
                  } else if (val === 'validacao' || val === 'Validação') {
                    setMetrosCabo('')
                  } else if (val === 'padronizacao_caixa' || val === 'Padronização de Caixa') {
                    setCtoNumero('')
                    setCtoSlots({ p1: '', p2: '', p3: '' })
                    setCeoSlots({ p1: '', p2: '' })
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
                <option value="abertura_cto">Abertura de CTO</option>
                <option value="abertura_ceo">Abertura de CEO</option>
                <option value="validacao">Validação</option>
                <option value="rompimento">Rompimento</option>
                <option value="padronizacao_caixa">Padronização de Caixa</option>
              </select>
            </div>

            {/* Número da CTO/CEO com fixos à mostra */}

            {/* Região - Oculto para CEO (definido automaticamente por prefixo AKS/RD) */}
            {!isCeo && (
              <div className="space-y-2">
                <Label htmlFor="regiao" className="text-sm font-bold text-zinc-300">
                  Selecione a região *
                </Label>
                <select
                  id="regiao"
                  value={regiao}
                  onChange={(e) => setRegiao(e.target.value as 'Arroio do Sal' | 'Rondinha' | '')}
                  className="flex h-12 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-zinc-100 text-sm font-medium focus:outline-none focus:ring-1 focus:ring-cyan-500"
                >
                  <option value="">Selecione a região...</option>
                  <option value="Arroio do Sal">Arroio do Sal</option>
                  <option value="Rondinha">Rondinha</option>
                </select>
              </div>
            )}

            {!isPadronizacao && (<div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-bold text-zinc-300">
                  {isCeo ? 'Número da CEO' : 'Número da CTO'}{!isRompimento ? ' *' : ' (opcional)'}
                </Label>
                <span className="text-[11px] font-mono font-bold text-cyan-400 bg-cyan-950/60 border border-cyan-800/40 px-2 py-0.5 rounded-md">
                  Padrão: {isCeo ? (localCeo === 'arroio_do_sal' ? 'AKS-0-0-CD-1x16' : 'RD-0-0-CD-1x16') : '0-0-CTO-0'}
                </span>
              </div>

              {/* Botões de Seleção do Local da CEO */}
              {isCeo && (
                <div className="space-y-1.5 pb-1">
                  <Label className="text-xs font-semibold text-zinc-400">
                    Local da CEO *
                  </Label>
                  <div className="grid grid-cols-2 gap-2 p-1 bg-zinc-950 border border-zinc-800 rounded-xl">
                    <button
                      type="button"
                      onClick={() => handleLocalCeoChange('rondinha')}
                      className={`h-10 text-xs sm:text-sm font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                        localCeo === 'rondinha'
                          ? 'bg-cyan-600 text-white shadow-md shadow-cyan-900/40'
                          : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900'
                      }`}
                    >
                      <span>Rondinha (RD)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLocalCeoChange('arroio_do_sal')}
                      className={`h-10 text-xs sm:text-sm font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                        localCeo === 'arroio_do_sal'
                          ? 'bg-cyan-600 text-white shadow-md shadow-cyan-900/40'
                          : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900'
                      }`}
                    >
                      <span>Arroio do Sal (AKS)</span>
                    </button>
                  </div>
                </div>
              )}

              {isCeo ? (
                /* CEO: RD-0-0-CD-1x16 ou AKS-0-0-CD-1x16 com fixos à mostra */
                <div className="flex items-center gap-1.5 p-2 bg-zinc-950 border border-zinc-800 rounded-xl">
                  <span className="bg-zinc-900 border border-zinc-750 text-cyan-400 font-mono font-black text-sm px-2.5 py-2.5 rounded-lg select-none shrink-0 shadow-inner">
                    {localCeo === 'arroio_do_sal' ? 'AKS-' : 'RD-'}
                  </span>
                  <Input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder="0"
                    value={ceoSlots.p1}
                    onChange={(e) => updateCeoSlot('p1', e.target.value)}
                    className="flex-1 min-w-[50px] h-11 text-center bg-zinc-900 border-zinc-750 text-cyan-300 placeholder:text-zinc-650 font-mono font-black text-lg focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 rounded-lg p-0"
                  />
                  <span className="text-zinc-500 font-mono font-black text-base select-none shrink-0">
                    -
                  </span>
                  <Input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder="0"
                    value={ceoSlots.p2}
                    onChange={(e) => updateCeoSlot('p2', e.target.value)}
                    className="flex-1 min-w-[50px] h-11 text-center bg-zinc-900 border-zinc-750 text-cyan-300 placeholder:text-zinc-650 font-mono font-black text-lg focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 rounded-lg p-0"
                  />
                  <span className="bg-zinc-900 border border-zinc-750 text-cyan-400 font-mono font-black text-xs sm:text-sm px-2.5 py-2.5 rounded-lg select-none shrink-0 shadow-inner">
                    -CD-1x16
                  </span>
                </div>
              ) : (
                /* CTO: 0-0-CTO-0 com fixos à mostra */
                <div className="flex items-center gap-1.5 p-2 bg-zinc-950 border border-zinc-800 rounded-xl">
                  <Input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder="0"
                    value={ctoSlots.p1}
                    onChange={(e) => updateCtoSlot('p1', e.target.value)}
                    className="flex-1 min-w-[45px] h-11 text-center bg-zinc-900 border-zinc-750 text-cyan-300 placeholder:text-zinc-650 font-mono font-black text-lg focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 rounded-lg p-0"
                  />
                  <span className="text-zinc-500 font-mono font-black text-base select-none shrink-0">
                    -
                  </span>
                  <Input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder="0"
                    value={ctoSlots.p2}
                    onChange={(e) => updateCtoSlot('p2', e.target.value)}
                    className="flex-1 min-w-[45px] h-11 text-center bg-zinc-900 border-zinc-750 text-cyan-300 placeholder:text-zinc-650 font-mono font-black text-lg focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 rounded-lg p-0"
                  />
                  <span className="bg-zinc-900 border border-zinc-750 text-cyan-400 font-mono font-black text-xs sm:text-sm px-2.5 py-2.5 rounded-lg select-none shrink-0 shadow-inner">
                    -CTO-
                  </span>
                  <Input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder="0"
                    value={ctoSlots.p3}
                    onChange={(e) => updateCtoSlot('p3', e.target.value)}
                    className="flex-1 min-w-[45px] h-11 text-center bg-zinc-900 border-zinc-750 text-cyan-300 placeholder:text-zinc-650 font-mono font-black text-lg focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 rounded-lg p-0"
                  />
                </div>
              )}

              <p className="text-[11px] text-zinc-500">
                {isCeo
                  ? `Digite apenas números nos campos "0". Fixos "${localCeo === 'arroio_do_sal' ? 'AKS-' : 'RD-'}" e "-CD-1x16" são automáticos.`
                  : 'Digite apenas números nos campos "0". Fixos traços e "-CTO-" são automáticos.'}
              </p>
            </div>)}

            {/* Endereço e Bairro */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-2">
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

              <div className="space-y-2">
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
            <div className="pt-2 space-y-3">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-bold text-zinc-300">GPS Coordenadas *</Label>
                {gpsAccuracy !== null && (
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${gpsAccuracy <= 30
                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                    : 'bg-red-500/10 text-red-400 border border-red-500/20'
                    }`}>
                    Precisão: {gpsAccuracy.toFixed(1)}m
                  </span>
                )}
              </div>

              {gpsAccuracy !== null && gpsAccuracy > 30 && (
                <div className="flex items-start gap-2 p-3 bg-red-950/20 border border-red-500/20 rounded-lg text-red-400 text-xs">
                  <AlertTriangle className="h-4.5 w-4.5 shrink-0" />
                  <span>Sinal de GPS fraco ({gpsAccuracy.toFixed(1)}m). Tente ir para um local mais aberto antes de salvar.</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <Input
                  type="number"
                  step="any"
                  placeholder="Latitude"
                  value={lat !== null ? lat : ''}
                  onChange={(e) => setLat(e.target.value ? parseFloat(e.target.value) : null)}
                  className="bg-zinc-950 border-zinc-800 text-zinc-300 font-mono text-xs h-11"
                />
                <Input
                  type="number"
                  step="any"
                  placeholder="Longitude"
                  value={lng !== null ? lng : ''}
                  onChange={(e) => setLng(e.target.value ? parseFloat(e.target.value) : null)}
                  className="bg-zinc-950 border-zinc-800 text-zinc-300 font-mono text-xs h-11"
                />
              </div>

              <Button
                type="button"
                onClick={handleCaptureLocation}
                disabled={gpsLoading}
                className="w-full h-11 bg-zinc-800 hover:bg-zinc-700 text-cyan-400 border border-zinc-750 font-bold text-sm rounded-xl active:scale-95"
              >
                {gpsLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    Obtendo GPS...
                  </>
                ) : (
                  <>
                    <MapPin className="h-4.5 w-4.5 mr-2" />
                    Capturar Minha Localização
                  </>
                )}
              </Button>

              {lat !== null && lng !== null && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex justify-between items-center text-xs text-zinc-400 font-semibold px-1">
                    <span>Arraste o pin no mapa para ajustar</span>
                    <span className="text-[10px] bg-cyan-950 text-cyan-400 border border-cyan-800/30 px-1.5 py-0.5 rounded font-bold">Ajustável</span>
                  </div>
                  <div
                    id="map"
                    className="h-48 w-full rounded-xl border border-zinc-800/80 overflow-hidden relative z-10"
                  />
                </div>
              )}
            </div>

            {/* Cabos Utilizados (Metros) - Oculto para CEO e Validação */}
            {!isCeo && !isValidacao && !isPadronizacao && (
              <div className="space-y-2">
                <Label htmlFor="metros_cabo" className="text-sm font-bold text-zinc-300">
                  {isRompimento ? 'Metragem do Trecho (Metros) *' : 'Cabos Utilizados (Metros) *'}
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
                  {isRompimento ? 'Informe a metragem total do trecho rompido.' : 'Informe a metragem de cabo utilizada na instalação.'}
                </p>
              </div>
            )}

            {/* Potência do Sinal (dBm) - Oculto e não aplicável para CEO */}
            {!isCeo && !isPadronizacao && (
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
                  required={!isCeo}
                  className="h-12 bg-zinc-950 border-zinc-800 text-zinc-100 placeholder:text-zinc-600 font-medium"
                />
                <p className="text-[11px] text-zinc-500">
                  Informe o valor da potência aferida (obrigatório, maior ou igual a 0).
                </p>
              </div>
            )}

            {/* Cor do Capilar de Alimentação */}
            {!isPadronizacao && (<div className="space-y-2">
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
                {/* Foto Antes */}
                <div className="space-y-2 border-b border-zinc-800 pb-4">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-bold text-zinc-300">1. Foto Antes do Serviço *</Label>
                    {fotoAntes.preview && <span className="text-[10px] text-emerald-400 font-bold uppercase">Processada</span>}
                  </div>
                  <div className="flex gap-3 items-center">
                    <div className="relative h-20 w-20 shrink-0 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-center overflow-hidden">
                      {fotoAntes.preview ? (
                        <img src={fotoAntes.preview} alt="Antes" className="h-full w-full object-cover" />
                      ) : (
                        <Camera className="h-6 w-6 text-zinc-700" />
                      )}
                    </div>
                    <div className="flex-1">
                      <Button type="button" onClick={() => document.getElementById('input-foto-antes')?.click()} className="w-full h-11 bg-zinc-800 hover:bg-zinc-750 text-zinc-300 text-xs font-bold px-4 rounded-xl border border-zinc-750 active:scale-[0.98] transition-all">
                        {fotoAntes.uploading ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Camera className="h-4 w-4 mr-1.5" />}
                        Foto Antes do Serviço
                      </Button>
                      <input id="input-foto-antes" type="file" accept="image/*" capture="environment" onChange={(e) => handlePhotoChange(e, setFotoAntes)} className="hidden" />
                    </div>
                  </div>
                </div>

                {/* Foto Depois */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-bold text-zinc-300">2. Foto Depois do Serviço *</Label>
                    {fotoDepois.preview && <span className="text-[10px] text-emerald-400 font-bold uppercase">Processada</span>}
                  </div>
                  <div className="flex gap-3 items-center">
                    <div className="relative h-20 w-20 shrink-0 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-center overflow-hidden">
                      {fotoDepois.preview ? (
                        <img src={fotoDepois.preview} alt="Depois" className="h-full w-full object-cover" />
                      ) : (
                        <Camera className="h-6 w-6 text-zinc-700" />
                      )}
                    </div>
                    <div className="flex-1">
                      <Button type="button" onClick={() => document.getElementById('input-foto-depois')?.click()} className="w-full h-11 bg-zinc-800 hover:bg-zinc-750 text-zinc-300 text-xs font-bold px-4 rounded-xl border border-zinc-750 active:scale-[0.98] transition-all">
                        {fotoDepois.uploading ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Camera className="h-4 w-4 mr-1.5" />}
                        Foto Depois do Serviço
                      </Button>
                      <input id="input-foto-depois" type="file" accept="image/*" capture="environment" onChange={(e) => handlePhotoChange(e, setFotoDepois)} className="hidden" />
                    </div>
                  </div>
                </div>
              </>
            ) : isRompimento ? (
              <>
                {/* Cabo Inicial */}
                <div className="space-y-2 border-b border-zinc-800 pb-4">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-bold text-zinc-300">1. Foto do Cabo Inicial *</Label>
                    {fotoCaboInicial.preview && <span className="text-[10px] text-emerald-400 font-bold uppercase">Processada</span>}
                  </div>
                  <div className="flex gap-3 items-center">
                    <div className="relative h-20 w-20 shrink-0 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-center overflow-hidden">
                      {fotoCaboInicial.preview ? (
                        <img src={fotoCaboInicial.preview} alt="Cabo Inicial" className="h-full w-full object-cover" />
                      ) : (
                        <Camera className="h-6 w-6 text-zinc-700" />
                      )}
                    </div>
                    <div className="flex-1">
                      <Button type="button" onClick={() => document.getElementById('input-foto-cabo-inicial')?.click()} className="w-full h-11 bg-zinc-800 hover:bg-zinc-750 text-zinc-300 text-xs font-bold px-4 rounded-xl border border-zinc-750 active:scale-[0.98] transition-all">
                        {fotoCaboInicial.uploading ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Camera className="h-4 w-4 mr-1.5" />}
                        Foto do Cabo Inicial
                      </Button>
                      <input id="input-foto-cabo-inicial" type="file" accept="image/*" capture="environment" onChange={(e) => handlePhotoChange(e, setFotoCaboInicial)} className="hidden" />
                    </div>
                  </div>
                </div>

                {/* Cabo Final */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-bold text-zinc-300">2. Foto do Cabo Final *</Label>
                    {fotoCaboFinal.preview && <span className="text-[10px] text-emerald-400 font-bold uppercase">Processada</span>}
                  </div>
                  <div className="flex gap-3 items-center">
                    <div className="relative h-20 w-20 shrink-0 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-center overflow-hidden">
                      {fotoCaboFinal.preview ? (
                        <img src={fotoCaboFinal.preview} alt="Cabo Final" className="h-full w-full object-cover" />
                      ) : (
                        <Camera className="h-6 w-6 text-zinc-700" />
                      )}
                    </div>
                    <div className="flex-1">
                      <Button type="button" onClick={() => document.getElementById('input-foto-cabo-final')?.click()} className="w-full h-11 bg-zinc-800 hover:bg-zinc-750 text-zinc-300 text-xs font-bold px-4 rounded-xl border border-zinc-750 active:scale-[0.98] transition-all">
                        {fotoCaboFinal.uploading ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Camera className="h-4 w-4 mr-1.5" />}
                        Foto do Cabo Final
                      </Button>
                      <input id="input-foto-cabo-final" type="file" accept="image/*" capture="environment" onChange={(e) => handlePhotoChange(e, setFotoCaboFinal)} className="hidden" />
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <>
                {/* Foto Poste — sempre */}
                <div className="space-y-2 border-b border-zinc-800 pb-4">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-bold text-zinc-300">1. Foto do Poste *</Label>
                    {fotoPoste.preview && <span className="text-[10px] text-emerald-400 font-bold uppercase">Processada</span>}
                  </div>
                  <div className="flex gap-3 items-center">
                    <div className="relative h-20 w-20 shrink-0 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-center overflow-hidden">
                      {fotoPoste.preview ? (
                        <img src={fotoPoste.preview} alt="Poste" className="h-full w-full object-cover" />
                      ) : (
                        <Camera className="h-6 w-6 text-zinc-700" />
                      )}
                    </div>
                    <div className="flex-1">
                      <Button type="button" onClick={() => document.getElementById('input-foto-poste')?.click()} className="w-full h-11 bg-zinc-800 hover:bg-zinc-750 text-zinc-300 text-xs font-bold px-4 rounded-xl border border-zinc-750 active:scale-[0.98] transition-all">
                        {fotoPoste.uploading ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Camera className="h-4 w-4 mr-1.5" />}
                        Tirar Foto do Poste
                      </Button>
                      <input id="input-foto-poste" type="file" accept="image/*" capture="environment" onChange={(e) => handlePhotoChange(e, setFotoPoste)} className="hidden" />
                    </div>
                  </div>
                </div>

                {/* Foto Caixa Aberta — apenas Abertura de CTO */}
                {isCto && (
                  <div className="space-y-2 border-b border-zinc-800 pb-4">
                    <div className="flex items-center justify-between">
                      <Label className="text-sm font-bold text-zinc-300">2. Foto da Caixa Aberta (Fusão/Splitter) *</Label>
                      {fotoAberta.preview && <span className="text-[10px] text-emerald-400 font-bold uppercase">Processada</span>}
                    </div>
                    <div className="flex gap-3 items-center">
                      <div className="relative h-20 w-20 shrink-0 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-center overflow-hidden">
                        {fotoAberta.preview ? (
                          <img src={fotoAberta.preview} alt="Caixa Aberta" className="h-full w-full object-cover" />
                        ) : (
                          <Camera className="h-6 w-6 text-zinc-700" />
                        )}
                      </div>
                      <div className="flex-1">
                        <Button type="button" onClick={() => document.getElementById('input-foto-aberta')?.click()} className="w-full h-11 bg-zinc-800 hover:bg-zinc-750 text-zinc-300 text-xs font-bold px-4 rounded-xl border border-zinc-750 active:scale-[0.98] transition-all">
                          {fotoAberta.uploading ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Camera className="h-4 w-4 mr-1.5" />}
                          Tirar Foto Interna
                        </Button>
                        <input id="input-foto-aberta" type="file" accept="image/*" capture="environment" onChange={(e) => handlePhotoChange(e, setFotoAberta)} className="hidden" />
                      </div>
                    </div>
                  </div>
                )}

                {/* Foto Caixa Fechada — sempre */}
                <div className="space-y-2 border-b border-zinc-800 pb-4">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-bold text-zinc-300">
                      {isCto ? '3.' : '2.'} Foto da Caixa Fechada (Identificação) *
                    </Label>
                    {fotoFechada.preview && <span className="text-[10px] text-emerald-400 font-bold uppercase">Processada</span>}
                  </div>
                  <div className="flex gap-3 items-center">
                    <div className="relative h-20 w-20 shrink-0 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-center overflow-hidden">
                      {fotoFechada.preview ? (
                        <img src={fotoFechada.preview} alt="Caixa Fechada" className="h-full w-full object-cover" />
                      ) : (
                        <Camera className="h-6 w-6 text-zinc-700" />
                      )}
                    </div>
                    <div className="flex-1">
                      <Button type="button" onClick={() => document.getElementById('input-foto-fechada')?.click()} className="w-full h-11 bg-zinc-800 hover:bg-zinc-750 text-zinc-300 text-xs font-bold px-4 rounded-xl border border-zinc-750 active:scale-[0.98] transition-all">
                        {fotoFechada.uploading ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Camera className="h-4 w-4 mr-1.5" />}
                        Tirar Foto Externa
                      </Button>
                      <input id="input-foto-fechada" type="file" accept="image/*" capture="environment" onChange={(e) => handlePhotoChange(e, setFotoFechada)} className="hidden" />
                    </div>
                  </div>
                </div>

                {/* Foto Potência — oculta para CEO */}
                {!isCeo && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-sm font-bold text-zinc-300">
                        {isCto ? '4.' : '3.'} Foto da Potência da Caixa *
                      </Label>
                      {fotoContexto.preview && <span className="text-[10px] text-emerald-400 font-bold uppercase">Processada</span>}
                    </div>
                    <div className="flex gap-3 items-center">
                      <div className="relative h-20 w-20 shrink-0 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-center overflow-hidden">
                        {fotoContexto.preview ? (
                          <img src={fotoContexto.preview} alt="Potência da Caixa" className="h-full w-full object-cover" />
                        ) : (
                          <Camera className="h-6 w-6 text-zinc-700" />
                        )}
                      </div>
                      <div className="flex-1">
                        <Button type="button" onClick={() => document.getElementById('input-foto-contexto')?.click()} className="w-full h-11 bg-zinc-800 hover:bg-zinc-750 text-zinc-300 text-xs font-bold px-4 rounded-xl border border-zinc-750 active:scale-[0.98] transition-all">
                          {fotoContexto.uploading ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Camera className="h-4 w-4 mr-1.5" />}
                          Tirar Foto da Potência
                        </Button>
                        <input id="input-foto-contexto" type="file" accept="image/*" capture="environment" onChange={(e) => handlePhotoChange(e, setFotoContexto)} className="hidden" />
                      </div>
                    </div>
                  </div>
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
          className="w-full h-14 bg-cyan-600 hover:bg-cyan-500 text-white font-black text-lg rounded-2xl active:scale-[0.98] transition-all shadow-lg shadow-cyan-900/30 disabled:opacity-50"
        >
          {submitting ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin mr-2" />
              Salvando...
            </>
          ) : (
            isPadronizacao
              ? 'Registrar Padronização'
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
