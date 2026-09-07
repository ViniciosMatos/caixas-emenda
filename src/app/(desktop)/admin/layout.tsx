import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import AdminClientLayout from './AdminClientLayout'

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()

  // 1. Consulta as informações do usuário logado na sessão ativa
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/')
  }

  // 2. Busca o perfil correspondente na tabela "profiles"
  const { data: profile } = await supabase
    .from('profiles')
    .select('nome, role')
    .eq('id', user.id)
    .single()

  // 3. Regra de Negócio: Apenas role 'admin' pode acessar o painel de administrador
  if (!profile || profile.role !== 'admin') {
    if (profile?.role === 'coordenador') {
      redirect('/coordenador')
    } else {
      redirect('/tecnico')
    }
  }

  return (
    <AdminClientLayout nome={profile.nome}>
      {children}
    </AdminClientLayout>
  )
}
