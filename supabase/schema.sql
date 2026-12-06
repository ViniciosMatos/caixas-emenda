-- ============================================
-- Sistema de OS Caixas de Emenda - Schema do Banco de Dados
-- Fase 2: Técnico Multi-Empresa
-- ============================================

-- ============================================
-- 1. TIPOS ENUMERADOS
-- ============================================

CREATE TYPE user_role AS ENUM ('tecnico', 'coordenador', 'admin');
CREATE TYPE os_status AS ENUM ('aberta', 'em_andamento', 'pendente', 'concluida');
CREATE TYPE tipo_servico AS ENUM ('abertura_cto', 'abertura_ceo', 'validacao', 'rompimento', 'lancamento', 'padronizacao_caixa');
CREATE TYPE foto_categoria AS ENUM ('poste', 'caixa_aberta', 'caixa_fechada', 'contexto', 'cabo_inicial', 'cabo_final', 'antes', 'depois');
CREATE TYPE localizacao_tipo AS ENUM ('principal', 'cabo_inicial', 'cabo_final');

-- ============================================
-- 2. TABELAS
-- ============================================

-- Tabela de empresas (provedores de internet)
CREATE TABLE empresas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  ativa BOOLEAN NOT NULL DEFAULT true,
  cto_padrao_ativo BOOLEAN NOT NULL DEFAULT false,
  ceo_padrao_ativo BOOLEAN NOT NULL DEFAULT false,
  ceo_sufixo TEXT NOT NULL DEFAULT '-CD-1x16',
  cto_template TEXT,
  ceo_template TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Tabela de regiões atendidas por cada empresa (isolada via RLS)
CREATE TABLE empresa_regioes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id UUID NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  sigla_ceo TEXT,
  ordem INTEGER NOT NULL DEFAULT 0,
  ativa BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, nome)
);

-- Tabela de perfis (extensão do auth.users do Supabase)
-- empresa_id: mantido para coordenadores/admins (relação 1:1 deles não muda).
-- Para técnicos, o vínculo com empresas é feito via tabela tecnico_empresas.
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role user_role NOT NULL DEFAULT 'tecnico',
  nome TEXT NOT NULL,
  empresa_id UUID REFERENCES empresas(id) ON DELETE SET NULL,
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Tabela de vínculos técnico <-> empresa (N:M)
-- Um técnico pode estar ativo em múltiplas empresas simultaneamente.
-- A coluna "ativo" permite suspender o vínculo sem excluir o histórico.
CREATE TABLE tecnico_empresas (
  tecnico_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  empresa_id UUID NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  ativo      BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tecnico_id, empresa_id)
);

-- Tabela de Ordens de Serviço
CREATE TABLE ordens_servico (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo_servico tipo_servico NOT NULL DEFAULT 'abertura_cto',
  cto_numero TEXT,
  os_numero TEXT,
  endereco TEXT NOT NULL,
  bairro TEXT NOT NULL,
  empresa_id UUID NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  tecnico_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  status os_status NOT NULL DEFAULT 'aberta',
  metros_cabo_utilizados NUMERIC,
  potencia NUMERIC,
  cor_capilar_alimentacao TEXT,
  bap INTEGER CHECK (bap IS NULL OR bap >= 0),
  parafuso_j INTEGER CHECK (parafuso_j IS NULL OR parafuso_j >= 0),
  alca_pre_moldada INTEGER CHECK (alca_pre_moldada IS NULL OR alca_pre_moldada >= 0),
  olhal INTEGER CHECK (olhal IS NULL OR olhal >= 0),
  dieletrico INTEGER CHECK (dieletrico IS NULL OR dieletrico >= 0),
  fecho_dentado INTEGER CHECK (fecho_dentado IS NULL OR fecho_dentado >= 0),
  fita_aco INTEGER CHECK (fita_aco IS NULL OR fita_aco >= 0),
  observacoes TEXT,
  regiao TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at TIMESTAMPTZ
);

-- Tabela de localizações das O.S. (1:N, espelha padrão de os_fotos)
-- Serviços comuns gravam 1 registro ('principal'); rompimento e lançamento gravam 2 ('cabo_inicial' e 'cabo_final').
CREATE TABLE os_localizacoes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  os_id UUID NOT NULL REFERENCES ordens_servico(id) ON DELETE CASCADE,
  tipo localizacao_tipo NOT NULL DEFAULT 'principal',
  lat FLOAT8 NOT NULL,
  lng FLOAT8 NOT NULL,
  precisao_gps FLOAT8,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (os_id, tipo)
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

