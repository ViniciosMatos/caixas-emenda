'use client'

import { useState } from 'react'
import { Plus, Trash2, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react'
import {
  CEO_PRESETS,
  CTO_PRESETS,
  formatTemplateExample,
  templateUsesSigla,
  type RegiaoInput,
} from '@/lib/padraoCaixa'

interface EmpresaPadroesEditorProps {
  initialCtoTemplate: string | null
  initialCeoTemplate: string | null
  initialRegioes: { nome: string; sigla_ceo: string | null }[]
  accent?: 'cyan' | 'amber'
  submitLabel?: string
  onSave: (payload: {
    cto_template: string | null
    ceo_template: string | null
    regioes: RegiaoInput[]
  }) => Promise<void>
}

interface PatternSectionProps {
  title: string
  presets: readonly { id: string; label: string; template: string }[]
  value: string
  siglaExemplo: string
  focusRingClass: string
  badgeClass: string
  onChange: (next: string) => void
}

function PatternSection({
  title,
  presets,
  value,
  siglaExemplo,
  focusRingClass,
  badgeClass,
  onChange,
}: PatternSectionProps) {
  const matchedPreset = presets.find((p) => p.template === value)
  const [customMode, setCustomMode] = useState(!matchedPreset && value !== '')

  const selectedMode = customMode ? '__custom__' : (matchedPreset?.id ?? 'livre')
  const isLivre = !customMode && value === ''

  return (
    <div className="bg-zinc-950/60 border border-zinc-800 rounded-xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wider text-zinc-300">{title}</p>
        <span className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-md border ${badgeClass}`}>
          Prévia: {formatTemplateExample(isLivre ? null : value, siglaExemplo)}
        </span>
      </div>

      <select
        value={selectedMode}
        onChange={(e) => {
          const id = e.target.value
          if (id === '__custom__') {
            setCustomMode(true)
            if (!value) onChange('{SIGLA}-{N}-{N}-cd-16')
            return
          }
          setCustomMode(false)
          const found = presets.find((p) => p.id === id)
          onChange(found ? found.template : '')
        }}
        className={`w-full h-10 px-3 bg-zinc-900 border border-zinc-800 rounded-lg text-xs text-zinc-100 font-medium focus:outline-none focus:ring-1 ${focusRingClass}`}
      >
        {presets.map((preset) => (
          <option key={preset.id} value={preset.id}>
            {preset.label}
          </option>
        ))}
        <option value="__custom__">Personalizado (montar partes fixas + variáveis)</option>
      </select>

      {!isLivre && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-zinc-500 mr-1">Inserir:</span>
            <button
              type="button"
              onClick={() => {
                setCustomMode(true)
                onChange(`${value}{SIGLA}`)
              }}
              className="text-[11px] font-mono font-bold bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 px-2 py-1 rounded-md cursor-pointer"
            >
              + Região {'{SIGLA}'}
            </button>
            <button
              type="button"
              onClick={() => {
                setCustomMode(true)
                onChange(`${value}{N}`)
              }}
              className="text-[11px] font-mono font-bold bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 px-2 py-1 rounded-md cursor-pointer"
            >
              + Número {'{N}'}
            </button>
          </div>

          <input
            type="text"
            value={value}
            onChange={(e) => {
              setCustomMode(true)
              onChange(e.target.value)
            }}
            placeholder="Ex: {SIGLA}-{N}-{N}-cd-16"
            className={`w-full h-9 px-3 bg-zinc-900 border border-zinc-800 rounded-lg text-xs font-mono text-zinc-100 focus:outline-none focus:ring-1 ${focusRingClass}`}
          />
          <p className="text-[11px] text-zinc-500">
            Use <code className="text-zinc-300">{'{SIGLA}'}</code> para a sigla da região,{' '}
            <code className="text-zinc-300">{'{N}'}</code> para campos numéricos e texto livre para partes fixas (ex:{' '}
            <code className="text-zinc-300">-cd-16</code>).
          </p>
        </div>
      )}
    </div>
  )
}

export function EmpresaPadroesEditor({
  initialCtoTemplate,
  initialCeoTemplate,
  initialRegioes,
  accent = 'cyan',
  submitLabel = 'Salvar Padrões e Regiões',
  onSave,
}: EmpresaPadroesEditorProps) {
  const [ctoTemplate, setCtoTemplate] = useState(initialCtoTemplate || '')
  const [ceoTemplate, setCeoTemplate] = useState(initialCeoTemplate || '')
  const [regioes, setRegioes] = useState<{ nome: string; sigla_ceo: string }[]>(
    initialRegioes.map((r) => ({
      nome: r.nome,
      sigla_ceo: r.sigla_ceo || '',
    }))
  )
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const focusRingClass = accent === 'amber' ? 'focus:ring-amber-500' : 'focus:ring-cyan-500'
  const badgeClass =
    accent === 'amber'
      ? 'bg-amber-950/50 text-amber-400 border-amber-800/40'
      : 'bg-cyan-950/50 text-cyan-400 border-cyan-800/40'
  const addBtnClass =
    accent === 'amber'
      ? 'text-amber-400 hover:text-amber-300 bg-amber-950/30 border-amber-500/25'
      : 'text-cyan-400 hover:text-cyan-300 bg-cyan-950/30 border-cyan-500/25'
  const submitBtnClass =
    accent === 'amber' ? 'bg-amber-600 hover:bg-amber-500' : 'bg-cyan-600 hover:bg-cyan-500'

  const siglaExemplo = regioes.find((r) => r.sigla_ceo.trim())?.sigla_ceo.trim().toUpperCase() || 'TAE'
  const exigeSigla = templateUsesSigla(ctoTemplate) || templateUsesSigla(ceoTemplate)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErrorMsg(null)
    setSuccessMsg(null)
    setSaving(true)

    try {
      await onSave({
        cto_template: ctoTemplate.trim() || null,
        ceo_template: ceoTemplate.trim() || null,
        regioes: regioes.map((r, idx) => ({
          nome: r.nome,
          sigla_ceo: r.sigla_ceo.trim() ? r.sigla_ceo.trim().toUpperCase() : null,
          ordem: idx + 1,
          ativa: true,
        })),
      })
      setSuccessMsg('Padrões e regiões salvos com sucesso!')
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar padrões e regiões.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {errorMsg && (
        <div className="flex items-center gap-2 p-3 bg-red-950/20 border border-red-500/30 text-red-400 text-xs rounded-lg">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2 p-3 bg-emerald-950/20 border border-emerald-500/30 text-emerald-400 text-xs font-semibold rounded-lg">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <PatternSection
        title="Padrão de CTO"
        presets={CTO_PRESETS}
        value={ctoTemplate}
        siglaExemplo={siglaExemplo}
        focusRingClass={focusRingClass}
        badgeClass={badgeClass}
        onChange={setCtoTemplate}
      />

      <PatternSection
        title="Padrão de CEO"
        presets={CEO_PRESETS}
        value={ceoTemplate}
        siglaExemplo={siglaExemplo}
        focusRingClass={focusRingClass}
        badgeClass={badgeClass}
        onChange={setCeoTemplate}
      />

      {/* Regiões Atendidas */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <label className="text-xs font-bold text-zinc-300 uppercase tracking-wider block">
              Regiões Atendidas
            </label>
            <span className="text-[11px] text-zinc-500">
              {exigeSigla
                ? 'Sigla obrigatória pois um dos padrões usa {SIGLA}.'
                : 'Sigla opcional (necessária apenas para padrões com {SIGLA}).'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setRegioes((prev) => [...prev, { nome: '', sigla_ceo: '' }])}
            className={`inline-flex items-center gap-1 text-xs font-bold border px-2.5 py-1.5 rounded-lg cursor-pointer ${addBtnClass}`}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Adicionar Região</span>
          </button>
        </div>

        {regioes.length === 0 ? (
          <p className="text-xs text-zinc-500 bg-zinc-950/50 border border-dashed border-zinc-800 rounded-lg p-4 text-center">
            Nenhuma região cadastrada. Clique em &quot;Adicionar Região&quot;.
          </p>
        ) : (
          <div className="space-y-2">
            {regioes.map((reg, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  required
                  placeholder="Nome da região (ex: Terra de Areia)"
                  value={reg.nome}
                  onChange={(e) =>
                    setRegioes((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, nome: e.target.value } : item))
                    )
                  }
                  className={`flex-1 h-10 px-3 bg-zinc-950 border border-zinc-800 rounded-lg text-xs text-zinc-100 focus:outline-none focus:ring-1 ${focusRingClass}`}
                />
                <input
                  type="text"
                  placeholder={exigeSigla ? 'Sigla *' : 'Sigla (opc.)'}
                  required={exigeSigla}
                  value={reg.sigla_ceo}
                  onChange={(e) =>
                    setRegioes((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, sigla_ceo: e.target.value.toUpperCase() } : item
                      )
                    )
                  }
                  className={`w-28 h-10 px-2.5 bg-zinc-950 border border-zinc-800 rounded-lg text-xs font-mono uppercase text-zinc-100 focus:outline-none focus:ring-1 ${focusRingClass}`}
                />
                <button
                  type="button"
                  onClick={() => setRegioes((prev) => prev.filter((_, i) => i !== idx))}
                  className="p-2.5 text-zinc-500 hover:text-red-400 bg-zinc-950 border border-zinc-800 rounded-lg cursor-pointer"
                  title="Remover região"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <button
        type="submit"
        disabled={saving}
        className={`w-full h-11 text-white font-bold rounded-lg text-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ${submitBtnClass}`}
      >
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : submitLabel}
      </button>
    </form>
  )
}
