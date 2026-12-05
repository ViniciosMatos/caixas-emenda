'use client'

import { useRouter } from 'next/navigation'
import { Settings2, Building2 } from 'lucide-react'
import { EmpresaPadroesEditor } from '@/components/desktop/EmpresaPadroesEditor'
import { saveCoordenadorEmpresaPadroes } from './padroes-actions'

interface Props {
  empresaNome: string
  ctoTemplate: string | null
  ceoTemplate: string | null
  regioes: { id: string; nome: string; sigla_ceo: string | null }[]
}

export default function CoordenadorPadroesClient({
  empresaNome,
  ctoTemplate,
  ceoTemplate,
  regioes,
}: Props) {
  const router = useRouter()

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h2 className="text-2xl font-black text-white flex items-center gap-2.5">
          <Settings2 className="h-6 w-6 text-cyan-400" />
          <span>Padrões e Regiões</span>
        </h2>
        <p className="text-zinc-500 text-sm mt-1">
          Configure os formatos de CTO/CEO e as regiões exibidas exclusivamente para os técnicos da sua empresa.
        </p>
      </div>

      <div className="flex items-center gap-2.5 p-3.5 bg-zinc-900 border border-zinc-800 rounded-xl">
        <Building2 className="h-4.5 w-4.5 text-cyan-400 shrink-0" />
        <span className="text-xs text-zinc-400">
          Empresa configurada: <strong className="text-zinc-100 font-bold">{empresaNome}</strong>
        </span>
      </div>

      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6">
        <EmpresaPadroesEditor
          initialCtoTemplate={ctoTemplate}
          initialCeoTemplate={ceoTemplate}
          initialRegioes={regioes}
          accent="cyan"
          onSave={async (payload) => {
            await saveCoordenadorEmpresaPadroes(payload)
            router.refresh()
          }}
        />
      </div>
    </div>
  )
}