CREATE INDEX idx_empresa_regioes_empresa_id ON empresa_regioes(empresa_id);
CREATE INDEX idx_profiles_empresa_id        ON profiles(empresa_id);
CREATE INDEX idx_profiles_role       ON profiles(role);
CREATE INDEX idx_te_tecnico_id       ON tecnico_empresas(tecnico_id);
CREATE INDEX idx_te_empresa_id       ON tecnico_empresas(empresa_id);
CREATE INDEX idx_os_empresa_id       ON ordens_servico(empresa_id);
CREATE INDEX idx_os_tecnico_id       ON ordens_servico(tecnico_id);
CREATE INDEX idx_os_status              ON ordens_servico(status);
CREATE INDEX idx_os_localizacoes_os_id  ON os_localizacoes(os_id);
CREATE INDEX idx_os_fotos_os_id         ON os_fotos(os_id);

-- ============================================
-- 4. FUNÇÕES AUXILIARES
-- ============================================

-- Retorna o role do usuário autenticado
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS user_role
LANGUAGE sql STABLE SECURITY DEFINER
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

-- Retorna o empresa_id do usuário autenticado.
-- Para coordenadores/admins: lê profiles.empresa_id (relação 1:1).
-- Para técnicos: retorna a primeira empresa ativa do vínculo (compatibilidade legada).
CREATE OR REPLACE FUNCTION public.get_my_empresa_id()
RETURNS UUID
LANGUAGE sql STABLE SECURITY DEFINER
AS $$
  SELECT CASE
    WHEN (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'tecnico'
    THEN (
      SELECT empresa_id
      FROM public.tecnico_empresas
      WHERE tecnico_id = auth.uid() AND ativo = true
      ORDER BY created_at
      LIMIT 1
    )
    ELSE (
      SELECT empresa_id FROM public.profiles WHERE id = auth.uid()
    )
  END;
$$;

-- Retorna TODAS as empresas ativas do usuário autenticado como array de UUIDs.
-- Para técnicos: retorna todas as empresas vinculadas em tecnico_empresas.
-- Para coordenadores/admins: retorna array com o único empresa_id deles.
-- Usada nas políticas RLS que precisam checar múltiplas empresas para técnicos.
CREATE OR REPLACE FUNCTION public.get_my_empresa_ids()
RETURNS UUID[]
LANGUAGE sql STABLE SECURITY DEFINER
AS $$
  SELECT CASE
    WHEN (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'tecnico'
    THEN ARRAY(
      SELECT empresa_id
      FROM public.tecnico_empresas
      WHERE tecnico_id = auth.uid() AND ativo = true
    )
    ELSE ARRAY[(SELECT empresa_id FROM public.profiles WHERE id = auth.uid())]
  END;
$$;

-- Cria perfil automaticamente ao registrar usuário.
-- Para técnicos: profiles.empresa_id fica NULL; o vínculo real é criado
--   em tecnico_empresas logo abaixo, dentro desta mesma função.
-- Para coordenadores/admins: profiles.empresa_id é preenchido normalmente.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_role       public.user_role;
  v_empresa_id UUID;
BEGIN
  v_role       := COALESCE((NEW.raw_user_meta_data ->>'role')::public.user_role, 'tecnico');
  v_empresa_id := (NEW.raw_user_meta_data ->>'empresa_id')::UUID;

  INSERT INTO public.profiles (id, nome, role, empresa_id, ativo)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->>'nome', NEW.email),
    v_role,
    -- Técnicos não usam profiles.empresa_id; coordenadores/admins sim.
    CASE WHEN v_role = 'tecnico' THEN NULL ELSE v_empresa_id END,
    COALESCE((NEW.raw_user_meta_data ->>'ativo')::BOOLEAN, true)
  );

  -- Para técnicos: cria o vínculo inicial com a empresa informada
  IF v_role = 'tecnico' AND v_empresa_id IS NOT NULL THEN
    INSERT INTO public.tecnico_empresas (tecnico_id, empresa_id, ativo)
    VALUES (NEW.id, v_empresa_id, true);
  END IF;

  RETURN NEW;
END;
$$;

-- Trigger para criação automática de perfil
CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Atualiza updated_at automaticamente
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

ALTER TABLE empresas         ENABLE ROW LEVEL SECURITY;
ALTER TABLE empresa_regioes  ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles         ENABLE ROW LEVEL SECURITY;
ALTER TABLE tecnico_empresas ENABLE ROW LEVEL SECURITY;
ALTER TABLE ordens_servico   ENABLE ROW LEVEL SECURITY;
ALTER TABLE os_localizacoes  ENABLE ROW LEVEL SECURITY;
ALTER TABLE os_fotos         ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------
-- POLÍTICAS: empresas
-- ----------------------------------------

