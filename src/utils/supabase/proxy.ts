import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // IMPORTANTE: Não execute o código abaixo se a rota for um asset estático ou favicon
  // O getUser() recupera o usuário e atualiza a sessão caso ela esteja expirando.
  let user = null
  try {
    const { data } = await supabase.auth.getUser()
    user = data.user
  } catch (error) {
    console.warn('Erro ao verificar usuário no proxy (sessão possivelmente expirada):', error)
  }

  // Se o usuário não estiver autenticado e tentar acessar rotas restritas de técnico ou coordenador, redirecione para login.
  const path = request.nextUrl.pathname
  if (!user && (path.startsWith('/tecnico') || path.startsWith('/coordenador'))) {
    const url = request.nextUrl.clone()
    url.pathname = '/'
    return NextResponse.redirect(url)
  }

  // Se o usuário estiver autenticado e acessar a página de login raiz, redirecionar com base no perfil (será validado no cliente ou redirecionamento inicial)
  // Mas de forma geral, deixamos o proxy atualizar a sessão e delegamos redirecionamento de autenticados.
  
  return supabaseResponse
}
