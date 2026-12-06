'use client'

import { useEffect, useRef, useState } from 'react'
import type { Map as LeafletMap, Marker as LeafletMarker } from 'leaflet'
import { MapPin, Loader2, AlertTriangle } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import 'leaflet/dist/leaflet.css'

interface GpsLocationPickerProps {
  mapId: string
  label: string
  lat: number | null
  lng: number | null
  accuracy: number | null
  buttonLabel?: string
  onChange: (lat: number | null, lng: number | null, accuracy: number | null) => void
}

export function GpsLocationPicker({
  mapId,
  label,
  lat,
  lng,
  accuracy,
  buttonLabel = 'Capturar Minha Localização',
  onChange,
}: GpsLocationPickerProps) {
  const mapRef = useRef<LeafletMap | null>(null)
  const markerRef = useRef<LeafletMarker | null>(null)
  const onChangeRef = useRef(onChange)

  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  const [gpsLoading, setGpsLoading] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined' || lat === null || lng === null) {
      if (mapRef.current) {
        mapRef.current.remove()
        mapRef.current = null
        markerRef.current = null
      }
      return
    }

    const mapContainer = document.getElementById(mapId)
    if (!mapContainer) return

    if (mapRef.current) {
      const currentMarkerLatLng = markerRef.current?.getLatLng()
      if (
        currentMarkerLatLng &&
        (Math.abs(currentMarkerLatLng.lat - lat) > 0.00001 ||
          Math.abs(currentMarkerLatLng.lng - lng) > 0.00001)
      ) {
        markerRef.current?.setLatLng([lat, lng])
        mapRef.current.setView([lat, lng], 16)
      }
      return
    }

    let cancelled = false

    import('leaflet').then((L) => {
      if (cancelled) return
      const container = document.getElementById(mapId)
      if (!container || mapRef.current) return

      delete (L.Icon.Default.prototype as { _getIconUrl?: unknown })._getIconUrl
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
        iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
        shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
      })

      const map = L.map(mapId).setView([lat, lng], 16)
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
      }).addTo(map)

      const marker = L.marker([lat, lng], { draggable: true }).addTo(map)
      marker.on('dragend', () => {
        const newLatLng = marker.getLatLng()
        onChangeRef.current(newLatLng.lat, newLatLng.lng, null)
      })

      mapRef.current = map
      markerRef.current = marker
    })

    return () => {
      cancelled = true
    }
  }, [lat, lng, mapId])

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove()
        mapRef.current = null
        markerRef.current = null
      }
    }
  }, [])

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

  function handleCaptureLocation() {
    if (!navigator.geolocation) {
      if (
        typeof window !== 'undefined' &&
        window.location.protocol !== 'https:' &&
        window.location.hostname !== 'localhost' &&
        window.location.hostname !== '127.0.0.1'
      ) {
        alert('Erro: A geolocalização exige uma conexão segura (HTTPS). Por favor, acesse o site utilizando HTTPS ou verifique as configurações do seu servidor.')
      } else {
        alert('Seu navegador não suporta geolocalização.')
      }
      return
    }

    setGpsLoading(true)

    const optionsHigh = { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    const optionsLow = { enableHighAccuracy: false, timeout: 15000, maximumAge: 0 }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        onChangeRef.current(
          position.coords.latitude,
          position.coords.longitude,
          position.coords.accuracy
        )
        setGpsLoading(false)
      },
      (error) => {
        console.warn('Falha ao obter localização com alta precisão. Tentando modo de baixa precisão...', error)
        if (error.code === error.TIMEOUT || error.code === error.POSITION_UNAVAILABLE) {
          navigator.geolocation.getCurrentPosition(
            (lowPos) => {
              onChangeRef.current(
                lowPos.coords.latitude,
                lowPos.coords.longitude,
                lowPos.coords.accuracy
              )
              setGpsLoading(false)
            },
            handleGeoError,
            optionsLow
          )
        } else {
          handleGeoError(error)
        }
      },
      optionsHigh
    )
  }

  return (
    <div className="pt-2 space-y-3 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <Label className="text-sm font-bold text-zinc-300 leading-snug">{label}</Label>
        {accuracy !== null && (
          <span
            className={`text-xs font-bold px-2 py-0.5 rounded-full shrink-0 ${
              accuracy <= 30
                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                : 'bg-red-500/10 text-red-400 border border-red-500/20'
            }`}
          >
            Precisão: {accuracy.toFixed(1)}m
          </span>
        )}
      </div>

      {accuracy !== null && accuracy > 30 && (
        <div className="flex items-start gap-2 p-3 bg-red-950/20 border border-red-500/20 rounded-lg text-red-400 text-xs">
          <AlertTriangle className="h-4.5 w-4.5 shrink-0" />
          <span>Sinal de GPS fraco ({accuracy.toFixed(1)}m). Tente ir para um local mais aberto antes de salvar.</span>
        </div>
      )}

      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5">
        <Input
          type="number"
          step="any"
          placeholder="Latitude"
          value={lat !== null ? lat : ''}
          onChange={(e) => onChange(e.target.value ? parseFloat(e.target.value) : null, lng, null)}
          className="bg-zinc-950 border-zinc-800 text-zinc-300 font-mono text-xs h-11 min-w-0"
        />
        <Input
          type="number"
          step="any"
          placeholder="Longitude"
          value={lng !== null ? lng : ''}
          onChange={(e) => onChange(lat, e.target.value ? parseFloat(e.target.value) : null, null)}
          className="bg-zinc-950 border-zinc-800 text-zinc-300 font-mono text-xs h-11 min-w-0"
        />
      </div>

      <Button
        type="button"
        onClick={handleCaptureLocation}
        disabled={gpsLoading}
        className="w-full h-auto min-h-11 py-2.5 px-3 bg-zinc-800 hover:bg-zinc-700 text-cyan-400 border border-zinc-750 font-bold text-xs min-[380px]:text-sm rounded-xl active:scale-95 whitespace-normal text-center leading-tight"
      >
        {gpsLoading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin mr-2 shrink-0" />
            <span>Obtendo GPS...</span>
          </>
        ) : (
          <>
            <MapPin className="h-4.5 w-4.5 mr-2 shrink-0" />
            <span>{buttonLabel}</span>
          </>
        )}
      </Button>

      {lat !== null && lng !== null && (
        <div className="space-y-1.5 pt-1">
          <div className="flex justify-between items-center text-xs text-zinc-400 font-semibold px-1">
            <span>Arraste o pin no mapa para ajustar</span>
            <span className="text-[10px] bg-cyan-950 text-cyan-400 border border-cyan-800/30 px-1.5 py-0.5 rounded font-bold">
              Ajustável
            </span>
          </div>
          <div
            id={mapId}
            className="h-48 w-full rounded-xl border border-zinc-800/80 overflow-hidden relative z-10"
          />
        </div>
      )}
    </div>
  )
}
