/**
 * proxy.ts (utils/supabase) — Lógica central de atualização de sessão.
 * Chamado pelo src/proxy.ts em todo request de rota relevante.
 *
 * Responsabilidades:
 * 1. Executa supabase.auth.getUser() em cada request — o @supabase/ssr usa o
 *    refresh_token automaticamente quando o access_token estiver expirado,
 *    renovando a sessão de forma transparente. Isso resolve o bug de
 *    "login travado no dia seguinte".
 *
 * 2. Se sessão inválida em rota protegida → redireciona para '/?session_expired=1'
 *    para que o login exiba mensagem amigável.
 *
 * 3. Erros de rede (fetch falhou) → deixa a requisição passar sem deslogar.
 *    Apenas erros reais de autenticação (sem user) causam redirect.
 *
 * 4. Propaga cookies atualizados na response (padrão obrigatório do @supabase/ssr).
 */
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

/** Rotas que exigem autenticação ativa */
const PROTECTED_PATHS = ['/tecnico', '/coordenador']

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          // Aplica os cookies na request (necessário para o SSR ler a sessão atualizada)
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          // Recria a response com os cookies atualizados para propagá-los ao browser
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  /**
   * CRÍTICO: getUser() valida o token com o servidor Supabase Auth.
   * Se o access_token estiver expirado mas o refresh_token for válido,
   * o @supabase/ssr renova automaticamente e atualiza os cookies na response.
   *
   * Não use getSession() aqui — ele não valida remotamente e é inseguro em edge.
   */
  let user = null
  let authFailed = false

  try {
    const { data, error } = await supabase.auth.getUser()
    if (error) {
      // Erro de autenticação real (token inválido/expirado sem refresh disponível)
      console.warn('[Proxy] Sessão inválida ou expirada:', error.message)
      authFailed = true
    } else {
      user = data.user
    }
  } catch (err) {
    // Erro de rede puro (fetch falhou) — não desloga o usuário, deixa passar
    console.warn('[Proxy] Erro de rede ao verificar sessão, deixando passar:', err)
    return supabaseResponse
  }

  const path = request.nextUrl.pathname
  const isProtected = PROTECTED_PATHS.some((p) => path.startsWith(p))

  // Se rota protegida e sem sessão válida: redireciona para login com flag de sessão expirada
  if (isProtected && (!user || authFailed)) {
    console.warn(`[Proxy] Acesso negado em "${path}" — redirecionando para login.`)
    const url = request.nextUrl.clone()
    url.pathname = '/'
    url.searchParams.set('session_expired', '1')
    return NextResponse.redirect(url)
  }

  // Retorna a response com os cookies de sessão atualizados (renovados se necessário)
  return supabaseResponse
}