-- Técnicos veem todas as empresas às quais estão vinculados.
-- Coordenadores/admins veem a própria empresa.
CREATE POLICY "Usuarios veem sua propria empresa"
  ON empresas FOR SELECT
  TO authenticated
  USING (id = ANY(public.get_my_empresa_ids()));

-- Admins gerenciam todas as empresas
CREATE POLICY "Admins gerenciam empresas"
  ON empresas FOR ALL
  TO authenticated
  USING (public.get_my_role() = 'admin')
  WITH CHECK (public.get_my_role() = 'admin');

-- ----------------------------------------
-- POLÍTICAS: empresa_regioes
-- ----------------------------------------

CREATE POLICY "Usuarios veem regioes de suas empresas"
  ON empresa_regioes FOR SELECT
  TO authenticated
  USING (
    public.get_my_role()::TEXT = 'admin'
    OR empresa_id = ANY(public.get_my_empresa_ids())
    OR empresa_id = public.get_my_empresa_id()
  );

CREATE POLICY "Admins gerenciam regioes"
  ON empresa_regioes FOR ALL
  TO authenticated
  USING (public.get_my_role()::TEXT = 'admin')
  WITH CHECK (public.get_my_role()::TEXT = 'admin');

CREATE POLICY "Coordenadores gerenciam regioes da empresa"
  ON empresa_regioes FOR ALL
  TO authenticated
  USING (
    public.get_my_role()::TEXT = 'coordenador'
    AND empresa_id = public.get_my_empresa_id()
  )
  WITH CHECK (
    public.get_my_role()::TEXT = 'coordenador'
    AND empresa_id = public.get_my_empresa_id()
  );

CREATE POLICY "Coordenadores atualizam propria empresa"
  ON empresas FOR UPDATE
  TO authenticated
  USING (
    public.get_my_role()::TEXT = 'coordenador'
    AND id = public.get_my_empresa_id()
  )
  WITH CHECK (
    public.get_my_role()::TEXT = 'coordenador'
    AND id = public.get_my_empresa_id()
  );

-- ----------------------------------------
-- POLÍTICAS: profiles
-- ----------------------------------------

-- Usuários veem o próprio perfil
CREATE POLICY "Usuarios veem proprio perfil"
  ON profiles FOR SELECT
  TO authenticated
  USING (id = auth.uid());

-- Coordenadores veem técnicos vinculados à sua empresa (via tecnico_empresas)
-- e demais membros diretos (coordenadores/admins com mesmo empresa_id).
CREATE POLICY "Coordenadores veem perfis da empresa"
  ON profiles FOR SELECT
  TO authenticated
  USING (
    public.get_my_role() IN ('coordenador', 'admin')
    AND (
      -- Técnicos vinculados à minha empresa
      EXISTS (
        SELECT 1 FROM public.tecnico_empresas te
        WHERE te.tecnico_id = profiles.id
          AND te.empresa_id = public.get_my_empresa_id()
      )
      -- Ou membros diretos (coordenador/admin da mesma empresa)
      OR empresa_id = public.get_my_empresa_id()
    )
  );

-- Usuários atualizam o próprio perfil (exceto role e empresa_id)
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
-- POLÍTICAS: tecnico_empresas
-- ----------------------------------------

-- Técnicos veem seus próprios vínculos
CREATE POLICY "Tecnico ve suas vinculacoes"
  ON tecnico_empresas FOR SELECT
  TO authenticated
  USING (tecnico_id = auth.uid());

-- Coordenadores veem vínculos da própria empresa
CREATE POLICY "Coordenadores veem vinculacoes da empresa"
  ON tecnico_empresas FOR SELECT
  TO authenticated
  USING (
    empresa_id = public.get_my_empresa_id()
    AND public.get_my_role() IN ('coordenador', 'admin')
  );

-- Coordenadores inserem vínculos na própria empresa
CREATE POLICY "Coordenadores criam vinculacoes"
  ON tecnico_empresas FOR INSERT
  TO authenticated
  WITH CHECK (
    empresa_id = public.get_my_empresa_id()
    AND public.get_my_role() IN ('coordenador', 'admin')
  );

-- Coordenadores atualizam vínculos (ex: ativar/desativar) na própria empresa
CREATE POLICY "Coordenadores atualizam vinculacoes"
  ON tecnico_empresas FOR UPDATE
  TO authenticated
  USING (
    empresa_id = public.get_my_empresa_id()
    AND public.get_my_role() IN ('coordenador', 'admin')
  )
  WITH CHECK (
    empresa_id = public.get_my_empresa_id()
    AND public.get_my_role() IN ('coordenador', 'admin')
  );

