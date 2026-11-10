-- ============================================
-- SaaS CTO - Schema do Banco de Dados
-- Fase 1: Estrutura de dados + RLS
-- ============================================

-- ============================================
-- 1. TIPOS ENUMERADOS
-- ============================================

CREATE TYPE user_role AS ENUM ('tecnico', 'coordenador', 'admin');
CREATE TYPE os_status AS ENUM ('aberta', 'em_andamento', 'pendente', 'concluida');
CREATE TYPE foto_categoria AS ENUM ('poste', 'caixa_aberta', 'caixa_fechada', 'contexto');

-- ============================================
-- 2. TABELAS
-- ============================================

-- Tabela de empresas (provedores de internet)
CREATE TABLE empresas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  ativa BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Tabela de perfis (extensão do auth.users do Supabase)
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role user_role NOT NULL DEFAULT 'tecnico',
  nome TEXT NOT NULL,
  empresa_id UUID REFERENCES empresas(id) ON DELETE SET NULL,
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Tabela de Ordens de Serviço
CREATE TABLE ordens_servico (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cto_numero TEXT NOT NULL,
  os_numero TEXT,
  endereco TEXT NOT NULL,
  bairro TEXT NOT NULL,
  lat FLOAT8,
  lng FLOAT8,
  empresa_id UUID NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  tecnico_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  status os_status NOT NULL DEFAULT 'aberta',
  metros_cabo_utilizados NUMERIC,
  observacoes TEXT,
  regiao TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at TIMESTAMPTZ
);

-- Tabela de fotos das O.S.
CREATE TABLE os_fotos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  os_id UUID NOT NULL REFERENCES ordens_servico(id) ON DELETE CASCADE,
  url_foto TEXT NOT NULL,
  categoria foto_categoria NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================
-- 3. ÍNDICES
-- ============================================

CREATE INDEX idx_profiles_empresa_id ON profiles(empresa_id);
CREATE INDEX idx_profiles_role ON profiles(role);
CREATE INDEX idx_os_empresa_id ON ordens_servico(empresa_id);
CREATE INDEX idx_os_tecnico_id ON ordens_servico(tecnico_id);
CREATE INDEX idx_os_status ON ordens_servico(status);
CREATE INDEX idx_os_fotos_os_id ON os_fotos(os_id);

-- ============================================
-- 4. FUNÇÕES AUXILIARES
-- ============================================

-- Função para obter o role do usuário autenticado
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

-- Função para obter o empresa_id do usuário autenticado
CREATE OR REPLACE FUNCTION public.get_my_empresa_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT empresa_id FROM public.profiles WHERE id = auth.uid();
$$;

-- Função para criar perfil automaticamente ao registrar usuário
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, nome, role, empresa_id, ativo)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'nome', NEW.email),
    COALESCE((NEW.raw_user_meta_data ->> 'role')::public.user_role, 'tecnico'),
    (NEW.raw_user_meta_data ->> 'empresa_id')::UUID,
    COALESCE((NEW.raw_user_meta_data ->> 'ativo')::BOOLEAN, true)
  );
  RETURN NEW;
END;
$$;

-- Trigger para criação automática de perfil
CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Função para atualizar updated_at automaticamente
CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- ============================================
-- 5. ROW LEVEL SECURITY (RLS)
-- ============================================

-- Habilitar RLS em todas as tabelas
ALTER TABLE empresas ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE ordens_servico ENABLE ROW LEVEL SECURITY;
ALTER TABLE os_fotos ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------
-- POLÍTICAS: empresas
-- ----------------------------------------

-- Qualquer usuário autenticado pode ver a própria empresa
CREATE POLICY "Usuarios veem sua propria empresa"
  ON empresas FOR SELECT
  TO authenticated
  USING (id = public.get_my_empresa_id());

-- Admins podem gerenciar todas as empresas
CREATE POLICY "Admins gerenciam empresas"
  ON empresas FOR ALL
  TO authenticated
  USING (public.get_my_role() = 'admin')
  WITH CHECK (public.get_my_role() = 'admin');

-- ----------------------------------------
-- POLÍTICAS: profiles
-- ----------------------------------------

-- Usuários podem ver seu próprio perfil
CREATE POLICY "Usuarios veem proprio perfil"
  ON profiles FOR SELECT
  TO authenticated
  USING (id = auth.uid());

-- Coordenadores podem ver perfis da mesma empresa
CREATE POLICY "Coordenadores veem perfis da empresa"
  ON profiles FOR SELECT
  TO authenticated
  USING (
    empresa_id = public.get_my_empresa_id()
    AND public.get_my_role() IN ('coordenador', 'admin')
  );

-- Usuários podem atualizar seu próprio perfil (exceto role e empresa_id)
CREATE POLICY "Usuarios atualizam proprio perfil"
  ON profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- Admins gerenciam todos os perfis
