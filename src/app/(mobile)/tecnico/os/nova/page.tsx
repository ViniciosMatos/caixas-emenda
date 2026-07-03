'use client'

import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { createClient } from '@/utils/supabase/client'
import { MapPin, Camera, Loader2, CheckCircle2, AlertTriangle, ArrowLeft } from 'lucide-react'
import imageCompression from 'browser-image-compression'

interface Empresa {
  id: string
  nome: string
}

interface PhotoState {
  file: File | null
  preview: string | null
  uploading: boolean
  url: string | null
}

export default function NovaOS() {
  const router = useRouter()
  const supabase = createClient()

  // Form Fields
  const [ctoNumero, setCtoNumero] = useState('')
  const [empresaId, setEmpresaId] = useState('')
  const [endereco, setEndereco] = useState('')
  const [lat, setLat] = useState<number | null>(null)
  const [lng, setLng] = useState<number | null>(null)
  const [materials, setMaterials] = useState('')
  const [observations, setObservations] = useState('')

  // GPS Accuracy
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null)
  const [gpsLoading, setGpsLoading] = useState(false)

  // Dropdown list
  const [empresas, setEmpresas] = useState<Empresa[]>([])
  
  // Imagens obrigatórias
  const [fotoPoste, setFotoPoste] = useState<PhotoState>({ file: null, preview: null, uploading: false, url: null })
  const [fotoAberta, setFotoAberta] = useState<PhotoState>({ file: null, preview: null, uploading: false, url: null })
  const [fotoFechada, setFotoFechada] = useState<PhotoState>({ file: null, preview: null, uploading: false, url: null })

  // Status de submissão do formulário
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  // Carregar as empresas e buscar o ID da empresa do técnico para pré-selecionar
  useEffect(() => {
    async function loadInitialData() {
      // 1. Empresas
      const { data, error } = await supabase
        .from('empresas')
        .select('id, nome')
        .eq('ativa', true)
        .order('nome')
      if (!error && data) {
        setEmpresas(data)
      }

      // 2. Tentar pegar empresa_id do técnico logado
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('empresa_id')
          .eq('id', user.id)
          .single()
        if (profile?.empresa_id) {
          setEmpresaId(profile.empresa_id)
        }
      }
    }
    loadInitialData()
  }, [])

  // Geolocation API
  function handleCaptureLocation() {
    if (!navigator.geolocation) {
      alert('Seu navegador não suporta geolocalização.')
      return
    }

    setGpsLoading(true)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLat(position.coords.latitude)
        setLng(position.coords.longitude)
        setGpsAccuracy(position.coords.accuracy)
        setGpsLoading(false)
      },
      (error) => {
        console.error(error)
        alert('Erro ao capturar localização. Por favor, verifique as permissões de GPS.')
        setGpsLoading(false)
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
    )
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
      // Configuração para compressão (máximo de 500kb)
      const options = {
        maxSizeMB: 0.48, // ~500kb
        maxWidthOrHeight: 1280,
        useWebWorker: true,
      }

      const compressedFile = await imageCompression(file, options)
      const previewUrl = URL.createObjectURL(compressedFile)

      setPhotoState({
        file: compressedFile,
        preview: previewUrl,
        uploading: false,
        url: null,
      })
    } catch (error) {
      console.error('Erro na compressão:', error)
      alert('Erro ao processar imagem.')
      setPhotoState((prev) => ({ ...prev, uploading: false }))
    }
  }

  // Função para fazer o upload da foto no Storage do Supabase
  async function uploadPhotoToStorage(file: File, osId: string, typeName: string): Promise<string> {
    const fileExt = file.name.split('.').pop() || 'jpg'
    const fileName = `${osId}/${typeName}_${Date.now()}.${fileExt}`
    
    // Bucket 'os-fotos' deve estar configurado no Supabase
    const { data, error } = await supabase.storage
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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErrorMsg(null)
    setSuccessMsg(null)

    // Validações
    if (!ctoNumero || !empresaId || !endereco) {
      setErrorMsg('Preencha os campos obrigatórios: CTO, Provedor e Endereço.')
      return
    }

    if (!lat || !lng) {
      setErrorMsg('É obrigatório capturar a geolocalização por GPS.')
      return
    }

    if (!fotoPoste.file || !fotoAberta.file || !fotoFechada.file) {
      setErrorMsg('Todas as 3 fotos (Poste, Caixa Aberta e Caixa Fechada) são obrigatórias.')
      return
    }

    setSubmitting(true)

    try {
      // 1. Pegar técnico logado
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        throw new Error('Usuário não autenticado no Supabase.')
      }

      // 2. Criar a Ordem de Serviço
      const { data: osData, error: osError } = await supabase
        .from('ordens_servico')
        .insert({
          cto_numero: ctoNumero,
          empresa_id: empresaId,
          endereco,
          lat,
          lng,
          tecnico_id: user.id,
          status: 'em_andamento',
          materiais_utilizados: materials || null,
          observacoes: observations || null,
        })
        .select()
        .single()

      if (osError || !osData) {
        throw new Error(`Erro ao criar O.S.: ${osError?.message}`)
      }

      const osId = osData.id

      // 3. Fazer uploads de fotos no Storage e salvar na tabela `os_fotos`
      const uploadPromises = [
        { state: fotoPoste, category: 'poste' as const },
        { state: fotoAberta, category: 'caixa_aberta' as const },
        { state: fotoFechada, category: 'caixa_fechada' as const },
      ].map(async ({ state, category }) => {
        const url = await uploadPhotoToStorage(state.file!, osId, category)
        
        // Registrar no banco
        const { error: dbError } = await supabase
          .from('os_fotos')
          .insert({
            os_id: osId,
            url_foto: url,
            categoria: category,
          })

        if (dbError) {
          throw new Error(`Erro ao registrar foto no banco: ${dbError.message}`)
        }
      })

      await Promise.all(uploadPromises)

      setSuccessMsg('Ordem de Serviço criada com sucesso!')
      setTimeout(() => {
        router.push('/tecnico')
        router.refresh()
      }, 1500)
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
        <h2 className="text-lg font-black text-white">Nova Instalação</h2>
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
            
            {/* CTO Número */}
            <div className="space-y-2">
              <Label htmlFor="cto" className="text-sm font-bold text-zinc-300">
                Número da CTO *
              </Label>
              <Input
                id="cto"
                value={ctoNumero}
                onChange={(e) => setCtoNumero(e.target.value)}
                placeholder="Ex: CTO-12 ou Box 04"
                required
                className="h-12 bg-zinc-950 border-zinc-800 text-zinc-100 placeholder:text-zinc-600 font-semibold"
              />
            </div>

            {/* Empresa Dropdown */}
            <div className="space-y-2">
              <Label htmlFor="empresa" className="text-sm font-bold text-zinc-300">
                Provedor / Empresa *
              </Label>
              <select
                id="empresa"
                value={empresaId}
                onChange={(e) => setEmpresaId(e.target.value)}
                required
                className="flex w-full h-12 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1 text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:ring-1 focus:ring-cyan-500 font-semibold"
              >
                <option value="" className="text-zinc-700">Selecione uma empresa</option>
                {empresas.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.nome}
                  </option>
                ))}
              </select>
            </div>

            {/* Endereço */}
            <div className="space-y-2">
              <Label htmlFor="endereco" className="text-sm font-bold text-zinc-300">
                Endereço de Instalação *
              </Label>
              <Input
                id="endereco"
                value={endereco}
                onChange={(e) => setEndereco(e.target.value)}
                placeholder="Rua, Número, Bairro"
                required
                className="h-12 bg-zinc-950 border-zinc-800 text-zinc-100 placeholder:text-zinc-600 font-medium"
              />
            </div>
            
            {/* GPS Localização */}
            <div className="pt-2 space-y-3">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-bold text-zinc-300">GPS Coordenadas *</Label>
                {gpsAccuracy !== null && (
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                    gpsAccuracy <= 30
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
                  placeholder="Latitude"
                  value={lat !== null ? lat.toFixed(6) : ''}
                  disabled
                  className="bg-zinc-950 border-zinc-800 text-zinc-400 font-mono text-xs h-11"
                />
                <Input
                  placeholder="Longitude"
                  value={lng !== null ? lng.toFixed(6) : ''}
                  disabled
                  className="bg-zinc-950 border-zinc-800 text-zinc-400 font-mono text-xs h-11"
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
            </div>

            {/* Materiais Utilizados */}
            <div className="space-y-2">
              <Label htmlFor="materiais" className="text-sm font-bold text-zinc-300">
                Materiais Utilizados
              </Label>
              <textarea
                id="materiais"
                value={materials}
                onChange={(e) => setMaterials(e.target.value)}
                placeholder="Ex: 100m Cabo Drop, 2 Conectores APC, 1 PTO"
                rows={3}
                className="flex w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100 placeholder:text-zinc-650 text-sm focus:outline-none focus:ring-1 focus:ring-cyan-500 font-medium"
              />
            </div>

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
            
            {/* Foto 1: Poste */}
            <div className="space-y-2 border-b border-zinc-850 pb-4">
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
                <label className="flex-1">
                  <span className="flex h-11 items-center justify-center bg-zinc-800 hover:bg-zinc-750 text-zinc-300 text-xs font-bold px-4 rounded-xl border border-zinc-750 cursor-pointer active:scale-[0.98] transition-all">
                    {fotoPoste.uploading ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Camera className="h-4 w-4 mr-1.5" />}
                    Tirar Foto do Poste
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => handlePhotoChange(e, setFotoPoste)}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* Foto 2: Caixa Aberta */}
            <div className="space-y-2 border-b border-zinc-850 pb-4">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-bold text-zinc-300">2. Foto da Caixa Aberta (Fusão/Splitt) *</Label>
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
                <label className="flex-1">
                  <span className="flex h-11 items-center justify-center bg-zinc-800 hover:bg-zinc-750 text-zinc-300 text-xs font-bold px-4 rounded-xl border border-zinc-750 cursor-pointer active:scale-[0.98] transition-all">
                    {fotoAberta.uploading ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Camera className="h-4 w-4 mr-1.5" />}
                    Tirar Foto Interna
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => handlePhotoChange(e, setFotoAberta)}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* Foto 3: Caixa Fechada */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-bold text-zinc-300">3. Foto da Caixa Fechada (Identificação) *</Label>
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
                <label className="flex-1">
                  <span className="flex h-11 items-center justify-center bg-zinc-800 hover:bg-zinc-750 text-zinc-300 text-xs font-bold px-4 rounded-xl border border-zinc-750 cursor-pointer active:scale-[0.98] transition-all">
                    {fotoFechada.uploading ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Camera className="h-4 w-4 mr-1.5" />}
                    Tirar Foto Externa
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => handlePhotoChange(e, setFotoFechada)}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

          </CardContent>
        </Card>

        {/* Salvar Ordem de Serviço */}
        <Button
          type="submit"
          disabled={submitting}
          className="w-full h-14 bg-cyan-600 hover:bg-cyan-500 text-white font-black text-lg rounded-2xl active:scale-[0.98] transition-all shadow-lg shadow-cyan-900/30 disabled:opacity-50"
        >
          {submitting ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin mr-2" />
              Salvando Instalação...
            </>
          ) : (
            'Salvar e Iniciar Instalação'
          )}
        </Button>
      </form>
    </div>
  )
}
