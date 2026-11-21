'use client'

import React, { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { login } from './login-actions'
import { AlertCircle, AlertTriangle, Lock, Mail, Wrench } from 'lucide-react'

/**
 * Componente isolado que lê useSearchParams — deve ficar dentro de <Suspense>
 * para evitar erro de prerender estático no Next.js App Router.
 */
function SessionExpiredBanner() {
  const searchParams = useSearchParams()
  if (searchParams.get('session_expired') !== '1') return null
  return (
    <div className="flex items-center gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-sm text-amber-400">
      <AlertTriangle className="h-5 w-5 shrink-0" />
      <p className="font-medium">Sua sessão expirou. Faça login novamente.</p>
    </div>
  )
}

// Componente do lado do cliente para renderizar a página de login principal do sistema
export default function LoginPage() {
  // Estados locais para acompanhar mensagens de erro de autenticação e controle de carregamento (loading)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  // Manipulador de submissão do formulário de login
  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setLoading(true)

    // Agrupa os dados preenchidos no formulário (email e senha)
    const formData = new FormData(event.currentTarget)
    try {
      // Executa a Server Action de login
      const response = await login(formData)
      // Se houver retorno contendo erro, atualiza o estado local para exibi-lo
      if (response && 'error' in response && response.error) {
        setError(response.error)
      }
    } catch (err: any) {
      // Next.js redirect() throws a special error — must re-throw it
      if (err?.digest?.startsWith('NEXT_REDIRECT')) {
        throw err
      }
      setError(err?.message || 'Ocorreu um erro ao fazer login.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-zinc-950 px-4 relative overflow-hidden">
      {/* Decorações de gradiente em fundo escuro */}
      <div className="absolute top-[-20%] left-[-10%] h-[500px] w-[500px] rounded-full bg-cyan-900/20 blur-[120px]" />
      <div className="absolute bottom-[-20%] right-[-10%] h-[500px] w-[500px] rounded-full bg-indigo-900/20 blur-[120px]" />

      <Card className="w-full max-w-md border-zinc-800 bg-zinc-900/70 text-zinc-100 backdrop-blur-xl shadow-2xl relative z-10">
        <CardHeader className="space-y-2 text-center pb-6">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 mb-2">
            <Wrench className="h-8 w-8" />
          </div>
          <CardTitle className="text-3xl font-extrabold tracking-tight text-white">CTO OS</CardTitle>
          <CardDescription className="text-zinc-400 text-sm">
            Gestão de Ordens de Serviço de CTOs
          </CardDescription>
        </CardHeader>
        
        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            {/* Banner de sessão expirada — Suspense necessário pois useSearchParams
                não pode ser chamado durante prerender estático (Next.js App Router) */}
            {!error && (
              <Suspense fallback={null}>
                <SessionExpiredBanner />
              </Suspense>
            )}

            {error && (
              <div className="flex items-center gap-2 rounded-lg border border-red-500/35 bg-red-500/10 p-3 text-sm text-red-400">
                <AlertCircle className="h-5 w-5 shrink-0" />
                <p className="font-medium">{error}</p>
              </div>
            )}
            
            <div className="space-y-2">
              <Label htmlFor="email" className="text-sm font-semibold text-zinc-300">
                E-mail
              </Label>
              <div className="relative">
                <Mail className="absolute left-3 top-3 h-4 w-4 text-zinc-500" />
                <Input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="tecnico@provedor.com.br"
                  required
                  className="pl-10 h-11 bg-zinc-950 border-zinc-800 focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 text-zinc-100 placeholder:text-zinc-600"
                />
              </div>
            </div>

            <div className="space-y-2 mb-4">
              <Label htmlFor="password" className="text-sm font-semibold text-zinc-300">
                Senha
              </Label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 h-4 w-4 text-zinc-500" />
                <Input
                  id="password"
                  name="password"
                  type="password"
                  placeholder="••••••••"
                  required
                  className="pl-10 h-11 bg-zinc-950 border-zinc-800 focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 text-zinc-100 placeholder:text-zinc-600"
                />
              </div>
            </div>
          </CardContent>

          <CardFooter className="pt-2 flex flex-col gap-2">
            <Button
              type="submit"
              disabled={loading}
              className="w-full h-12 bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-base transition-all rounded-xl shadow-lg shadow-cyan-600/20 active:scale-[0.98] disabled:opacity-50"
            >
              {loading ? "Entrando..." : "Acessar Sistema"}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  )
}
