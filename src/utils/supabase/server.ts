// Importa a função de criação de cliente no servidor da biblioteca de SSR do Supabase
import { createServerClient } from '@supabase/ssr'

// Importa a API de manipulação de cookies do Next.js para leitura e escrita segura no servidor
import { cookies } from 'next/headers'

// Declara a função assíncrona createClient que retorna uma instância do cliente configurada com armazenamento de cookies
export async function createClient() {
  // Acessa o cookie store do Next.js de forma assíncrona
  const cookieStore = await cookies()

  // Cria e retorna o cliente do Supabase para execução em Server Components, Route Handlers ou Server Actions
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!, // URL da instância do Supabase
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, // Chave pública anônima da API
    {
      // Configuração para sincronizar os tokens de autenticação do Supabase com os cookies HTTP do Next.js
      cookies: {
        // Retorna todos os cookies ativos enviados pelo navegador
        getAll() {
          return cookieStore.getAll()
        },
        // Grava ou deleta cookies HTTP retornados pela API do Supabase
        setAll(cookiesToSet) {
          try {
            // Itera sobre a lista de cookies a serem definidos ou atualizados
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {
            // Este bloco try/catch previne que o Next.js lance exceções ao tentar definir cookies
            // a partir de componentes puramente de renderização (Server Components) onde a escrita é bloqueada.
            // Os cookies de autenticação serão definidos nos Route Handlers, Middlewares ou Server Actions.
          }
        },
      },
    }
  )
}
