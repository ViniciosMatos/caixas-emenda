import { NextResponse } from 'next/server'
// O createClient importado do local utiliza cookies assíncronos
import { createClient } from '@/utils/supabase/server'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  // se houver "next", redireciona para lá após o callback bem-sucedido
  const next = searchParams.get('next') ?? '/'

  if (code) {
    const supabase = await createClient()
    const { error, data } = await supabase.auth.exchangeCodeForSession(code)
    
    if (!error && data.user) {
      // Obter o role do usuário para redirecionar adequadamente
      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', data.user.id)
        .single()

      if (profile) {
        const role = profile.role
        const redirectUrl = role === 'tecnico' ? '/tecnico' : '/coordenador'
        return NextResponse.redirect(`${origin}${redirectUrl}`)
      }
    }
  }

  // Retorna o usuário para a página de erro ou login
  return NextResponse.redirect(`${origin}${next}`)
}