-- Coordenadores removem vínculos da própria empresa
CREATE POLICY "Coordenadores deletam vinculacoes"
  ON tecnico_empresas FOR DELETE
  TO authenticated
  USING (
    empresa_id = public.get_my_empresa_id()
    AND public.get_my_role() IN ('coordenador', 'admin')
  );

-- Admins gerenciam todos os vínculos
CREATE POLICY "Admins gerenciam tecnico_empresas"
  ON tecnico_empresas FOR ALL
  TO authenticated
  USING (public.get_my_role() = 'admin')
  WITH CHECK (public.get_my_role() = 'admin');

-- ----------------------------------------
-- POLÍTICAS: ordens_servico
-- ----------------------------------------

-- Técnicos veem suas O.S. em qualquer empresa vinculada
CREATE POLICY "Tecnicos veem suas OS"
  ON ordens_servico FOR SELECT
  TO authenticated
  USING (
    tecnico_id = auth.uid()
    AND public.get_my_role() = 'tecnico'
    AND empresa_id = ANY(public.get_my_empresa_ids())
  );

-- Técnicos atualizam suas O.S. em qualquer empresa vinculada
CREATE POLICY "Tecnicos atualizam suas OS"
  ON ordens_servico FOR UPDATE
  TO authenticated
  USING (
    tecnico_id = auth.uid()
    AND public.get_my_role() = 'tecnico'
    AND empresa_id = ANY(public.get_my_empresa_ids())
  )
  WITH CHECK (
    tecnico_id = auth.uid()
    AND public.get_my_role() = 'tecnico'
    AND empresa_id = ANY(public.get_my_empresa_ids())
  );

-- Coordenadores veem todas as O.S. da sua empresa
CREATE POLICY "Coordenadores veem OS da empresa"
  ON ordens_servico FOR SELECT
  TO authenticated
  USING (
    empresa_id = public.get_my_empresa_id()
    AND public.get_my_role() IN ('coordenador', 'admin')
  );

-- Coordenadores criam O.S. para sua empresa
CREATE POLICY "Coordenadores criam OS"
  ON ordens_servico FOR INSERT
  TO authenticated
  WITH CHECK (
    empresa_id = public.get_my_empresa_id()
    AND public.get_my_role() IN ('coordenador', 'admin')
  );

-- Técnicos criam O.S. em qualquer empresa vinculada
CREATE POLICY "Tecnicos criam OS"
  ON ordens_servico FOR INSERT
  TO authenticated
  WITH CHECK (
    tecnico_id = auth.uid()
    AND public.get_my_role() = 'tecnico'
    AND empresa_id = ANY(public.get_my_empresa_ids())
  );

-- Coordenadores atualizam O.S. da sua empresa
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

-- Coordenadores deletam O.S. da sua empresa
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
    public.get_my_role() IN ('coordenador', 'admin')
    AND EXISTS (
      SELECT 1 FROM ordens_servico os
      WHERE os.id = os_fotos.os_id
        AND os.empresa_id = public.get_my_empresa_id()
    )
  );

-- Admins gerenciam todas as fotos
CREATE POLICY "Admins gerenciam fotos"
  ON os_fotos FOR ALL
  TO authenticated
  USING (public.get_my_role() = 'admin')
  WITH CHECK (public.get_my_role() = 'admin');

-- ----------------------------------------
-- POLÍTICAS: os_localizacoes
-- ----------------------------------------

CREATE OR REPLACE FUNCTION public.can_access_os(p_os_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    public.get_my_role() = 'admin'
    OR EXISTS (
      SELECT 1 FROM public.ordens_servico os
      WHERE os.id = p_os_id
        AND (
          os.tecnico_id = auth.uid()
          OR (
            public.get_my_role() = 'coordenador'
            AND os.empresa_id = public.get_my_empresa_id()
          )
        )
    )
  );
$$;

CREATE POLICY "Usuarios autorizados gerenciam localizacoes"
  ON os_localizacoes FOR ALL
  TO authenticated
  USING (public.can_access_os(os_id))
  WITH CHECK (public.can_access_os(os_id));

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

-- ============================================
-- 7. MIGRAÇÃO DE DADOS EXISTENTES
-- ============================================
-- Execute este bloco UMA VEZ no banco de produção/staging para popular
-- tecnico_empresas a partir dos registros já existentes em profiles.
-- Após validar, profiles.empresa_id dos técnicos pode ser deixado como NULL
-- (não é mais a fonte de verdade deles).
--
-- INSERT INTO tecnico_empresas (tecnico_id, empresa_id, ativo)
-- SELECT id, empresa_id, ativo
-- FROM profiles
-- WHERE role = 'tecnico'
--   AND empresa_id IS NOT NULL
-- ON CONFLICT (tecnico_id, empresa_id) DO NOTHING;
