// Importa a função createBrowserClient da biblioteca oficial do Supabase para SSR (Server-Side Rendering)
// Esta função cria uma instância do cliente específica para rodar no navegador do usuário (Client-Side)
import { createBrowserClient } from '@supabase/ssr'

// Declara a função createClient que retorna uma instância pronta do cliente Supabase para o cliente
export function createClient() {
  return createBrowserClient(
    // A exclamação (!) garante ao compilador TypeScript que a variável de ambiente não será nula/indefinida
    process.env.NEXT_PUBLIC_SUPABASE_URL!, // URL pública da instância do banco do Supabase
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, // Chave pública anônima para autenticação e operações seguras
    {
    // Auth config removed to allow @supabase/ssr to default to cookie storage.
    }
  )
}