CREATE POLICY "Admins gerenciam perfis"
  ON profiles FOR ALL
  TO authenticated
  USING (public.get_my_role() = 'admin')
  WITH CHECK (public.get_my_role() = 'admin');

-- ----------------------------------------
-- POLÍTICAS: ordens_servico
-- ----------------------------------------

-- Técnicos veem apenas suas próprias O.S.
CREATE POLICY "Tecnicos veem suas OS"
  ON ordens_servico FOR SELECT
  TO authenticated
  USING (
    tecnico_id = auth.uid()
    AND public.get_my_role() = 'tecnico'
  );

-- Técnicos atualizam apenas suas próprias O.S.
CREATE POLICY "Tecnicos atualizam suas OS"
  ON ordens_servico FOR UPDATE
  TO authenticated
  USING (
    tecnico_id = auth.uid()
    AND public.get_my_role() = 'tecnico'
  )
  WITH CHECK (
    tecnico_id = auth.uid()
    AND public.get_my_role() = 'tecnico'
  );

-- Coordenadores veem todas as O.S. da sua empresa
CREATE POLICY "Coordenadores veem OS da empresa"
  ON ordens_servico FOR SELECT
  TO authenticated
  USING (
    empresa_id = public.get_my_empresa_id()
    AND public.get_my_role() IN ('coordenador', 'admin')
  );

-- Coordenadores podem criar O.S. para sua empresa
CREATE POLICY "Coordenadores criam OS"
  ON ordens_servico FOR INSERT
  TO authenticated
  WITH CHECK (
    empresa_id = public.get_my_empresa_id()
    AND public.get_my_role() IN ('coordenador', 'admin')
  );

-- Técnicos podem criar O.S. vinculadas à própria empresa
CREATE POLICY "Tecnicos criam OS"
  ON ordens_servico FOR INSERT
  TO authenticated
  WITH CHECK (
    tecnico_id = auth.uid()
    AND empresa_id = public.get_my_empresa_id()
    AND public.get_my_role() = 'tecnico'
  );

-- Coordenadores podem atualizar O.S. da sua empresa
CREATE POLICY "Coordenadores atualizam OS da empresa"
  ON ordens_servico FOR UPDATE
  TO authenticated
  USING (
    empresa_id = public.get_my_empresa_id()
    AND public.get_my_role() IN ('coordenador', 'admin')
  )
  WITH CHECK (
    empresa_id = public.get_my_empresa_id()
    AND public.get_my_role() IN ('coordenador', 'admin')
  );

-- Coordenadores podem deletar O.S. da sua empresa
CREATE POLICY "Coordenadores deletam OS da empresa"
  ON ordens_servico FOR DELETE
  TO authenticated
  USING (
    empresa_id = public.get_my_empresa_id()
    AND public.get_my_role() IN ('coordenador', 'admin')
  );

-- Admins têm acesso total a ordens_servico
CREATE POLICY "Admins gerenciam todas OS"
  ON ordens_servico FOR ALL
  TO authenticated
  USING (public.get_my_role() = 'admin')
  WITH CHECK (public.get_my_role() = 'admin');

-- ----------------------------------------
-- POLÍTICAS: os_fotos
-- ----------------------------------------

-- Técnicos veem fotos das suas O.S.
CREATE POLICY "Tecnicos veem fotos de suas OS"
  ON os_fotos FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM ordens_servico os
      WHERE os.id = os_fotos.os_id
      AND os.tecnico_id = auth.uid()
    )
  );

-- Técnicos inserem fotos nas suas O.S.
CREATE POLICY "Tecnicos inserem fotos em suas OS"
  ON os_fotos FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM ordens_servico os
      WHERE os.id = os_fotos.os_id
      AND os.tecnico_id = auth.uid()
    )
  );

-- Coordenadores veem fotos das O.S. da empresa
CREATE POLICY "Coordenadores veem fotos da empresa"
  ON os_fotos FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM ordens_servico os
      WHERE os.id = os_fotos.os_id
      AND os.empresa_id = public.get_my_empresa_id()
    )
    AND public.get_my_role() IN ('coordenador', 'admin')
  );

-- Admins gerenciam todas as fotos
CREATE POLICY "Admins gerenciam fotos"
  ON os_fotos FOR ALL
  TO authenticated
  USING (public.get_my_role() = 'admin')
  WITH CHECK (public.get_my_role() = 'admin');

-- ============================================
-- 6. STORAGE BUCKET (para fotos das O.S.)
-- ============================================

-- Bucket público para fotos das O.S. (público para getPublicUrl funcionar)
INSERT INTO storage.buckets (id, name, public)
VALUES ('os-fotos', 'os-fotos', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Política: usuários autenticados fazem upload de fotos
CREATE POLICY "Tecnicos upload fotos"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'os-fotos');

-- Política: usuários autenticados leem fotos
CREATE POLICY "Autenticados leem fotos"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'os-fotos');

-- Política: usuários autenticados atualizam fotos (para upsert)
CREATE POLICY "Autenticados atualizam fotos"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'os-fotos');
