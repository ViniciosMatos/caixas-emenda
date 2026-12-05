'use client'

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { getMinhasEmpresas, EmpresaVinculada } from '@/app/(mobile)/tecnico/tecnico-actions'

export type Empresa = EmpresaVinculada

interface EmpresaAtivaContextType {
  empresaAtiva: Empresa | null
  empresas: Empresa[]
  setEmpresaAtiva: (empresa: Empresa) => void
  loading: boolean
}

const EmpresaAtivaContext = createContext<EmpresaAtivaContextType>({
  empresaAtiva: null,
  empresas: [],
  setEmpresaAtiva: () => {},
  loading: true,
})

export function EmpresaAtivaProvider({ children }: { children: React.ReactNode }) {
  const [empresas, setEmpresas] = useState<Empresa[]>([])
  const [empresaAtiva, setEmpresaAtivaState] = useState<Empresa | null>(null)
  const [loading, setLoading] = useState(true)

  // Salva a empresa ativa no state e no localStorage (nunca reseta em reload ou nova OS)
  const setEmpresaAtiva = useCallback((empresa: Empresa) => {
    setEmpresaAtivaState(empresa)
    localStorage.setItem('cached_empresa_id', empresa.id)
    localStorage.setItem('cached_empresa_nome', empresa.nome)
  }, [])

  useEffect(() => {
    async function initEmpresas() {
      // 1. Restaurar lista cacheada completa (inclui regiões e padrões por empresa)
      const cachedId = localStorage.getItem('cached_empresa_id')
      const cachedNome = localStorage.getItem('cached_empresa_nome')
      let restoredFromList = false

      const cachedList = localStorage.getItem('cached_empresa_ids_list')
      if (cachedList) {
        try {
          const parsed: Empresa[] = JSON.parse(cachedList)
          if (Array.isArray(parsed) && parsed.length > 0) {
            setEmpresas(parsed)
            const matched = (cachedId && parsed.find((e) => e.id === cachedId)) || parsed[0]
            setEmpresaAtiva(matched)
            restoredFromList = true
          }
        } catch {}
      }

      if (!restoredFromList && cachedId && cachedNome) {
        setEmpresaAtivaState({
          id: cachedId,
          nome: cachedNome,
          cto_padrao_ativo: false,
          ceo_padrao_ativo: false,
          ceo_sufixo: '-CD-1x16',
          cto_template: null,
          ceo_template: null,
          regioes: [],
        })
      }

      // 3. Se estiver online, buscar lista atualizada do servidor
      if (navigator.onLine) {
        try {
          const lista = await getMinhasEmpresas()

          if (Array.isArray(lista) && lista.length > 0) {
            setEmpresas(lista)
            localStorage.setItem('cached_empresa_ids_list', JSON.stringify(lista))

            // Se a empresa previamente selecionada ainda é válida, mantém
            const aindaValida = lista.find((e) => e.id === cachedId)
            if (aindaValida) {
              setEmpresaAtiva(aindaValida)
            } else {
              // Senão seleciona a primeira da lista como padrão
              setEmpresaAtiva(lista[0])
            }
          }
        } catch (err) {
          console.warn('Erro ao carregar empresas vinculadas:', err)
        }
      }

      setLoading(false)
    }

    initEmpresas()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <EmpresaAtivaContext.Provider value={{ empresaAtiva, empresas, setEmpresaAtiva, loading }}>
      {children}
    </EmpresaAtivaContext.Provider>
  )
}

export function useEmpresaAtiva() {
  return useContext(EmpresaAtivaContext)
}
