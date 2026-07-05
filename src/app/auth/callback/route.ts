import { NextResponse } from 'next/server'
// O createClient importado do local utiliza cookies assíncronos
import { createClient } from '@/utils/supabase/server'

// Rota de API (Route Handler) usada pelo Supabase Auth para gerenciar logins via redes externas ou links mágicos (OAuth)
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  // O parâmetro 'code' é enviado pelo Supabase após o login com sucesso do usuário externo
  const code = searchParams.get('code')
  // Se houver um parâmetro 'next', redireciona para lá após o callback bem-sucedido
  const next = searchParams.get('next') ?? '/'

  if (code) {
    const supabase = await createClient()
    // Troca o código temporário por uma sessão/cookie de usuário válida
    const { error, data } = await supabase.auth.exchangeCodeForSession(code)
    
    if (!error && data.user) {
      // Busca a role do usuário no banco para decidir para qual painel redirecioná-lo
      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', data.user.id)
        .single()

      if (profile) {
        const role = profile.role
        // Técnicos vão para a área móvel, os demais (coordenadores/admins) vão para o dashboard desktop
        const redirectUrl = role === 'tecnico' ? '/tecnico' : '/coordenador'
        return NextResponse.redirect(`${origin}${redirectUrl}`)
      }
    }
  }

  // Retorna o usuário para a página padrão (normalmente login) caso algo dê errado ou código seja inválido
  return NextResponse.redirect(`${origin}${next}`)
}
