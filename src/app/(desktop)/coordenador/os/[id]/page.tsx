import React from 'react'
import { redirect, notFound } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import OSDetailClient from './OSDetailClient'

// Tipagem completa dos detalhes da O.S.
export interface OSDetail {
  id: string
  cto_numero: string
  os_numero: string | null
  endereco: string
  lat: number | null
  lng: number | null
  status: 'aberta' | 'em_andamento' | 'pendente' | 'concluida'
  materiais_utilizados: string | null
  observacoes: string | null
  created_at: string
  closed_at: string | null
  tecnico: {
    nome: string
  } | null
  empresa: {
    nome: string
  } | null
  fotos: {
    id: string
    url_foto: string
    categoria: string
  }[]
}

export default async function OSDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createClient()

  // 1. Verificar autenticação
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/')

  // 2. Buscar a O.S. com joins para técnico e empresa
  const { data: os, error } = await supabase
    .from('ordens_servico')
    .select(`
      id,
      cto_numero,
      os_numero,
      endereco,
      lat,
      lng,
      status,
      materiais_utilizados,
      observacoes,
      created_at,
      closed_at,
      tecnico:profiles!tecnico_id ( nome ),
      empresa:empresas!empresa_id ( nome )
    `)
    .eq('id', id)
    .single()

  if (error || !os) {
    notFound()
  }

  // 3. Buscar fotos associadas à O.S.
  const { data: fotos } = await supabase
    .from('os_fotos')
    .select('id, url_foto, categoria')
    .eq('os_id', id)

  // Montar o objeto completo
  const detail: OSDetail = {
    id: os.id,
    cto_numero: os.cto_numero,
    os_numero: os.os_numero,
    endereco: os.endereco,
    lat: os.lat,
    lng: os.lng,
    status: os.status,
    materiais_utilizados: os.materiais_utilizados,
    observacoes: os.observacoes,
    created_at: os.created_at,
    closed_at: os.closed_at,
    tecnico: os.tecnico as any,
    empresa: os.empresa as any,
    fotos: fotos || [],
  }

  return <OSDetailClient os={detail} />
}
